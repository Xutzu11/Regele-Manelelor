import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type { Pool } from 'pg';
import type { AdminDailyPlayerAttempt, DailyLeaderboardEntry, DailyStats } from '@regele/shared';
import { getSharedPgPool } from './pgPool.js';

export interface DailyAttemptRecord {
  dateKey: string;
  ipHash: string;
  clientIpHash?: string | null;
  playerName: string;
  avatar: string;
  guessed: boolean;
  timeMs: number | null;
  createdAt: string;
}

export interface DailyBoardSnapshot {
  stats: DailyStats;
  top5: DailyLeaderboardEntry[];
  userRank: number | null;
}

export interface DailyDayCountSummary {
  dateKey: string;
  liveTotal: number;
  liveGuessed: number;
  archiveTotal: number;
  archiveGuessed: number;
}

export interface IDailyStore {
  readonly backendLabel: string;
  init(): Promise<void>;
  findAttemptByIp(dateKey: string, ipHash: string): Promise<DailyAttemptRecord | null>;
  listAttemptsByIp(
    ipHash: string
  ): Promise<Array<{ dateKey: string; guessed: boolean; timeMs: number | null }>>;
  countAttemptsByClientIp(dateKey: string, clientIpHash: string): Promise<number>;
  saveAttempt(record: Omit<DailyAttemptRecord, 'createdAt'>): Promise<DailyAttemptRecord>;
  saveArchiveAttempt(record: {
    dateKey: string;
    ipHash: string;
    playerName: string;
    avatar: string;
    guessed: boolean;
    timeMs: number | null;
  }): Promise<void>;
  listDayAttemptsDetailed(dateKey: string): Promise<{
    live: AdminDailyPlayerAttempt[];
    archive: AdminDailyPlayerAttempt[];
  }>;
  listAllDayCountSummaries(): Promise<DailyDayCountSummary[]>;
  getBoardSnapshot(dateKey: string, highlightIpHash?: string): Promise<DailyBoardSnapshot>;
  getDailySongId(dateKey: string): Promise<number | null>;
  saveDailySongId(dateKey: string, songId: number): Promise<number>;
  listUsedDailySongIds(): Promise<Set<number>>;
  close(): Promise<void>;
}

function buildStats(totalPlayers: number, guessedCount: number, avgTimeMs: number | null): DailyStats {
  const guessRatePct = totalPlayers > 0 ? Math.round((guessedCount / totalPlayers) * 100) : 0;
  return {
    totalPlayers,
    guessedCount,
    guessRatePct,
    avgTimeMs: avgTimeMs !== null && Number.isFinite(avgTimeMs) ? Math.round(avgTimeMs) : null,
  };
}

/**
 * Remote PostgreSQL Daily Store (works out-of-the-box with Neon, Aiven, Supabase, Railway, Fly Postgres).
 * Activated automatically whenever DAILY_DATABASE_URL or DATABASE_URL is configured.
 */
