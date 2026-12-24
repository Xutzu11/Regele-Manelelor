/**
 * Incremental Catalog Updater ("update_songs") for Regele Manelelor.
 *
 * Designed to be run periodically (or targeted to specific artists with --only=slug1,slug2):
 * 1. Scans Top 100 tracks + paginated albums/singles for every verified Romanian artist ID on Deezer.
 * 2. Runs targeted Deezer track searches + iTunes RO searches for featured collaborations & missing classics.
 * 3. Backfills missing co-artist credits (e.g., Deezer single albums / iTunes "A & B" credits like Gya & Babasha,
 *    or Play AJ -> Mr. Juve & Susanu) onto existing DB tracks without creating duplicates.
 * 4. Scans popular public Romanian manele playlists (2025/2026 hits, classics, wedding, trapanele).
 * 5. Refreshes popularity_rank = MAX(existing, fresh) on existing songs so new viral hits climb into Hituri & Daily.
 * 6. Inserts ONLY brand-new tracks with is_ai_enriched=0, ai_filtered=0, ai_classified=0
 *    so the Gemini pipeline (run1 -> run3 -> run2) processes STRICTLY the newly discovered songs!
 *
 * Usage:
 *   tsx src/update-songs.ts                             # Full incremental update (all artists + playlists)
 *   tsx src/update-songs.ts --only=mr-juve,susanu,play-aj,babasha,asu --no-playlists
 */
import dotenv from 'dotenv';
import Database from 'better-sqlite3';
import path from 'node:path';
import { normalizeRomanian } from '@regele/shared';
import { cleanRawTrack, inferEraFromYear } from './cleaner.js';

dotenv.config({ path: path.resolve(process.cwd(), '..', '..', '.env') });
dotenv.config();

interface VerifiedArtist {
  key: string;
  deezerId: number;
  name: string;
  defaultEra: '90s' | '2000s' | '2010s' | '2020s';
  maxAlbums: number;
  /** Optional Deezer track search queries to capture features & collabs listed under other artists */
  searchQueries?: string[];
  /** Optional iTunes RO search queries to capture classics & collabs missing from Deezer */
  itunesQueries?: string[];
  /** Normalized tokens that must appear (word-bounded) in artist or title for search results */
  matchTokens?: string[];
  /** Forced artists injected into artists_json (e.g. Play AJ -> Play AJ, Mr. Juve, Susanu) */
  forceArtists?: string[];
}

