import crypto from 'node:crypto';
import {
  evaluateSongGuess,
  type AdminDailyDayOption,
  type AdminDailyDetailsResponse,
  type DailyArchiveResponse,
  type DailyGuessResponse,
  type DailyResultPayload,
  type DailySongReveal,
  type DailyStartResponse,
  type DailyStatusResponse,
} from '@regele/shared';
import type { CatalogRepository, CatalogSong } from '../db/index.js';
import type { DailyAttemptRecord, IDailyStore } from '../db/dailyStore.js';
import type { AudioPreviewResolver } from '../services/audioResolver.js';

const DAILY_COUNTDOWN_MS = 3_000;
const DAILY_DURATION_MS = 30_000;
const DAILY_GUESS_COOLDOWN_MS = 320;
const DAILY_MAX_GUESSES = 45;
const MAX_DAILY_ATTEMPTS_PER_IP = 8;
const NETWORK_GRACE_MS = 1_500;
const ARCHIVE_SESSION_TTL_MS = 15 * 60_000;
export const LAUNCH_DATE_KEY = '2026-12-18';

function parseArchiveTokenDate(token: string): string | null {
  const m = /^arch:(\d{4}-\d{2}-\d{2}):[a-f0-9]{32}$/.exec(token);
  return m ? m[1] : null;
}
const LAUNCH_DATE_UTC = Date.UTC(2026, 11, 18); // 2026-12-18 => Day #1
const BUCHAREST_TZ = 'Europe/Bucharest';

export interface DailyServiceOptions {
  countdownMs?: number;
  guessCooldownMs?: number;
  maxAttemptsPerIp?: number;
}

interface ActiveDailySession {
  token: string;
  dateKey: string;
  isArchive: boolean;
  ipHash: string;
  clientIpHash: string;
  playerName: string;
  avatar: string;
  countdownEndsAt: number;
  startedAt: number;
  endsAt: number;
  lastGuessAtMs: number;
  guessCount: number;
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

  // Only trust Fly.io proxy header when actually running on Fly.io
  if (process.env.FLY_APP_NAME) {
    const flyIp = pickFirst(headers['fly-client-ip']);
    if (flyIp) return flyIp;
  }

  // Only trust reverse-proxy forwarded headers when behind a configured proxy / production host
  const trustProxy =
    Boolean(process.env.FLY_APP_NAME) ||
    process.env.TRUST_PROXY === '1' ||
    process.env.NODE_ENV === 'production';

  if (trustProxy) {
    const cfIp = pickFirst(headers['cf-connecting-ip']);
    if (cfIp) return cfIp;
    const xff = pickFirst(headers['x-forwarded-for']);
    if (xff) return xff;
  }

  return fallbackIp || '127.0.0.1';
}

export class DailyChallengeService {
  // Keyed by playerKey (device cookie hash — safe across shared Wi-Fi/CG-NAT and midnight rollover!)
  private readonly activeSessions = new Map<string, ActiveDailySession>();
  // Separate in-memory map for past-day archive replays so they NEVER interfere with today's live session or DB!
  private readonly activeArchiveSessions = new Map<string, ActiveDailySession>();
  private readonly cachedTracks = new Map<string, ResolvedDailyTrack>();
  private readonly persistedSongIds = new Map<string, number>();
  private readonly inFlightTracks = new Map<string, Promise<ResolvedDailyTrack>>();
  private shuffledPool: CatalogSong[] | null = null;
  private readonly countdownMs: number;
  private readonly guessCooldownMs: number;
  private readonly maxAttemptsPerIp: number;

  constructor(
    private readonly catalog: CatalogRepository,
    private readonly resolver: AudioPreviewResolver,
    private readonly store: IDailyStore,
    options?: DailyServiceOptions
  ) {
    this.countdownMs = options?.countdownMs ?? DAILY_COUNTDOWN_MS;
    this.guessCooldownMs = options?.guessCooldownMs ?? DAILY_GUESS_COOLDOWN_MS;
    this.maxAttemptsPerIp = options?.maxAttemptsPerIp ?? MAX_DAILY_ATTEMPTS_PER_IP;
  }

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

