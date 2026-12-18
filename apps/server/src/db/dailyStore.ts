import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import type { DailyLeaderboardEntry, DailyStats } from '@regele/shared';

export interface DailyAttemptRecord {
  dateKey: string;
  ipHash: string;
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

export interface IDailyStore {
  readonly backendLabel: string;
  init(): Promise<void>;
  findAttemptByIp(dateKey: string, ipHash: string): Promise<DailyAttemptRecord | null>;
  saveAttempt(record: Omit<DailyAttemptRecord, 'createdAt'>): Promise<DailyAttemptRecord>;
  getBoardSnapshot(dateKey: string, highlightIpHash?: string): Promise<DailyBoardSnapshot>;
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
    const isLocal =
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
    this.pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }

  async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS daily_attempts (
        date_key TEXT NOT NULL,
        ip_hash TEXT NOT NULL,
        player_name TEXT NOT NULL,
        avatar TEXT NOT NULL,
        guessed BOOLEAN NOT NULL,
        time_ms INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (date_key, ip_hash)
      );
      CREATE INDEX IF NOT EXISTS daily_attempts_board_idx
        ON daily_attempts (date_key, guessed, time_ms ASC, created_at ASC);
    `);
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

  async saveAttempt(record: Omit<DailyAttemptRecord, 'createdAt'>): Promise<DailyAttemptRecord> {
    const nowIso = new Date().toISOString();
    await this.pool.query(
      `INSERT INTO daily_attempts (date_key, ip_hash, player_name, avatar, guessed, time_ms, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (date_key, ip_hash) DO NOTHING`,
      [
        record.dateKey,
        record.ipHash,
        record.playerName,
        record.avatar,
        record.guessed,
        record.timeMs,
        nowIso,
      ]
    );
    const saved = await this.findAttemptByIp(record.dateKey, record.ipHash);
    return saved ?? { ...record, createdAt: nowIso };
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
    await this.pool.end();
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
    this.db().exec(`
      CREATE TABLE IF NOT EXISTS daily_attempts (
        date_key TEXT NOT NULL,
        ip_hash TEXT NOT NULL,
        player_name TEXT NOT NULL,
        avatar TEXT NOT NULL,
        guessed INTEGER NOT NULL,
        time_ms INTEGER,
        created_at TEXT NOT NULL,
        PRIMARY KEY (date_key, ip_hash)
      );
      CREATE INDEX IF NOT EXISTS daily_attempts_board_idx
        ON daily_attempts (date_key, guessed, time_ms ASC, created_at ASC);
    `);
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

  async saveAttempt(record: Omit<DailyAttemptRecord, 'createdAt'>): Promise<DailyAttemptRecord> {
    const nowIso = new Date().toISOString();
    this.db()
      .prepare(
        `INSERT OR IGNORE INTO daily_attempts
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
        nowIso
      );
    const saved = await this.findAttemptByIp(record.dateKey, record.ipHash);
    return saved ?? { ...record, createdAt: nowIso };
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
  const store: IDailyStore = remoteUrl
    ? new PostgresDailyStore(remoteUrl)
    : new SqliteDailyStore(process.env.DAILY_DB_PATH);
  await store.init();
  return store;
}
