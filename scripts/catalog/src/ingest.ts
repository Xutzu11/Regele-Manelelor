import 'dotenv/config';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeRomanian } from '@regele/shared';
import {
  CORE_PLAYLISTS,
  DEEZER_MANELE_PLAYLIST_IDS,
  SEED_ARTISTS,
  type PlaylistDef,
} from './artists.js';
import { cleanRawTrack, inferEraFromYear, inferMoodPlaylists } from './cleaner.js';

const MAX_ALBUMS_PER_ARTIST = process.argv.includes('--deep') ? 40 : 12;
const ENABLE_ITUNES = !process.argv.includes('--skip-itunes');

function resolveDbPath(): string {
  const configured = process.env.DB_PATH || './data/regele.db';
  if (path.isAbsolute(configured)) return configured;
  return path.resolve(process.cwd(), '..', '..', configured);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchJson<T>(url: string, retries = 3): Promise<T | null> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.status === 429 || res.status >= 500) {
        await sleep(600 * attempt);
        continue;
      }
      if (!res.ok) return null;
      const json = (await res.json()) as T & { error?: { code?: number } };
      // Deezer quota limit error code 4
      if (json && typeof json === 'object' && 'error' in json && json.error?.code === 4) {
        await sleep(900 * attempt);
        continue;
      }
      return json;
    } catch {
      await sleep(500 * attempt);
    }
  }
  return null;
}

interface RawCollectedTrack {
  rawTitle: string;
  primaryArtist: string;
  albumName: string | null;
  releaseYear: number | null;
  fallbackEra: '90s' | '2000s' | '2010s' | '2020s';
  popularityRank: number;
  audioProvider: 'deezer' | 'itunes';
  externalId: string;
  externalUrl: string;
  itunesPreviewUrl: string | null;
  coverUrl: string | null;
  durationSec?: number;
  artistSlug?: string;
}

interface DeezerTrack {
  id: number;
  title: string;
  duration?: number;
  rank?: number;
  preview?: string;
  link?: string;
  artist?: { name: string };
  album?: { title?: string; cover_big?: string; cover_medium?: string };
}

function sanitizeDeezerRank(rank: number | undefined, fallback: number): number {
  if (!rank || rank === 100000) return fallback;
  return rank;
}

function parseYear(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const m = dateStr.match(/^(\d{4})/);
  if (!m) return null;
  const y = Number(m[1]);
  return y >= 1985 && y <= 2030 ? y : null;
}