    // 1. Keep the exact same song if we only need to refresh its expiring Deezer audio URL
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

    // 2. Check persisted daily_songs table so Fly.io restarts & catalog updates NEVER change today's song!
    const persistedSongId = await this.store.getDailySongId(dateKey);
    if (persistedSongId !== null) {
      this.persistedSongIds.set(dateKey, persistedSongId);
      const persistedSong = this.catalog.getSongById(persistedSongId);
      if (persistedSong) {
        const resolved = await this.resolver.resolve(persistedSong);
        if (resolved) {
          const entry: ResolvedDailyTrack = {
            dateKey,
            song: persistedSong,
            audioUrl: resolved.url,
            coverUrl: resolved.coverUrl || persistedSong.coverUrl,
            resolvedAt: Date.now(),
          };
          this.storeCachedTrack(dateKey, entry);
          return entry;
        }
      }
    }

    // 3. First resolution for this dateKey: pick from deterministic shuffled Top 400 (skipping already-used songs) and persist in DB
    const dayNum = getDayNumber(dateKey);
    const startIdx = (dayNum - 1) % pool.length;
    const usedSongIds = await this.store.listUsedDailySongIds().catch(() => new Set<number>());

    for (let pass = 0; pass < 2; pass++) {
      const enforceUnique = pass === 0 && usedSongIds.size < pool.length;
      const limit = enforceUnique ? pool.length : Math.min(20, pool.length);
      for (let offset = 0; offset < limit; offset++) {
        const candidate = pool[(startIdx + offset) % pool.length];
        if (enforceUnique && usedSongIds.has(candidate.id)) continue;
        const resolved = await this.resolver.resolve(candidate);
        if (resolved) {
          const canonicalId = await this.store.saveDailySongId(dateKey, candidate.id);
          this.persistedSongIds.set(dateKey, canonicalId);
          let finalSong = candidate;
          let finalResolved = resolved;
          if (canonicalId !== candidate.id) {
            const wonSong = this.catalog.getSongById(canonicalId);
            if (wonSong) {
              const wonResolved = await this.resolver.resolve(wonSong);
              if (wonResolved) {
                finalSong = wonSong;
                finalResolved = wonResolved;
              }
            }
          }
          const entry: ResolvedDailyTrack = {
            dateKey,
            song: finalSong,
            audioUrl: finalResolved.url,
            coverUrl: finalResolved.coverUrl || finalSong.coverUrl,
            resolvedAt: Date.now(),
          };
          this.storeCachedTrack(dateKey, entry);
          return entry;
        }
      }
    }

