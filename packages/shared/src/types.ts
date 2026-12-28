import { z } from 'zod';

export const AudioModeSchema = z.enum(['party', 'remote']);
export type AudioMode = z.infer<typeof AudioModeSchema>;

export const GameModeSchema = z.enum(['classic', 'chaotic', 'party']);
export type GameMode = z.infer<typeof GameModeSchema>;
export type PartyDrinkMode = 'drinking' | 'points';

export const MAX_PLAYERS_PARTY = 8;
export const MAX_PLAYERS_STANDARD = 16;

export function getMaxPlayersForMode(gameMode: GameMode): number {
  return gameMode === 'party' ? MAX_PLAYERS_PARTY : MAX_PLAYERS_STANDARD;
}

export const RoundTypeSchema = z.enum([
  'song_classic',
  'song_options',
  'artist_classic',
  'artist_options',
  'true_false',
  'year_slider',
  'flash_options',
  'lyric_complete',
  'song_rating',
  'song_duel',
  'artist_unique_song',
  'party_roulette',
  'bluff_lyric',
  'bluff_title',
]);
export type RoundType = z.infer<typeof RoundTypeSchema>;

export const LYRIC_ANSWER_MS = 15_000;
export const SONG_RATING_MIN = 1;
export const SONG_RATING_MAX = 10;
export const SONG_RATING_MS = 15_000;
export const DUEL_TRACK_A_MS = 10_000;
export const DUEL_TRACK_B_MS = 15_000;
export const DUEL_VOTE_UNLOCK_MS = 15_000;
export const DUEL_TOTAL_MS = DUEL_TRACK_A_MS + DUEL_TRACK_B_MS;
export const ARTIST_UNIQUE_MS = 25_000;
export const ROULETTE_TOTAL_MS = 13_000;
export const ROULETTE_DRINK_SIPS = 4;
export const ROULETTE_WIN_POINTS = 500;
export const ROULETTE_LOSE_POINTS = 400;
export const BLUFF_WRITE_MS = 25_000;
export const BLUFF_VOTE_MS = 12_000;

export function computeBluffVoteMs(optionsCount: number): number {
  if (optionsCount >= 7) return 20_000;
  if (optionsCount >= 5) return 16_000;
  return BLUFF_VOTE_MS;
}

export function isSocialRoundType(roundType: RoundType): boolean {
  return (
    roundType === 'song_rating' ||
    roundType === 'song_duel' ||
    roundType === 'artist_unique_song' ||
    roundType === 'party_roulette' ||
    roundType === 'bluff_lyric' ||
    roundType === 'bluff_title'
  );
}

export const YEAR_SLIDER_MIN = 1995;
export const YEAR_SLIDER_MAX = 2026;

export const PASS_OPTION_LABEL = 'Nu știu';

export const DifficultySchema = z.enum(['hits', 'medium', 'all']);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const MatchStrictnessSchema = z.enum(['relaxed', 'normal', 'strict']);
export type MatchStrictness = z.infer<typeof MatchStrictnessSchema>;

export const RoundsCountSchema = z.union([
  z.literal(5),
  z.literal(10),
  z.literal(20),
  z.literal(30),
]);
export type RoundsCount = z.infer<typeof RoundsCountSchema>;

export const RoundDurationSchema = z.union([
  z.literal(20),
  z.literal(25),
  z.literal(30),
]);
export type RoundDuration = z.infer<typeof RoundDurationSchema>;

export const PowerUpTypeSchema = z.enum([
  'freeze',
  'hangover',
  'tax',
  'spam',
  'hint',
  'options',
  'mirror',
  'buddy',
  'target',
  'godfather_vote',
]);
export type PowerUpType = z.infer<typeof PowerUpTypeSchema>;

export interface SpamBurst {
  id: string;
  fromName: string;
  count: number;
  secondWave?: boolean;
}

export interface RoundSabotageProfile {
  freezeMs: number;
  hangoverMs: number;
  spamWaveSize: number;
  spamSecondWave: boolean;
  spamStackCount: number;
}

export function getRoundSabotageProfile(roundType: RoundType): RoundSabotageProfile {
  const isShortRound = roundType === 'flash_options' || roundType === 'lyric_complete';
  return isShortRound
    ? {
        freezeMs: 5_000,
        hangoverMs: 10_000,
        spamWaveSize: 5,
        spamSecondWave: false,
        spamStackCount: 5,
      }
    : {
        freezeMs: 10_000,
        hangoverMs: 15_000,
        spamWaveSize: 5,
        spamSecondWave: true,
        spamStackCount: 6,
      };
}

