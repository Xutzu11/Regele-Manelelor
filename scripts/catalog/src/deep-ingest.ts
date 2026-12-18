/**
 * Targeted Deep-Ingest for Verified Top Romanian Manele Artists + Public Deezer Playlists.
 *
 * - Uses EXACT verified Deezer Artist IDs (zero foreign namesake collisions!)
 * - Paginates up to 160 albums/singles per artist (catching modern single-based discographies!)
 * - Scans top 25 public Romanian manele playlists on Deezer
 * - Inserts ONLY brand-new tracks with ai_enriched=0, ai_filtered=0, ai_classified=0
 *   so Gemini runs incrementally ONLY on newly discovered songs!
 */
import dotenv from 'dotenv';
import Database from 'better-sqlite3';
import path from 'node:path';
import { normalizeRomanian } from '@regele/shared';
import { cleanRawTrack, inferEraFromYear } from './cleaner.js';

dotenv.config({ path: path.resolve(process.cwd(), '..', '..', '.env') });
dotenv.config();

interface VerifiedArtist {
  deezerId: number;
  name: string;
  defaultEra: '90s' | '2000s' | '2010s' | '2020s';
  maxAlbums: number;
}

const VERIFIED_ARTISTS: VerifiedArtist[] = [
  { deezerId: 95107, name: 'Florin Salam', defaultEra: '2010s', maxAlbums: 150 },
  { deezerId: 4101262, name: 'Nicolae Guță', defaultEra: '2000s', maxAlbums: 150 },
  { deezerId: 94937, name: 'Adrian Minune', defaultEra: '2000s', maxAlbums: 130 },
  { deezerId: 8951156, name: 'Tzancă Uraganu', defaultEra: '2020s', maxAlbums: 220 },
  { deezerId: 446436, name: 'Vali Vijelie', defaultEra: '2000s', maxAlbums: 150 },
  { deezerId: 120377622, name: 'Bogdan DLP', defaultEra: '2020s', maxAlbums: 140 },
  { deezerId: 7694944, name: 'Dani Mocanu', defaultEra: '2020s', maxAlbums: 160 },
  { deezerId: 5832447, name: 'Luis Gabriel', defaultEra: '2020s', maxAlbums: 180 },
  { deezerId: 4349137, name: 'Costel Biju', defaultEra: '2020s', maxAlbums: 180 },
  { deezerId: 14838757, name: 'Jador', defaultEra: '2020s', maxAlbums: 140 },
  { deezerId: 90390222, name: 'Georgiana Lobonț', defaultEra: '2020s', maxAlbums: 180 },
  { deezerId: 446448, name: 'Denisa', defaultEra: '2010s', maxAlbums: 130 },
  { deezerId: 78239582, name: 'Leo de la Roșiori', defaultEra: '2020s', maxAlbums: 150 },
  { deezerId: 95102, name: 'Adi de la Vâlcea', defaultEra: '2000s', maxAlbums: 80 },
  { deezerId: 446441, name: 'Liviu Guță', defaultEra: '2000s', maxAlbums: 90 },
  { deezerId: 4101263, name: 'Sorin Copilul de Aur', defaultEra: '2000s', maxAlbums: 40 },
  { deezerId: 95104, name: 'Ionuț Cercel', defaultEra: '2000s', maxAlbums: 30 },
  { deezerId: 4107630, name: 'Nicu Paleru', defaultEra: '2000s', maxAlbums: 130 },
  { deezerId: 49248012, name: 'Carmen de la Sălciua', defaultEra: '2020s', maxAlbums: 130 },
  { deezerId: 91099102, name: 'Nikolas Sax', defaultEra: '2020s', maxAlbums: 160 },
  { deezerId: 60969722, name: 'Iuly Neamțu', defaultEra: '2020s', maxAlbums: 155 },
  { deezerId: 49298562, name: 'Culiță Sterp', defaultEra: '2020s', maxAlbums: 100 },
  { deezerId: 110811, name: 'Jean de la Craiova', defaultEra: '2000s', maxAlbums: 120 },
  { deezerId: 173031627, name: 'Babasha', defaultEra: '2020s', maxAlbums: 65 },
];

function resolveDbPath(): string {
  const configured = process.env.DB_PATH || './data/regele.db';
  if (path.isAbsolute(configured)) return configured;
  return path.resolve(process.cwd(), '..', '..', configured);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchJson<T>(url: string, retries = 4): Promise<T | null> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.status === 429 || res.status >= 500) {
        await sleep(700 * attempt);
        continue;
      }
      if (!res.ok) return null;
      const json = (await res.json()) as T & { error?: { code?: number } };
      if (json && typeof json === 'object' && 'error' in json && json.error?.code === 4) {
        await sleep(1000 * attempt);
        continue;
      }
      return json;
    } catch {
      await sleep(500 * attempt);
    }
  }
  return null;
}