function openOrInitDb(dbPath: string): Database.Database {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS songs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      raw_title TEXT NOT NULL,
      normalized_title TEXT NOT NULL,
      aliases_json TEXT NOT NULL DEFAULT '[]',
      artist_display TEXT NOT NULL,
      artists_json TEXT NOT NULL DEFAULT '[]',
      album_name TEXT,
      release_year INTEGER,
      era TEXT,
      popularity_rank INTEGER NOT NULL DEFAULT 0,
      audio_provider TEXT NOT NULL,
      external_id TEXT NOT NULL,
      external_url TEXT NOT NULL,
      fallback_provider TEXT,
      fallback_external_id TEXT,
      itunes_preview_url TEXT,
      cover_url TEXT,
      play_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      is_ai_enriched INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS songs_provider_ext_uidx ON songs(audio_provider, external_id);
    CREATE INDEX IF NOT EXISTS songs_popularity_idx ON songs(popularity_rank);
    CREATE INDEX IF NOT EXISTS songs_norm_title_idx ON songs(normalized_title);

    CREATE TABLE IF NOT EXISTS playlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      cover_emoji TEXT NOT NULL DEFAULT '👑',
      accent_color TEXT NOT NULL DEFAULT '#F5C542',
      sort_order INTEGER NOT NULL DEFAULT 100
    );

    CREATE TABLE IF NOT EXISTS playlist_songs (
      playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
      song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
      PRIMARY KEY (playlist_id, song_id)
    );

    CREATE TABLE IF NOT EXISTS match_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_code TEXT NOT NULL,
      playlist_name TEXT NOT NULL,
      winner_name TEXT NOT NULL,
      winner_score INTEGER NOT NULL,
      player_count INTEGER NOT NULL,
      rounds_count INTEGER NOT NULL,
      played_at TEXT NOT NULL
    );
  `);
  return sqlite;
}

async function collectFromDeezerArtists(): Promise<RawCollectedTrack[]> {
  const collected: RawCollectedTrack[] = [];
  console.log(`\n👑 Scanez ${SEED_ARTISTS.length} artiști pe Deezer (max ${MAX_ALBUMS_PER_ARTIST} albume/artist)...`);

  for (let idx = 0; idx < SEED_ARTISTS.length; idx++) {
    const seed = SEED_ARTISTS[idx];
    const search = await fetchJson<{ data?: Array<{ id: number; name: string; nb_fan?: number }> }>(
      `https://api.deezer.com/search/artist?limit=3&q=${encodeURIComponent(seed.name)}`
    );
    await sleep(110);

    const targetNorm = normalizeRomanian(seed.name);
    const matched = search?.data?.find((a) => {
      const n = normalizeRomanian(a.name);
      return n === targetNorm || n.includes(targetNorm) || targetNorm.includes(n);
    });

    if (!matched) {
      console.log(`  [${idx + 1}/${SEED_ARTISTS.length}] ${seed.name}: negăsit pe Deezer`);
      continue;
    }

    // 1. Top tracks (guaranteed high popularity!)
    const topResp = await fetchJson<{ data?: DeezerTrack[] }>(
      `https://api.deezer.com/artist/${matched.id}/top?limit=50`
    );
    await sleep(110);

    let artistCount = 0;
    for (const t of topResp?.data ?? []) {
      if (!t.preview) continue;
      collected.push({
        rawTitle: t.title,
        primaryArtist: t.artist?.name || matched.name,
        albumName: t.album?.title || null,
        releaseYear: null,
        fallbackEra: seed.defaultEra,
        popularityRank: sanitizeDeezerRank(t.rank, 20000),
        audioProvider: 'deezer',
        externalId: String(t.id),
        externalUrl: t.link || `https://www.deezer.com/track/${t.id}`,
        itunesPreviewUrl: null,
        coverUrl: t.album?.cover_big || t.album?.cover_medium || null,
        durationSec: t.duration,
        artistSlug: seed.createArtistPlaylist ? seed.slug : undefined,
      });
      artistCount++;
    }

    // 2. Artist albums -> full discography tracks!
    const albumsResp = await fetchJson<{
      data?: Array<{
        id: number;
        title: string;
        release_date?: string;
        cover_big?: string;
        cover_medium?: string;
      }>;
    }>(`https://api.deezer.com/artist/${matched.id}/albums?limit=${MAX_ALBUMS_PER_ARTIST}`);
    await sleep(110);

    const albums = albumsResp?.data ?? [];
    for (const alb of albums) {
      const albTracks = await fetchJson<{ data?: DeezerTrack[] }>(
        `https://api.deezer.com/album/${alb.id}/tracks?limit=50`
      );
      await sleep(95);

      const year = parseYear(alb.release_date);
      for (const t of albTracks?.data ?? []) {
        if (!t.preview) continue;
        collected.push({
          rawTitle: t.title,
          primaryArtist: t.artist?.name || matched.name,
          albumName: alb.title || null,
          releaseYear: year,
          fallbackEra: seed.defaultEra,
          popularityRank: sanitizeDeezerRank(t.rank, 15000),
          audioProvider: 'deezer',
          externalId: String(t.id),
          externalUrl: t.link || `https://www.deezer.com/track/${t.id}`,
          itunesPreviewUrl: null,
          coverUrl: alb.cover_big || alb.cover_medium || null,
          durationSec: t.duration,
          artistSlug: seed.createArtistPlaylist ? seed.slug : undefined,
        });
        artistCount++;
      }
    }

    console.log(`  [${idx + 1}/${SEED_ARTISTS.length}] ${matched.name}: ${artistCount} înregistrări brute (${albums.length} albume)`);
  }

  return collected;
}