export interface TaxRevealEvent {
  summary: string;
  isBackfire?: boolean;
  isCycle?: boolean;
}

export const RoomPhaseSchema = z.enum([
  'lobby',
  'party_intro',
  'countdown',
  'playing',
  'reveal',
  'podium',
]);
export type RoomPhase = z.infer<typeof RoomPhaseSchema>;

export const RoomSettingsSchema = z.object({
  gameMode: GameModeSchema,
  partyDrinking: z.boolean(),
  playlistSlugs: z.array(z.string().regex(/^[a-z0-9-]+$/).min(1).max(64)).max(40),
  roundsCount: RoundsCountSchema,
  roundDurationSec: RoundDurationSchema,
  difficulty: DifficultySchema,
  audioMode: AudioModeSchema,
  matchStrictness: MatchStrictnessSchema,
  powerUpsEnabled: z.boolean(),
});
export type RoomSettings = z.infer<typeof RoomSettingsSchema>;

export function computeStartingTokens(roundsCount: RoundsCount, enabled: boolean): number {
  if (!enabled) return 0;
  // 2 power-up tokens per 10 rounds (1 for 5r, 2 for 10r, 4 for 20r, 6 for 30r)
  return Math.max(1, Math.round((roundsCount / 10) * 2));
}

export interface PlaylistSummary {
  id: number;
  slug: string;
  name: string;
  description: string;
  category: 'all' | 'era' | 'artist' | 'mood' | 'curated';
  coverEmoji: string;
  coverImageUrl?: string | null;
  accentColor: string;
  songCount: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: string;
  isHost: boolean;
  isConnected: boolean;
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  tokensLeft: number;
  hasGuessedCurrent: boolean;
  lockedOutCurrent: boolean;
  gaveUpCurrent: boolean;
  lastRoundPoints: number;
  lastRoundTimeMs: number | null;
  frozenUntil: number | null;
  frozenByName: string | null;
  frozenDurationMs?: number | null;
  hangoverUntil: number | null;
  hangoverByName: string | null;
  partySipsTaken?: number;
  partySipsGiven?: number;
  partyCupPours?: number;
}

export interface RecentGuesser {
  playerId: string;
  playerName: string;
  avatar: string;
  timeMs: number;
  points: number;
  isFirst: boolean;
}

export interface DuelTrackInfo {
  title: string;
  artistDisplay: string;
  coverUrl: string | null;
  audioUrl?: string;
  audioOffsetSec: number;
}

export interface DuelRoundPayload {
  trackA: DuelTrackInfo;
  trackB: DuelTrackInfo;
  switchAtMs: number;
  voteUnlockAtMs: number;
  audioStopAtMs: number;
}

export interface DuelRevealInfo {
  trackA: { title: string; artistDisplay: string; coverUrl: string | null };
  trackB: { title: string; artistDisplay: string; coverUrl: string | null };
  winner: 'A' | 'B' | 'tie';
  votesA: Array<{
    playerId: string;
    playerName: string;
    avatar: string;
    pointsEarned: number;
    doubleVote?: boolean;
  }>;
  votesB: Array<{
    playerId: string;
    playerName: string;
    avatar: string;
    pointsEarned: number;
    doubleVote?: boolean;
  }>;
}

export interface ArtistUniqueEntry {
  playerId: string;
  playerName: string;
  avatar: string;
  songTitle: string | null;
  duplicateCount: number; // 0 = no answer, 1 = unique, >=2 = K-way collision
  timeMs: number | null;
  pointsEarned: number;
  godfatherVote?: boolean;
}

export interface ArtistUniqueRevealInfo {
  artistName: string;
  entries: ArtistUniqueEntry[];
}

export interface RouletteParticipant {
  playerId: string;
  playerName: string;
  avatar: string;
}

export interface RouletteRoundPayload {
  mode: 'drinks' | 'points';
  participants: RouletteParticipant[];
  giverId: string;
  drinkerId: string;
  giveSips: number;
  drinkSips: number;
  winPoints?: number;
  losePoints?: number;
  spin1EndsAt: number;
  spin2StartsAt: number;
  spin2EndsAt: number;
}

export interface RouletteRevealInfo {
  mode: 'drinks' | 'points';
  giverName: string;
  giverAvatar: string;
  giveSips: number;
  drinkerName: string;
  drinkerAvatar: string;
  drinkSips: number;
  winPoints?: number;
  losePoints?: number;
  samePerson: boolean;
}

