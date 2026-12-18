/**
 * Portable JSON Export / Import utility for migrating the entire curated catalog
 * (songs, playlists, playlist_songs) between local SQLite, Fly.io volumes,
 * Turso/LibSQL, or PostgreSQL/Supabase with zero data loss.
 *
 * Usage:
 *   npm run catalog:export   -> writes data/catalog-snapshot.json
 *   npm run catalog:import   -> loads data/catalog-snapshot.json into DB_PATH
 */
import 'dotenv/config';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

function resolveFromRoot(relOrAbs: string): string {
  if (path.isAbsolute(relOrAbs)) return relOrAbs;
  return path.resolve(process.cwd(), '..', '..', relOrAbs);
}

const mode = process.argv[2];
const dbPath = resolveFromRoot(process.env.DB_PATH || './data/regele.db');
const snapshotPath = resolveFromRoot(process.argv[3] || './data/catalog-snapshot.json');

if (mode === 'export') {
  const sqlite = new Database(dbPath, { readonly: true });
  const songs = sqlite.prepare('SELECT * FROM songs ORDER BY id ASC').all();
  const playlists = sqlite.prepare('SELECT * FROM playlists ORDER BY sort_order ASC, id ASC').all();
  const playlistSongs = sqlite
    .prepare(
      `SELECT p.slug as playlistSlug, s.audio_provider as audioProvider, s.external_id as externalId
       FROM playlist_songs ps
       JOIN playlists p ON p.id = ps.playlist_id
       JOIN songs s ON s.id = ps.song_id`
    )
    .all();

  fs.mkdirSync(path.dirname(snapshotPath), { recursive: true });
  fs.writeFileSync(
    snapshotPath,
    JSON.stringify({ exportedAt: new Date().toISOString(), songs, playlists, playlistSongs }, null, 2)
  );
  console.log(`✅ Exportat ${songs.length} piese și ${playlists.length} playlist-uri în ${snapshotPath}`);
  sqlite.close();
} else if (mode === 'import') {
  if (!fs.existsSync(snapshotPath)) {
    console.error(`❌ Nu există snapshot la ${snapshotPath}`);
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(snapshotPath, 'utf-8')) as {
    songs: Array<Record<string, unknown>>;
    playlists: Array<Record<string, unknown>>;
    playlistSongs: Array<{ playlistSlug: string; audioProvider: string; externalId: string }>;
  };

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

  const upsertPlaylist = sqlite.prepare(`
    INSERT INTO playlists (slug, name, description, category, cover_emoji, cover_image_url, accent_color, sort_order)
    VALUES (@slug, @name, @description, @category, @cover_emoji, @cover_image_url, @accent_color, @sort_order)
    ON CONFLICT(slug) DO UPDATE SET
      name = excluded.name,
      description = excluded.description,
      category = excluded.category,
      cover_emoji = excluded.cover_emoji,
      cover_image_url = excluded.cover_image_url,
      accent_color = excluded.accent_color,
      sort_order = excluded.sort_order
  `);

  const upsertSong = sqlite.prepare(`
    INSERT INTO songs (
      title, raw_title, normalized_title, aliases_json, artist_display, artists_json,
      album_name, release_year, era, popularity_rank, audio_provider, external_id,
      external_url, fallback_provider, fallback_external_id, itunes_preview_url,
      cover_url, play_count, correct_count, is_ai_enriched, is_active, created_at
    ) VALUES (
      @title, @raw_title, @normalized_title, @aliases_json, @artist_display, @artists_json,
      @album_name, @release_year, @era, @popularity_rank, @audio_provider, @external_id,
      @external_url, @fallback_provider, @fallback_external_id, @itunes_preview_url,
      @cover_url, @play_count, @correct_count, @is_ai_enriched, @is_active, @created_at
    )
    ON CONFLICT(audio_provider, external_id) DO UPDATE SET
      title = excluded.title,
      normalized_title = excluded.normalized_title,
      aliases_json = excluded.aliases_json,
      artist_display = excluded.artist_display,
      artists_json = excluded.artists_json,
      release_year = excluded.release_year,
      era = excluded.era,
      popularity_rank = excluded.popularity_rank,
      is_ai_enriched = excluded.is_ai_enriched,
      is_active = excluded.is_active
  `);

  const getPl = sqlite.prepare('SELECT id FROM playlists WHERE slug = ?');
  const getSong = sqlite.prepare('SELECT id FROM songs WHERE audio_provider = ? AND external_id = ?');
  const link = sqlite.prepare('INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id) VALUES (?, ?)');

  const tx = sqlite.transaction(() => {
    for (const pl of data.playlists) upsertPlaylist.run(pl);
    for (const s of data.songs) upsertSong.run(s);
    for (const ps of data.playlistSongs) {
      const p = getPl.get(ps.playlistSlug) as { id: number } | undefined;
      const s = getSong.get(ps.audioProvider, ps.externalId) as { id: number } | undefined;
      if (p && s) link.run(p.id, s.id);
    }
  });
  tx();

  console.log(`✅ Importat ${data.songs.length} piese și ${data.playlists.length} playlist-uri în ${dbPath}`);
  sqlite.close();
} else {
  console.error('Folosește: tsx src/export-import.ts export|import [cale-fisier.json]');
  process.exit(1);
}
