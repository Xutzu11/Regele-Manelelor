import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeRomanian,
  type AdminCatalogAlbumStat,
  type Difficulty,
  type PlaylistSummary,
} from '@regele/shared';
import { getArtistSortRank, getArtistWeight } from './artistWeights.js';

export function computeDifficultyPoolSize(totalCount: number, difficulty: Difficulty): number {
  if (difficulty === 'hits' && totalCount > 30) {
    return Math.min(1000, Math.max(30, Math.ceil(totalCount * 0.2)));
  }
  if (difficulty === 'medium' && totalCount > 45) {
    return Math.min(2500, Math.max(45, Math.ceil(totalCount * 0.4)));
  }
  return totalCount;
}
import type { CatalogSong, ICatalogRepository, MatchHistoryInput, SongLyricCut } from './repository.js';

export type { CatalogSong, ICatalogRepository, MatchHistoryInput, SongLyricCut };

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

interface CachedSongEntry {
  song: CatalogSong;
  effectiveScore: number;
}

export class CatalogRepository implements ICatalogRepository {
  // Pre-parsed & pre-weighted RAM snapshot loaded once on boot (~4MB for 8,761 songs)
  // so startGame(), getTopSongs(), and distractors execute in <1ms with zero SQLite scan lag.
  private readonly allByPopularity: CachedSongEntry[];
  private readonly allByWeightedScore: CachedSongEntry[];
  private readonly songsById: Map<number, CachedSongEntry>;
  private readonly playlistsCache: PlaylistSummary[];
  private readonly playlistNameBySlug: Map<string, string>;
  private readonly playlistSongsBySlug: Map<string, CachedSongEntry[]>;
  private readonly top80Titles: Array<{ title: string; normalizedTitle: string }>;
  private readonly top150ArtistSongs: CatalogSong[];
  private readonly lyricCutsBySongId: Map<number, SongLyricCut[]>;
  private readonly lyricSongsRanked: Array<{ song: CatalogSong; cuts: SongLyricCut[] }>;