export type BluffSubPhase = 'listening' | 'writing' | 'preparing' | 'voting';

export interface BluffVoteOption {
  optionId: string;
  text: string;
  isOwn: boolean;
}

export interface BluffRoundPayload {
  kind: 'lyric' | 'title';
  subPhase: BluffSubPhase;
  promptLine?: string;
  options?: BluffVoteOption[];
}

export interface BluffRevealEntry {
  optionId: string;
  text: string;
  isReal: boolean;
  authorId: string | null;
  authorName: string | null;
  authorAvatar: string | null;
  voters: Array<{
    playerId: string;
    playerName: string;
    avatar: string;
  }>;
}

export interface BluffRevealInfo {
  kind: 'lyric' | 'title';
  realText: string;
  entries: BluffRevealEntry[];
  cutAtSec?: number;
  revealPlayUntilSec?: number;
}

export interface PublicRoundState {
  roundNumber: number;
  totalRounds: number;
  roundType: RoundType;
  isGoldenRound: boolean;
  countdownEndsAt?: number;
  startedAt?: number;
  endsAt?: number;
  durationMs: number;
  audioUrl?: string;
  audioOffsetSec: number;
  audioProvider?: 'deezer' | 'itunes';
  shouldPlayAudio: boolean;
  options?: string[];
  promptStatement?: string;
  audioStopAt?: number;
  flashListening?: boolean;
  lyricPromptLine?: string;
  lyricCutAtSec?: number;
  lyricRevealEndSec?: number;
  lyricCutAtMs?: number;
  lyricListening?: boolean;
  lyricGrading?: boolean;
  yearRange?: { min: number; max: number };
  displaySong?: { title: string; artistDisplay: string; coverUrl: string | null };
  duel?: DuelRoundPayload;
  uniqueArtistName?: string;
  roulette?: RouletteRoundPayload;
  bluff?: BluffRoundPayload;
  wrongPenaltyFactor?: number;
  rewardMultiplier?: number;
  recentGuessers: RecentGuesser[];
}

export interface RoundPlayerResult {
  playerId: string;
  playerName: string;
  avatar: string;
  guessed: boolean;
  timeMs: number | null;
  pointsEarned: number;
  isFirst: boolean;
  streakBonus: number;
  totalScore: number;
  rank: number;
  rankDelta: number; // positive = climbed ranks, negative = dropped
  taxNote?: string;
  godfatherVote?: boolean;
}

export interface RoundOptionVote {
  option: string;
  isCorrect: boolean;
  isPass?: boolean;
  voters: Array<{
    playerId: string;
    playerName: string;
    avatar: string;
    timeMs: number | null;
    pointsEarned: number;
  }>;
}

export interface RoundYearGuess {
  playerId: string;
  playerName: string;
  avatar: string;
  guessedYear: number;
  diff: number;
  pointsEarned: number;
}

export interface RoundLyricGuess {
  playerId: string;
  playerName: string;
  avatar: string;
  guessText: string;
  aiScore: number; // 0..100 granular unit score
  timeMs: number | null;
  pointsEarned: number;
  feedback?: string;
}

export interface LyricRevealInfo {
  promptLine: string;
  missingLine: string;
  nextLine: string | null;
  cutAtSec: number;
  revealPlayUntilSec: number;
  guesses: RoundLyricGuess[];
}

export interface RoundRatingEntry {
  playerId: string;
  playerName: string;
  avatar: string;
  rating: number;
  diff: number;
  pointsEarned: number;
  doubleWeight?: boolean;
}

export interface SongRatingRevealInfo {
  average: number;
  ratings: RoundRatingEntry[];
}

export interface PartyCupState {
  pours: number;
  targetPours: number;
  fillPct: number;
  lastPourByName: string | null;
}

export interface PartySipTransferNote {
  fromName: string;
  sips: number;
  mirrored?: boolean;
  viaBuddy?: boolean;
  viaTarget?: boolean;
}

export type PartyOutcomeKind =
  | 'fastest'
  | 'correct'
  | 'wrong'
  | 'timeout'
  | 'pass'
  | 'neutral';

export interface PartyRoundPlayerSips {
  playerId: string;
  playerName: string;
  avatar: string;
  selfSips: number;
  giftedSips: number;
  totalDrinkThisRound: number;
  sipsToGiveTotal: number;
  sipsRemainingToGive: number;
  pouredCup: boolean;
  outcome?: PartyOutcomeKind;
  reason: string;
  receivedFrom: PartySipTransferNote[];
  totalSipsTaken: number;
  totalSipsGiven: number;
  godfatherVote?: boolean;
}

