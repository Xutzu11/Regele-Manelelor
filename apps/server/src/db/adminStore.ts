import crypto from 'node:crypto';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type { Pool } from 'pg';
import type {
  AdminCompletedGameRecord,
  AdminGamesStatsResponse,
  GameMode,
  PartyDrinkMode,
  ProblemReportRecord,
  ReportCategory,
  ReportContextScreen,
  ReportStatus,
} from '@regele/shared';
import { getSharedPgPool } from './pgPool.js';
import { getBucharestDateKey } from '../game/DailyChallengeService.js';

export interface AdminUserPublic {
  id: number;
  username: string;
  role: string;
}

export interface CreateReportInput {
  category: ReportCategory;
  contextScreen: ReportContextScreen;
  songId: number | null;
  songTitle: string | null;
  songArtist: string | null;
  roomCode: string | null;
  reporterName: string | null;
  details: string | null;
  ipHash: string;
  userAgent: string | null;
}

export interface ReportCounts {
  open: number;
  resolved: number;
  total: number;
}

export interface RecordCompletedGameInput {
  roomCode: string;
  gameMode: GameMode;
  partyDrinkMode: PartyDrinkMode | null;
  roundsPlayed: number;
  playerCount: number;
  players: string[];
  playlistLabel: string | null;
}

