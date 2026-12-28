import type {
  GameMode,
  GuessEvaluation,
  PartyDrinkMode,
  PowerUpType,
  PrivateRoundState,
  RoundType,
} from '@regele/shared';
import type { CatalogSong, SongLyricCut } from '../db/index.js';
import type { ResolvedAudio } from '../services/audioResolver.js';
import type { GameRoom } from './GameRoom.js';

export interface InternalPlayer {
  id: string;
  sessionToken: string;
  socketId: string | null;
  name: string;
  avatar: string;
  isHost: boolean;
  isConnected: boolean;
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  triviaCorrectCount: number;
  triviaPoints: number;
  socialPoints: number;
  tokensLeft: number;
  powerUpsUsedTotal: number;
  fastestGuessMs: number | null;
  totalGuessMs: number;
  // Per-round mutable state
  roundStartScore: number;
  rawRoundDelta: number;
  taxTargetId: string | null;
  hasGuessedCurrent: boolean;
  lockedOutCurrent: boolean;
  gaveUpCurrent: boolean;
  chosenOption: string | null;
  submittedYear: number | null;
  submittedRating: number | null;
  submittedLyric: string | null;
  submittedUniqueSong: { songId: number; canonicalKey: string; title: string } | null;
  submittedBluff: string | null;
  godfatherVoteActive: boolean;
  lastRoundPoints: number;
  lastRoundTimeMs: number | null;
  lastRoundIsFirst: boolean;
  lastRoundStreakBonus: number;
  lastGuessAtMs: number;
  frozenUntil: number | null;
  frozenByName: string | null;
  frozenDurationMs: number | null;
  hangoverUntil: number | null;
  hangoverByName: string | null;
  privateState: PrivateRoundState;
}

export interface PreparedRound {
  song: CatalogSong;
  audio: ResolvedAudio;
  audioOffsetSec: number;
  roundType: RoundType;
  lyricCut?: SongLyricCut;
  duelSongB?: CatalogSong;
  duelAudioB?: ResolvedAudio;
  duelAudioBOffsetSec?: number;
  uniqueArtistName?: string;
  uniqueArtistSongs?: CatalogSong[];
}

export interface CompletedMatchSummary {
  roomCode: string;
  gameMode: GameMode;
  partyDrinkMode: PartyDrinkMode | null;
  roundsPlayed: number;
  playerCount: number;
  players: string[];
  playlistLabel: string | null;
}

export interface RoomEventCallbacks {
  onBroadcastState: (room: GameRoom) => void;
  onToast: (
    roomCode: string,
    payload: { type: 'info' | 'freeze' | 'hangover' | 'guess' | 'error'; text: string }
  ) => void;
  onPlayerFeedback: (socketId: string, evaluation: GuessEvaluation) => void;
  onMatchCompleted?: (summary: CompletedMatchSummary) => void;
}

export const COUNTDOWN_MS = 3000;
export const REVEAL_MS_CLASSIC = 5000;
export const REVEAL_MS_CHAOTIC = 8000;
export const REVEAL_MS_PARTY_POINTS = 12_000;
export const FLASH_LISTEN_MS = 5000;
export const FLASH_ANSWER_MS = 10_000;
export const GUESS_COOLDOWN_MS = 350;
export const HOST_TRANSFER_LOBBY_GRACE_MS = 6_000;
export const HOST_TRANSFER_GAME_GRACE_MS = 20_000;
export const EMPTY_ROOM_ABORT_MS = 30_000;

export const CLASSIC_POWERUPS: ReadonlySet<PowerUpType> = new Set([
  'options',
  'hint',
  'freeze',
  'tax',
]);

export const CHAOTIC_POWERUPS: ReadonlySet<PowerUpType> = new Set([
  'freeze',
  'hangover',
  'tax',
  'spam',
]);

export const PARTY_POINTS_POWERUPS: ReadonlySet<PowerUpType> = new Set([
  'freeze',
  'hangover',
  'tax',
  'spam',
  'godfather_vote',
]);

export function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Efraimidis–Spirakis weighted random permutation for a pre-ranked song pool.
 * Top-ranked tracks (~first third) get up to ~2.2x higher draw weight than the tail.
 */
export function weightedShuffleByRank<T>(rankedPool: T[]): T[] {
  const n = rankedPool.length;
  if (n <= 1) return [...rankedPool];
  const denom = Math.max(1, n - 1);
  return rankedPool
    .map((item, idx) => {
      const ratio = 1 - idx / denom;
      const weight = 1 + 1.2 * Math.pow(ratio, 1.3);
      const u = Math.max(1e-9, Math.random());
      return { item, key: Math.pow(u, 1 / weight) };
    })
    .sort((a, b) => b.key - a.key)
    .map((entry) => entry.item);
}