export type PartyRevealPhase = 'distributing' | 'revealed';

export interface PartyRevealState {
  phase: PartyRevealPhase;
  cup: PartyCupState;
  pouredByName: string | null;
  players: PartyRoundPlayerSips[];
  allDistributed: boolean;
  isGoldenRound?: boolean;
}

export interface PartyPodiumPlayer {
  playerId: string;
  playerName: string;
  avatar: string;
  rank: number;
  sipsTaken: number;
  selfSips: number;
  giftedSips: number;
  sipsGiven: number;
  cupPours: number;
  passCount: number;
  drinksKingCup: boolean;
}

export type PartyFinaleStage = 'ready' | 'flicker' | 'verdict';

export interface PartyPodiumSummary {
  cup: PartyCupState;
  standings: PartyPodiumPlayer[];
  awards: PodiumAward[];
  finaleStage: PartyFinaleStage;
  kingFinalPourByName: string | null;
}

export interface RoundRevealState {
  roundNumber: number;
  totalRounds: number;
  roundType: RoundType;
  promptStatement?: string;
  songTitle: string;
  artistDisplay: string;
  releaseYear: number | null;
  era: string | null;
  coverUrl: string | null;
  audioProvider: 'deezer' | 'itunes';
  externalUrl: string;
  roundResults: RoundPlayerResult[];
  optionVotes?: RoundOptionVote[];
  yearGuesses?: RoundYearGuess[];
  lyricReveal?: LyricRevealInfo;
  ratingReveal?: SongRatingRevealInfo;
  duelReveal?: DuelRevealInfo;
  artistUniqueReveal?: ArtistUniqueRevealInfo;
  rouletteReveal?: RouletteRevealInfo;
  bluffReveal?: BluffRevealInfo;
  taxEvents?: TaxRevealEvent[];
  partyReveal?: PartyRevealState;
  manualAdvance?: boolean;
  revealDurationMs: number;
  nextRoundAt: number;
  isFinalRound: boolean;
}

export interface PodiumAward {
  icon: string;
  title: string;
  playerName: string;
  avatar: string;
  detail: string;
}

export interface PodiumState {
  standings: PublicPlayer[];
  awards: PodiumAward[];
  playlistLabel: string;
  roundsPlayed: number;
  partySummary?: PartyPodiumSummary;
}

export type GuessStatus = 'correct' | 'close' | 'artist' | 'wrong';

export interface GuessEvaluation {
  status: GuessStatus;
  score: number;
  message: string;
}

export interface PrivateRoundState {
  revealedHint?: string;
  options?: string[];
  selectedOption?: string;
  submittedYear?: number;
  submittedRating?: number;
  submittedLyric?: string;
  submittedUniqueSongTitle?: string;
  submittedBluff?: string;
  taxTargetName?: string;
  spamBursts?: SpamBurst[];
  partyMirrorActive?: boolean;
  partyTargetName?: string;
  partyBuddyTargetName?: string;
  godfatherVoteActive?: boolean;
  usedPowerUpThisRound: boolean;
}

export interface PublicRoomSnapshot {
  code: string;
  phase: RoomPhase;
  settings: RoomSettings;
  players: PublicPlayer[];
  selfPlayerId: string;
  round: PublicRoundState | null;
  reveal: RoundRevealState | null;
  podium: PodiumState | null;
  partyCup?: PartyCupState;
  partyIntroStartedAt?: number;
  privateState: PrivateRoundState;
  serverNow: number;
}

// Client -> Server payload schemas
export const CreateRoomPayloadSchema = z.object({
  playerName: z.string().trim().min(1).max(20),
  avatar: z.string().min(1).max(32).default('av1:m:1:0:1:0'),
});

export const JoinRoomPayloadSchema = z.object({
  roomCode: z.string().trim().regex(/^[A-Za-z0-9]{3,8}$/),
  playerName: z.string().trim().min(1).max(20),
  avatar: z.string().min(1).max(32).default('av1:m:2:6:1:2'),
  sessionToken: z.string().max(128).optional(),
});

export const ReconnectPayloadSchema = z.object({
  roomCode: z.string().trim().regex(/^[A-Za-z0-9]{3,8}$/),
  sessionToken: z.string().min(8).max(128),
});