export const VERIFIED_ARTISTS: VerifiedArtist[] = [
  { key: 'florin-salam', deezerId: 95107, name: 'Florin Salam', defaultEra: '2010s', maxAlbums: 160 },
  { key: 'nicolae-guta', deezerId: 4101262, name: 'Nicolae Guță', defaultEra: '2000s', maxAlbums: 160 },
  { key: 'adrian-minune', deezerId: 94937, name: 'Adrian Minune', defaultEra: '2000s', maxAlbums: 140 },
  { key: 'tzanca-uraganu', deezerId: 8951156, name: 'Tzancă Uraganu', defaultEra: '2020s', maxAlbums: 250 },
  { key: 'vali-vijelie', deezerId: 446436, name: 'Vali Vijelie', defaultEra: '2000s', maxAlbums: 160 },
  { key: 'bogdan-dlp', deezerId: 120377622, name: 'Bogdan DLP', defaultEra: '2020s', maxAlbums: 160 },
  { key: 'dani-mocanu', deezerId: 7694944, name: 'Dani Mocanu', defaultEra: '2020s', maxAlbums: 180 },
  { key: 'luis-gabriel', deezerId: 5832447, name: 'Luis Gabriel', defaultEra: '2020s', maxAlbums: 200 },
  { key: 'costel-biju', deezerId: 4349137, name: 'Costel Biju', defaultEra: '2020s', maxAlbums: 200 },
  { key: 'jador', deezerId: 14838757, name: 'Jador', defaultEra: '2020s', maxAlbums: 160 },
  { key: 'georgiana-lobont', deezerId: 90390222, name: 'Georgiana Lobonț', defaultEra: '2020s', maxAlbums: 200 },
  { key: 'denisa', deezerId: 446448, name: 'Denisa', defaultEra: '2010s', maxAlbums: 140 },
  { key: 'leo-de-la-rosiori', deezerId: 78239582, name: 'Leo de la Roșiori', defaultEra: '2020s', maxAlbums: 170 },
  { key: 'adi-de-la-valcea', deezerId: 95102, name: 'Adi de la Vâlcea', defaultEra: '2000s', maxAlbums: 100 },
  { key: 'liviu-guta', deezerId: 446441, name: 'Liviu Guță', defaultEra: '2000s', maxAlbums: 100 },
  { key: 'sorin-copilul-de-aur', deezerId: 4101263, name: 'Sorin Copilul de Aur', defaultEra: '2000s', maxAlbums: 60 },
  { key: 'ionut-cercel', deezerId: 95104, name: 'Ionuț Cercel', defaultEra: '2000s', maxAlbums: 40 },
  { key: 'nicu-paleru', deezerId: 4107630, name: 'Nicu Paleru', defaultEra: '2000s', maxAlbums: 140 },
  { key: 'carmen-de-la-salciua', deezerId: 49248012, name: 'Carmen de la Sălciua', defaultEra: '2020s', maxAlbums: 150 },
  { key: 'nikolas-sax', deezerId: 91099102, name: 'Nikolas Sax', defaultEra: '2020s', maxAlbums: 180 },
  { key: 'iuly-neamtu', deezerId: 60969722, name: 'Iuly Neamțu', defaultEra: '2020s', maxAlbums: 175 },
  { key: 'culita-sterp', deezerId: 49298562, name: 'Culiță Sterp', defaultEra: '2020s', maxAlbums: 120 },
  { key: 'jean-de-la-craiova', deezerId: 110811, name: 'Jean de la Craiova', defaultEra: '2000s', maxAlbums: 140 },
  {
    key: 'babasha',
    deezerId: 173031627,
    name: 'Babasha',
    defaultEra: '2020s',
    maxAlbums: 120,
    searchQueries: ['Babasha'],
    itunesQueries: ['Babasha'],
    matchTokens: ['babasha'],
  },
  {
    key: 'mr-juve',
    deezerId: 4231795,
    name: 'Mr. Juve',
    defaultEra: '2010s',
    maxAlbums: 100,
    searchQueries: ['Mr. Juve', 'Mr Juve', 'Juvel'],
    itunesQueries: ['Mr Juve', 'Mr. Juve'],
    matchTokens: ['mr juve', 'mrjuve', 'juvel'],
  },
  {
    key: 'susanu',
    deezerId: 4321678,
    name: 'Susanu',
    defaultEra: '2010s',
    maxAlbums: 120,
    searchQueries: ['Susanu'],
    itunesQueries: ['Susanu'],
    matchTokens: ['susanu'],
  },
  {
    key: 'play-aj',
    deezerId: 4887969,
    name: 'Play AJ',
    defaultEra: '2010s',
    maxAlbums: 40,
    searchQueries: ['Play AJ'],
    itunesQueries: ['Play AJ'],
    matchTokens: ['play aj', 'play a j'],
    forceArtists: ['Play AJ', 'Mr. Juve', 'Susanu'],
  },
  {
    key: 'asu',
    deezerId: 1666391,
    name: 'Asu',
    defaultEra: '2010s',
    maxAlbums: 250,
    searchQueries: ['Asu manele', 'Asu Boby', 'Asu Ticy'],
    itunesQueries: ['Asu manele'],
    matchTokens: ['asu'],
  },
  {
    key: 'costi-ionita',
    deezerId: 112913,
    name: 'Costi Ioniță',
    defaultEra: '2000s',
    maxAlbums: 120,
    searchQueries: ['Costi Ionita', 'Costi Ionata', 'Costi manele'],
    itunesQueries: ['Costi Ionita'],
    matchTokens: ['costi'],
  },
];

const PUBLIC_PLAYLIST_QUERIES = [
  'manele',
  'manele noi',
  'manele 2025',
  'manele 2026',
  'manele vechi',
  'manele nunta',
  'trapanele',
  'hituri manele',
];