  constructor(private readonly appDb: AppDatabase) {
    const rawSongs = this.appDb.sqlite
      .prepare('SELECT * FROM songs WHERE is_active = 1 ORDER BY popularity_rank DESC, id ASC')
      .all() as SongDbRow[];

    this.songsById = new Map();
    this.allByPopularity = rawSongs.map((row) => {
      const song = mapSongRow(row);
      const entry: CachedSongEntry = {
        song,
        effectiveScore:
          song.popularityRank * getArtistWeight(song.artists, song.artistDisplay, song.title),
      };
      this.songsById.set(song.id, entry);
      return entry;
    });

    this.allByWeightedScore = [...this.allByPopularity].sort(
      (a, b) =>
        b.effectiveScore - a.effectiveScore ||
        b.song.popularityRank - a.song.popularityRank ||
        a.song.id - b.song.id
    );

    this.top80Titles = this.allByPopularity.slice(0, 80).map((e) => ({
      title: e.song.title,
      normalizedTitle: e.song.normalizedTitle,
    }));
    this.top150ArtistSongs = this.allByPopularity.slice(0, 150).map((e) => e.song);

    // Load pre-extracted lyric cuts into RAM if the table exists (~300KB for 1,327 rows)
    this.lyricCutsBySongId = new Map();
    const hasLyricTable = Boolean(
      this.appDb.sqlite
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'song_lyric_cuts'")
        .get()
    );
    if (hasLyricTable) {
      const cutRows = this.appDb.sqlite
        .prepare(
          `SELECT id, song_id, cut_index, provider, itunes_preview_url,
                  play_from_sec, cut_at_sec, reveal_end_sec, line_start_sec, line_end_sec,
                  prompt_line, missing_line, next_line, section
           FROM song_lyric_cuts
           ORDER BY song_id ASC, cut_index ASC`
        )
        .all() as Array<{
        id: number;
        song_id: number;
        cut_index: number;
        provider: string;
        itunes_preview_url: string | null;
        play_from_sec: number;
        cut_at_sec: number;
        reveal_end_sec: number;
        line_start_sec: number;
        line_end_sec: number;
        prompt_line: string;
        missing_line: string;
        next_line: string | null;
        section: string;
      }>;
      for (const r of cutRows) {
        if (!this.songsById.has(r.song_id)) continue;
        const cut: SongLyricCut = {
          id: r.id,
          songId: r.song_id,
          cutIndex: r.cut_index,
          provider: r.provider === 'itunes' ? 'itunes' : 'deezer',
          itunesPreviewUrl: r.itunes_preview_url,
          playFromSec: r.play_from_sec,
          cutAtSec: r.cut_at_sec,
          revealEndSec: r.reveal_end_sec,
          lineStartSec: r.line_start_sec,
          lineEndSec: r.line_end_sec,
          promptLine: r.prompt_line,
          missingLine: r.missing_line,
          nextLine: r.next_line,
          section: r.section,
        };
        let list = this.lyricCutsBySongId.get(r.song_id);
        if (!list) {
          list = [];
          this.lyricCutsBySongId.set(r.song_id, list);
        }
        list.push(cut);
      }
    }
    this.lyricSongsRanked = this.allByWeightedScore
      .filter((e) => this.lyricCutsBySongId.has(e.song.id))
      .map((e) => ({
        song: e.song,
        cuts: this.lyricCutsBySongId.get(e.song.id)!,
      }));

    // Load playlist metadata & memberships once
    const plRows = this.appDb.sqlite
      .prepare(
        `
        SELECT
          p.id, p.slug, p.name, p.description, p.category,
          p.cover_emoji as coverEmoji, p.cover_image_url as coverImageUrl,
          p.accent_color as accentColor,
          p.sort_order as sortOrder
        FROM playlists p
        ORDER BY p.sort_order ASC, p.name ASC
      `
      )
      .all() as Array<Omit<PlaylistSummary, 'songCount'> & { sortOrder: number }>;

    const linkRows = this.appDb.sqlite
      .prepare('SELECT playlist_id as playlistId, song_id as songId FROM playlist_songs')
      .all() as Array<{ playlistId: number; songId: number }>;

    const byPlaylistId = new Map<number, CachedSongEntry[]>();
    for (const link of linkRows) {
      const entry = this.songsById.get(link.songId);
      if (!entry) continue;
      let list = byPlaylistId.get(link.playlistId);
      if (!list) {
        list = [];
        byPlaylistId.set(link.playlistId, list);
      }
      list.push(entry);
    }

    this.playlistSongsBySlug = new Map();
    this.playlistNameBySlug = new Map();

    const summaries: Array<PlaylistSummary & { sortOrder: number }> = [];
    for (const row of plRows) {
      this.playlistNameBySlug.set(row.slug, row.name);
      const entries = byPlaylistId.get(row.id) ?? [];
      entries.sort(
        (a, b) => b.song.popularityRank - a.song.popularityRank || a.song.id - b.song.id
      );
      this.playlistSongsBySlug.set(row.slug, entries);

      if (row.slug === 'toate-piesele') continue;
      const minRequired = row.category === 'artist' ? 55 : 5;
      if (entries.length < minRequired) continue;
      summaries.push({
        id: row.id,
        slug: row.slug,
        name: row.name,
        description: row.description,
        category: row.category,
        coverEmoji: row.coverEmoji,
        coverImageUrl: row.coverImageUrl ?? null,
        accentColor: row.accentColor,
        songCount: entries.length,
        sortOrder: row.sortOrder,
      });
    }

    summaries.sort((a, b) => {
      const aIsArtist = a.category === 'artist';
      const bIsArtist = b.category === 'artist';
      if (aIsArtist && bIsArtist) {
        const rankA = getArtistSortRank(a.name);
        const rankB = getArtistSortRank(b.name);
        return (
          rankB.weight - rankA.weight ||
          rankA.tierOrder - rankB.tierOrder ||
          b.songCount - a.songCount ||
          a.name.localeCompare(b.name, 'ro')
        );
      }
      if (aIsArtist !== bIsArtist) {
        return aIsArtist ? 1 : -1;
      }
      return (
        a.sortOrder - b.sortOrder ||
        b.songCount - a.songCount ||
        a.name.localeCompare(b.name, 'ro')
      );
    });

    this.playlistsCache = [
      {
        id: 0,
        slug: 'toate-piesele',
        name: 'Toate Piesele',
        description: 'Întreaga colecție de manele — de la clasicele din ’90 până la hiturile noi',
        category: 'all',
        coverEmoji: '👑',
        accentColor: '#F5C542',
        songCount: this.allByPopularity.length,
      },
      ...summaries.map(({ sortOrder: _sortOrder, ...rest }) => rest),
    ];
  }

  getTotalActiveSongs(): number {
    return this.allByPopularity.length;
  }

  getSongById(id: number): CatalogSong | null {
    return this.songsById.get(id)?.song ?? null;
  }

  getPlaylists(): PlaylistSummary[] {
    return this.playlistsCache;
  }