export const UpdateSettingsPayloadSchema = RoomSettingsSchema.partial();

export const SubmitGuessPayloadSchema = z.object({
  guess: z.string().trim().min(1).max(180),
});

export const UsePowerUpPayloadSchema = z.object({
  type: PowerUpTypeSchema,
  targetPlayerId: z.string().optional(),
});

export const SubmitOptionPayloadSchema = z.object({
  option: z.string().min(1).max(160),
});

export const SubmitYearPayloadSchema = z.object({
  year: z.number().int().min(YEAR_SLIDER_MIN).max(YEAR_SLIDER_MAX),
});

export const SubmitRatingPayloadSchema = z.object({
  rating: z.number().int().min(SONG_RATING_MIN).max(SONG_RATING_MAX),
});

export const DistributeSipsPayloadSchema = z.object({
  allocations: z
    .array(
      z.object({
        targetPlayerId: z.string().min(1).max(64),
        sips: z.number().int().min(1).max(100),
      })
    )
    .min(1)
    .max(24),
});

export const KickPlayerPayloadSchema = z.object({
  targetPlayerId: z.string().min(1),
});

export interface RoomActionAck<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface JoinSuccessData {
  roomCode: string;
  playerId: string;
  sessionToken: string;
}

// ---- Maneaua Zilei (Daily Challenge) ----

export interface DailyLeaderboardEntry {
  rank: number;
  playerName: string;
  avatar: string;
  timeMs: number;
  isCurrentUser?: boolean;
}

export interface DailySongReveal {
  title: string;
  artistDisplay: string;
  releaseYear: number | null;
  coverUrl: string | null;
  audioUrl?: string;
}

export interface DailyPlayerAttempt {
  playerName: string;
  avatar: string;
  guessed: boolean;
  timeMs: number | null;
  rank: number | null;
}

export interface DailyStats {
  totalPlayers: number;
  guessedCount: number;
  guessRatePct: number;
  avgTimeMs: number | null;
}

export interface DailyResultPayload {
  dateKey: string;
  dayNumber: number;
  nextResetAt: number;
  isArchive?: boolean;
  song: DailySongReveal;
  attempt: DailyPlayerAttempt;
  stats: DailyStats;
  top5: DailyLeaderboardEntry[];
}

export interface DailyArchiveLiveDay {
  dateKey: string;
  guessed: boolean;
  timeMs: number | null;
}

export interface DailyArchiveResponse {
  launchDateKey: string;
  todayKey: string;
  todayDayNumber: number;
  liveDays: DailyArchiveLiveDay[];
}

export interface DailyStatusResponse {
  dateKey: string;
  dayNumber: number;
  nextResetAt: number;
  alreadyPlayed: boolean;
  stats: DailyStats;
  result?: DailyResultPayload;
}

export interface DailyStartSession {
  token: string;
  dateKey: string;
  dayNumber: number;
  isArchive?: boolean;
  audioUrl: string;
  audioOffsetSec: number;
  durationMs: number;
  countdownEndsAt?: number;
  startedAt: number;
  endsAt: number;
  serverNow: number;
}

export interface DailyStartResponse {
  alreadyPlayed: boolean;
  result?: DailyResultPayload;
  session?: DailyStartSession;
}

export interface DailyGuessResponse {
  evaluation: GuessEvaluation;
  finished: boolean;
  result?: DailyResultPayload;
}

export const DailyStartPayloadSchema = z.object({
  playerName: z.string().trim().min(1).max(20),
  avatar: z.string().min(1).max(32).default('av1:m:1:0:1:0'),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const DailyArchiveResultPayloadSchema = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  playerName: z.string().trim().min(1).max(20).default('Jucător'),
  avatar: z.string().min(1).max(32).default('av1:m:1:0:1:0'),
  guessed: z.boolean(),
  timeMs: z.number().int().min(0).max(35_000).nullable(),
});

export const DailyGuessPayloadSchema = z.object({
  token: z.string().min(8).max(128),
  guess: z.string().trim().min(1).max(120),
});

export const DailyFinishPayloadSchema = z.object({
  token: z.string().min(8).max(128),
});

// ---- Problem Reporting & Admin Panel ----

export const ReportCategorySchema = z.enum([
  'not_manea',
  'audio_broken',
  'wrong_title_or_match',
  'ui_or_connection',
  'suggestion',
  'other_bug',
]);
export type ReportCategory = z.infer<typeof ReportCategorySchema>;

