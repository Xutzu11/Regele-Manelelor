import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeRomanian,
  type AdminCatalogAlbumStat,
  type Difficulty,
  type PlaylistSummary,
} from '@regele/shared';
import { getArtistWeight } from './artistWeights.js';

export function computeDifficultyPoolSize(totalCount: number, difficulty: Difficulty): number {
  if (difficulty === 'hits' && totalCount > 30) {
    return Math.min(1000, Math.max(30, Math.ceil(totalCount * 0.2)));
  }
  if (difficulty === 'medium' && totalCount > 45) {
    return Math.min(2500, Math.max(45, Math.ceil(totalCount * 0.4)));
  }
  return totalCount;
}
import type { CatalogSong, ICatalogRepository, MatchHistoryInput } from './repository.js';

export type { CatalogSong, ICatalogRepository, MatchHistoryInput };

export interface SongDbRow {
  id: number;
  title: string;
  raw_title: string;
  normalized_title: string;
  aliases_json: string;
  artist_display: string;
  artists_json: string;
  album_name: string | null;
  release_year: number | null;
  era: string | null;
  popularity_rank: number;
  audio_provider: string;
  external_id: string;
  external_url: string;
  fallback_provider: string | null;
  fallback_external_id: string | null;
  itunes_preview_url: string | null;
  cover_url: string | null;
  play_count: number;
  correct_count: number;
  is_ai_enriched: number;
  is_active: number;
  created_at: string;
}

export function resolveDbPath(): string {
  const configured = process.env.DB_PATH || './data/regele.db';
  if (path.isAbsolute(configured)) return configured;
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('apps', 'server')) || cwd.endsWith(path.join('scripts', 'catalog'))) {
    return path.resolve(cwd, '..', '..', configured);
  }
  return path.resolve(cwd, configured);
}

export interface AppDatabase {
  sqlite: Database.Database;
  dbPath: string;
}

export function initDatabase(customPath?: string): AppDatabase {
  const dbPath = customPath || resolveDbPath();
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
      cover_image_url TEXT,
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

  // Safe schema migration for existing DBs missing cover_image_url
  const plCols = sqlite.prepare('PRAGMA table_info(playlists)').all() as Array<{ name: string }>;
  if (!plCols.some((c) => c.name === 'cover_image_url')) {
    sqlite.exec('ALTER TABLE playlists ADD COLUMN cover_image_url TEXT');
  }

  return { sqlite, dbPath };
}

