import crypto from 'node:crypto';
import {
  evaluateSongGuess,
  type DailyGuessResponse,
  type DailyResultPayload,
  type DailySongReveal,
  type DailyStartResponse,
  type DailyStatusResponse,
} from '@regele/shared';
import type { CatalogRepository, CatalogSong } from '../db/index.js';
import type { DailyAttemptRecord, IDailyStore } from '../db/dailyStore.js';
import type { AudioPreviewResolver } from '../services/audioResolver.js';

const DAILY_DURATION_MS = 30_000;
const NETWORK_GRACE_MS = 1_500;
const LAUNCH_DATE_UTC = Date.UTC(2026, 11, 18); // 2026-12-18 => Day #1
const BUCHAREST_TZ = 'Europe/Bucharest';

interface ActiveDailySession {
  token: string;
  dateKey: string;
  ipHash: string;
  playerName: string;
  avatar: string;
  startedAt: number;
  endsAt: number;
  expireTimer?: ReturnType<typeof setTimeout>;
}

interface ResolvedDailyTrack {
  dateKey: string;
  song: CatalogSong;
  audioUrl: string;
  coverUrl: string | null;
  resolvedAt: number;
}

const bucharestFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUCHAREST_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getBucharestDateKey(nowMs = Date.now()): string {
  return bucharestFormatter.format(new Date(nowMs));
}