export const ReportContextScreenSchema = z.enum([
  'home',
  'lobby',
  'playing',
  'reveal',
  'podium',
  'daily',
]);
export type ReportContextScreen = z.infer<typeof ReportContextScreenSchema>;

export const ReportStatusSchema = z.enum(['open', 'resolved']);
export type ReportStatus = z.infer<typeof ReportStatusSchema>;

export const SubmitReportPayloadSchema = z.object({
  category: ReportCategorySchema,
  contextScreen: ReportContextScreenSchema,
  roomCode: z.string().trim().regex(/^[A-Za-z0-9]{3,8}$/).optional(),
  roundNumber: z.number().int().min(1).max(50).optional(),
  songTitle: z.string().trim().max(160).optional(),
  songArtist: z.string().trim().max(160).optional(),
  reporterName: z.string().trim().max(40).optional(),
  details: z.string().trim().max(240).optional(),
});
export type SubmitReportPayload = z.infer<typeof SubmitReportPayloadSchema>;

export interface ProblemReportRecord {
  id: number;
  category: ReportCategory;
  contextScreen: ReportContextScreen;
  songId: number | null;
  songTitle: string | null;
  songArtist: string | null;
  roomCode: string | null;
  reporterName: string | null;
  details: string | null;
  userAgent: string | null;
  status: ReportStatus;
  resolvedBy: string | null;
  resolvedAt: number | null;
  createdAt: number;
}

export const AdminLoginPayloadSchema = z.object({
  username: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_.-]+$/),
  password: z.string().min(1).max(128),
});

export const AdminChangePasswordPayloadSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

export const UpdateReportStatusPayloadSchema = z.object({
  status: ReportStatusSchema,
});

export interface AdminLiveRoomSummary {
  code: string;
  phase: RoomPhase;
  playerCount: number;
  connectedCount: number;
  roundsCount: number;
  currentRound: number;
  playlistSlugs: string[];
  difficulty: Difficulty;
  createdAt: number;
}

export interface AdminOverviewResponse {
  admin: {
    id: number;
    username: string;
    role: string;
  };
  reports: {
    open: number;
    resolved: number;
    total: number;
  };
  catalog: {
    totalSongs: number;
    artistPlaylists: number;
  };
  live: {
    activeRooms: number;
    connectedPlayers: number;
    rooms: AdminLiveRoomSummary[];
  };
  daily: {
    dateKey: string;
    dayNumber: number;
    songTitle: string | null;
    songArtist: string | null;
    stats: DailyStats;
    top5: DailyLeaderboardEntry[];
  };
  completedGames: {
    total: number;
    today: number;
  };
  storageBackend: string;
}

export interface AdminDailyPlayerAttempt {
  playerName: string;
  avatar: string;
  guessed: boolean;
  timeMs: number | null;
  createdAt: string;
}

export interface AdminDailyDayOption {
  dateKey: string;
  dayNumber: number;
  liveTotal: number;
  liveGuessed: number;
  archiveTotal: number;
  archiveGuessed: number;
}

export interface AdminDailyDetailsResponse {
  dateKey: string;
  dayNumber: number;
  songTitle: string | null;
  songArtist: string | null;
  liveGuessed: AdminDailyPlayerAttempt[];
  liveMissed: AdminDailyPlayerAttempt[];
  archiveGuessed: AdminDailyPlayerAttempt[];
  archiveMissed: AdminDailyPlayerAttempt[];
  availableDays: AdminDailyDayOption[];
}

export interface AdminCompletedGameRecord {
  id: number;
  roomCode: string;
  gameMode: GameMode;
  partyDrinkMode: PartyDrinkMode | null;
  roundsPlayed: number;
  playerCount: number;
  players: string[];
  playlistLabel: string | null;
  completedAt: number;
}

export interface AdminGamesStatsResponse {
  totalGames: number;
  todayGames: number;
  last7DaysGames: number;
  avgPlayers: number;
  avgRounds: number;
  byMode: {
    classic: number;
    chaotic: number;
    partyDrinking: number;
    partyPoints: number;
  };
  recentGames: AdminCompletedGameRecord[];
}

export interface AdminCatalogAlbumStat {
  slug: string;
  name: string;
  category: 'all' | 'era' | 'artist' | 'mood' | 'curated';
  hitsCount: number;
  mediumCount: number;
  totalCount: number;
}

export interface AdminCatalogResponse {
  totalActiveSongs: number;
  albums: AdminCatalogAlbumStat[];
}