function parseStringArray(json: string): string[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function mapSongRow(row: SongDbRow): CatalogSong {
  return {
    id: row.id,
    title: row.title,
    normalizedTitle: row.normalized_title,
    aliases: parseStringArray(row.aliases_json),
    artistDisplay: row.artist_display,
    artists: parseStringArray(row.artists_json),
    releaseYear: row.release_year,
    era: row.era,
    popularityRank: row.popularity_rank,
    audioProvider: row.audio_provider === 'itunes' ? 'itunes' : 'deezer',
    externalId: row.external_id,
    externalUrl: row.external_url,
    fallbackProvider:
      row.fallback_provider === 'deezer' || row.fallback_provider === 'itunes'
        ? row.fallback_provider
        : null,
    fallbackExternalId: row.fallback_external_id,
    itunesPreviewUrl: row.itunes_preview_url,
    coverUrl: row.cover_url,
  };
}

export class CatalogRepository implements ICatalogRepository {
  constructor(private readonly appDb: AppDatabase) {}

  getTotalActiveSongs(): number {
    const row = this.appDb.sqlite
      .prepare('SELECT COUNT(*) as cnt FROM songs WHERE is_active = 1')
      .get() as { cnt: number };
    return row.cnt;
  }

  getPlaylists(): PlaylistSummary[] {
    const totalActive = this.getTotalActiveSongs();
    const rows = this.appDb.sqlite
      .prepare(
        `
        SELECT
          p.id, p.slug, p.name, p.description, p.category,
          p.cover_emoji as coverEmoji, p.cover_image_url as coverImageUrl,
          p.accent_color as accentColor,
          p.sort_order as sortOrder,
          COUNT(CASE WHEN s.is_active = 1 THEN 1 END) as songCount
        FROM playlists p
        LEFT JOIN playlist_songs ps ON ps.playlist_id = p.id
        LEFT JOIN songs s ON s.id = ps.song_id
        GROUP BY p.id
        ORDER BY p.sort_order ASC, songCount DESC, p.name ASC
      `
      )
      .all() as Array<PlaylistSummary & { sortOrder: number }>;

    const result: PlaylistSummary[] = [
      {
        id: 0,
        slug: 'toate-piesele',
        name: 'Toate Piesele',
        description: 'Întreaga colecție de manele — de la clasicele din ’90 până la hiturile noi',
        category: 'all',
        coverEmoji: '👑',
        accentColor: '#F5C542',
        songCount: totalActive,
      },
    ];

    for (const row of rows) {
      if (row.slug === 'toate-piesele') continue;
      const minRequired = row.category === 'artist' ? 55 : 5;
      if (row.songCount < minRequired) continue;
      result.push({
        id: row.id,
        slug: row.slug,
        name: row.name,
        description: row.description,
        category: row.category,
        coverEmoji: row.coverEmoji,
        coverImageUrl: row.coverImageUrl ?? null,
        accentColor: row.accentColor,
        songCount: row.songCount,
      });
    }

    return result;
  }

  getSongsForSelection(playlistSlugs: string[], difficulty: Difficulty): CatalogSong[] {
    if (playlistSlugs.length === 0) return [];
    const useAll = playlistSlugs.includes('toate-piesele');
    let rows: SongDbRow[];

    if (useAll) {
      rows = this.appDb.sqlite
        .prepare('SELECT * FROM songs WHERE is_active = 1 ORDER BY popularity_rank DESC')
        .all() as SongDbRow[];
    } else {
      const placeholders = playlistSlugs.map(() => '?').join(',');
      rows = this.appDb.sqlite
        .prepare(
          `
          SELECT DISTINCT s.*
          FROM songs s
          INNER JOIN playlist_songs ps ON ps.song_id = s.id
          INNER JOIN playlists p ON p.id = ps.playlist_id
          WHERE s.is_active = 1 AND p.slug IN (${placeholders})
          ORDER BY s.popularity_rank DESC
        `
        )
        .all(...playlistSlugs) as SongDbRow[];

      if (rows.length === 0) {
        return this.getSongsForSelection(['toate-piesele'], difficulty);
      }
    }

    const isSingleArtistSelection =
      playlistSlugs.length === 1 && playlistSlugs[0].startsWith('artist-');

    let mapped = rows.map(mapSongRow);

    // Apply 4-tier artist weighting on multi-artist / thematic / era / "Toate Piesele" pools
    // so household legends & top stars rank ahead of niche artists while single-artist pools stay pure.
    if (!isSingleArtistSelection && mapped.length > 1) {
      const scored = mapped.map((song) => ({
        song,
        effectiveScore:
          song.popularityRank * getArtistWeight(song.artists, song.artistDisplay, song.title),
      }));
      scored.sort((a, b) => b.effectiveScore - a.effectiveScore || b.song.popularityRank - a.song.popularityRank);
      mapped = scored.map((entry) => entry.song);
    }

    let sliced = mapped;
    const keepCount = computeDifficultyPoolSize(mapped.length, difficulty);
    if (keepCount < mapped.length) {
      sliced = mapped.slice(0, keepCount);
    }

    return sliced;
  }

  getCatalogBreakdown(): AdminCatalogAlbumStat[] {
    return this.getPlaylists().map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      hitsCount: computeDifficultyPoolSize(p.songCount, 'hits'),
      mediumCount: computeDifficultyPoolSize(p.songCount, 'medium'),
      totalCount: p.songCount,
    }));
  }

  getTopSongs(limit: number): CatalogSong[] {
    const rows = this.appDb.sqlite
      .prepare('SELECT * FROM songs WHERE is_active = 1 ORDER BY popularity_rank DESC, id ASC')
      .all() as SongDbRow[];
    const mapped = rows.map(mapSongRow);
    const scored = mapped.map((song) => ({
      song,
      effectiveScore:
        song.popularityRank * getArtistWeight(song.artists, song.artistDisplay, song.title),
    }));
    scored.sort(
      (a, b) =>
        b.effectiveScore - a.effectiveScore ||
        b.song.popularityRank - a.song.popularityRank ||
        a.song.id - b.song.id
    );
    return scored.slice(0, limit).map((e) => e.song);
  }

  getDistractorTitles(excludeSong: CatalogSong, pool: CatalogSong[], count = 3): string[] {
    const excludeNorm = excludeSong.normalizedTitle;
    const seen = new Set<string>([excludeNorm]);
    const candidates: string[] = [];

    const prioritized = [...pool].sort((a, b) => {
      const aMatch =
        (a.era && a.era === excludeSong.era ? 2 : 0) +
        (a.artistDisplay === excludeSong.artistDisplay ? 2 : 0);
      const bMatch =
        (b.era && b.era === excludeSong.era ? 2 : 0) +
        (b.artistDisplay === excludeSong.artistDisplay ? 2 : 0);
      if (aMatch !== bMatch) return bMatch - aMatch;
      return Math.random() - 0.5;
    });

    const topBand = prioritized.slice(0, Math.min(40, prioritized.length));
    for (let i = topBand.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [topBand[i], topBand[j]] = [topBand[j], topBand[i]];
    }

    for (const s of [...topBand, ...prioritized]) {
      if (candidates.length >= count) break;
      if (seen.has(s.normalizedTitle)) continue;
      seen.add(s.normalizedTitle);
      candidates.push(s.title);
    }

    // Fallback: if a tiny custom pool had fewer than `count` distinct distractors, top up from active DB hits
    if (candidates.length < count) {
      const extraRows = this.appDb.sqlite
        .prepare(
          'SELECT title, normalized_title FROM songs WHERE is_active = 1 ORDER BY popularity_rank DESC LIMIT 80'
        )
        .all() as Array<{ title: string; normalized_title: string }>;
      for (let i = extraRows.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [extraRows[i], extraRows[j]] = [extraRows[j], extraRows[i]];
      }
      for (const r of extraRows) {
        if (candidates.length >= count) break;
        if (seen.has(r.normalized_title)) continue;
        seen.add(r.normalized_title);
        candidates.push(r.title);
      }
    }

    return candidates;
  }

  getDistractorArtists(excludeSong: CatalogSong, pool: CatalogSong[], count = 3): string[] {
    const excluded = new Set<string>();
    const addExcluded = (raw: string) => {
      const n = normalizeRomanian(raw, false);
      if (n) excluded.add(n);
    };
    addExcluded(excludeSong.artistDisplay);
    for (const a of excludeSong.artists) addExcluded(a);
    for (const part of excludeSong.artistDisplay.split(/\s*(?:&|,|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)) {
      addExcluded(part);
    }

    const preferFullDisplay = excludeSong.artists.length > 1;
    const seen = new Set<string>(excluded);
    const candidates: string[] = [];

    const isAllowed = (name: string): boolean => {
      const clean = name.trim();
      if (!clean) return false;
      const n = normalizeRomanian(clean, false);
      if (!n || seen.has(n)) return false;
      // Reject any candidate that contains one of the song's real artists (prevents overlap on duets)
      for (const part of clean.split(/\s*(?:&|,|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)) {
        const pn = normalizeRomanian(part, false);
        if (pn && excluded.has(pn)) return false;
      }
      return true;
    };

    const prioritized = [...pool].sort((a, b) => {
      const aMatch = a.era && a.era === excludeSong.era ? 2 : 0;
      const bMatch = b.era && b.era === excludeSong.era ? 2 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return Math.random() - 0.5;
    });

    const topBand = prioritized.slice(0, Math.min(60, prioritized.length));
    for (let i = topBand.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [topBand[i], topBand[j]] = [topBand[j], topBand[i]];
    }

    for (const s of [...topBand, ...prioritized]) {
      if (candidates.length >= count) break;
      const label = preferFullDisplay
        ? s.artistDisplay
        : s.artists.length === 1
          ? s.artists[0]
          : s.artists[0] || s.artistDisplay;
      if (!isAllowed(label)) continue;
      seen.add(normalizeRomanian(label, false));
      candidates.push(label.trim());
    }

    // Fallback: top up from active popular catalog artists if pool has too few distinct artists
    if (candidates.length < count) {
      const extraRows = this.appDb.sqlite
        .prepare(
          'SELECT artist_display, artists_json FROM songs WHERE is_active = 1 ORDER BY popularity_rank DESC LIMIT 150'
        )
        .all() as Array<{ artist_display: string; artists_json: string }>;
      for (let i = extraRows.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [extraRows[i], extraRows[j]] = [extraRows[j], extraRows[i]];
      }
      for (const r of extraRows) {
        if (candidates.length >= count) break;
        let parsed: string[] = [];
        try {
          parsed = JSON.parse(r.artists_json || '[]') as string[];
        } catch {}
        const label = preferFullDisplay
          ? r.artist_display
          : parsed.length === 1
            ? parsed[0]
            : parsed[0] || r.artist_display;
        if (!isAllowed(label)) continue;
        seen.add(normalizeRomanian(label, false));
        candidates.push(label.trim());
      }
    }

    return candidates;
  }

  recordSongOutcome(songId: number, guessedByAnyone: boolean) {
    this.appDb.sqlite
      .prepare(
        `UPDATE songs
         SET play_count = play_count + 1,
             correct_count = correct_count + ?
         WHERE id = ?`
      )
      .run(guessedByAnyone ? 1 : 0, songId);
  }

  recordMatchHistory(entry: MatchHistoryInput) {
    this.appDb.sqlite
      .prepare(
        `INSERT INTO match_history
          (room_code, playlist_name, winner_name, winner_score, player_count, rounds_count, played_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.roomCode,
        entry.playlistName,
        entry.winnerName,
        entry.winnerScore,
        entry.playerCount,
        entry.roundsCount,
        new Date().toISOString()
      );
  }

  getPlaylistNames(slugs: string[]): string {
    if (slugs.length === 0 || slugs.includes('toate-piesele')) return 'Toate Piesele';
    const placeholders = slugs.map(() => '?').join(',');
    const rows = this.appDb.sqlite
      .prepare(`SELECT name FROM playlists WHERE slug IN (${placeholders})`)
      .all(...slugs) as Array<{ name: string }>;
    if (rows.length === 0) return 'Toate Piesele';
    if (rows.length <= 2) return rows.map((r) => r.name).join(' + ');
    return `${rows[0].name} + ${rows.length - 1} altele`;
  }
}