class PostgresDailyStore implements IDailyStore {
  readonly backendLabel = 'PostgreSQL (remote)';
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = getSharedPgPool(connectionString);
  }

  async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS daily_attempts (
        date_key TEXT NOT NULL,
        ip_hash TEXT NOT NULL,
        client_ip_hash TEXT,
        player_name TEXT NOT NULL,
        avatar TEXT NOT NULL,
        guessed BOOLEAN NOT NULL,
        time_ms INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (date_key, ip_hash)
      );
      ALTER TABLE daily_attempts ADD COLUMN IF NOT EXISTS client_ip_hash TEXT;
      CREATE INDEX IF NOT EXISTS daily_attempts_board_idx
        ON daily_attempts (date_key, guessed, time_ms ASC, created_at ASC);
      CREATE INDEX IF NOT EXISTS daily_attempts_client_ip_idx
        ON daily_attempts (date_key, client_ip_hash);
      CREATE INDEX IF NOT EXISTS daily_attempts_ip_hash_idx
        ON daily_attempts (ip_hash);

      CREATE TABLE IF NOT EXISTS daily_songs (
        date_key TEXT PRIMARY KEY,
        song_id INTEGER NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS daily_archive_attempts (
        date_key TEXT NOT NULL,
        ip_hash TEXT NOT NULL,
        player_name TEXT NOT NULL,
        avatar TEXT NOT NULL,
        guessed BOOLEAN NOT NULL,
        time_ms INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (date_key, ip_hash)
      );
      CREATE INDEX IF NOT EXISTS daily_archive_attempts_date_idx
        ON daily_archive_attempts (date_key, guessed, time_ms ASC, created_at ASC);
    `);
  }

  async countAttemptsByClientIp(dateKey: string, clientIpHash: string): Promise<number> {
    const res = await this.pool.query(
      `SELECT COUNT(*)::int AS cnt
       FROM daily_attempts
       WHERE date_key = $1 AND (client_ip_hash = $2 OR (client_ip_hash IS NULL AND ip_hash = $2))`,
      [dateKey, clientIpHash]
    );
    return Number(res.rows[0]?.cnt || 0);
  }

  async getDailySongId(dateKey: string): Promise<number | null> {
    const res = await this.pool.query(
      'SELECT song_id FROM daily_songs WHERE date_key = $1',
      [dateKey]
    );
    const row = res.rows[0];
    return row ? Number(row.song_id) : null;
  }

  async saveDailySongId(dateKey: string, songId: number): Promise<number> {
    await this.pool.query(
      `INSERT INTO daily_songs (date_key, song_id)
       VALUES ($1, $2)
       ON CONFLICT (date_key) DO NOTHING`,
      [dateKey, songId]
    );
    const saved = await this.getDailySongId(dateKey);
    return saved ?? songId;
  }

  async listUsedDailySongIds(): Promise<Set<number>> {
    const res = await this.pool.query('SELECT song_id FROM daily_songs');
    return new Set(res.rows.map((r) => Number(r.song_id)).filter((n) => Number.isFinite(n)));
  }

  async findAttemptByIp(dateKey: string, ipHash: string): Promise<DailyAttemptRecord | null> {
    const res = await this.pool.query(
      `SELECT date_key, ip_hash, player_name, avatar, guessed, time_ms, created_at
       FROM daily_attempts
       WHERE date_key = $1 AND ip_hash = $2`,
      [dateKey, ipHash]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      dateKey: row.date_key,
      ipHash: row.ip_hash,
      playerName: row.player_name,
      avatar: row.avatar,
      guessed: Boolean(row.guessed),
      timeMs: row.time_ms === null ? null : Number(row.time_ms),
      createdAt:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    };
  }

  async listAttemptsByIp(
    ipHash: string
  ): Promise<Array<{ dateKey: string; guessed: boolean; timeMs: number | null }>> {
    const res = await this.pool.query(
      `SELECT date_key, guessed, time_ms
       FROM daily_attempts
       WHERE ip_hash = $1
       ORDER BY date_key ASC`,
      [ipHash]
    );
    return res.rows.map((row) => ({
      dateKey: String(row.date_key),
      guessed: Boolean(row.guessed),
      timeMs: row.time_ms === null ? null : Number(row.time_ms),
    }));
  }

  async saveAttempt(record: Omit<DailyAttemptRecord, 'createdAt'>): Promise<DailyAttemptRecord> {
    const nowIso = new Date().toISOString();
    const clientIpHash = record.clientIpHash ?? record.ipHash;
    await this.pool.query(
      `INSERT INTO daily_attempts (date_key, ip_hash, client_ip_hash, player_name, avatar, guessed, time_ms, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (date_key, ip_hash) DO NOTHING`,
      [
        record.dateKey,
        record.ipHash,
        clientIpHash,
        record.playerName,
        record.avatar,
        record.guessed,
        record.timeMs,
        nowIso,
      ]
    );
    const saved = await this.findAttemptByIp(record.dateKey, record.ipHash);
    return saved ?? { ...record, clientIpHash, createdAt: nowIso };
  }

  async saveArchiveAttempt(record: {
    dateKey: string;
    ipHash: string;
    playerName: string;
    avatar: string;
    guessed: boolean;
    timeMs: number | null;
  }): Promise<void> {
    await this.pool.query(
      `INSERT INTO daily_archive_attempts (date_key, ip_hash, player_name, avatar, guessed, time_ms, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (date_key, ip_hash) DO NOTHING`,
      [
        record.dateKey,
        record.ipHash,
        record.playerName,
        record.avatar,
        record.guessed,
        record.timeMs,
        new Date().toISOString(),
      ]
    );
  }

  async listDayAttemptsDetailed(dateKey: string): Promise<{
    live: AdminDailyPlayerAttempt[];
    archive: AdminDailyPlayerAttempt[];
  }> {
    const [liveRes, archRes] = await Promise.all([
      this.pool.query(
        `SELECT player_name, avatar, guessed, time_ms, created_at
         FROM daily_attempts
         WHERE date_key = $1
         ORDER BY guessed DESC, time_ms ASC NULLS LAST, created_at DESC`,
        [dateKey]
      ),
      this.pool.query(
        `SELECT player_name, avatar, guessed, time_ms, created_at
         FROM daily_archive_attempts
         WHERE date_key = $1
         ORDER BY guessed DESC, time_ms ASC NULLS LAST, created_at DESC`,
        [dateKey]
      ),
    ]);

    const mapRow = (row: Record<string, unknown>): AdminDailyPlayerAttempt => ({
      playerName: String(row.player_name ?? ''),
      avatar: String(row.avatar ?? 'av1:m:1:0:1:0'),
      guessed: Boolean(row.guessed),
      timeMs: row.time_ms === null || row.time_ms === undefined ? null : Number(row.time_ms),
      createdAt:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
    });

    return {
      live: liveRes.rows.map((r) => mapRow(r as Record<string, unknown>)),
      archive: archRes.rows.map((r) => mapRow(r as Record<string, unknown>)),
    };
  }

  async listAllDayCountSummaries(): Promise<DailyDayCountSummary[]> {
    const [liveRes, archRes] = await Promise.all([
      this.pool.query(
        `SELECT date_key,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE guessed = TRUE)::int AS guessed_count
         FROM daily_attempts
         GROUP BY date_key`
      ),
      this.pool.query(
        `SELECT date_key,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE guessed = TRUE)::int AS guessed_count
         FROM daily_archive_attempts
         GROUP BY date_key`
      ),
    ]);
    const byDate = new Map<string, DailyDayCountSummary>();
    for (const r of liveRes.rows) {
      const k = String(r.date_key);
      byDate.set(k, {
        dateKey: k,
        liveTotal: Number(r.total || 0),
        liveGuessed: Number(r.guessed_count || 0),
        archiveTotal: 0,
        archiveGuessed: 0,
      });
    }
    for (const r of archRes.rows) {
      const k = String(r.date_key);
      const cur = byDate.get(k) ?? {
        dateKey: k,
        liveTotal: 0,
        liveGuessed: 0,
        archiveTotal: 0,
        archiveGuessed: 0,
      };
      cur.archiveTotal = Number(r.total || 0);
      cur.archiveGuessed = Number(r.guessed_count || 0);
      byDate.set(k, cur);
    }
    return Array.from(byDate.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }

  async getBoardSnapshot(dateKey: string, highlightIpHash?: string): Promise<DailyBoardSnapshot> {
    const [statsRes, topRes] = await Promise.all([
      this.pool.query(
        `SELECT
           COUNT(*)::int AS total_players,
           COUNT(*) FILTER (WHERE guessed = TRUE)::int AS guessed_count,
           AVG(time_ms) FILTER (WHERE guessed = TRUE AND time_ms IS NOT NULL)::float AS avg_time_ms
         FROM daily_attempts
         WHERE date_key = $1`,
        [dateKey]
      ),
      this.pool.query(
        `SELECT ip_hash, player_name, avatar, time_ms
         FROM daily_attempts
         WHERE date_key = $1 AND guessed = TRUE AND time_ms IS NOT NULL
         ORDER BY time_ms ASC, created_at ASC
         LIMIT 5`,
        [dateKey]
      ),
    ]);

    const sRow = statsRes.rows[0] ?? { total_players: 0, guessed_count: 0, avg_time_ms: null };
    const stats = buildStats(
      Number(sRow.total_players || 0),
      Number(sRow.guessed_count || 0),
      sRow.avg_time_ms === null ? null : Number(sRow.avg_time_ms)
    );

    const top5: DailyLeaderboardEntry[] = topRes.rows.map((r, idx) => ({
      rank: idx + 1,
      playerName: r.player_name,
      avatar: r.avatar,
      timeMs: Number(r.time_ms),
      isCurrentUser: Boolean(highlightIpHash && r.ip_hash === highlightIpHash),
    }));

    let userRank: number | null = null;
    if (highlightIpHash) {
      const inTop = top5.find((e) => e.isCurrentUser);
      if (inTop) {
        userRank = inTop.rank;
      } else {
        const userAttempt = await this.findAttemptByIp(dateKey, highlightIpHash);
        if (userAttempt && userAttempt.guessed && userAttempt.timeMs !== null) {
          const rankRes = await this.pool.query(
            `SELECT COUNT(*)::int AS faster_count
             FROM daily_attempts
             WHERE date_key = $1
               AND guessed = TRUE
               AND time_ms IS NOT NULL
               AND (time_ms < $2 OR (time_ms = $2 AND created_at < $3))`,
            [dateKey, userAttempt.timeMs, userAttempt.createdAt]
          );
          userRank = Number(rankRes.rows[0]?.faster_count || 0) + 1;
        }
      }
    }

    return { stats, top5, userRank };
  }

  async close(): Promise<void> {
    // Shared pool lifecycle is managed by closeSharedPgPools()
  }
}

/**
 * Local SQLite Daily Store fallback (stored in data/daily.db, separate from data/regele.db).
 * Used automatically in local dev whenever DATABASE_URL is not configured yet.
 */
export class SqliteDailyStore implements IDailyStore {
  readonly backendLabel: string;
  private sqlite: Database.Database | null = null;
  private readonly filePath: string;

  constructor(customPath?: string) {
    if (customPath) {
      this.filePath = customPath;
    } else {
      const cwd = process.cwd();
      const base =
        cwd.endsWith(path.join('apps', 'server')) || cwd.endsWith(path.join('scripts', 'catalog'))
          ? path.resolve(cwd, '..', '..')
          : cwd;
      this.filePath = path.join(base, 'data', 'daily.db');
    }
    this.backendLabel = `SQLite local (${path.basename(this.filePath)})`;
  }

  private db(): Database.Database {
    if (!this.sqlite) {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      this.sqlite = new Database(this.filePath);
      this.sqlite.pragma('journal_mode = WAL');
    }
    return this.sqlite;
  }

  async init(): Promise<void> {
    const db = this.db();
    db.exec(`
      CREATE TABLE IF NOT EXISTS daily_attempts (
        date_key TEXT NOT NULL,
        ip_hash TEXT NOT NULL,
        client_ip_hash TEXT,
        player_name TEXT NOT NULL,
        avatar TEXT NOT NULL,
        guessed INTEGER NOT NULL,
        time_ms INTEGER,
        created_at TEXT NOT NULL,
        PRIMARY KEY (date_key, ip_hash)
      );
      CREATE INDEX IF NOT EXISTS daily_attempts_board_idx
        ON daily_attempts (date_key, guessed, time_ms ASC, created_at ASC);

      CREATE TABLE IF NOT EXISTS daily_songs (
        date_key TEXT PRIMARY KEY,
        song_id INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_archive_attempts (
        date_key TEXT NOT NULL,
        ip_hash TEXT NOT NULL,
        player_name TEXT NOT NULL,
        avatar TEXT NOT NULL,
        guessed INTEGER NOT NULL,
        time_ms INTEGER,
        created_at TEXT NOT NULL,
        PRIMARY KEY (date_key, ip_hash)
      );
      CREATE INDEX IF NOT EXISTS daily_archive_attempts_date_idx
        ON daily_archive_attempts (date_key, guessed, time_ms ASC, created_at ASC);
    `);

    const cols = db.prepare('PRAGMA table_info(daily_attempts)').all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === 'client_ip_hash')) {
      db.exec('ALTER TABLE daily_attempts ADD COLUMN client_ip_hash TEXT');
    }
    db.exec(
      'CREATE INDEX IF NOT EXISTS daily_attempts_client_ip_idx ON daily_attempts (date_key, client_ip_hash)'
    );
    db.exec(
      'CREATE INDEX IF NOT EXISTS daily_attempts_ip_hash_idx ON daily_attempts (ip_hash)'
    );
  }

  async countAttemptsByClientIp(dateKey: string, clientIpHash: string): Promise<number> {
    const row = this.db()
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM daily_attempts
         WHERE date_key = ? AND (client_ip_hash = ? OR (client_ip_hash IS NULL AND ip_hash = ?))`
      )
      .get(dateKey, clientIpHash, clientIpHash) as { cnt: number };
    return Number(row?.cnt || 0);
  }

  async getDailySongId(dateKey: string): Promise<number | null> {
    const row = this.db()
      .prepare('SELECT song_id FROM daily_songs WHERE date_key = ?')
      .get(dateKey) as { song_id: number } | undefined;
    return row ? Number(row.song_id) : null;
  }

  async saveDailySongId(dateKey: string, songId: number): Promise<number> {
    this.db()
      .prepare(
        `INSERT OR IGNORE INTO daily_songs (date_key, song_id, created_at)
         VALUES (?, ?, ?)`
      )
      .run(dateKey, songId, new Date().toISOString());
    const saved = await this.getDailySongId(dateKey);
    return saved ?? songId;
  }

  async listUsedDailySongIds(): Promise<Set<number>> {
    const rows = this.db()
      .prepare('SELECT song_id FROM daily_songs')
      .all() as Array<{ song_id: number }>;
    return new Set(rows.map((r) => Number(r.song_id)).filter((n) => Number.isFinite(n)));
  }

  async findAttemptByIp(dateKey: string, ipHash: string): Promise<DailyAttemptRecord | null> {
    const row = this.db()
      .prepare(
        `SELECT date_key, ip_hash, player_name, avatar, guessed, time_ms, created_at
         FROM daily_attempts
         WHERE date_key = ? AND ip_hash = ?`
      )
      .get(dateKey, ipHash) as
      | {
          date_key: string;
          ip_hash: string;
          player_name: string;
          avatar: string;
          guessed: number;
          time_ms: number | null;
          created_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      dateKey: row.date_key,
      ipHash: row.ip_hash,
      playerName: row.player_name,
      avatar: row.avatar,
      guessed: Boolean(row.guessed),
      timeMs: row.time_ms === null ? null : Number(row.time_ms),
      createdAt: row.created_at,
    };
  }

  async listAttemptsByIp(
    ipHash: string
  ): Promise<Array<{ dateKey: string; guessed: boolean; timeMs: number | null }>> {
    const rows = this.db()
      .prepare(
        `SELECT date_key, guessed, time_ms
         FROM daily_attempts
         WHERE ip_hash = ?
         ORDER BY date_key ASC`
      )
      .all(ipHash) as Array<{
      date_key: string;
      guessed: number;
      time_ms: number | null;
    }>;
    return rows.map((row) => ({
      dateKey: row.date_key,
      guessed: Boolean(row.guessed),
      timeMs: row.time_ms === null ? null : Number(row.time_ms),
    }));
  }

  async saveAttempt(record: Omit<DailyAttemptRecord, 'createdAt'>): Promise<DailyAttemptRecord> {
    const nowIso = new Date().toISOString();
    const clientIpHash = record.clientIpHash ?? record.ipHash;
    this.db()
      .prepare(
        `INSERT OR IGNORE INTO daily_attempts
          (date_key, ip_hash, client_ip_hash, player_name, avatar, guessed, time_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.dateKey,
        record.ipHash,
        clientIpHash,
        record.playerName,
        record.avatar,
        record.guessed ? 1 : 0,
        record.timeMs,
        nowIso
      );
    const saved = await this.findAttemptByIp(record.dateKey, record.ipHash);
    return saved ?? { ...record, clientIpHash, createdAt: nowIso };
  }

  async saveArchiveAttempt(record: {
    dateKey: string;
    ipHash: string;
    playerName: string;
    avatar: string;
    guessed: boolean;
    timeMs: number | null;
  }): Promise<void> {
    this.db()
      .prepare(
        `INSERT OR IGNORE INTO daily_archive_attempts
          (date_key, ip_hash, player_name, avatar, guessed, time_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.dateKey,
        record.ipHash,
        record.playerName,
        record.avatar,
        record.guessed ? 1 : 0,
        record.timeMs,
        new Date().toISOString()
      );
  }

  async listDayAttemptsDetailed(dateKey: string): Promise<{
    live: AdminDailyPlayerAttempt[];
    archive: AdminDailyPlayerAttempt[];
  }> {
    const mapRows = (
      rows: Array<{
        player_name: string;
        avatar: string;
        guessed: number;
        time_ms: number | null;
        created_at: string;
      }>
    ): AdminDailyPlayerAttempt[] =>
      rows.map((r) => ({
        playerName: r.player_name,
        avatar: r.avatar,
        guessed: Boolean(r.guessed),
        timeMs: r.time_ms === null ? null : Number(r.time_ms),
        createdAt: r.created_at,
      }));

    const liveRows = this.db()
      .prepare(
        `SELECT player_name, avatar, guessed, time_ms, created_at
         FROM daily_attempts
         WHERE date_key = ?
         ORDER BY guessed DESC, CASE WHEN time_ms IS NULL THEN 1 ELSE 0 END ASC, time_ms ASC, created_at DESC`
      )
      .all(dateKey) as Array<{
      player_name: string;
      avatar: string;
      guessed: number;
      time_ms: number | null;
      created_at: string;
    }>;

    const archRows = this.db()
      .prepare(
        `SELECT player_name, avatar, guessed, time_ms, created_at
         FROM daily_archive_attempts
         WHERE date_key = ?
         ORDER BY guessed DESC, CASE WHEN time_ms IS NULL THEN 1 ELSE 0 END ASC, time_ms ASC, created_at DESC`
      )
      .all(dateKey) as Array<{
      player_name: string;
      avatar: string;
      guessed: number;
      time_ms: number | null;
      created_at: string;
    }>;

    return { live: mapRows(liveRows), archive: mapRows(archRows) };
  }

  async listAllDayCountSummaries(): Promise<DailyDayCountSummary[]> {
    const liveRows = this.db()
      .prepare(
        `SELECT date_key,
                COUNT(*) AS total,
                SUM(CASE WHEN guessed = 1 THEN 1 ELSE 0 END) AS guessed_count
         FROM daily_attempts
         GROUP BY date_key`
      )
      .all() as Array<{ date_key: string; total: number; guessed_count: number | null }>;

    const archRows = this.db()
      .prepare(
        `SELECT date_key,
                COUNT(*) AS total,
                SUM(CASE WHEN guessed = 1 THEN 1 ELSE 0 END) AS guessed_count
         FROM daily_archive_attempts
         GROUP BY date_key`
      )
      .all() as Array<{ date_key: string; total: number; guessed_count: number | null }>;

    const byDate = new Map<string, DailyDayCountSummary>();
    for (const r of liveRows) {
      byDate.set(r.date_key, {
        dateKey: r.date_key,
        liveTotal: Number(r.total || 0),
        liveGuessed: Number(r.guessed_count || 0),
        archiveTotal: 0,
        archiveGuessed: 0,
      });
    }
    for (const r of archRows) {
      const cur = byDate.get(r.date_key) ?? {
        dateKey: r.date_key,
        liveTotal: 0,
        liveGuessed: 0,
        archiveTotal: 0,
        archiveGuessed: 0,
      };
      cur.archiveTotal = Number(r.total || 0);
      cur.archiveGuessed = Number(r.guessed_count || 0);
      byDate.set(r.date_key, cur);
    }
    return Array.from(byDate.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }

  async getBoardSnapshot(dateKey: string, highlightIpHash?: string): Promise<DailyBoardSnapshot> {
    const sRow = this.db()
      .prepare(
        `SELECT
           COUNT(*) AS total_players,
           SUM(CASE WHEN guessed = 1 THEN 1 ELSE 0 END) AS guessed_count,
           AVG(CASE WHEN guessed = 1 AND time_ms IS NOT NULL THEN time_ms END) AS avg_time_ms
         FROM daily_attempts
         WHERE date_key = ?`
      )
      .get(dateKey) as {
      total_players: number;
      guessed_count: number | null;
      avg_time_ms: number | null;
    };

    const stats = buildStats(
      Number(sRow?.total_players || 0),
      Number(sRow?.guessed_count || 0),
      sRow?.avg_time_ms === null || sRow?.avg_time_ms === undefined
        ? null
        : Number(sRow.avg_time_ms)
    );

    const topRows = this.db()
      .prepare(
        `SELECT ip_hash, player_name, avatar, time_ms
         FROM daily_attempts
         WHERE date_key = ? AND guessed = 1 AND time_ms IS NOT NULL
         ORDER BY time_ms ASC, created_at ASC
         LIMIT 5`
      )
      .all(dateKey) as Array<{
      ip_hash: string;
      player_name: string;
      avatar: string;
      time_ms: number;
    }>;

    const top5: DailyLeaderboardEntry[] = topRows.map((r, idx) => ({
      rank: idx + 1,
      playerName: r.player_name,
      avatar: r.avatar,
      timeMs: Number(r.time_ms),
      isCurrentUser: Boolean(highlightIpHash && r.ip_hash === highlightIpHash),
    }));

    let userRank: number | null = null;
    if (highlightIpHash) {
      const inTop = top5.find((e) => e.isCurrentUser);
      if (inTop) {
        userRank = inTop.rank;
      } else {
        const userAttempt = await this.findAttemptByIp(dateKey, highlightIpHash);
        if (userAttempt && userAttempt.guessed && userAttempt.timeMs !== null) {
          const rankRow = this.db()
            .prepare(
              `SELECT COUNT(*) AS faster_count
               FROM daily_attempts
               WHERE date_key = ?
                 AND guessed = 1
                 AND time_ms IS NOT NULL
                 AND (time_ms < ? OR (time_ms = ? AND created_at < ?))`
            )
            .get(dateKey, userAttempt.timeMs, userAttempt.timeMs, userAttempt.createdAt) as {
            faster_count: number;
          };
          userRank = Number(rankRow?.faster_count || 0) + 1;
        }
      }
    }

    return { stats, top5, userRank };
  }

  async close(): Promise<void> {
    if (this.sqlite) {
      this.sqlite.close();
      this.sqlite = null;
    }
  }
}

export async function createDailyStore(): Promise<IDailyStore> {
  const remoteUrl = (process.env.DAILY_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  const localPath = process.env.DAILY_DB_PATH || process.env.DAILY_SQLITE_PATH;
  const store: IDailyStore = remoteUrl
    ? new PostgresDailyStore(remoteUrl)
    : new SqliteDailyStore(localPath);
  await store.init();
  return store;
}