    throw new Error('Nu am putut încărca previzualizarea audio pentru Maneaua Zilei.');
  }

  private storeCachedTrack(dateKey: string, entry: ResolvedDailyTrack) {
    if (this.cachedTracks.size > 40) {
      const oldestKey = this.cachedTracks.keys().next().value;
      if (oldestKey) this.cachedTracks.delete(oldestKey);
    }
    this.cachedTracks.set(dateKey, entry);
  }

  private validateRequestedDateKey(rawDateKey?: string): { dateKey: string; isPast: boolean } {
    const todayKey = getBucharestDateKey();
    if (!rawDateKey || rawDateKey === todayKey) {
      return { dateKey: todayKey, isPast: false };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDateKey)) {
      throw new Error('Dată invalidă pentru arhiva Maneaua Zilei.');
    }
    const [y, m, d] = rawDateKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() !== y ||
      dt.getUTCMonth() + 1 !== m ||
      dt.getUTCDate() !== d
    ) {
      throw new Error('Dată invalidă pentru arhiva Maneaua Zilei.');
    }
    if (rawDateKey < LAUNCH_DATE_KEY || rawDateKey > todayKey) {
      throw new Error('Această zi nu este disponibilă în arhivă.');
    }
    return { dateKey: rawDateKey, isPast: rawDateKey < todayKey };
  }

  private clearActiveSession(ipHash: string) {
    const s = this.activeSessions.get(ipHash);
    if (s?.expireTimer) {
      clearTimeout(s.expireTimer);
    }
    this.activeSessions.delete(ipHash);
  }

  private clearArchiveSession(ipHash: string) {
    const s = this.activeArchiveSessions.get(ipHash);
    if (s?.expireTimer) {
      clearTimeout(s.expireTimer);
    }
    this.activeArchiveSessions.delete(ipHash);
  }

  private scheduleSessionAutoFinalize(session: ActiveDailySession) {
    // Keep archive sessions in RAM for 15 min so mobile throttling / retries on /finish never lose archive context
    const waitMs = session.isArchive
      ? ARCHIVE_SESSION_TTL_MS
      : Math.max(500, session.endsAt + NETWORK_GRACE_MS + 500 - Date.now());
    session.expireTimer = setTimeout(() => {
      if (session.isArchive) {
        const curArch = this.activeArchiveSessions.get(session.ipHash);
        if (curArch && curArch.token === session.token) {
          this.activeArchiveSessions.delete(session.ipHash);
        }
        return;
      }
      const current = this.activeSessions.get(session.ipHash);
      if (!current || current.token !== session.token) return;
      this.activeSessions.delete(session.ipHash);
      void this.store
        .saveAttempt({
          dateKey: current.dateKey,
          ipHash: current.ipHash,
          clientIpHash: current.clientIpHash,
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
      audioUrl: track.audioUrl,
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
      isArchive: false,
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

  private async buildArchiveResultPayload(
    dateKey: string,
    attempt: { playerName: string; avatar: string; guessed: boolean; timeMs: number | null }
  ): Promise<DailyResultPayload> {
    const [track, board] = await Promise.all([
      this.getResolvedDailyTrack(dateKey),
      this.store.getBoardSnapshot(dateKey), // No highlightIpHash -> never highlights on official board!
    ]);

    return {
      dateKey,
      dayNumber: getDayNumber(dateKey),
      nextResetAt: getNextBucharestMidnightMs(),
      isArchive: true,
      song: this.toSongReveal(track),
      attempt: {
        playerName: attempt.playerName,
        avatar: attempt.avatar,
        guessed: attempt.guessed,
        timeMs: attempt.timeMs,
        rank: null,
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
    if (!active || active.isArchive || active.dateKey !== dateKey) return null;

    if (Date.now() > active.endsAt + NETWORK_GRACE_MS) {
      this.clearActiveSession(ipHash);
      return this.store.saveAttempt({
        dateKey,
        ipHash,
        clientIpHash: active.clientIpHash,
        playerName: active.playerName,
        avatar: active.avatar,
        guessed: false,
        timeMs: null,
      });
    }
    return null;
  }

  async getArchiveSummary(ipHash: string): Promise<DailyArchiveResponse> {
    const todayKey = getBucharestDateKey();
    // Ensure any expired in-memory live attempt for today is flushed before listing
    await this.finalizeIfSessionExpired(todayKey, ipHash);
    const liveDays = await this.store.listAttemptsByIp(ipHash);
    return {
      launchDateKey: LAUNCH_DATE_KEY,
      todayKey,
      todayDayNumber: getDayNumber(todayKey),
      liveDays: liveDays.filter((d) => d.dateKey >= LAUNCH_DATE_KEY && d.dateKey <= todayKey),
    };
  }

  async getArchiveResult(
    ipHash: string,
    params: {
      dateKey: string;
      playerName: string;
      avatar: string;
      guessed: boolean;
      timeMs: number | null;
    }
  ): Promise<DailyResultPayload> {
    const { dateKey, isPast } = this.validateRequestedDateKey(params.dateKey);
    if (!isPast) {
      throw new Error('Rezultatul de azi este disponibil doar după joc.');
    }
    // If the player actually played this day LIVE, always prefer their official live record!
    const liveAttempt = await this.store.findAttemptByIp(dateKey, ipHash);
    if (liveAttempt) {
      return this.buildResultPayload(dateKey, liveAttempt, ipHash);
    }
    return this.buildArchiveResultPayload(dateKey, {
      playerName: params.playerName.trim().slice(0, 20) || 'Jucător',
      avatar: params.avatar,
      guessed: params.guessed,
      timeMs: params.guessed ? params.timeMs : null,
    });
  }

  async getStatus(ipHash: string, requestedDateKey?: string): Promise<DailyStatusResponse> {
    const { dateKey, isPast } = this.validateRequestedDateKey(requestedDateKey);

    let existing = await this.store.findAttemptByIp(dateKey, ipHash);
    if (!existing && !isPast) {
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
    if (!isPast) {
      void this.getResolvedDailyTrack(dateKey).catch(() => {});
    }

    const board = await this.store.getBoardSnapshot(dateKey);
    return {
      dateKey,
      dayNumber: getDayNumber(dateKey),
      nextResetAt: getNextBucharestMidnightMs(),
      alreadyPlayed: false,
      stats: board.stats,
    };
  }

  async start(
    ipHash: string,
    playerName: string,
    avatar: string,
    clientIpHash = ipHash,
    requestedDateKey?: string
  ): Promise<DailyStartResponse> {
    const { dateKey, isPast } = this.validateRequestedDateKey(requestedDateKey);

    let existing = await this.store.findAttemptByIp(dateKey, ipHash);
    if (!existing && !isPast) {
      existing = await this.finalizeIfSessionExpired(dateKey, ipHash);
    }
    if (existing) {
      const result = await this.buildResultPayload(dateKey, existing, ipHash);
      return { alreadyPlayed: true, result };
    }

    // Archive replay (past day NOT played live): never enters leaderboard, never consumes today's IP cap!
    if (isPast) {
      const track = await this.getResolvedDailyTrack(dateKey);
      const now = Date.now();
      this.clearArchiveSession(ipHash);
      const countdownEndsAt = now + this.countdownMs;
      const startedAt = countdownEndsAt;
      const archiveSession: ActiveDailySession = {
        token: `arch:${dateKey}:${crypto.randomBytes(16).toString('hex')}`,
        dateKey,
        isArchive: true,
        ipHash,
        clientIpHash,
        playerName: playerName.trim().slice(0, 20) || 'Jucător',
        avatar,
        countdownEndsAt,
        startedAt,
        endsAt: startedAt + DAILY_DURATION_MS,
        lastGuessAtMs: 0,
        guessCount: 0,
      };
      this.activeArchiveSessions.set(ipHash, archiveSession);
      this.scheduleSessionAutoFinalize(archiveSession);

      return {
        alreadyPlayed: false,
        session: {
          token: archiveSession.token,
          dateKey,
          dayNumber: getDayNumber(dateKey),
          isArchive: true,
          audioUrl: track.audioUrl,
          audioOffsetSec: 0,
          durationMs: DAILY_DURATION_MS,
          countdownEndsAt: archiveSession.countdownEndsAt,
          startedAt: archiveSession.startedAt,
          endsAt: archiveSession.endsAt,
          serverNow: now,
        },
      };
    }

    // Anti-abuse IP cap (allows households / CG-NAT mobile networks up to maxAttemptsPerIp devices/day)
    const activeBefore = this.activeSessions.get(ipHash);
    if (!activeBefore || activeBefore.dateKey !== dateKey) {
      const persistedIpCount = await this.store.countAttemptsByClientIp(dateKey, clientIpHash);
      let inFlightIpCount = 0;
      for (const s of this.activeSessions.values()) {
        if (s.dateKey === dateKey && s.clientIpHash === clientIpHash) {
          inFlightIpCount += 1;
        }
      }
      if (persistedIpCount + inFlightIpCount >= this.maxAttemptsPerIp) {
        throw new Error('S-a atins limita zilnică de încercări din această rețea.');
      }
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
      const countdownEndsAt = now + this.countdownMs;
      const startedAt = countdownEndsAt;
      session = {
        token: crypto.randomBytes(16).toString('hex'),
        dateKey,
        isArchive: false,
        ipHash,
        clientIpHash,
        playerName: playerName.trim().slice(0, 20),
        avatar,
        countdownEndsAt,
        startedAt,
        endsAt: startedAt + DAILY_DURATION_MS,
        lastGuessAtMs: 0,
        guessCount: 0,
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
        isArchive: false,
        audioUrl: track.audioUrl,
        audioOffsetSec: elapsedSec > 1 ? elapsedSec : 0,
        durationMs: DAILY_DURATION_MS,
        countdownEndsAt: session.countdownEndsAt,
        startedAt: session.startedAt,
        endsAt: session.endsAt,
        serverNow: now,
      },
    };
  }

  async submitGuess(ipHash: string, token: string, guess: string): Promise<DailyGuessResponse> {
    const liveSession = this.activeSessions.get(ipHash);
    const archiveSession = this.activeArchiveSessions.get(ipHash);
    const activeSession =
      liveSession && liveSession.token === token
        ? liveSession
        : archiveSession && archiveSession.token === token
          ? archiveSession
          : null;

    if (!activeSession) {
      // NEVER fall back to today's live result for an archive replay token!
      const archiveDateKey = parseArchiveTokenDate(token);
      if (archiveDateKey) {
        const { dateKey: validArchiveKey, isPast } = this.validateRequestedDateKey(archiveDateKey);
        if (isPast) {
          const result = await this.buildArchiveResultPayload(validArchiveKey, {
            playerName: 'Jucător',
            avatar: 'av1:m:1:0:1:0',
            guessed: false,
            timeMs: null,
          });
          return {
            evaluation: { status: 'wrong', score: 0, message: 'Timpul a expirat!' },
            finished: true,
            result,
          };
        }
      }
      // Fallback for live-today tokens only: check if live attempt for today already completed
      const todayKey = getBucharestDateKey();
      const existingToday = await this.store.findAttemptByIp(todayKey, ipHash);
      if (existingToday) {
        this.clearActiveSession(ipHash);
        const result = await this.buildResultPayload(todayKey, existingToday, ipHash);
        return {
          evaluation: {
            status: existingToday.guessed ? 'correct' : 'wrong',
            score: existingToday.guessed ? 1 : 0,
            message: 'Ai jucat deja azi!',
          },
          finished: true,
          result,
        };
      }
      throw new Error('Sesiunea zilnică nu este activă. Încearcă din nou.');
    }

    const dateKey = activeSession.dateKey;
    const isArchive = activeSession.isArchive;

    if (!isArchive) {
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
    }

    const now = Date.now();
    if (now < activeSession.startedAt - 250) {
      throw new Error('Așteaptă finalul numărătorii 3-2-1!');
    }
    if (now > activeSession.endsAt + NETWORK_GRACE_MS) {
      if (isArchive) {
        this.clearArchiveSession(ipHash);
        await this.store
          .saveArchiveAttempt({
            dateKey,
            ipHash,
            playerName: activeSession.playerName,
            avatar: activeSession.avatar,
            guessed: false,
            timeMs: null,
          })
          .catch(() => {});
        const result = await this.buildArchiveResultPayload(dateKey, {
          playerName: activeSession.playerName,
          avatar: activeSession.avatar,
          guessed: false,
          timeMs: null,
        });
        return {
          evaluation: { status: 'wrong', score: 0, message: 'Timpul a expirat!' },
          finished: true,
          result,
        };
      }
      this.clearActiveSession(ipHash);
      const saved = await this.store.saveAttempt({
        dateKey,
        ipHash,
        clientIpHash: activeSession.clientIpHash,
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

    // Per-session anti-script cooldown & max guess cap
    if (this.guessCooldownMs > 0 && now - activeSession.lastGuessAtMs < this.guessCooldownMs) {
      throw new Error('Prea repede! Încearcă din nou.');
    }
    if (activeSession.guessCount >= DAILY_MAX_GUESSES) {
      throw new Error('Ai atins limita de încercări pentru această rundă.');
    }
    activeSession.lastGuessAtMs = now;
    activeSession.guessCount += 1;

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
      if (isArchive) {
        this.clearArchiveSession(ipHash);
        await this.store
          .saveArchiveAttempt({
            dateKey,
            ipHash,
            playerName: activeSession.playerName,
            avatar: activeSession.avatar,
            guessed: true,
            timeMs: clampedMs,
          })
          .catch(() => {});
        const result = await this.buildArchiveResultPayload(dateKey, {
          playerName: activeSession.playerName,
          avatar: activeSession.avatar,
          guessed: true,
          timeMs: clampedMs,
        });
        return { evaluation, finished: true, result };
      }
      this.clearActiveSession(ipHash);

      const saved = await this.store.saveAttempt({
        dateKey,
        ipHash,
        clientIpHash: activeSession.clientIpHash,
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
    const liveSession = this.activeSessions.get(ipHash);
    const archiveSession = this.activeArchiveSessions.get(ipHash);
    const activeSession =
      liveSession && liveSession.token === token
        ? liveSession
        : archiveSession && archiveSession.token === token
          ? archiveSession
          : null;

    if (!activeSession) {
      // NEVER fall back to today's live result for an archive replay token!
      const archiveDateKey = parseArchiveTokenDate(token);
      if (archiveDateKey) {
        const { dateKey: validArchiveKey, isPast } = this.validateRequestedDateKey(archiveDateKey);
        if (isPast) {
          return this.buildArchiveResultPayload(validArchiveKey, {
            playerName: 'Jucător',
            avatar: 'av1:m:1:0:1:0',
            guessed: false,
            timeMs: null,
          });
        }
      }
      const todayKey = getBucharestDateKey();
      const existingToday = await this.store.findAttemptByIp(todayKey, ipHash);
      if (existingToday) {
        this.clearActiveSession(ipHash);
        return this.buildResultPayload(todayKey, existingToday, ipHash);
      }
      throw new Error('Sesiunea zilnică nu este activă.');
    }

    const dateKey = activeSession.dateKey;
    if (activeSession.isArchive) {
      this.clearArchiveSession(ipHash);
      await this.store
        .saveArchiveAttempt({
          dateKey,
          ipHash,
          playerName: activeSession.playerName,
          avatar: activeSession.avatar,
          guessed: false,
          timeMs: null,
        })
        .catch(() => {});
      return this.buildArchiveResultPayload(dateKey, {
        playerName: activeSession.playerName,
        avatar: activeSession.avatar,
        guessed: false,
        timeMs: null,
      });
    }

    const existing = await this.store.findAttemptByIp(dateKey, ipHash);
    if (existing) {
      this.clearActiveSession(ipHash);
      return this.buildResultPayload(dateKey, existing, ipHash);
    }

    this.clearActiveSession(ipHash);
    const saved = await this.store.saveAttempt({
      dateKey,
      ipHash,
      clientIpHash: activeSession.clientIpHash,
      playerName: activeSession.playerName,
      avatar: activeSession.avatar,
      guessed: false,
      timeMs: null,
    });
    return this.buildResultPayload(dateKey, saved, ipHash);
  }

  /**
   * Warm up today's persisted daily song ID from DB on startup so synchronous lookups
   * (e.g. report tagging or Admin Panel before anyone plays Daily) stay 100% accurate.
   */
  public async warmupPersistedTodaySong(): Promise<void> {
    const dateKey = getBucharestDateKey();
    try {
      const persistedSongId = await this.store.getDailySongId(dateKey);
      if (persistedSongId !== null) {
        this.persistedSongIds.set(dateKey, persistedSongId);
      }
    } catch {
      // Non-fatal on startup
    }
  }

  /**
   * Synchronous song metadata lookup for today's Maneaua Zilei (used for server-side report tagging
   * without leaking titles to active players).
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
    const persistedId = this.persistedSongIds.get(dateKey);
    if (persistedId !== undefined) {
      const persistedSong = this.catalog.getSongById(persistedId);
      if (persistedSong) {
        return {
          songId: persistedSong.id,
          songTitle: persistedSong.title,
          songArtist: persistedSong.artistDisplay,
        };
      }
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
    if (!this.cachedTracks.has(dateKey) && !this.persistedSongIds.has(dateKey)) {
      await this.warmupPersistedTodaySong();
    }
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

  public async getAdminDailyDetails(requestedDateKey?: string): Promise<AdminDailyDetailsResponse> {
    const { dateKey } = this.validateRequestedDateKey(requestedDateKey);
    const todayKey = getBucharestDateKey();

    // Look up song metadata without triggering external Deezer API calls if persisted or deterministic
    let songTitle: string | null = null;
    let songArtist: string | null = null;
    const cached = this.cachedTracks.get(dateKey);
    if (cached) {
      songTitle = cached.song.title;
      songArtist = cached.song.artistDisplay;
    } else {
      let songId = this.persistedSongIds.get(dateKey) ?? (await this.store.getDailySongId(dateKey));
      if (songId !== null) {
        this.persistedSongIds.set(dateKey, songId);
        const s = this.catalog.getSongById(songId);
        if (s) {
          songTitle = s.title;
          songArtist = s.artistDisplay;
        }
      } else {
        const pool = this.getShuffledHitsPool();
        if (pool.length > 0) {
          const s = pool[(getDayNumber(dateKey) - 1) % pool.length];
          if (s) {
            songTitle = s.title;
            songArtist = s.artistDisplay;
          }
        }
      }
    }

    const [detailed, summaries] = await Promise.all([
      this.store.listDayAttemptsDetailed(dateKey),
      this.store.listAllDayCountSummaries(),
    ]);

    const summaryByDate = new Map(summaries.map((s) => [s.dateKey, s]));
    const availableDays: AdminDailyDayOption[] = [];
    // Enumerate all days from todayKey down to LAUNCH_DATE_KEY so Admin can inspect any day
    const [ty, tm, td] = todayKey.split('-').map(Number);
    let cursorMs = Date.UTC(ty, tm - 1, td, 12, 0, 0);
    for (let guard = 0; guard < 400; guard++) {
      const dt = new Date(cursorMs);
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
      if (key < LAUNCH_DATE_KEY) break;
      const s = summaryByDate.get(key);
      availableDays.push({
        dateKey: key,
        dayNumber: getDayNumber(key),
        liveTotal: s?.liveTotal ?? 0,
        liveGuessed: s?.liveGuessed ?? 0,
        archiveTotal: s?.archiveTotal ?? 0,
        archiveGuessed: s?.archiveGuessed ?? 0,
      });
      cursorMs -= 86_400_000;
    }

    return {
      dateKey,
      dayNumber: getDayNumber(dateKey),
      songTitle,
      songArtist,
      liveGuessed: detailed.live.filter((a) => a.guessed),
      liveMissed: detailed.live.filter((a) => !a.guessed),
      archiveGuessed: detailed.archive.filter((a) => a.guessed),
      archiveMissed: detailed.archive.filter((a) => !a.guessed),
      availableDays,
    };
  }
}