function resolveDbPath(): string {
  const configured = process.env.DB_PATH || './data/regele.db';
  if (path.isAbsolute(configured)) return configured;
  return path.resolve(process.cwd(), '..', '..', configured);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function hasWordToken(haystack: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`).test(haystack);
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

function isColindOrReligious(title?: string | null, album?: string | null): boolean {
  const norm = normalizeRomanian(`${title || ''} ${album || ''}`);
  return /\b(colind|colinde|colindam|craciun|lerui|domn\s+domn|mos\s+craciun|steaua\s+sus|florile\s+dalbe|betleem|vifleem|viflaim|iesle|iisus|isus|hristos|priceasna|pricesne|plugusor|sorcova)\b/i.test(
    norm
  );
}

function parseYear(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const m = dateStr.match(/^(\d{4})/);
  if (!m) return null;
  const y = Number(m[1]);
  return y >= 1985 && y <= 2030 ? y : null;
}

function sanitizeRank(rank: number | undefined, fallback = 20000): number {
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

interface ItunesTrack {
  trackId: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  artworkUrl100?: string;
  releaseDate?: string;
  trackTimeMillis?: number;
}

interface ExistingSongMeta {
  id: number;
  normalizedTitle: string;
  artistDisplay: string;
  artists: string[];
  popularityRank: number;
}

async function main() {
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const onlyKeys = onlyArg
    ? new Set(
        onlyArg
          .slice('--only='.length)
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      )
    : null;
  const skipPlaylists = process.argv.includes('--no-playlists');

  const targetArtists = onlyKeys
    ? VERIFIED_ARTISTS.filter((a) => onlyKeys.has(a.key))
    : VERIFIED_ARTISTS;

  if (targetArtists.length === 0) {
    console.error('❌ Niciun artist nu corespunde filtrului --only=');
    process.exit(1);
  }

  const dbPath = resolveDbPath();
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  const songCols = sqlite.prepare('PRAGMA table_info(songs)').all() as Array<{ name: string }>;
  if (!songCols.some((c) => c.name === 'ai_filtered')) {
    sqlite.exec('ALTER TABLE songs ADD COLUMN ai_filtered INTEGER NOT NULL DEFAULT 0');
  }
  if (!songCols.some((c) => c.name === 'ai_classified')) {
    sqlite.exec('ALTER TABLE songs ADD COLUMN ai_classified INTEGER NOT NULL DEFAULT 0');
  }

  // Load existing songs maps for zero-duplicate insert, rank refresh, and co-artist backfill
  const existingByProviderExt = new Map<string, ExistingSongMeta>();
  const existingByNormTitle = new Map<string, ExistingSongMeta[]>();
  const existingTitleArtist = new Set<string>();

  for (const row of sqlite
    .prepare(
      'SELECT id, audio_provider, external_id, normalized_title, artist_display, artists_json, popularity_rank FROM songs'
    )
    .all() as Array<{
    id: number;
    audio_provider: string;
    external_id: string;
    normalized_title: string;
    artist_display: string;
    artists_json: string;
    popularity_rank: number;
  }>) {
    let artists: string[] = [];
    try {
      artists = JSON.parse(row.artists_json) as string[];
    } catch {
      artists = [row.artist_display];
    }
    const meta: ExistingSongMeta = {
      id: row.id,
      normalizedTitle: row.normalized_title,
      artistDisplay: row.artist_display,
      artists,
      popularityRank: row.popularity_rank,
    };
    existingByProviderExt.set(`${row.audio_provider}:${row.external_id}`, meta);
    const list = existingByNormTitle.get(row.normalized_title) ?? [];
    list.push(meta);
    existingByNormTitle.set(row.normalized_title, list);

    const firstWord = normalizeRomanian(row.artist_display).split(' ')[0] || '';
    existingTitleArtist.add(`${row.normalized_title}::${firstWord}`);
  }

  const insertSong = sqlite.prepare(`
    INSERT OR IGNORE INTO songs (
      title, raw_title, normalized_title, aliases_json, artist_display, artists_json,
      album_name, release_year, era, popularity_rank,
      audio_provider, external_id, external_url, itunes_preview_url, cover_url,
      is_ai_enriched, ai_filtered, ai_classified, is_active, created_at
    ) VALUES (
      @title, @rawTitle, @normalizedTitle, @aliasesJson, @artistDisplay, @artistsJson,
      @albumName, @releaseYear, @era, @popularityRank,
      @audioProvider, @externalId, @externalUrl, @itunesPreviewUrl, @coverUrl,
      0, 0, 0, 1, @createdAt
    )
  `);

  const updateRank = sqlite.prepare(
    'UPDATE songs SET popularity_rank = ? WHERE id = ? AND popularity_rank < ?'
  );

  const updateArtists = sqlite.prepare(
    'UPDATE songs SET artist_display = ?, artists_json = ? WHERE id = ?'
  );

  const nowIso = new Date().toISOString();
  let totalInserted = 0;
  let ranksRefreshed = 0;
  let creditsBackfilled = 0;

  const backfillArtistsOnSong = (meta: ExistingSongMeta, extraArtists: string[]): boolean => {
    const existingNorms = new Set(meta.artists.map((a) => normalizeRomanian(a)));
    const added: string[] = [];
    for (const candidate of extraArtists) {
      const nc = normalizeRomanian(candidate);
      if (!nc || existingNorms.has(nc)) continue;
      existingNorms.add(nc);
      added.push(candidate);
    }
    if (added.length === 0) return false;
    meta.artists = [...meta.artists, ...added];
    const displayNorm = normalizeRomanian(meta.artistDisplay);
    const missingForDisplay = added.filter((a) => !hasWordToken(displayNorm, normalizeRomanian(a)));
    if (missingForDisplay.length > 0) {
      meta.artistDisplay = `${meta.artistDisplay} & ${missingForDisplay.join(' & ')}`;
    }
    updateArtists.run(meta.artistDisplay, JSON.stringify(meta.artists), meta.id);
    creditsBackfilled++;
    return true;
  };

  const registerNewMeta = (
    id: number,
    provider: string,
    extId: string,
    normalizedTitle: string,
    artistDisplay: string,
    artists: string[],
    popularityRank: number
  ) => {
    const meta: ExistingSongMeta = {
      id,
      normalizedTitle,
      artistDisplay,
      artists,
      popularityRank,
    };
    existingByProviderExt.set(`${provider}:${extId}`, meta);
    const list = existingByNormTitle.get(normalizedTitle) ?? [];
    list.push(meta);
    existingByNormTitle.set(normalizedTitle, list);
    const firstWord = normalizeRomanian(artists[0] || artistDisplay).split(' ')[0] || '';
    existingTitleArtist.add(`${normalizedTitle}::${firstWord}`);
  };

  const tryInsertDeezer = (
    tr: DeezerTrack,
    fallbackArtist: string,
    defaultEra: '90s' | '2000s' | '2010s' | '2020s',
    albumName: string | null,
    releaseYear: number | null,
    coverUrl: string | null,
    forceArtists?: string[],
    allowCoArtistBackfill = false
  ): boolean => {
    if (!tr.id || !tr.title || !tr.preview) return false;
    if (tr.duration && (tr.duration < 60 || tr.duration > 480)) return false;
    if (isColindOrReligious(tr.title, albumName || tr.album?.title)) return false;

    const extId = String(tr.id);
    const freshRank = sanitizeRank(tr.rank, 20000);
    const existing = existingByProviderExt.get(`deezer:${extId}`);

    if (existing) {
      if (freshRank > existing.popularityRank && freshRank !== 20000) {
        const u = updateRank.run(freshRank, existing.id, freshRank);
        if (u.changes > 0) {
          existing.popularityRank = freshRank;
          ranksRefreshed++;
        }
      }
      if (allowCoArtistBackfill) {
        backfillArtistsOnSong(existing, forceArtists ?? [fallbackArtist]);
      }
      return false;
    }

    const primaryArtist = tr.artist?.name?.trim() || fallbackArtist;
    const cleaned = cleanRawTrack(tr.title, primaryArtist);
    if (!cleaned || !cleaned.normalizedTitle || cleaned.normalizedTitle.length < 2) return false;

    const mergedArtists = [...cleaned.artists];
    const injectList = forceArtists ?? (allowCoArtistBackfill ? [fallbackArtist] : []);
    if (injectList.length > 0) {
      const seenNorm = new Set(mergedArtists.map((a) => normalizeRomanian(a)));
      for (const fa of injectList) {
        if (!seenNorm.has(normalizeRomanian(fa))) {
          mergedArtists.push(fa);
          seenNorm.add(normalizeRomanian(fa));
        }
      }
    }

    const artistKey = normalizeRomanian(mergedArtists[0] || primaryArtist).split(' ')[0] || '';
    const dedupKey = `${cleaned.normalizedTitle}::${artistKey}`;
    if (existingTitleArtist.has(dedupKey)) {
      if (allowCoArtistBackfill || (forceArtists && forceArtists.length > 0)) {
        const matches = existingByNormTitle.get(cleaned.normalizedTitle) ?? [];
        for (const m of matches) {
          const mFirst = normalizeRomanian(m.artistDisplay).split(' ')[0] || '';
          if (mFirst === artistKey) {
            backfillArtistsOnSong(m, injectList.length > 0 ? injectList : [fallbackArtist]);
          }
        }
      }
      return false;
    }

    const era = inferEraFromYear(releaseYear, defaultEra);
    const res = insertSong.run({
      title: cleaned.title,
      rawTitle: tr.title,
      normalizedTitle: cleaned.normalizedTitle,
      aliasesJson: JSON.stringify(cleaned.aliases),
      artistDisplay: cleaned.artistDisplay,
      artistsJson: JSON.stringify(mergedArtists),
      albumName: albumName || tr.album?.title || null,
      releaseYear,
      era,
      popularityRank: freshRank,
      audioProvider: 'deezer',
      externalId: extId,
      externalUrl: tr.link || `https://www.deezer.com/track/${extId}`,
      itunesPreviewUrl: null,
      coverUrl: coverUrl || tr.album?.cover_big || tr.album?.cover_medium || null,
      createdAt: nowIso,
    });

    if (res.changes > 0) {
      registerNewMeta(
        Number(res.lastInsertRowid),
        'deezer',
        extId,
        cleaned.normalizedTitle,
        cleaned.artistDisplay,
        mergedArtists,
        freshRank
      );
      totalInserted++;
      return true;
    }
    return false;
  };

  const tryInsertItunes = (
    tr: ItunesTrack,
    artist: VerifiedArtist,
    positionRank: number
  ): boolean => {
    if (!tr.trackId || !tr.trackName || !tr.artistName || !tr.previewUrl) return false;
    if (tr.trackTimeMillis && (tr.trackTimeMillis < 60_000 || tr.trackTimeMillis > 480_000)) {
      return false;
    }
    if (isColindOrReligious(tr.trackName, tr.collectionName)) return false;

    // Skip obvious unofficial remix DJ noise when searching
    if (/\b(afro\s*house|techno|hardstyle|sped\s*up|slowed|reverb|karaoke|instrumental)\b/i.test(tr.trackName)) {
      return false;
    }

    const extId = String(tr.trackId);
    if (existingByProviderExt.has(`itunes:${extId}`)) return false;

    const cleaned = cleanRawTrack(tr.trackName, tr.artistName);
    if (!cleaned || !cleaned.normalizedTitle || cleaned.normalizedTitle.length < 2) return false;

    const mergedArtists = [...cleaned.artists];
    const injectList = artist.forceArtists ?? [artist.name];
    const seenNorm = new Set(mergedArtists.map((a) => normalizeRomanian(a)));
    for (const fa of injectList) {
      if (!seenNorm.has(normalizeRomanian(fa))) {
        mergedArtists.push(fa);
        seenNorm.add(normalizeRomanian(fa));
      }
    }

    // Check if this exact title already exists in DB (on Deezer or iTunes)
    const sameTitleRows = existingByNormTitle.get(cleaned.normalizedTitle) ?? [];
    if (sameTitleRows.length > 0) {
      const itunesArtistNorms = new Set(mergedArtists.map((a) => normalizeRomanian(a)));
      const itunesFullNorm = normalizeRomanian(`${tr.artistName} ${tr.trackName}`);

      // Look for an existing track sharing ANY co-artist -> backfill missing artist credit instead of duplicating!
      let matchedExisting = false;
      for (const existing of sameTitleRows) {
        const sharesCoArtist = existing.artists.some((a) => {
          const na = normalizeRomanian(a);
          return na.length >= 3 && (itunesArtistNorms.has(na) || hasWordToken(itunesFullNorm, na));
        });
        if (sharesCoArtist) {
          backfillArtistsOnSong(existing, injectList);
          matchedExisting = true;
        }
      }
      if (matchedExisting) return false;
    }

    const artistKey = normalizeRomanian(mergedArtists[0] || tr.artistName).split(' ')[0] || '';
    const dedupKey = `${cleaned.normalizedTitle}::${artistKey}`;
    if (existingTitleArtist.has(dedupKey)) return false;

    const year = parseYear(tr.releaseDate);
    const era = inferEraFromYear(year, artist.defaultEra);
    const cover = tr.artworkUrl100 ? tr.artworkUrl100.replace('100x100bb', '600x600bb') : null;

    const res = insertSong.run({
      title: cleaned.title,
      rawTitle: tr.trackName,
      normalizedTitle: cleaned.normalizedTitle,
      aliasesJson: JSON.stringify(cleaned.aliases),
      artistDisplay: cleaned.artistDisplay,
      artistsJson: JSON.stringify(mergedArtists),
      albumName: tr.collectionName || null,
      releaseYear: year,
      era,
      popularityRank: positionRank,
      audioProvider: 'itunes',
      externalId: extId,
      externalUrl: tr.trackViewUrl || `https://music.apple.com/ro/song/${extId}`,
      itunesPreviewUrl: tr.previewUrl,
      coverUrl: cover,
      createdAt: nowIso,
    });

    if (res.changes > 0) {
      registerNewMeta(
        Number(res.lastInsertRowid),
        'itunes',
        extId,
        cleaned.normalizedTitle,
        cleaned.artistDisplay,
        mergedArtists,
        positionRank
      );
      totalInserted++;
      return true;
    }
    return false;
  };

  console.log(
    `\n🚀 update_songs: scanez ${targetArtists.length} artiști verificați${skipPlaylists ? ' (fără playlist-uri publice)' : ' + playlist-uri publice Deezer'}...\n`
  );

  for (let idx = 0; idx < targetArtists.length; idx++) {
    const artist = targetArtists[idx];
    let addedDeezer = 0;
    let addedItunes = 0;

    // 1. Artist Top 100 tracks on Deezer
    const topRes = await fetchJson<{ data?: DeezerTrack[] }>(
      `https://api.deezer.com/artist/${artist.deezerId}/top?limit=100`
    );
    for (const tr of topRes?.data ?? []) {
      if (
        tryInsertDeezer(
          tr,
          artist.name,
          artist.defaultEra,
          tr.album?.title ?? null,
          null,
          null,
          artist.forceArtists,
          true
        )
      ) {
        addedDeezer++;
      }
    }

    // 2. Paginate artist albums & singles on Deezer
    const albums: DeezerAlbum[] = [];
    for (let offset = 0; offset < artist.maxAlbums; offset += 100) {
      const limit = Math.min(100, artist.maxAlbums - offset);
      const albRes = await fetchJson<{ data?: DeezerAlbum[] }>(
        `https://api.deezer.com/artist/${artist.deezerId}/albums?index=${offset}&limit=${limit}`
      );
      const batch = albRes?.data ?? [];
      albums.push(...batch);
      if (batch.length < limit) break;
      await sleep(110);
    }

    // 3. Fetch tracks from albums in polite concurrent waves of 5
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
        // On single/duo releases (<= 2 tracks), Deezer album owner is guaranteed to be a co-artist!
        const isSingleRelease = tracks.length > 0 && tracks.length <= 2;
        for (const tr of tracks) {
          if (
            tryInsertDeezer(
              tr,
              artist.name,
              artist.defaultEra,
              alb.title,
              year,
              cover,
              artist.forceArtists,
              isSingleRelease
            )
          ) {
            addedDeezer++;
          }
        }
      }
      await sleep(150);
    }

    // 4. Optional targeted Deezer track search (captures collabs on other artists' albums)
    if (artist.searchQueries && artist.matchTokens) {
      for (const q of artist.searchQueries) {
        for (let offset = 0; offset < 150; offset += 50) {
          const sRes = await fetchJson<{ data?: DeezerTrack[] }>(
            `https://api.deezer.com/search/track?q=${encodeURIComponent(q)}&index=${offset}&limit=50`
          );
          const batch = sRes?.data ?? [];
          for (const tr of batch) {
            const hay = normalizeRomanian(`${tr.artist?.name || ''} ${tr.title || ''}`);
            if (!artist.matchTokens.some((tok) => hasWordToken(hay, tok))) continue;
            if (
              tryInsertDeezer(
                tr,
                tr.artist?.name || artist.name,
                artist.defaultEra,
                tr.album?.title ?? null,
                null,
                null,
                artist.forceArtists,
                true
              )
            ) {
              addedDeezer++;
            }
          }
          if (batch.length < 50) break;
          await sleep(130);
        }
      }
    }

    // 5. Optional iTunes RO search (captures classics & collabs missing from Deezer + backfills co-artists!)
    if (artist.itunesQueries && artist.matchTokens) {
      for (const q of artist.itunesQueries) {
        const itRes = await fetchJson<{ results?: ItunesTrack[] }>(
          `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=ro&media=music&entity=song&limit=200`
        );
        const results = itRes?.results ?? [];
        for (let rIdx = 0; rIdx < results.length; rIdx++) {
          const tr = results[rIdx];
          const hay = normalizeRomanian(`${tr.artistName || ''} ${tr.trackName || ''}`);
          if (!artist.matchTokens.some((tok) => hasWordToken(hay, tok))) continue;
          // Higher estimated rank for top iTunes results (75k -> 20k)
          const estRank = Math.max(20000, Math.round(75000 - rIdx * 350));
          if (tryInsertItunes(tr, artist, estRank)) {
            addedItunes++;
          }
        }
        await sleep(250);
      }
    }

    console.log(
      `  [${idx + 1}/${targetArtists.length}] ${artist.name.padEnd(22)} | ${String(albums.length).padStart(3)} albume | +${addedDeezer} Deezer, +${addedItunes} iTunes`
    );
  }

  // 6. Public Romanian manele playlists on Deezer
  let playlistAdded = 0;
  if (!skipPlaylists) {
    console.log('\n📀 Scanez playlist-uri publice de manele pe Deezer...');
    const seenPlaylistIds = new Set<string>();
    for (const q of PUBLIC_PLAYLIST_QUERIES) {
      const pRes = await fetchJson<{
        data?: Array<{ id: number; title: string; nb_tracks: number }>;
      }>(`https://api.deezer.com/search/playlist?q=${encodeURIComponent(q)}&limit=10`);

      for (const pl of pRes?.data ?? []) {
        const pid = String(pl.id);
        if (seenPlaylistIds.has(pid) || pl.nb_tracks < 20) continue;
        seenPlaylistIds.add(pid);
        if (seenPlaylistIds.size > 35) break;

        const tRes = await fetchJson<{ data?: DeezerTrack[] }>(
          `https://api.deezer.com/playlist/${pid}/tracks?limit=150`
        );
        for (const tr of tRes?.data ?? []) {
          if (
            tryInsertDeezer(
              tr,
              tr.artist?.name || 'Unknown',
              '2020s',
              tr.album?.title ?? null,
              null,
              null
            )
          ) {
            playlistAdded++;
          }
        }
        await sleep(150);
      }
    }
  }

  sqlite.pragma('wal_checkpoint(TRUNCATE)');
  const totalActive = (
    sqlite.prepare('SELECT COUNT(*) as c FROM songs WHERE is_active = 1').get() as { c: number }
  ).c;
  const pendingAi = (
    sqlite
      .prepare('SELECT COUNT(*) as c FROM songs WHERE is_active = 1 AND is_ai_enriched = 0')
      .get() as { c: number }
  ).c;

  console.log(`\n✅ update_songs (ingest) finalizat!`);
  console.log(
    `   +Piese noi: ${totalInserted} (playlist-uri: +${playlistAdded}) | Rank-uri: ${ranksRefreshed} | Credite colaborări completate: ${creditsBackfilled}`
  );
  console.log(`   Total piese active în DB: ${totalActive} (noi de procesat de AI: ${pendingAi})\n`);
  sqlite.close();
}

main().catch((err) => {
  console.error('❌ update-songs error:', err);
  process.exit(1);
});