export interface IAdminStore {
  readonly backendLabel: string;
  init(): Promise<void>;
  verifyCredentials(username: string, password: string): Promise<AdminUserPublic | null>;
  changePassword(adminId: number, currentPassword: string, newPassword: string): Promise<boolean>;
  createSession(admin: AdminUserPublic): Promise<{ token: string; expiresAt: number }>;
  getSession(token: string): Promise<AdminUserPublic | null>;
  deleteSession(token: string): Promise<void>;
  createReport(input: CreateReportInput): Promise<ProblemReportRecord>;
  listReports(filter?: {
    status?: ReportStatus | 'all';
    category?: ReportCategory | 'all';
    limit?: number;
  }): Promise<ProblemReportRecord[]>;
  getReportCounts(): Promise<ReportCounts>;
  updateReportStatus(
    id: number,
    status: ReportStatus,
    resolvedBy: string
  ): Promise<ProblemReportRecord | null>;
  deleteReport(id: number): Promise<boolean>;
  recordCompletedGame(input: RecordCompletedGameInput): Promise<void>;
  getCompletedGamesHeadlineCounts(): Promise<{ total: number; today: number }>;
  getCompletedGamesStats(limit?: number): Promise<AdminGamesStatsResponse>;
  close(): Promise<void>;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;

function scryptAsync(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export async function hashPasswordAsync(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt)).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export async function verifyPasswordAsync(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = await scryptAsync(password, salt);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function sanitizeText(val: string | null | undefined, maxLen: number): string | null {
  if (!val) return null;
  // Strip null bytes & non-printable control characters
  const cleaned = val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

function getDefaultAdminSeed(): { username: string; password: string; forceSync: boolean } | null {
  const password = (process.env.ADMIN_DEFAULT_PASSWORD || '').trim();
  if (!password) return null;
  const username = (process.env.ADMIN_DEFAULT_USER || 'xutzu').trim().toLowerCase();
  const forceSync =
    process.env.ADMIN_SYNC_PASSWORD === '1' || process.env.ADMIN_SYNC_PASSWORD === 'true';
  return { username, password, forceSync };
}

interface RawReportRow {
  id: number | string;
  category: string;
  context_screen: string;
  song_id: number | string | null;
  song_title: string | null;
  song_artist: string | null;
  room_code: string | null;
  reporter_name: string | null;
  details: string | null;
  user_agent: string | null;
  status: string;
  resolved_by: string | null;
  resolved_at: number | string | null;
  created_at: number | string;
}

function mapReportRow(row: RawReportRow): ProblemReportRecord {
  return {
    id: Number(row.id),
    category: row.category as ReportCategory,
    contextScreen: row.context_screen as ReportContextScreen,
    songId: row.song_id === null || row.song_id === undefined ? null : Number(row.song_id),
    songTitle: row.song_title ?? null,
    songArtist: row.song_artist ?? null,
    roomCode: row.room_code ?? null,
    reporterName: row.reporter_name ?? null,
    details: row.details ?? null,
    userAgent: row.user_agent ?? null,
    status: row.status as ReportStatus,
    resolvedBy: row.resolved_by ?? null,
    resolvedAt: row.resolved_at === null || row.resolved_at === undefined ? null : Number(row.resolved_at),
    createdAt: Number(row.created_at),
  };
}

interface RawCompletedGameRow {
  id: number | string;
  room_code: string;
  game_mode: string;
  party_drink_mode: string | null;
  rounds_played: number | string;
  player_count: number | string;
  players_json: string;
  playlist_label: string | null;
  completed_at: number | string;
}

function mapCompletedGameRow(row: RawCompletedGameRow): AdminCompletedGameRecord {
  let players: string[] = [];
  try {
    const parsed = JSON.parse(row.players_json);
    if (Array.isArray(parsed)) {
      players = parsed.map((p) => String(p)).filter(Boolean);
    }
  } catch {
    players = [];
  }
  return {
    id: Number(row.id),
    roomCode: String(row.room_code),
    gameMode: row.game_mode as GameMode,
    partyDrinkMode: (row.party_drink_mode as PartyDrinkMode | null) ?? null,
    roundsPlayed: Number(row.rounds_played),
    playerCount: Number(row.player_count),
    players,
    playlistLabel: row.playlist_label ?? null,
    completedAt: Number(row.completed_at),
  };
}

function getBucharestStartOfTodayMs(nowMs = Date.now()): number {
  const todayKey = getBucharestDateKey(nowMs);
  let lo = nowMs - 26 * 3_600_000;
  let hi = nowMs;
  for (let i = 0; i < 26; i++) {
    const mid = Math.floor((lo + hi) / 2);
    if (getBucharestDateKey(mid) === todayKey) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }
  return hi;
}

/**
 * Remote PostgreSQL Admin & Reports Store (Neon / any Postgres).
 * All queries are 100% parameterized ($1, $2, ...).
 */
class PostgresAdminStore implements IAdminStore {
  readonly backendLabel = 'PostgreSQL (remote)';
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = getSharedPgPool(connectionString);
  }

  async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id SERIAL PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'admin',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS admin_sessions (
        token_hash TEXT PRIMARY KEY,
        admin_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
        username TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'admin',
        created_at BIGINT NOT NULL,
        expires_at BIGINT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS admin_sessions_expires_idx ON admin_sessions (expires_at);

      CREATE TABLE IF NOT EXISTS problem_reports (
        id SERIAL PRIMARY KEY,
        category TEXT NOT NULL,
        context_screen TEXT NOT NULL,
        song_id INTEGER,
        song_title TEXT,
        song_artist TEXT,
        room_code TEXT,
        reporter_name TEXT,
        details TEXT,
        ip_hash TEXT NOT NULL,
        user_agent TEXT,
        status TEXT NOT NULL DEFAULT 'open',
        resolved_by TEXT,
        resolved_at BIGINT,
        created_at BIGINT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS problem_reports_status_created_idx
        ON problem_reports (status, created_at DESC);

      CREATE TABLE IF NOT EXISTS completed_games (
        id SERIAL PRIMARY KEY,
        room_code TEXT NOT NULL,
        game_mode TEXT NOT NULL,
        party_drink_mode TEXT,
        rounds_played INTEGER NOT NULL,
        player_count INTEGER NOT NULL,
        players_json TEXT NOT NULL,
        playlist_label TEXT,
        completed_at BIGINT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS completed_games_completed_at_idx
        ON completed_games (completed_at DESC);
    `);

    const seed = getDefaultAdminSeed();
    if (seed) {
      const existing = await this.pool.query(
        'SELECT id FROM admin_users WHERE username = $1',
        [seed.username]
      );
      if (existing.rows.length === 0) {
        const pwHash = await hashPasswordAsync(seed.password);
        await this.pool.query(
          `INSERT INTO admin_users (username, password_hash, role)
           VALUES ($1, $2, 'admin')
           ON CONFLICT (username) DO NOTHING`,
          [seed.username, pwHash]
        );
      } else if (seed.forceSync) {
        const pwHash = await hashPasswordAsync(seed.password);
        const adminId = Number(existing.rows[0].id);
        await this.pool.query('UPDATE admin_users SET password_hash = $1 WHERE id = $2', [
          pwHash,
          adminId,
        ]);
        await this.pool.query('DELETE FROM admin_sessions WHERE admin_id = $1', [adminId]);
      }
    }
  }

  async verifyCredentials(username: string, password: string): Promise<AdminUserPublic | null> {
    const normUser = username.trim().toLowerCase();
    const res = await this.pool.query(
      'SELECT id, username, password_hash, role FROM admin_users WHERE username = $1',
      [normUser]
    );
    const row = res.rows[0] as
      | { id: number; username: string; password_hash: string; role: string }
      | undefined;
    if (!row) {
      // Constant-time dummy scrypt to prevent username enumeration via timing
      await verifyPasswordAsync(password, 'scrypt$00000000000000000000000000000000$' + '0'.repeat(128));
      return null;
    }
    if (!(await verifyPasswordAsync(password, row.password_hash))) return null;
    return { id: Number(row.id), username: row.username, role: row.role };
  }

  async changePassword(
    adminId: number,
    currentPassword: string,
    newPassword: string
  ): Promise<boolean> {
    const res = await this.pool.query(
      'SELECT password_hash FROM admin_users WHERE id = $1',
      [adminId]
    );
    const row = res.rows[0] as { password_hash: string } | undefined;
    if (!row || !(await verifyPasswordAsync(currentPassword, row.password_hash))) return false;
    const nextHash = await hashPasswordAsync(newPassword);
    await this.pool.query('UPDATE admin_users SET password_hash = $1 WHERE id = $2', [
      nextHash,
      adminId,
    ]);
    await this.pool.query('DELETE FROM admin_sessions WHERE admin_id = $1', [adminId]);
    return true;
  }

  async createSession(admin: AdminUserPublic): Promise<{ token: string; expiresAt: number }> {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(token);
    const now = Date.now();
    const expiresAt = now + SESSION_TTL_MS;

    await this.pool.query('DELETE FROM admin_sessions WHERE expires_at < $1', [now]);
    await this.pool.query(
      `INSERT INTO admin_sessions (token_hash, admin_id, username, role, created_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [tokenHash, admin.id, admin.username, admin.role, now, expiresAt]
    );
    return { token, expiresAt };
  }

  async getSession(token: string): Promise<AdminUserPublic | null> {
    if (!token || token.length < 32) return null;
    const tokenHash = hashSessionToken(token);
    const now = Date.now();
    const res = await this.pool.query(
      `SELECT admin_id, username, role, expires_at
       FROM admin_sessions
       WHERE token_hash = $1 AND expires_at > $2`,
      [tokenHash, now]
    );
    const row = res.rows[0] as
      | { admin_id: number; username: string; role: string; expires_at: string }
      | undefined;
    if (!row) return null;
    return { id: Number(row.admin_id), username: row.username, role: row.role };
  }

  async deleteSession(token: string): Promise<void> {
    if (!token) return;
    await this.pool.query('DELETE FROM admin_sessions WHERE token_hash = $1', [
      hashSessionToken(token),
    ]);
  }

  async createReport(input: CreateReportInput): Promise<ProblemReportRecord> {
    const now = Date.now();
    const res = await this.pool.query(
      `INSERT INTO problem_reports (
         category, context_screen, song_id, song_title, song_artist,
         room_code, reporter_name, details, ip_hash, user_agent, status, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'open', $11)
       RETURNING id, category, context_screen, song_id, song_title, song_artist,
                 room_code, reporter_name, details, user_agent, status,
                 resolved_by, resolved_at, created_at`,
      [
        input.category,
        input.contextScreen,
        input.songId,
        sanitizeText(input.songTitle, 160),
        sanitizeText(input.songArtist, 160),
        sanitizeText(input.roomCode, 12),
        sanitizeText(input.reporterName, 40),
        sanitizeText(input.details, 240),
        input.ipHash,
        sanitizeText(input.userAgent, 180),
        now,
      ]
    );
    return mapReportRow(res.rows[0] as RawReportRow);
  }

  async listReports(filter?: {
    status?: ReportStatus | 'all';
    category?: ReportCategory | 'all';
    limit?: number;
  }): Promise<ProblemReportRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filter?.status && filter.status !== 'all') {
      params.push(filter.status);
      clauses.push(`status = $${params.length}`);
    }
    if (filter?.category && filter.category !== 'all') {
      params.push(filter.category);
      clauses.push(`category = $${params.length}`);
    }

    const limit = Math.min(200, Math.max(1, filter?.limit ?? 100));
    params.push(limit);

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT id, category, context_screen, song_id, song_title, song_artist,
              room_code, reporter_name, details, user_agent, status,
              resolved_by, resolved_at, created_at
       FROM problem_reports
       ${whereSql}
       ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END ASC, created_at DESC
       LIMIT $${params.length}`,
      params
    );
    return (res.rows as RawReportRow[]).map(mapReportRow);
  }

  async getReportCounts(): Promise<ReportCounts> {
    const res = await this.pool.query(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status = 'open') AS open_count,
        COUNT(*) FILTER (WHERE status = 'resolved') AS resolved_count
      FROM problem_reports
    `);
    const row = res.rows[0] as { total: string; open_count: string; resolved_count: string };
    return {
      open: Number(row?.open_count || 0),
      resolved: Number(row?.resolved_count || 0),
      total: Number(row?.total || 0),
    };
  }

  async updateReportStatus(
    id: number,
    status: ReportStatus,
    resolvedBy: string
  ): Promise<ProblemReportRecord | null> {
    const resolvedAt = status === 'resolved' ? Date.now() : null;
    const by = status === 'resolved' ? resolvedBy : null;
    const res = await this.pool.query(
      `UPDATE problem_reports
       SET status = $1, resolved_by = $2, resolved_at = $3
       WHERE id = $4
       RETURNING id, category, context_screen, song_id, song_title, song_artist,
                 room_code, reporter_name, details, user_agent, status,
                 resolved_by, resolved_at, created_at`,
      [status, by, resolvedAt, id]
    );
    if (!res.rows[0]) return null;
    return mapReportRow(res.rows[0] as RawReportRow);
  }

  async deleteReport(id: number): Promise<boolean> {
    const res = await this.pool.query('DELETE FROM problem_reports WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async recordCompletedGame(input: RecordCompletedGameInput): Promise<void> {
    const cleanPlayers = input.players
      .map((p) => sanitizeText(p, 24))
      .filter((p): p is string => Boolean(p));
    await this.pool.query(
      `INSERT INTO completed_games
        (room_code, game_mode, party_drink_mode, rounds_played, player_count, players_json, playlist_label, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        sanitizeText(input.roomCode, 12) || '----',
        input.gameMode,
        input.gameMode === 'party' ? input.partyDrinkMode || 'drinking' : null,
        Math.max(1, Math.floor(input.roundsPlayed)),
        Math.max(1, Math.floor(input.playerCount)),
        JSON.stringify(cleanPlayers),
        sanitizeText(input.playlistLabel, 120),
        Date.now(),
      ]
    );
  }

  async getCompletedGamesHeadlineCounts(): Promise<{ total: number; today: number }> {
    const todayStartMs = getBucharestStartOfTodayMs();
    const res = await this.pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE completed_at >= $1)::int AS today
       FROM completed_games`,
      [todayStartMs]
    );
    const row = res.rows[0] as { total?: number; today?: number } | undefined;
    return { total: Number(row?.total || 0), today: Number(row?.today || 0) };
  }

  async getCompletedGamesStats(limit = 50): Promise<AdminGamesStatsResponse> {
    const safeLimit = Math.min(200, Math.max(1, Math.floor(limit)));
    const todayStartMs = getBucharestStartOfTodayMs();
    const last7StartMs = Date.now() - 7 * 86_400_000;

    const [aggRes, recentRes] = await Promise.all([
      this.pool.query(
        `SELECT
           COUNT(*)::int AS total_games,
           COUNT(*) FILTER (WHERE completed_at >= $1)::int AS today_games,
           COUNT(*) FILTER (WHERE completed_at >= $2)::int AS last7_games,
           COALESCE(AVG(player_count), 0)::float AS avg_players,
           COALESCE(AVG(rounds_played), 0)::float AS avg_rounds,
           COUNT(*) FILTER (WHERE game_mode = 'classic')::int AS classic_cnt,
           COUNT(*) FILTER (WHERE game_mode = 'chaotic')::int AS chaotic_cnt,
           COUNT(*) FILTER (WHERE game_mode = 'party' AND COALESCE(party_drink_mode, 'drinking') = 'drinking')::int AS party_drink_cnt,
           COUNT(*) FILTER (WHERE game_mode = 'party' AND party_drink_mode = 'points')::int AS party_points_cnt
         FROM completed_games`,
        [todayStartMs, last7StartMs]
      ),
      this.pool.query(
        `SELECT id, room_code, game_mode, party_drink_mode, rounds_played,
                player_count, players_json, playlist_label, completed_at
         FROM completed_games
         ORDER BY completed_at DESC, id DESC
         LIMIT $1`,
        [safeLimit]
      ),
    ]);

    const a = aggRes.rows[0] ?? {};
    return {
      totalGames: Number(a.total_games || 0),
      todayGames: Number(a.today_games || 0),
      last7DaysGames: Number(a.last7_games || 0),
      avgPlayers: Math.round(Number(a.avg_players || 0) * 10) / 10,
      avgRounds: Math.round(Number(a.avg_rounds || 0) * 10) / 10,
      byMode: {
        classic: Number(a.classic_cnt || 0),
        chaotic: Number(a.chaotic_cnt || 0),
        partyDrinking: Number(a.party_drink_cnt || 0),
        partyPoints: Number(a.party_points_cnt || 0),
      },
      recentGames: recentRes.rows.map((r) => mapCompletedGameRow(r as RawCompletedGameRow)),
    };
  }

  async close(): Promise<void> {
    // Shared pool lifecycle is managed by closeSharedPgPools()
  }
}

function resolveLocalAdminDbPath(): string {
  const configured = process.env.DAILY_DB_PATH || process.env.DAILY_SQLITE_PATH || './data/daily.db';
  if (path.isAbsolute(configured)) return configured;
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('apps', 'server'))) {
    return path.resolve(cwd, '..', '..', configured);
  }
  return path.resolve(cwd, configured);
}