async function collectFromDeezerPlaylists(): Promise<RawCollectedTrack[]> {
  const collected: RawCollectedTrack[] = [];
  console.log(`\n📻 Scanez playlist-uri publice de manele pe Deezer...`);

  for (const plId of DEEZER_MANELE_PLAYLIST_IDS) {
    let index = 0;
    let pulled = 0;
    while (index < 600) {
      const resp = await fetchJson<{ data?: DeezerTrack[]; next?: string }>(
        `https://api.deezer.com/playlist/${plId}/tracks?limit=100&index=${index}`
      );
      await sleep(120);
      const tracks = resp?.data ?? [];
      if (tracks.length === 0) break;

      for (const t of tracks) {
        if (!t.preview || !t.artist?.name) continue;
        collected.push({
          rawTitle: t.title,
          primaryArtist: t.artist.name,
          albumName: t.album?.title || null,
          releaseYear: null,
          fallbackEra: '2010s',
          popularityRank: sanitizeDeezerRank(t.rank, 25000),
          audioProvider: 'deezer',
          externalId: String(t.id),
          externalUrl: t.link || `https://www.deezer.com/track/${t.id}`,
          itunesPreviewUrl: null,
          coverUrl: t.album?.cover_big || t.album?.cover_medium || null,
          durationSec: t.duration,
        });
        pulled++;
      }

      if (!resp?.next) break;
      index += 100;
    }
    console.log(`  Playlist ${plId}: ${pulled} piese cu preview`);
  }

  return collected;
}

async function collectFromItunesGaps(): Promise<RawCollectedTrack[]> {
  const collected: RawCollectedTrack[] = [];
  const terms = [
    'Florin Salam',
    'Nicolae Guta',
    'Adrian Minune',
    'Tzanca Uraganu',
    'Vali Vijelie',
    'Bogdan DLP',
    'Dani Mocanu',
    'Luis Gabriel',
    'Costel Biju',
    'Liviu Guta',
    'Sorin Copilul de Aur',
    'manele vechi',
  ];

  console.log(`\n🍎 Verific iTunes RO pentru piese extra (gap-filler)...`);
  for (const term of terms) {
    const resp = await fetchJson<{
      results?: Array<{
        trackId: number;
        trackName: string;
        artistName: string;
        collectionName?: string;
        releaseDate?: string;
        previewUrl?: string;
        trackViewUrl?: string;
        artworkUrl100?: string;
        trackTimeMillis?: number;
      }>;
    }>(`https://itunes.apple.com/search?country=ro&entity=song&limit=50&term=${encodeURIComponent(term)}`);
    // Respect Apple's ~20 req/min rate limit cleanly
    await sleep(3200);

    for (const r of resp?.results ?? []) {
      if (!r.previewUrl || !r.trackName || !r.artistName) continue;
      collected.push({
        rawTitle: r.trackName,
        primaryArtist: r.artistName,
        albumName: r.collectionName || null,
        releaseYear: parseYear(r.releaseDate),
        fallbackEra: '2010s',
        popularityRank: 45000,
        audioProvider: 'itunes',
        externalId: String(r.trackId),
        externalUrl: r.trackViewUrl || `https://music.apple.com/ro`,
        itunesPreviewUrl: r.previewUrl,
        coverUrl: r.artworkUrl100 ? r.artworkUrl100.replace('100x100bb', '600x600bb') : null,
        durationSec: r.trackTimeMillis ? Math.round(r.trackTimeMillis / 1000) : undefined,
      });
    }
  }
  console.log(`  iTunes RO: ${collected.length} candidate`);
  return collected;
}