export function getDayNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return 1;
  const diffDays = Math.round((Date.UTC(y, m - 1, d) - LAUNCH_DATE_UTC) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

/**
 * Computes exact Unix timestamp (ms) of next 00:00:00 in Europe/Bucharest (DST-safe).
 */
export function getNextBucharestMidnightMs(nowMs = Date.now()): number {
  const todayKey = getBucharestDateKey(nowMs);
  let lo = nowMs;
  let hi = nowMs + 26 * 3_600_000;
  // Binary search to ~1s precision (25 iterations)
  for (let i = 0; i < 26; i++) {
    const mid = Math.floor((lo + hi) / 2);
    if (getBucharestDateKey(mid) === todayKey) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return hi;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashClientIp(rawIp: string): string {
  const salt = process.env.DAILY_IP_SALT || 'regele-manelelor-daily-v1';
  return crypto
    .createHmac('sha256', salt)
    .update(rawIp.trim().toLowerCase())
    .digest('hex')
    .slice(0, 32);
}

export function extractClientIp(
  headers: Record<string, string | string[] | undefined>,
  fallbackIp?: string
): string {
  const pickFirst = (val: string | string[] | undefined): string | null => {
    if (!val) return null;
    const raw = Array.isArray(val) ? val[0] : val;
    const first = raw?.split(',')[0]?.trim();
    return first || null;
  };

  return (
    pickFirst(headers['fly-client-ip']) ||
    pickFirst(headers['cf-connecting-ip']) ||
    pickFirst(headers['x-forwarded-for']) ||
    fallbackIp ||
    '127.0.0.1'
  );
}

export class DailyChallengeService {
  // Keyed by ipHash (one active session at a time per IP, safe across midnight rollover!)
  private readonly activeSessions = new Map<string, ActiveDailySession>();
  private readonly cachedTracks = new Map<string, ResolvedDailyTrack>();
  private readonly inFlightTracks = new Map<string, Promise<ResolvedDailyTrack>>();
  private shuffledPool: CatalogSong[] | null = null;

  constructor(
    private readonly catalog: CatalogRepository,
    private readonly resolver: AudioPreviewResolver,
    private readonly store: IDailyStore
  ) {}

  private getShuffledHitsPool(): CatalogSong[] {
    if (this.shuffledPool && this.shuffledPool.length > 0) {
      return this.shuffledPool;
    }

    // Pull Top 400 authentic weighted hits (7-tier artist weighting keeps Maneaua Zilei 100% top manele!)
    const top400 = this.catalog.getTopSongs(400);
    if (top400.length <= 1) {
      this.shuffledPool = top400;
      return top400;
    }

    // Stable deterministic Fisher-Yates shuffle sorted by ID first so the daily sequence stays consistent
    const pool = [...top400].sort((a, b) => a.id - b.id);
    const rng = mulberry32(0x52454740);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    this.shuffledPool = pool;
    return this.shuffledPool;
  }

  private async getResolvedDailyTrack(dateKey: string): Promise<ResolvedDailyTrack> {
    // Reuse resolved track for same day while preview URL is fresh (< 8 min)
    const cached = this.cachedTracks.get(dateKey);
    if (cached && Date.now() - cached.resolvedAt < 8 * 60_000) {
      return cached;
    }

    // Deduplicate concurrent resolutions (e.g. multiple players starting at the exact same second)
    const inFlight = this.inFlightTracks.get(dateKey);
    if (inFlight) return inFlight;

    const promise = this.resolveDailyTrackUncached(dateKey, cached).finally(() => {
      this.inFlightTracks.delete(dateKey);
    });
    this.inFlightTracks.set(dateKey, promise);
    return promise;
  }

  private async resolveDailyTrackUncached(
    dateKey: string,
    previousCached?: ResolvedDailyTrack
  ): Promise<ResolvedDailyTrack> {
    const pool = this.getShuffledHitsPool();
    if (pool.length === 0) {
      throw new Error('Nu există piese disponibile pentru Maneaua Zilei.');
    }

    // Keep the exact same song if we only need to refresh its expiring Deezer audio URL
    if (previousCached && previousCached.dateKey === dateKey) {
      const refreshed = await this.resolver.resolve(previousCached.song);
      if (refreshed) {
        const updated: ResolvedDailyTrack = {
          dateKey,
          song: previousCached.song,
          audioUrl: refreshed.url,
          coverUrl: refreshed.coverUrl || previousCached.song.coverUrl,
          resolvedAt: Date.now(),
        };
        this.cachedTracks.set(dateKey, updated);
        return updated;
      }
    }

    const dayNum = getDayNumber(dateKey);
    const startIdx = (dayNum - 1) % pool.length;

    for (let offset = 0; offset < Math.min(20, pool.length); offset++) {
      const candidate = pool[(startIdx + offset) % pool.length];
      const resolved = await this.resolver.resolve(candidate);
      if (resolved) {
        const entry: ResolvedDailyTrack = {
          dateKey,
          song: candidate,
          audioUrl: resolved.url,
          coverUrl: resolved.coverUrl || candidate.coverUrl,
          resolvedAt: Date.now(),
        };
        // Keep cache bounded to recent 3 days
        if (this.cachedTracks.size > 3) {
          const oldestKey = this.cachedTracks.keys().next().value;
          if (oldestKey) this.cachedTracks.delete(oldestKey);
        }
        this.cachedTracks.set(dateKey, entry);
        return entry;
      }
    }

    throw new Error('Nu am putut încărca previzualizarea audio pentru Maneaua Zilei.');
  }

  private clearActiveSession(ipHash: string) {
    const s = this.activeSessions.get(ipHash);
    if (s?.expireTimer) {
      clearTimeout(s.expireTimer);
    }
    this.activeSessions.delete(ipHash);
  }

  private scheduleSessionAutoFinalize(session: ActiveDailySession) {
    const waitMs = Math.max(500, session.endsAt + NETWORK_GRACE_MS + 500 - Date.now());
    session.expireTimer = setTimeout(() => {
      const current = this.activeSessions.get(session.ipHash);
      if (!current || current.token !== session.token) return;
      this.activeSessions.delete(session.ipHash);
      void this.store
        .saveAttempt({
          dateKey: current.dateKey,
          ipHash: current.ipHash,
          playerName: current.playerName,
          avatar: current.avatar,
          guessed: false,
          timeMs: null,
        })
        .catch(() => {});
    }, waitMs);
    session.expireTimer.unref?.();
  }

  private toSongReveal(track: ResolvedDailyTrack): DailySongReveal {
    return {
      title: track.song.title,
      artistDisplay: track.song.artistDisplay,
      releaseYear: track.song.releaseYear,
      coverUrl: track.coverUrl || track.song.coverUrl,
    };
  }

  private async buildResultPayload(
    dateKey: string,
    attempt: DailyAttemptRecord,
    ipHash: string
  ): Promise<DailyResultPayload> {
    const [track, board] = await Promise.all([
      this.getResolvedDailyTrack(dateKey),
      this.store.getBoardSnapshot(dateKey, ipHash),
    ]);

    return {
      dateKey,
      dayNumber: getDayNumber(dateKey),
      nextResetAt: getNextBucharestMidnightMs(),
      song: this.toSongReveal(track),
      attempt: {
        playerName: attempt.playerName,
        avatar: attempt.avatar,
        guessed: attempt.guessed,
        timeMs: attempt.timeMs,
        rank: board.userRank,
      },
      stats: board.stats,
      top5: board.top5,
    };
  }

  /**
   * Auto-finalizes an expired in-memory session if the user started and closed the tab.
   */
  private async finalizeIfSessionExpired(
    dateKey: string,
    ipHash: string
  ): Promise<DailyAttemptRecord | null> {
    const active = this.activeSessions.get(ipHash);
    if (!active || active.dateKey !== dateKey) return null;

    if (Date.now() > active.endsAt + NETWORK_GRACE_MS) {
      this.clearActiveSession(ipHash);
      return this.store.saveAttempt({
        dateKey,
        ipHash,
        playerName: active.playerName,
        avatar: active.avatar,
        guessed: false,
        timeMs: null,
      });
    }
    return null;
  }

  async getStatus(ipHash: string): Promise<DailyStatusResponse> {
    const dateKey = getBucharestDateKey();

    let existing = await this.store.findAttemptByIp(dateKey, ipHash);
    if (!existing) {
      existing = await this.finalizeIfSessionExpired(dateKey, ipHash);
    }

    if (existing) {
      const result = await this.buildResultPayload(dateKey, existing, ipHash);
      return {
        dateKey,
        dayNumber: result.dayNumber,
        nextResetAt: result.nextResetAt,
        alreadyPlayed: true,
        stats: result.stats,
        result,
      };
    }

    // Pre-warm today's Deezer preview link silently in server RAM so /api/daily/start is instant (~25ms)
    void this.getResolvedDailyTrack(dateKey).catch(() => {});

    const board = await this.store.getBoardSnapshot(dateKey);
    return {
      dateKey,
      dayNumber: getDayNumber(dateKey),
      nextResetAt: getNextBucharestMidnightMs(),
      alreadyPlayed: false,
      stats: board.stats,
    };
  }

  async start(ipHash: string, playerName: string, avatar: string): Promise<DailyStartResponse> {
    const dateKey = getBucharestDateKey();

    let existing = await this.store.findAttemptByIp(dateKey, ipHash);
    if (!existing) {
      existing = await this.finalizeIfSessionExpired(dateKey, ipHash);
    }
    if (existing) {
      const result = await this.buildResultPayload(dateKey, existing, ipHash);
      return { alreadyPlayed: true, result };
    }

    const track = await this.getResolvedDailyTrack(dateKey);

    // Re-check after async track resolve to guard against concurrent double-start from two tabs!
    const existingAfterAwait = await this.store.findAttemptByIp(dateKey, ipHash);
    if (existingAfterAwait) {
      const result = await this.buildResultPayload(dateKey, existingAfterAwait, ipHash);
      return { alreadyPlayed: true, result };
    }

    const now = Date.now();
    let session = this.activeSessions.get(ipHash);
    if (session && session.dateKey !== dateKey) {
      // Previous day's session expired cleanly — start fresh for the new day
      this.clearActiveSession(ipHash);
      session = undefined;
    }

    if (!session) {
      session = {
        token: crypto.randomBytes(16).toString('hex'),
        dateKey,
        ipHash,
        playerName: playerName.trim().slice(0, 20),
        avatar,
        startedAt: now,
        endsAt: now + DAILY_DURATION_MS,
      };
      this.activeSessions.set(ipHash, session);
      this.scheduleSessionAutoFinalize(session);
    }

    const elapsedSec = Math.max(0, Math.min(28, (now - session.startedAt) / 1000));

    return {
      alreadyPlayed: false,
      session: {
        token: session.token,
        dateKey,
        dayNumber: getDayNumber(dateKey),
        audioUrl: track.audioUrl,
        audioOffsetSec: elapsedSec > 1 ? elapsedSec : 0,
        durationMs: DAILY_DURATION_MS,
        startedAt: session.startedAt,
        endsAt: session.endsAt,
        serverNow: now,
      },
    };
  }

  async submitGuess(ipHash: string, token: string, guess: string): Promise<DailyGuessResponse> {
    const activeSession = this.activeSessions.get(ipHash);
    // Use active session's dateKey so midnight rollover mid-round (23:59:50 -> 00:00:05) never breaks submission!
    const dateKey =
      activeSession && activeSession.token === token
        ? activeSession.dateKey
        : getBucharestDateKey();

    const existing = await this.store.findAttemptByIp(dateKey, ipHash);
    if (existing) {
      this.clearActiveSession(ipHash);
      const result = await this.buildResultPayload(dateKey, existing, ipHash);
      return {
        evaluation: {
          status: existing.guessed ? 'correct' : 'wrong',
          score: existing.guessed ? 1 : 0,
          message: 'Ai jucat deja azi!',
        },
        finished: true,
        result,
      };
    }

    if (!activeSession || activeSession.token !== token) {
      throw new Error('Sesiunea zilnică nu este activă. Încearcă din nou.');
    }

    const now = Date.now();
    if (now > activeSession.endsAt + NETWORK_GRACE_MS) {
      this.clearActiveSession(ipHash);
      const saved = await this.store.saveAttempt({
        dateKey,
        ipHash,
        playerName: activeSession.playerName,
        avatar: activeSession.avatar,
        guessed: false,
        timeMs: null,
      });
      const result = await this.buildResultPayload(dateKey, saved, ipHash);
      return {
        evaluation: { status: 'wrong', score: 0, message: 'Timpul a expirat!' },
        finished: true,
        result,
      };
    }

    const track = await this.getResolvedDailyTrack(dateKey);
    const evaluation = evaluateSongGuess(
      guess,
      {
        title: track.song.title,
        aliases: track.song.aliases,
        artists: track.song.artists,
      },
      'normal'
    );

    if (evaluation.status === 'correct') {
      const rawElapsed = now - activeSession.startedAt;
      const clampedMs = Math.max(400, Math.min(DAILY_DURATION_MS, rawElapsed));
      this.clearActiveSession(ipHash);

      const saved = await this.store.saveAttempt({
        dateKey,
        ipHash,
        playerName: activeSession.playerName,
        avatar: activeSession.avatar,
        guessed: true,
        timeMs: clampedMs,
      });
      const result = await this.buildResultPayload(dateKey, saved, ipHash);
      return { evaluation, finished: true, result };
    }

    return { evaluation, finished: false };
  }

  async finishMissed(ipHash: string, token: string): Promise<DailyResultPayload> {
    const activeSession = this.activeSessions.get(ipHash);
    const dateKey =
      activeSession && activeSession.token === token
        ? activeSession.dateKey
        : getBucharestDateKey();

    const existing = await this.store.findAttemptByIp(dateKey, ipHash);
    if (existing) {
      this.clearActiveSession(ipHash);
      return this.buildResultPayload(dateKey, existing, ipHash);
    }

    if (!activeSession || activeSession.token !== token) {
      throw new Error('Sesiunea zilnică nu este activă.');
    }

    this.clearActiveSession(ipHash);
    const saved = await this.store.saveAttempt({
      dateKey,
      ipHash,
      playerName: activeSession.playerName,
      avatar: activeSession.avatar,
      guessed: false,
      timeMs: null,
    });
    return this.buildResultPayload(dateKey, saved, ipHash);
  }

  /**
   * Synchronous song metadata lookup for today's Maneaua Zilei (used for server-side report tagging
   * and Admin Panel overview without leaking titles to active players).
   */
  public getTodaySongInfo(): { songId: number; songTitle: string; songArtist: string } | null {
    const dateKey = getBucharestDateKey();
    const cached = this.cachedTracks.get(dateKey);
    if (cached) {
      return {
        songId: cached.song.id,
        songTitle: cached.song.title,
        songArtist: cached.song.artistDisplay,
      };
    }
    const pool = this.getShuffledHitsPool();
    if (pool.length === 0) return null;
    const idx = (getDayNumber(dateKey) - 1) % pool.length;
    const song = pool[idx];
    return song
      ? { songId: song.id, songTitle: song.title, songArtist: song.artistDisplay }
      : null;
  }

  public async getAdminTodaySummary() {
    const dateKey = getBucharestDateKey();
    const song = this.getTodaySongInfo();
    const board = await this.store.getBoardSnapshot(dateKey);
    return {
      dateKey,
      dayNumber: getDayNumber(dateKey),
      songId: song?.songId ?? null,
      songTitle: song?.songTitle ?? null,
      songArtist: song?.songArtist ?? null,
      stats: board.stats,
      top5: board.top5,
    };
  }
}