/**
 * Local SQLite Admin & Reports Store (used automatically when DATABASE_URL is unset).
 * All queries are 100% parameterized (?).
 */
export class SqliteAdminStore implements IAdminStore {
  readonly backendLabel = 'SQLite (local)';
  private readonly sqlite: Database.Database;

  constructor(customPath?: string) {
    const dbPath = customPath || resolveLocalAdminDbPath();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.sqlite = new Database(dbPath);
    this.sqlite.pragma('journal_mode = WAL');
    this.sqlite.pragma('foreign_keys = ON');
  }

  async init(): Promise<void> {
    this.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'admin',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admin_sessions (
        token_hash TEXT PRIMARY KEY,
        admin_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
        username TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'admin',
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS admin_sessions_expires_idx ON admin_sessions (expires_at);

      CREATE TABLE IF NOT EXISTS problem_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category TEXT NOT NULL,
        context_screen TEXT NOT NULL,
        song_id INTEGER,
        song_title TEXT,
        song_artist TEXT,
        room_code TEXT,
        reporter_name TEXT,
        details TEXT,
        ip_hash TEXT NOT NULL,
        user_agent TEXT,
        status TEXT NOT NULL DEFAULT 'open',
        resolved_by TEXT,
        resolved_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS problem_reports_status_created_idx
        ON problem_reports (status, created_at DESC);

      CREATE TABLE IF NOT EXISTS completed_games (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_code TEXT NOT NULL,
        game_mode TEXT NOT NULL,
        party_drink_mode TEXT,
        rounds_played INTEGER NOT NULL,
        player_count INTEGER NOT NULL,
        players_json TEXT NOT NULL,
        playlist_label TEXT,
        completed_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS completed_games_completed_at_idx
        ON completed_games (completed_at DESC);
    `);

    const seed = getDefaultAdminSeed();
    if (seed) {
      const existing = this.sqlite
        .prepare('SELECT id FROM admin_users WHERE username = ?')
        .get(seed.username) as { id: number } | undefined;
      if (!existing) {
        const pwHash = await hashPasswordAsync(seed.password);
        this.sqlite
          .prepare(
            `INSERT OR IGNORE INTO admin_users (username, password_hash, role, created_at)
             VALUES (?, ?, 'admin', ?)`
          )
          .run(seed.username, pwHash, new Date().toISOString());
      } else if (seed.forceSync) {
        const pwHash = await hashPasswordAsync(seed.password);
        this.sqlite
          .prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?')
          .run(pwHash, existing.id);
        this.sqlite.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(existing.id);
      }
    }
  }

  async verifyCredentials(username: string, password: string): Promise<AdminUserPublic | null> {
    const normUser = username.trim().toLowerCase();
    const row = this.sqlite
      .prepare('SELECT id, username, password_hash, role FROM admin_users WHERE username = ?')
      .get(normUser) as
      | { id: number; username: string; password_hash: string; role: string }
      | undefined;
    if (!row) {
      await verifyPasswordAsync(password, 'scrypt$00000000000000000000000000000000$' + '0'.repeat(128));
      return null;
    }
    if (!(await verifyPasswordAsync(password, row.password_hash))) return null;
    return { id: row.id, username: row.username, role: row.role };
  }

  async changePassword(
    adminId: number,
    currentPassword: string,
    newPassword: string
  ): Promise<boolean> {
    const row = this.sqlite
      .prepare('SELECT password_hash FROM admin_users WHERE id = ?')
      .get(adminId) as { password_hash: string } | undefined;
    if (!row || !(await verifyPasswordAsync(currentPassword, row.password_hash))) return false;
    const nextHash = await hashPasswordAsync(newPassword);
    this.sqlite
      .prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?')
      .run(nextHash, adminId);
    this.sqlite.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(adminId);
    return true;
  }

  async createSession(admin: AdminUserPublic): Promise<{ token: string; expiresAt: number }> {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(token);
    const now = Date.now();
    const expiresAt = now + SESSION_TTL_MS;

    this.sqlite.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').run(now);
    this.sqlite
      .prepare(
        `INSERT INTO admin_sessions (token_hash, admin_id, username, role, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(tokenHash, admin.id, admin.username, admin.role, now, expiresAt);
    return { token, expiresAt };
  }

  async getSession(token: string): Promise<AdminUserPublic | null> {
    if (!token || token.length < 32) return null;
    const row = this.sqlite
      .prepare(
        `SELECT admin_id, username, role
         FROM admin_sessions
         WHERE token_hash = ? AND expires_at > ?`
      )
      .get(hashSessionToken(token), Date.now()) as
      | { admin_id: number; username: string; role: string }
      | undefined;
    if (!row) return null;
    return { id: row.admin_id, username: row.username, role: row.role };
  }

  async deleteSession(token: string): Promise<void> {
    if (!token) return;
    this.sqlite
      .prepare('DELETE FROM admin_sessions WHERE token_hash = ?')
      .run(hashSessionToken(token));
  }

  async createReport(input: CreateReportInput): Promise<ProblemReportRecord> {
    const now = Date.now();
    const info = this.sqlite
      .prepare(
        `INSERT INTO problem_reports (
           category, context_screen, song_id, song_title, song_artist,
           room_code, reporter_name, details, ip_hash, user_agent, status, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`
      )
      .run(
        input.category,
        input.contextScreen,
        input.songId,
        sanitizeText(input.songTitle, 160),
        sanitizeText(input.songArtist, 160),
        sanitizeText(input.roomCode, 12),
        sanitizeText(input.reporterName, 40),
        sanitizeText(input.details, 240),
        input.ipHash,
        sanitizeText(input.userAgent, 180),
        now
      );

    const row = this.sqlite
      .prepare(
        `SELECT id, category, context_screen, song_id, song_title, song_artist,
                room_code, reporter_name, details, user_agent, status,
                resolved_by, resolved_at, created_at
         FROM problem_reports WHERE id = ?`
      )
      .get(Number(info.lastInsertRowid)) as RawReportRow;
    return mapReportRow(row);
  }

  async listReports(filter?: {
    status?: ReportStatus | 'all';
    category?: ReportCategory | 'all';
    limit?: number;
  }): Promise<ProblemReportRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filter?.status && filter.status !== 'all') {
      clauses.push('status = ?');
      params.push(filter.status);
    }
    if (filter?.category && filter.category !== 'all') {
      clauses.push('category = ?');
      params.push(filter.category);
    }

    const limit = Math.min(200, Math.max(1, filter?.limit ?? 100));
    params.push(limit);

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.sqlite
      .prepare(
        `SELECT id, category, context_screen, song_id, song_title, song_artist,
                room_code, reporter_name, details, user_agent, status,
                resolved_by, resolved_at, created_at
         FROM problem_reports
         ${whereSql}
         ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END ASC, created_at DESC
         LIMIT ?`
      )
      .all(...params) as RawReportRow[];
    return rows.map(mapReportRow);
  }

  async getReportCounts(): Promise<ReportCounts> {
    const row = this.sqlite
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_count,
           SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved_count
         FROM problem_reports`
      )
      .get() as { total: number; open_count: number | null; resolved_count: number | null };
    return {
      open: Number(row?.open_count || 0),
      resolved: Number(row?.resolved_count || 0),
      total: Number(row?.total || 0),
    };
  }

  async updateReportStatus(
    id: number,
    status: ReportStatus,
    resolvedBy: string
  ): Promise<ProblemReportRecord | null> {
    const resolvedAt = status === 'resolved' ? Date.now() : null;
    const by = status === 'resolved' ? resolvedBy : null;
    const res = this.sqlite
      .prepare(
        `UPDATE problem_reports
         SET status = ?, resolved_by = ?, resolved_at = ?
         WHERE id = ?`
      )
      .run(status, by, resolvedAt, id);
    if (res.changes === 0) return null;

    const row = this.sqlite
      .prepare(
        `SELECT id, category, context_screen, song_id, song_title, song_artist,
                room_code, reporter_name, details, user_agent, status,
                resolved_by, resolved_at, created_at
         FROM problem_reports WHERE id = ?`
      )
      .get(id) as RawReportRow | undefined;
    return row ? mapReportRow(row) : null;
  }

  async deleteReport(id: number): Promise<boolean> {
    const res = this.sqlite.prepare('DELETE FROM problem_reports WHERE id = ?').run(id);
    return res.changes > 0;
  }

  async recordCompletedGame(input: RecordCompletedGameInput): Promise<void> {
    const cleanPlayers = input.players
      .map((p) => sanitizeText(p, 24))
      .filter((p): p is string => Boolean(p));
    this.sqlite
      .prepare(
        `INSERT INTO completed_games
          (room_code, game_mode, party_drink_mode, rounds_played, player_count, players_json, playlist_label, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        sanitizeText(input.roomCode, 12) || '----',
        input.gameMode,
        input.gameMode === 'party' ? input.partyDrinkMode || 'drinking' : null,
        Math.max(1, Math.floor(input.roundsPlayed)),
        Math.max(1, Math.floor(input.playerCount)),
        JSON.stringify(cleanPlayers),
        sanitizeText(input.playlistLabel, 120),
        Date.now()
      );
  }

  async getCompletedGamesHeadlineCounts(): Promise<{ total: number; today: number }> {
    const todayStartMs = getBucharestStartOfTodayMs();
    const row = this.sqlite
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN completed_at >= ? THEN 1 ELSE 0 END) AS today
         FROM completed_games`
      )
      .get(todayStartMs) as { total?: number; today?: number | null } | undefined;
    return { total: Number(row?.total || 0), today: Number(row?.today || 0) };
  }

  async getCompletedGamesStats(limit = 50): Promise<AdminGamesStatsResponse> {
    const safeLimit = Math.min(200, Math.max(1, Math.floor(limit)));
    const todayStartMs = getBucharestStartOfTodayMs();
    const last7StartMs = Date.now() - 7 * 86_400_000;

    const a = this.sqlite
      .prepare(
        `SELECT
           COUNT(*) AS total_games,
           SUM(CASE WHEN completed_at >= ? THEN 1 ELSE 0 END) AS today_games,
           SUM(CASE WHEN completed_at >= ? THEN 1 ELSE 0 END) AS last7_games,
           COALESCE(AVG(player_count), 0) AS avg_players,
           COALESCE(AVG(rounds_played), 0) AS avg_rounds,
           SUM(CASE WHEN game_mode = 'classic' THEN 1 ELSE 0 END) AS classic_cnt,
           SUM(CASE WHEN game_mode = 'chaotic' THEN 1 ELSE 0 END) AS chaotic_cnt,
           SUM(CASE WHEN game_mode = 'party' AND COALESCE(party_drink_mode, 'drinking') = 'drinking' THEN 1 ELSE 0 END) AS party_drink_cnt,
           SUM(CASE WHEN game_mode = 'party' AND party_drink_mode = 'points' THEN 1 ELSE 0 END) AS party_points_cnt
         FROM completed_games`
      )
      .get(todayStartMs, last7StartMs) as Record<string, number | null>;

    const rows = this.sqlite
      .prepare(
        `SELECT id, room_code, game_mode, party_drink_mode, rounds_played,
                player_count, players_json, playlist_label, completed_at
         FROM completed_games
         ORDER BY completed_at DESC, id DESC
         LIMIT ?`
      )
      .all(safeLimit) as RawCompletedGameRow[];

    return {
      totalGames: Number(a?.total_games || 0),
      todayGames: Number(a?.today_games || 0),
      last7DaysGames: Number(a?.last7_games || 0),
      avgPlayers: Math.round(Number(a?.avg_players || 0) * 10) / 10,
      avgRounds: Math.round(Number(a?.avg_rounds || 0) * 10) / 10,
      byMode: {
        classic: Number(a?.classic_cnt || 0),
        chaotic: Number(a?.chaotic_cnt || 0),
        partyDrinking: Number(a?.party_drink_cnt || 0),
        partyPoints: Number(a?.party_points_cnt || 0),
      },
      recentGames: rows.map(mapCompletedGameRow),
    };
  }

  async close(): Promise<void> {
    this.sqlite.close();
  }
}

export async function createAdminStore(): Promise<IAdminStore> {
  const pgUrl = (process.env.DAILY_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  if (pgUrl) {
    const pgStore = new PostgresAdminStore(pgUrl);
    await pgStore.init();
    console.log('🛡️  Admin & Reports store: PostgreSQL remote conectat');
    return pgStore;
  }

  const sqliteStore = new SqliteAdminStore();
  await sqliteStore.init();
  console.log('🛡️  Admin & Reports store: SQLite local (setează DATABASE_URL pentru remote DB)');
  return sqliteStore;
}