async function main() {
  const dbPath = resolveDbPath();
  const sqlite = openOrInitDb(dbPath);
  const startMs = Date.now();

  const rawDeezerArtists = await collectFromDeezerArtists();
  const rawDeezerPlaylists = await collectFromDeezerPlaylists();
  const rawItunes = ENABLE_ITUNES ? await collectFromItunesGaps() : [];

  const allRaw = [...rawDeezerArtists, ...rawDeezerPlaylists, ...rawItunes];
  console.log(`\n🧹 Curăț și deduplic ${allRaw.length} înregistrări brute...`);

  // Deduplicate by (normalizedTitle, primaryArtistNormalized), keeping highest rank + earliest year
  interface DedupEntry {
    raw: RawCollectedTrack;
    cleaned: ReturnType<typeof cleanRawTrack>;
    bestYear: number | null;
    artistSlugs: Set<string>;
    fallbackItunesId: string | null;
  }

  const dedup = new Map<string, DedupEntry>();
  const artistSlugLookup = new Map<string, string>();
  for (const s of SEED_ARTISTS) {
    if (s.createArtistPlaylist) {
      artistSlugLookup.set(normalizeRomanian(s.name), s.slug);
    }
  }

  let junkSkipped = 0;
  for (const item of allRaw) {
    const cleaned = cleanRawTrack(item.rawTitle, item.primaryArtist, item.durationSec);
    if (cleaned.isJunk) {
      junkSkipped++;
      continue;
    }

    const normArtist = normalizeRomanian(item.primaryArtist);
    const key = `${cleaned.normalizedTitle}::${normArtist}`;
    const existing = dedup.get(key);

    const matchedArtistSlugs = new Set<string>();
    if (item.artistSlug) matchedArtistSlugs.add(item.artistSlug);
    for (const a of cleaned.artists) {
      const na = normalizeRomanian(a);
      for (const [seedNorm, slug] of artistSlugLookup.entries()) {
        if (na === seedNorm || na.includes(seedNorm)) {
          matchedArtistSlugs.add(slug);
        }
      }
    }

    if (!existing) {
      dedup.set(key, {
        raw: item,
        cleaned,
        bestYear: item.releaseYear,
        artistSlugs: matchedArtistSlugs,
        fallbackItunesId: item.audioProvider === 'itunes' ? item.externalId : null,
      });
    } else {
      // Keep earliest real release year (avoids 2024 compilations overwriting 2004 classics!)
      if (item.releaseYear && (!existing.bestYear || item.releaseYear < existing.bestYear)) {
        existing.bestYear = item.releaseYear;
      }
      for (const slug of matchedArtistSlugs) existing.artistSlugs.add(slug);

      if (item.audioProvider === 'itunes' && !existing.fallbackItunesId) {
        existing.fallbackItunesId = item.externalId;
      }

      // Prefer Deezer over iTunes as primary (better rank telemetry) and higher popularityRank
      const shouldReplace =
        (existing.raw.audioProvider === 'itunes' && item.audioProvider === 'deezer') ||
        (item.audioProvider === existing.raw.audioProvider &&
          item.popularityRank > existing.raw.popularityRank);

      if (shouldReplace) {
        existing.raw = item;
        existing.cleaned = cleaned;
      }
    }
  }

  console.log(`  Piese unice păstrate: ${dedup.size} (filtrate ${junkSkipped} colaje/instrumentale/junk)`);

  // Build playlists table (Core playlists + Artist playlists)
  const allPlaylists: PlaylistDef[] = [
    ...CORE_PLAYLISTS,
    ...SEED_ARTISTS.filter((a) => a.createArtistPlaylist).map((a, idx) => ({
      slug: `artist-${a.slug}`,
      name: a.name,
      description: `Cele mai tari manele semnate ${a.name}`,
      category: 'artist' as const,
      coverEmoji: a.emoji || '🎤',
      accentColor: '#F5C542',
      sortOrder: 50 + idx,
    })),
  ];

  const upsertPlaylist = sqlite.prepare(`
    INSERT INTO playlists (slug, name, description, category, cover_emoji, accent_color, sort_order)
    VALUES (@slug, @name, @description, @category, @coverEmoji, @accentColor, @sortOrder)
    ON CONFLICT(slug) DO UPDATE SET
      name = excluded.name,
      description = excluded.description,
      category = excluded.category,
      cover_emoji = excluded.cover_emoji,
      accent_color = excluded.accent_color,
      sort_order = excluded.sort_order
  `);

  const upsertSong = sqlite.prepare(`
    INSERT INTO songs (
      title, raw_title, normalized_title, aliases_json, artist_display, artists_json,
      album_name, release_year, era, popularity_rank, audio_provider, external_id,
      external_url, fallback_provider, fallback_external_id, itunes_preview_url,
      cover_url, created_at
    ) VALUES (
      @title, @rawTitle, @normalizedTitle, @aliasesJson, @artistDisplay, @artistsJson,
      @albumName, @releaseYear, @era, @popularityRank, @audioProvider, @externalId,
      @externalUrl, @fallbackProvider, @fallbackExternalId, @itunesPreviewUrl,
      @coverUrl, @createdAt
    )
    ON CONFLICT(audio_provider, external_id) DO UPDATE SET
      popularity_rank = MAX(songs.popularity_rank, excluded.popularity_rank),
      release_year = COALESCE(songs.release_year, excluded.release_year),
      cover_url = COALESCE(songs.cover_url, excluded.cover_url),
      fallback_provider = COALESCE(songs.fallback_provider, excluded.fallback_provider),
      fallback_external_id = COALESCE(songs.fallback_external_id, excluded.fallback_external_id)
  `);

  const getSongId = sqlite.prepare(
    'SELECT id FROM songs WHERE audio_provider = ? AND external_id = ?'
  );
  const linkPlaylistSong = sqlite.prepare(
    'INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id) VALUES (?, ?)'
  );

  const now = new Date().toISOString();

  // Compute top-hits threshold (top 150 by rank)
  const rankedEntries = Array.from(dedup.values()).sort(
    (a, b) => b.raw.popularityRank - a.raw.popularityRank
  );
  const hitCutoff = rankedEntries[Math.min(180, rankedEntries.length - 1)]?.raw.popularityRank ?? 0;

  const tx = sqlite.transaction(() => {
    for (const pl of allPlaylists) {
      upsertPlaylist.run(pl);
    }

    const plIdBySlug = new Map<string, number>();
    const plRows = sqlite.prepare('SELECT id, slug FROM playlists').all() as Array<{
      id: number;
      slug: string;
    }>;
    for (const r of plRows) plIdBySlug.set(r.slug, r.id);

    for (const entry of rankedEntries) {
      const era = inferEraFromYear(entry.bestYear, entry.raw.fallbackEra);
      upsertSong.run({
        title: entry.cleaned.title,
        rawTitle: entry.raw.rawTitle,
        normalizedTitle: entry.cleaned.normalizedTitle,
        aliasesJson: JSON.stringify(entry.cleaned.aliases),
        artistDisplay: entry.cleaned.artistDisplay,
        artistsJson: JSON.stringify(entry.cleaned.artists),
        albumName: entry.raw.albumName,
        releaseYear: entry.bestYear,
        era,
        popularityRank: entry.raw.popularityRank,
        audioProvider: entry.raw.audioProvider,
        externalId: entry.raw.externalId,
        externalUrl: entry.raw.externalUrl,
        fallbackProvider:
          entry.raw.audioProvider === 'deezer' && entry.fallbackItunesId ? 'itunes' : null,
        fallbackExternalId:
          entry.raw.audioProvider === 'deezer' ? entry.fallbackItunesId : null,
        itunesPreviewUrl: entry.raw.itunesPreviewUrl,
        coverUrl: entry.raw.coverUrl,
        createdAt: now,
      });

      const songRow = getSongId.get(entry.raw.audioProvider, entry.raw.externalId) as
        | { id: number }
        | undefined;
      if (!songRow) continue;

      const assignPl = (slug: string) => {
        const pid = plIdBySlug.get(slug);
        if (pid) linkPlaylistSong.run(pid, songRow.id);
      };

      // Era playlist
      assignPl(`manele-${era}`);

      // Hituri All-Time
      if (entry.raw.popularityRank >= hitCutoff) {
        assignPl('hituri-all-time');
      }

      // Mood heuristics (can be refined further by Gemini Run #2!)
      for (const moodSlug of inferMoodPlaylists(entry.cleaned.normalizedTitle)) {
        assignPl(moodSlug);
      }

      // Artist playlists
      for (const artistSlug of entry.artistSlugs) {
        assignPl(`artist-${artistSlug}`);
      }
    }
  });

  tx();

  const totalRow = sqlite.prepare('SELECT COUNT(*) as cnt FROM songs WHERE is_active = 1').get() as {
    cnt: number;
  };
  const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(1);
  console.log(`\n✅ Catalog salvat în ${dbPath} în ${elapsedSec}s!`);
  console.log(`   Total piese active în baza de date: ${totalRow.cnt}\n`);
  sqlite.close();
}

main().catch((err) => {
  console.error('Eroare ingest catalog:', err);
  process.exit(1);
});