  getSongsForSelection(playlistSlugs: string[], difficulty: Difficulty): CatalogSong[] {
    if (playlistSlugs.length === 0) return [];
    const useAll = playlistSlugs.includes('toate-piesele');

    let entries: CachedSongEntry[];
    if (useAll) {
      entries = this.allByWeightedScore;
    } else if (playlistSlugs.length === 1) {
      const single = this.playlistSongsBySlug.get(playlistSlugs[0]) ?? [];
      if (single.length === 0) {
        return this.getSongsForSelection(['toate-piesele'], difficulty);
      }
      const isSingleArtistSelection = playlistSlugs[0].startsWith('artist-');
      entries = isSingleArtistSelection
        ? single
        : [...single].sort(
            (a, b) =>
              b.effectiveScore - a.effectiveScore ||
              b.song.popularityRank - a.song.popularityRank
          );
    } else {
      const seenIds = new Set<number>();
      const merged: CachedSongEntry[] = [];
      for (const slug of playlistSlugs) {
        const list = this.playlistSongsBySlug.get(slug);
        if (!list) continue;
        for (const entry of list) {
          if (seenIds.has(entry.song.id)) continue;
          seenIds.add(entry.song.id);
          merged.push(entry);
        }
      }
      if (merged.length === 0) {
        return this.getSongsForSelection(['toate-piesele'], difficulty);
      }
      merged.sort(
        (a, b) =>
          b.effectiveScore - a.effectiveScore || b.song.popularityRank - a.song.popularityRank
      );
      entries = merged;
    }

    const keepCount = computeDifficultyPoolSize(entries.length, difficulty);
    const sliced = keepCount < entries.length ? entries.slice(0, keepCount) : entries;
    return sliced.map((e) => e.song);
  }

  getCatalogBreakdown(): AdminCatalogAlbumStat[] {
    return this.playlistsCache.map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      hitsCount: computeDifficultyPoolSize(p.songCount, 'hits'),
      mediumCount: computeDifficultyPoolSize(p.songCount, 'medium'),
      totalCount: p.songCount,
    }));
  }

  getTopSongs(limit: number): CatalogSong[] {
    return this.allByWeightedScore.slice(0, limit).map((e) => e.song);
  }

  getSongsByArtistAliases(aliases: readonly string[]): CatalogSong[] {
    const normAliases = aliases.map((a) => normalizeRomanian(a)).filter(Boolean);
    if (normAliases.length === 0) return [];
    const results: CatalogSong[] = [];
    for (const { song } of this.allByPopularity) {
      const creditNames = [
        ...song.artists.map((a) => normalizeRomanian(a)),
        normalizeRomanian(song.artistDisplay),
      ].filter(Boolean);
      const matched = creditNames.some((credit) =>
        normAliases.some(
          (alias) =>
            credit === alias ||
            (alias.length >= 4 && credit.includes(alias))
        )
      );
      if (matched) results.push(song);
    }
    return results;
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

    // Fallback: if a tiny custom pool had fewer than `count` distinct distractors, top up from RAM hits
    if (candidates.length < count) {
      const extraRows = [...this.top80Titles];
      for (let i = extraRows.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [extraRows[i], extraRows[j]] = [extraRows[j], extraRows[i]];
      }
      for (const r of extraRows) {
        if (candidates.length >= count) break;
        if (seen.has(r.normalizedTitle)) continue;
        seen.add(r.normalizedTitle);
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

    // When the answer is a duet/collab (artists.length > 1), prioritize OTHER duets first
    // so having "&" / "feat." doesn't immediately spoil which option is the correct answer!
    const orderedPool = preferFullDisplay
      ? [
          ...topBand.filter((s) => s.artists.length > 1),
          ...prioritized.filter((s) => s.artists.length > 1),
          ...topBand.filter((s) => s.artists.length <= 1),
          ...prioritized.filter((s) => s.artists.length <= 1),
        ]
      : [...topBand, ...prioritized];

    for (const s of orderedPool) {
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

    // Fallback: top up from RAM active popular catalog artists if pool has too few distinct artists
    if (candidates.length < count) {
      const extraSongs = [...this.top150ArtistSongs];
      for (let i = extraSongs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [extraSongs[i], extraSongs[j]] = [extraSongs[j], extraSongs[i]];
      }
      const orderedExtra = preferFullDisplay
        ? [
            ...extraSongs.filter((s) => s.artists.length > 1),
            ...extraSongs.filter((s) => s.artists.length <= 1),
          ]
        : extraSongs;
      for (const s of orderedExtra) {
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
    }

    return candidates;
  }

  getLyricCutsForSong(songId: number): SongLyricCut[] {
    return this.lyricCutsBySongId.get(songId) ?? [];
  }

  getLyricSongs(): Array<{ song: CatalogSong; cuts: SongLyricCut[] }> {
    return this.lyricSongsRanked;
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
    const names = slugs
      .map((s) => this.playlistNameBySlug.get(s))
      .filter((n): n is string => Boolean(n));
    if (names.length === 0) return 'Toate Piesele';
    if (names.length <= 2) return names.join(' + ');
    return `${names[0]} + ${names.length - 1} altele`;
  }
}