function parseYear(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const m = dateStr.match(/^(\d{4})/);
  if (!m) return null;
  const y = Number(m[1]);
  return y >= 1985 && y <= 2030 ? y : null;
}

function sanitizeRank(rank: number | undefined, fallback = 25000): number {
  if (!rank || rank === 100000) return fallback;
  return rank;
}

interface DeezerTrack {
  id: number;
  title: string;
  duration?: number;
  rank?: number;
  preview?: string;
  link?: string;
  artist?: { name?: string };
  album?: { title?: string; cover_big?: string; cover_medium?: string };
}

interface DeezerAlbum {
  id: number;
  title: string;
  release_date?: string;
  cover_big?: string;
  cover_medium?: string;
}

async function main() {
  const dbPath = resolveDbPath();
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  // Ensure incremental pipeline columns exist
  const songCols = sqlite.prepare('PRAGMA table_info(songs)').all() as Array<{ name: string }>;
  if (!songCols.some((c) => c.name === 'ai_filtered')) {
    sqlite.exec('ALTER TABLE songs ADD COLUMN ai_filtered INTEGER NOT NULL DEFAULT 0');
  }
  if (!songCols.some((c) => c.name === 'ai_classified')) {
    sqlite.exec('ALTER TABLE songs ADD COLUMN ai_classified INTEGER NOT NULL DEFAULT 0');
  }

  // Load existing keys so we insert ONLY truly new songs (zero duplicates!)
  const existingExtIds = new Set<string>(
    (sqlite.prepare('SELECT external_id FROM songs').all() as Array<{ external_id: string }>).map(
      (r) => r.external_id
    )
  );
  const existingTitleArtist = new Set<string>(
    (
      sqlite
        .prepare('SELECT normalized_title, artist_display FROM songs')
        .all() as Array<{ normalized_title: string; artist_display: string }>
    ).map((r) => `${r.normalized_title}::${normalizeRomanian(r.artist_display).split(' ')[0] || ''}`)
  );

  const insertSong = sqlite.prepare(`
    INSERT OR IGNORE INTO songs (
      title, raw_title, normalized_title, aliases_json, artist_display, artists_json,
      album_name, release_year, era, popularity_rank,
      audio_provider, external_id, external_url, cover_url,
      is_ai_enriched, ai_filtered, ai_classified, is_active, created_at
    ) VALUES (
      @title, @rawTitle, @normalizedTitle, @aliasesJson, @artistDisplay, @artistsJson,
      @albumName, @releaseYear, @era, @popularityRank,
      'deezer', @externalId, @externalUrl, @coverUrl,
      0, 0, 0, 1, @createdAt
    )
  `);

  const nowIso = new Date().toISOString();
  let totalInserted = 0;

  const tryInsert = (
    tr: DeezerTrack,
    fallbackArtist: string,
    defaultEra: '90s' | '2000s' | '2010s' | '2020s',
    albumName: string | null,
    releaseYear: number | null,
    coverUrl: string | null
  ): boolean => {
    if (!tr.id || !tr.title || !tr.preview) return false;
    if (tr.duration && (tr.duration < 60 || tr.duration > 480)) return false;

    const extId = String(tr.id);
    if (existingExtIds.has(extId)) return false;

    const primaryArtist = tr.artist?.name?.trim() || fallbackArtist;
    const cleaned = cleanRawTrack(tr.title, primaryArtist);
    if (!cleaned || !cleaned.normalizedTitle || cleaned.normalizedTitle.length < 2) return false;

    const artistKey = normalizeRomanian(cleaned.artists[0] || primaryArtist).split(' ')[0] || '';
    const dedupKey = `${cleaned.normalizedTitle}::${artistKey}`;
    if (existingTitleArtist.has(dedupKey)) return false;

    const era = inferEraFromYear(releaseYear, defaultEra);
    const rank = sanitizeRank(tr.rank, 20000);

    const res = insertSong.run({
      title: cleaned.title,
      rawTitle: tr.title,
      normalizedTitle: cleaned.normalizedTitle,
      aliasesJson: JSON.stringify(cleaned.aliases),
      artistDisplay: cleaned.artistDisplay,
      artistsJson: JSON.stringify(cleaned.artists),
      albumName: albumName || tr.album?.title || null,
      releaseYear,
      era,
      popularityRank: rank,
      externalId: extId,
      externalUrl: tr.link || `https://www.deezer.com/track/${extId}`,
      coverUrl: coverUrl || tr.album?.cover_big || tr.album?.cover_medium || null,
      createdAt: nowIso,
    });

    if (res.changes > 0) {
      existingExtIds.add(extId);
      existingTitleArtist.add(dedupKey);
      totalInserted++;
      return true;
    }
    return false;
  };

  console.log(`🚀 Starting Deep-Ingest for ${VERIFIED_ARTISTS.length} verified Romanian artists...`);

  for (let idx = 0; idx < VERIFIED_ARTISTS.length; idx++) {
    const artist = VERIFIED_ARTISTS[idx];
    let addedForArtist = 0;

    // 1. Top 100 tracks
    const topRes = await fetchJson<{ data?: DeezerTrack[] }>(
      `https://api.deezer.com/artist/${artist.deezerId}/top?limit=100`
    );
    for (const tr of topRes?.data ?? []) {
      if (tryInsert(tr, artist.name, artist.defaultEra, tr.album?.title ?? null, null, null)) {
        addedForArtist++;
      }
    }

    // 2. Paginate albums & singles up to artist.maxAlbums
    const albums: DeezerAlbum[] = [];
    for (let offset = 0; offset < artist.maxAlbums; offset += 100) {
      const limit = Math.min(100, artist.maxAlbums - offset);
      const albRes = await fetchJson<{ data?: DeezerAlbum[] }>(
        `https://api.deezer.com/artist/${artist.deezerId}/albums?index=${offset}&limit=${limit}`
      );
      const batch = albRes?.data ?? [];
      albums.push(...batch);
      if (batch.length < limit) break;
      await sleep(120);
    }

    // 3. Fetch tracks of each album in polite concurrent waves of 5
    const WAVE = 5;
    for (let i = 0; i < albums.length; i += WAVE) {
      const slice = albums.slice(i, i + WAVE);
      const responses = await Promise.all(
        slice.map((alb) =>
          fetchJson<{ data?: DeezerTrack[] }>(
            `https://api.deezer.com/album/${alb.id}/tracks?limit=50`
          ).then((r) => ({ alb, tracks: r?.data ?? [] }))
        )
      );
      for (const { alb, tracks } of responses) {
        const year = parseYear(alb.release_date);
        const cover = alb.cover_big || alb.cover_medium || null;
        for (const tr of tracks) {
          if (tryInsert(tr, artist.name, artist.defaultEra, alb.title, year, cover)) {
            addedForArtist++;
          }
        }
      }
      await sleep(180);
    }

    console.log(
      `  [${idx + 1}/${VERIFIED_ARTISTS.length}] ${artist.name.padEnd(22)} | ${albums.length} albume scanate | +${addedForArtist} piese noi`
    );
  }

  // 4. Scan popular public Romanian manele playlists on Deezer to pick up extra hits & collabs
  console.log('\n📀 Scanning popular public Romanian manele playlists on Deezer...');
  const searchQueries = ['manele', 'manele vechi', 'manele 2024', 'manele 2025', 'manele nunta'];
  const seenPlaylistIds = new Set<string>();
  let playlistAdded = 0;

  for (const q of searchQueries) {
    const pRes = await fetchJson<{ data?: Array<{ id: number; title: string; nb_tracks: number }> }>(
      `https://api.deezer.com/search/playlist?q=${encodeURIComponent(q)}&limit=10`
    );
    for (const pl of pRes?.data ?? []) {
      const pid = String(pl.id);
      if (seenPlaylistIds.has(pid) || pl.nb_tracks < 20) continue;
      seenPlaylistIds.add(pid);
      if (seenPlaylistIds.size > 25) break;

      const tRes = await fetchJson<{ data?: DeezerTrack[] }>(
        `https://api.deezer.com/playlist/${pid}/tracks?limit=150`
      );
      for (const tr of tRes?.data ?? []) {
        if (tryInsert(tr, tr.artist?.name || 'Unknown', '2020s', tr.album?.title ?? null, null, null)) {
          playlistAdded++;
        }
      }
      await sleep(160);
    }
  }

  sqlite.pragma('wal_checkpoint(TRUNCATE)');
  const totalActive = (sqlite.prepare('SELECT COUNT(*) as c FROM songs WHERE is_active = 1').get() as { c: number }).c;
  const pendingAi = (sqlite.prepare('SELECT COUNT(*) as c FROM songs WHERE is_active = 1 AND is_ai_enriched = 0').get() as { c: number }).c;

  console.log(`\n✅ Deep-Ingest finalizat!`);
  console.log(`   Piese noi din artiști + playlist-uri: +${totalInserted} (din playlist-uri: +${playlistAdded})`);
  console.log(`   Total piese active în DB: ${totalActive} (noi de procesat de AI: ${pendingAi})`);
  sqlite.close();
}

main().catch((err) => {
  console.error('❌ Deep-ingest error:', err);
  process.exit(1);
});
