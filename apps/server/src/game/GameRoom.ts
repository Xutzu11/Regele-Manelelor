import crypto from 'node:crypto';
import {
  buildPartialTitleHint,
  computeStartingTokens,
  evaluateSongGuess,
  type AdminLiveRoomSummary,
  type GuessEvaluation,
  type PodiumAward,
  type PodiumState,
  type PowerUpType,
  type PrivateRoundState,
  type PublicPlayer,
  type PublicRoomSnapshot,
  type PublicRoundState,
  type RecentGuesser,
  type RoomPhase,
  type RoomSettings,
  type RoundPlayerResult,
  type RoundRevealState,
} from '@regele/shared';
import type { CatalogSong, ICatalogRepository } from '../db/index.js';
import type { AudioPreviewResolver, ResolvedAudio } from '../services/audioResolver.js';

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
  tokensLeft: number;
  powerUpsUsedTotal: number;
  fastestGuessMs: number | null;
  totalGuessMs: number;
  // Per-round mutable state
  hasGuessedCurrent: boolean;
  lockedOutCurrent: boolean;
  gaveUpCurrent: boolean;
  lastRoundPoints: number;
  lastRoundTimeMs: number | null;
  lastRoundIsFirst: boolean;
  lastRoundStreakBonus: number;
  lastGuessAtMs: number;
  frozenUntil: number | null;
  freezeImmunityUntil: number;
  frozenByName: string | null;
  privateState: PrivateRoundState;
}

interface PreparedRound {
  song: CatalogSong;
  audio: ResolvedAudio;
  audioOffsetSec: number;
}

export interface RoomEventCallbacks {
  onBroadcastState: (room: GameRoom) => void;
  onToast: (roomCode: string, payload: { type: 'info' | 'freeze' | 'guess' | 'error'; text: string }) => void;
  onPlayerFeedback: (socketId: string, evaluation: GuessEvaluation) => void;
}

const COUNTDOWN_MS = 3000;
const REVEAL_MS = 5000;
const FREEZE_DURATION_MS = 10_000;
const FREEZE_IMMUNITY_MS = 15_000;
const GUESS_COOLDOWN_MS = 350;
const HOST_TRANSFER_LOBBY_GRACE_MS = 6_000;
const HOST_TRANSFER_GAME_GRACE_MS = 20_000;
const EMPTY_ROOM_ABORT_MS = 30_000;

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Efraimidis–Spirakis weighted random permutation for a pre-ranked song pool.
 * Top-ranked tracks (~first third) get up to ~2.2x higher draw weight than the tail,
 * making large Hituri (1,000) / Mediu (2,500) pools feel packed with recognizable hits
 * while preserving full variety across matches.
 */
function weightedShuffleByRank<T>(rankedPool: T[]): T[] {
  const n = rankedPool.length;
  if (n <= 1) return [...rankedPool];
  const denom = Math.max(1, n - 1);
  return rankedPool
    .map((item, idx) => {
      const ratio = 1 - idx / denom; // 1.0 at rank #1 -> 0.0 at tail
      const weight = 1 + 1.2 * Math.pow(ratio, 1.3);
      const u = Math.max(1e-9, Math.random());
      return { item, key: Math.pow(u, 1 / weight) };
    })
    .sort((a, b) => b.key - a.key)
    .map((entry) => entry.item);
}

export class GameRoom {
  public readonly code: string;
  public readonly createdAt: number = Date.now();
  public lastActivityAt: number = Date.now();

  private phase: RoomPhase = 'lobby';
  private settings: RoomSettings = {
    playlistSlugs: ['toate-piesele'],
    roundsCount: 10,
    roundDurationSec: 25,
    difficulty: 'hits',
    audioMode: 'party',
    matchStrictness: 'normal',
    powerUpsEnabled: true,
  };

  private players = new Map<string, InternalPlayer>();
  private socketToPlayer = new Map<string, string>();
  private tokenToPlayer = new Map<string, string>();

  private songPool: CatalogSong[] = [];
  private candidateQueue: CatalogSong[] = [];
  private currentRoundNumber = 0;
  private currentPrepared: PreparedRound | null = null;
  private nextPreparedPromise: Promise<PreparedRound | null> | null = null;

  private roundStartedAt = 0;
  private roundEndsAt = 0;
  private countdownEndsAt = 0;
  private revealEndsAt = 0;
  private recentGuessers: RecentGuesser[] = [];
  private currentReveal: RoundRevealState | null = null;
  private currentPodium: PodiumState | null = null;
  private previousRanks = new Map<string, number>();
  private roundSongHistory = new Map<
    number,
    { songId: number; songTitle: string; songArtist: string }
  >();
  private availableSongsCache = 0;

  private phaseTimer: ReturnType<typeof setTimeout> | null = null;
  private hostTransferTimer: ReturnType<typeof setTimeout> | null = null;
  private freezeTimers = new Map<string, ReturnType<typeof setTimeout>>();

  // Guards against concurrent async startGame / advanceAfterReveal & stale awaits after returnToLobby
  private gameGeneration = 0;
  private isStarting = false;
  private isAdvancing = false;
  private lastConnectedAt: number = Date.now();

  constructor(
    code: string,
    private readonly catalog: ICatalogRepository,
    private readonly resolver: AudioPreviewResolver,
    private readonly callbacks: RoomEventCallbacks
  ) {
    this.code = code;
    this.refreshAvailableSongsCount();
  }

  public getPhase(): RoomPhase {
    return this.phase;
  }

  public getPlayerCount(): number {
    return this.players.size;
  }

  public getConnectedCount(): number {
    let n = 0;
    for (const p of this.players.values()) if (p.isConnected) n++;
    return n;
  }

  public getPlayers(): InternalPlayer[] {
    return Array.from(this.players.values());
  }

  public getSongInfoForRound(
    roundNumber?: number
  ): { songId: number; songTitle: string; songArtist: string } | null {
    if (roundNumber !== undefined) {
      const hist = this.roundSongHistory.get(roundNumber);
      if (hist) return hist;
    }
    if (this.currentPrepared) {
      return {
        songId: this.currentPrepared.song.id,
        songTitle: this.currentPrepared.song.title,
        songArtist: this.currentPrepared.song.artistDisplay,
      };
    }
    return null;
  }

  public getAdminSummary(): AdminLiveRoomSummary {
    return {
      code: this.code,
      phase: this.phase,
      playerCount: this.players.size,
      connectedCount: this.getConnectedCount(),
      roundsCount: this.settings.roundsCount,
      currentRound: this.currentRoundNumber,
      playlistSlugs: [...this.settings.playlistSlugs],
      difficulty: this.settings.difficulty,
      createdAt: this.createdAt,
    };
  }

  public getPlayerBySocket(socketId: string): InternalPlayer | null {
    const pid = this.socketToPlayer.get(socketId);
    return pid ? this.players.get(pid) ?? null : null;
  }

  public refreshAvailableSongsCount() {
    if (this.settings.playlistSlugs.length === 0) {
      this.availableSongsCache = 0;
      return;
    }
    this.availableSongsCache = this.catalog.getSongsForSelection(
      this.settings.playlistSlugs,
      this.settings.difficulty
    ).length;
  }

  public addPlayer(
    socketId: string,
    name: string,
    avatar: string,
    isHost = false
  ): { player: InternalPlayer } | { error: string } {
    this.touch();
    if (this.players.size >= 24) {
      return { error: 'Camera este plină (maxim 24 de jucători).' };
    }

    const cleanName = name.trim().slice(0, 20);
    for (const existing of this.players.values()) {
      if (existing.name.toLowerCase() === cleanName.toLowerCase() && existing.isConnected) {
        return { error: 'Există deja un jucător cu acest nume în cameră.' };
      }
    }

    const id = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(16).toString('hex');
    const tokensLeft =
      this.phase === 'lobby'
        ? computeStartingTokens(this.settings.roundsCount, this.settings.powerUpsEnabled)
        : Math.max(
            0,
            Math.floor(
              computeStartingTokens(this.settings.roundsCount, this.settings.powerUpsEnabled) / 2
            )
          );

    const player: InternalPlayer = {
      id,
      sessionToken,
      socketId,
      name: cleanName,
      avatar,
      isHost: isHost || this.players.size === 0,
      isConnected: true,
      score: 0,
      streak: 0,
      bestStreak: 0,
      correctCount: 0,
      tokensLeft,
      powerUpsUsedTotal: 0,
      fastestGuessMs: null,
      totalGuessMs: 0,
      hasGuessedCurrent: false,
      lockedOutCurrent: false,
      gaveUpCurrent: false,
      lastRoundPoints: 0,
      lastRoundTimeMs: null,
      lastRoundIsFirst: false,
      lastRoundStreakBonus: 0,
      lastGuessAtMs: 0,
      frozenUntil: null,
      freezeImmunityUntil: 0,
      frozenByName: null,
      privateState: { usedPowerUpThisRound: false },
    };

    this.players.set(id, player);
    this.socketToPlayer.set(socketId, id);
    this.tokenToPlayer.set(sessionToken, id);
    this.lastConnectedAt = Date.now();
    this.callbacks.onBroadcastState(this);
    return { player };
  }

  public reconnectPlayer(
    socketId: string,
    sessionToken: string
  ): { player: InternalPlayer; replacedSocketId: string | null } | null {
    this.touch();
    const pid = this.tokenToPlayer.get(sessionToken);
    if (!pid) return null;
    const player = this.players.get(pid);
    if (!player) return null;

    let replacedSocketId: string | null = null;
    if (player.socketId && player.socketId !== socketId) {
      replacedSocketId = player.socketId;
      this.socketToPlayer.delete(player.socketId);
    }
    player.socketId = socketId;
    player.isConnected = true;
    this.lastConnectedAt = Date.now();
    if (player.isHost) {
      this.clearHostTransferTimer();
    }
    this.socketToPlayer.set(socketId, pid);
    this.callbacks.onBroadcastState(this);
    return { player, replacedSocketId };
  }

  public disconnectSocket(socketId: string) {
    const pid = this.socketToPlayer.get(socketId);
    if (!pid) return;
    this.socketToPlayer.delete(socketId);
    const player = this.players.get(pid);
    if (!player) return;
    player.socketId = null;
    player.isConnected = false;

    if (this.getConnectedCount() > 0) {
      this.lastConnectedAt = Date.now();
    }

    // Schedule graceful Host failover so a quick refresh keeps Host, while real disconnects never deadlock Lobby/Podium/Game
    if (player.isHost) {
      this.scheduleHostFailover(pid);
    }

    this.callbacks.onBroadcastState(this);
    if (this.phase === 'playing') {
      this.checkIfAllFinished();
    }
  }

  public leavePlayer(socketId: string) {
    const pid = this.socketToPlayer.get(socketId);
    if (!pid) return;
    const player = this.players.get(pid);
    if (!player) return;

    this.socketToPlayer.delete(socketId);
    this.tokenToPlayer.delete(player.sessionToken);
    this.players.delete(pid);
    this.clearFreezeTimer(pid);

    if (player.isHost) {
      this.clearHostTransferTimer();
      const nextHost =
        Array.from(this.players.values()).find((p) => p.isConnected) ??
        Array.from(this.players.values())[0];
      if (nextHost) {
        nextHost.isHost = true;
        this.callbacks.onToast(this.code, {
          type: 'info',
          text: `${nextHost.name} este acum gazda camerei.`,
        });
      }
    }

    this.callbacks.onBroadcastState(this);
    if (this.phase === 'playing') {
      this.checkIfAllFinished();
    }
  }

  public kickPlayer(
    hostSocketId: string,
    targetPlayerId: string
  ): { ok: boolean; error?: string; kickedSocketId?: string | null; kickedName?: string } {
    this.touch();
    const host = this.getPlayerBySocket(hostSocketId);
    if (!host?.isHost) return { ok: false, error: 'Doar gazda poate scoate jucători.' };
    if (this.phase !== 'lobby') return { ok: false, error: 'Poți scoate jucători doar din lobby.' };
    if (host.id === targetPlayerId) return { ok: false, error: 'Nu te poți scoate pe tine.' };

    const target = this.players.get(targetPlayerId);
    if (!target) return { ok: false, error: 'Jucătorul nu există.' };

    const kickedSocketId = target.socketId;
    const kickedName = target.name;
    if (target.socketId) {
      this.socketToPlayer.delete(target.socketId);
    }
    this.tokenToPlayer.delete(target.sessionToken);
    this.players.delete(targetPlayerId);
    this.clearFreezeTimer(targetPlayerId);

    this.callbacks.onBroadcastState(this);
    return { ok: true, kickedSocketId, kickedName };
  }

  public updateSettings(socketId: string, patch: Partial<RoomSettings>): { ok: boolean; error?: string } {
    this.touch();
    const player = this.getPlayerBySocket(socketId);
    if (!player?.isHost) return { ok: false, error: 'Doar gazda poate schimba setările.' };
    if (this.phase !== 'lobby') return { ok: false, error: 'Setările pot fi schimbate doar în lobby.' };

    this.settings = {
      ...this.settings,
      ...patch,
      playlistSlugs:
        patch.playlistSlugs !== undefined ? patch.playlistSlugs : this.settings.playlistSlugs,
    };

    this.refreshAvailableSongsCount();

    const startTokens = computeStartingTokens(this.settings.roundsCount, this.settings.powerUpsEnabled);
    for (const p of this.players.values()) {
      p.tokensLeft = startTokens;
    }

    this.callbacks.onBroadcastState(this);
    return { ok: true };
  }

  public async startGame(socketId: string): Promise<{ ok: boolean; error?: string }> {
    this.touch();
    const player = this.getPlayerBySocket(socketId);
    if (!player?.isHost) return { ok: false, error: 'Doar gazda poate porni jocul.' };
    if (this.isStarting) {
      return { ok: false, error: 'Jocul se încarcă deja...' };
    }
    if (this.phase !== 'lobby' && this.phase !== 'podium') {
      return { ok: false, error: 'Jocul este deja în desfășurare.' };
    }

    if (this.settings.playlistSlugs.length === 0) {
      return {
        ok: false,
        error: 'Selectează cel puțin un album.',
      };
    }

    const pool = this.catalog.getSongsForSelection(
      this.settings.playlistSlugs,
      this.settings.difficulty
    );
    if (pool.length < 3) {
      return {
        ok: false,
        error: 'Prea puține piese pentru selecția asta.',
      };
    }

    this.isStarting = true;
    const gen = ++this.gameGeneration;
    try {
      this.songPool = pool;
      this.candidateQueue = weightedShuffleByRank(pool);
      this.currentRoundNumber = 0;
      this.currentReveal = null;
      this.currentPodium = null;
      this.previousRanks.clear();
      this.roundSongHistory.clear();

      const startTokens = computeStartingTokens(this.settings.roundsCount, this.settings.powerUpsEnabled);
      for (const p of this.players.values()) {
        p.score = 0;
        p.streak = 0;
        p.bestStreak = 0;
        p.correctCount = 0;
        p.tokensLeft = startTokens;
        p.powerUpsUsedTotal = 0;
        p.fastestGuessMs = null;
        p.totalGuessMs = 0;
        this.resetPlayerForRound(p);
      }

      // Prepare first song right away before broadcasting countdown
      const firstPrepared = await this.pullNextPlayableSong();
      // Abort cleanly if room returned to lobby or was destroyed while fetching audio
      if (gen !== this.gameGeneration || this.players.size === 0) {
        return { ok: false, error: 'Pornirea jocului a fost anulată.' };
      }
      if (!firstPrepared) {
        return { ok: false, error: 'Nu s-a putut încărca niciun preview audio. Verifică conexiunea la internet.' };
      }

      this.currentPrepared = firstPrepared;
      this.startCountdownForCurrent();
      return { ok: true };
    } finally {
      this.isStarting = false;
    }
  }

  public returnToLobby(socketId: string): { ok: boolean; error?: string } {
    this.touch();
    const player = this.getPlayerBySocket(socketId);
    if (!player?.isHost) return { ok: false, error: 'Doar gazda poate reveni în lobby.' };
    this.resetToLobbyInternal();
    return { ok: true };
  }

  private resetToLobbyInternal() {
    this.gameGeneration += 1;
    this.isStarting = false;
    this.isAdvancing = false;
    this.clearPhaseTimer();
    this.clearAllFreezeTimers();
    this.phase = 'lobby';
    this.currentRoundNumber = 0;
    this.currentPrepared = null;
    this.nextPreparedPromise = null;
    this.currentReveal = null;
    this.currentPodium = null;
    this.previousRanks.clear();
    this.roundSongHistory.clear();
    this.recentGuessers = [];

    const startTokens = computeStartingTokens(this.settings.roundsCount, this.settings.powerUpsEnabled);
    for (const p of this.players.values()) {
      p.tokensLeft = startTokens;
      this.resetPlayerForRound(p);
    }

    this.callbacks.onBroadcastState(this);
  }

  public skipReveal(socketId: string): { ok: boolean; error?: string } {
    this.touch();
    const player = this.getPlayerBySocket(socketId);
    if (!player?.isHost) return { ok: false, error: 'Doar gazda poate trece la runda următoare.' };
    if (this.phase !== 'reveal') return { ok: false, error: 'Nu suntem în faza de dezvăluire.' };
    if (this.isAdvancing) return { ok: true };

    this.clearPhaseTimer();
    void this.advanceAfterReveal();
    return { ok: true };
  }

  public submitGuess(socketId: string, rawGuess: string): { ok: boolean; error?: string; evaluation?: GuessEvaluation } {
    this.touch();
    if (this.phase !== 'playing' || !this.currentPrepared) {
      return { ok: false, error: 'Runda nu este activă.' };
    }
    const player = this.getPlayerBySocket(socketId);
    if (!player) return { ok: false, error: 'Jucător necunoscut.' };
    if (player.hasGuessedCurrent) return { ok: false, error: 'Ai ghicit deja această piesă!' };
    if (player.lockedOutCurrent) return { ok: false, error: 'Ai folosit deja varianta finală în această rundă.' };

    const now = Date.now();
    if (player.frozenUntil && now < player.frozenUntil) {
      const secs = Math.ceil((player.frozenUntil - now) / 1000);
      return { ok: false, error: `Ești înghețat încă ${secs}s!` };
    }
    if (now - player.lastGuessAtMs < GUESS_COOLDOWN_MS) {
      return { ok: false, error: 'Prea repede! Încearcă din nou.' };
    }
    player.lastGuessAtMs = now;

    // If player used 4-options power-up, they must pick from the 4 buttons
    if (player.privateState.options && !player.privateState.selectedOption) {
      return { ok: false, error: 'Alege una dintre cele 4 variante!' };
    }

    const song = this.currentPrepared.song;
    const evaluation = evaluateSongGuess(
      rawGuess,
      {
        title: song.title,
        aliases: song.aliases,
        artists: song.artists,
      },
      this.settings.matchStrictness
    );

    if (evaluation.status === 'correct') {
      this.awardCorrectGuess(player, now);
    }

    if (player.socketId) {
      this.callbacks.onPlayerFeedback(player.socketId, evaluation);
    }
    return { ok: true, evaluation };
  }

  public submitOption(socketId: string, chosenOption: string): { ok: boolean; error?: string } {
    this.touch();
    if (this.phase !== 'playing' || !this.currentPrepared) {
      return { ok: false, error: 'Runda nu este activă.' };
    }
    const player = this.getPlayerBySocket(socketId);
    if (!player) return { ok: false, error: 'Jucător necunoscut.' };
    if (player.hasGuessedCurrent || player.lockedOutCurrent) {
      return { ok: false, error: 'Ai răspuns deja în această rundă.' };
    }

    const now = Date.now();
    if (player.frozenUntil && now < player.frozenUntil) {
      return { ok: false, error: 'Ești înghețat! Așteaptă să expire blocarea.' };
    }
    if (!player.privateState.options || !player.privateState.options.includes(chosenOption)) {
      return { ok: false, error: 'Opțiune invalidă.' };
    }

    player.privateState.selectedOption = chosenOption;

    if (chosenOption === this.currentPrepared.song.title) {
      this.awardCorrectGuess(player, now);
      if (player.socketId) {
        this.callbacks.onPlayerFeedback(player.socketId, {
          status: 'correct',
          score: 1,
          message: 'Corect! Varianta bună!',
        });
      }
    } else {
      player.lockedOutCurrent = true;
      player.streak = 0;
      if (player.socketId) {
        this.callbacks.onPlayerFeedback(player.socketId, {
          status: 'wrong',
          score: 0,
          message: 'Variantă greșită — blocat runda asta.',
        });
      }
      this.callbacks.onBroadcastState(this);
      this.checkIfAllFinished();
    }

    return { ok: true };
  }

  public giveUp(socketId: string): { ok: boolean; error?: string } {
    this.touch();
    if (this.phase !== 'playing' || !this.currentPrepared) {
      return { ok: false, error: 'Runda nu este activă.' };
    }
    const player = this.getPlayerBySocket(socketId);
    if (!player) return { ok: false, error: 'Jucător necunoscut.' };
    if (player.hasGuessedCurrent || player.lockedOutCurrent || player.gaveUpCurrent) {
      return { ok: false, error: 'Ai terminat deja runda curentă.' };
    }

    player.gaveUpCurrent = true;
    player.lockedOutCurrent = true;
    player.streak = 0;

    this.callbacks.onBroadcastState(this);
    this.checkIfAllFinished();
    return { ok: true };
  }

  public usePowerUp(
    socketId: string,
    type: PowerUpType,
    targetPlayerId?: string
  ): { ok: boolean; error?: string } {
    this.touch();
    if (!this.settings.powerUpsEnabled) {
      return { ok: false, error: 'Power-up-urile sunt dezactivate în această cameră.' };
    }
    if (this.phase !== 'playing' || !this.currentPrepared) {
      return { ok: false, error: 'Poți folosi power-up-uri doar în timpul rundei!' };
    }

    const player = this.getPlayerBySocket(socketId);
    if (!player) return { ok: false, error: 'Jucător necunoscut.' };
    if (player.tokensLeft <= 0) return { ok: false, error: 'Nu mai ai jetoane de power-up!' };
    if (player.hasGuessedCurrent || player.lockedOutCurrent) {
      return { ok: false, error: 'Ai terminat deja runda curentă.' };
    }
    if (player.privateState.usedPowerUpThisRound) {
      return { ok: false, error: 'Poți folosi maxim 1 power-up pe rundă.' };
    }
    const now = Date.now();
    if (player.frozenUntil && now < player.frozenUntil) {
      return { ok: false, error: 'Nu poți folosi power-up cât timp ești înghețat!' };
    }

    const song = this.currentPrepared.song;

    if (type === 'freeze') {
      if (!targetPlayerId) return { ok: false, error: 'Alege jucătorul pe care vrei să îl îngheți.' };
      const target = this.players.get(targetPlayerId);
      if (!target || !target.isConnected) return { ok: false, error: 'Jucătorul țintă nu este disponibil.' };
      if (target.id === player.id) return { ok: false, error: 'Nu te poți îngheța pe tine!' };
      if (target.hasGuessedCurrent || target.lockedOutCurrent) {
        return { ok: false, error: `${target.name} a terminat deja runda.` };
      }
      if ((target.frozenUntil && now < target.frozenUntil) || now < target.freezeImmunityUntil) {
        return { ok: false, error: `${target.name} este protejat temporar împotriva înghețării.` };
      }

      player.tokensLeft--;
      player.powerUpsUsedTotal++;
      player.privateState.usedPowerUpThisRound = true;

      target.frozenUntil = now + FREEZE_DURATION_MS;
      target.freezeImmunityUntil = now + FREEZE_IMMUNITY_MS;
      target.frozenByName = player.name;

      this.clearFreezeTimer(target.id);
      this.freezeTimers.set(
        target.id,
        setTimeout(() => {
          target.frozenUntil = null;
          target.frozenByName = null;
          this.freezeTimers.delete(target.id);
          this.callbacks.onBroadcastState(this);
        }, FREEZE_DURATION_MS)
      );

      this.callbacks.onToast(this.code, {
        type: 'freeze',
        text: `${player.name} l-a înghețat pe ${target.name} 10s!`,
      });
      this.callbacks.onBroadcastState(this);
      return { ok: true };
    }

    if (type === 'artist') {
      player.tokensLeft--;
      player.powerUpsUsedTotal++;
      player.privateState.usedPowerUpThisRound = true;
      player.privateState.revealedArtist = song.artistDisplay;
      this.callbacks.onBroadcastState(this);
      return { ok: true };
    }

    if (type === 'hint') {
      player.tokensLeft--;
      player.powerUpsUsedTotal++;
      player.privateState.usedPowerUpThisRound = true;
      player.privateState.revealedHint = buildPartialTitleHint(song.title);
      this.callbacks.onBroadcastState(this);
      return { ok: true };
    }

    if (type === 'options') {
      const distractors = this.catalog.getDistractorTitles(song, this.songPool, 3);
      const options = shuffleArray([song.title, ...distractors]);
      player.tokensLeft--;
      player.powerUpsUsedTotal++;
      player.privateState.usedPowerUpThisRound = true;
      player.privateState.options = options;
      this.callbacks.onBroadcastState(this);
      return { ok: true };
    }

    return { ok: false, error: 'Power-up necunoscut.' };
  }

  public getSnapshotForPlayer(playerId: string): PublicRoomSnapshot {
    const self = this.players.get(playerId);
    const shouldPlayAudio =
      this.settings.audioMode === 'remote' ? true : Boolean(self?.isHost);

    const playersList: PublicPlayer[] = Array.from(this.players.values())
      .sort((a, b) => b.score - a.score || b.correctCount - a.correctCount || a.name.localeCompare(b.name))
      .map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        isHost: p.isHost,
        isConnected: p.isConnected,
        score: p.score,
        streak: p.streak,
        bestStreak: p.bestStreak,
        correctCount: p.correctCount,
        tokensLeft: p.tokensLeft,
        hasGuessedCurrent: p.hasGuessedCurrent,
        lockedOutCurrent: p.lockedOutCurrent,
        gaveUpCurrent: p.gaveUpCurrent,
        lastRoundPoints: p.lastRoundPoints,
        lastRoundTimeMs: p.lastRoundTimeMs,
        frozenUntil: p.frozenUntil && p.frozenUntil > Date.now() ? p.frozenUntil : null,
        frozenByName: p.frozenUntil && p.frozenUntil > Date.now() ? p.frozenByName : null,
      }));

    let round: PublicRoundState | null = null;
    if (
      (this.phase === 'countdown' || this.phase === 'playing' || this.phase === 'reveal') &&
      this.currentPrepared
    ) {
      const durationMs = this.settings.roundDurationSec * 1000;
      const totalRounds = Math.min(this.settings.roundsCount, this.songPool.length);
      round = {
        roundNumber: this.currentRoundNumber,
        totalRounds,
        isGoldenRound: this.isCurrentRoundGolden(),
        countdownEndsAt: this.phase === 'countdown' ? this.countdownEndsAt : undefined,
        startedAt: this.phase !== 'countdown' ? this.roundStartedAt : undefined,
        endsAt: this.phase === 'playing' ? this.roundEndsAt : undefined,
        durationMs,
        // Audio URL is sent during countdown (for preloading), playing, and reveal so Host playback NEVER stops prematurely
        audioUrl: shouldPlayAudio ? this.currentPrepared.audio.url : undefined,
        audioOffsetSec: this.currentPrepared.audioOffsetSec,
        audioProvider: this.currentPrepared.audio.provider,
        shouldPlayAudio,
        recentGuessers: this.recentGuessers,
      };
    }

    return {
      code: this.code,
      phase: this.phase,
      settings: this.settings,
      players: playersList,
      selfPlayerId: playerId,
      round,
      reveal: this.phase === 'reveal' ? this.currentReveal : null,
      podium: this.phase === 'podium' ? this.currentPodium : null,
      privateState: self?.privateState ?? { usedPowerUpThisRound: false },
      serverNow: Date.now(),
      availableSongsForSettings: this.availableSongsCache,
    };
  }

  public destroy() {
    this.gameGeneration += 1;
    this.clearPhaseTimer();
    this.clearHostTransferTimer();
    this.clearAllFreezeTimers();
  }

  private isCurrentRoundGolden(): boolean {
    const totalRounds = Math.min(this.settings.roundsCount, this.songPool.length);
    return totalRounds >= 2 && this.currentRoundNumber >= totalRounds;
  }

  private awardCorrectGuess(player: InternalPlayer, now: number) {
    const durationMs = this.settings.roundDurationSec * 1000;
    const elapsedMs = Math.max(100, now - this.roundStartedAt);
    const remainingMs = Math.max(0, this.roundEndsAt - now);

    const isFirst = this.recentGuessers.length === 0;
    const basePoints = 500;
    const speedBonus = Math.round(500 * (remainingMs / durationMs));
    const firstBonus = isFirst ? 100 : 0;

    player.streak += 1;
    if (player.streak > player.bestStreak) player.bestStreak = player.streak;
    const streakBonus = player.streak >= 3 ? 50 : 0;

    const multiplier = this.isCurrentRoundGolden() ? 2 : 1;
    const totalEarned = (basePoints + speedBonus + firstBonus + streakBonus) * multiplier;

    player.score += totalEarned;
    player.correctCount += 1;
    player.hasGuessedCurrent = true;
    player.lastRoundPoints = totalEarned;
    player.lastRoundTimeMs = elapsedMs;
    player.lastRoundIsFirst = isFirst;
    player.lastRoundStreakBonus = streakBonus;
    player.totalGuessMs += elapsedMs;
    if (player.fastestGuessMs === null || elapsedMs < player.fastestGuessMs) {
      player.fastestGuessMs = elapsedMs;
    }

    this.recentGuessers.push({
      playerId: player.id,
      playerName: player.name,
      avatar: player.avatar,
      timeMs: elapsedMs,
      points: totalEarned,
      isFirst,
    });

    this.callbacks.onToast(this.code, {
      type: 'guess',
      text: `${player.name} a ghicit în ${(elapsedMs / 1000).toFixed(1)}s (+${totalEarned})`,
    });

    this.callbacks.onBroadcastState(this);
    // Crucial: music keeps playing if other players haven't guessed yet — even when Host guessed!
    this.checkIfAllFinished();
  }

  private checkIfAllFinished() {
    if (this.phase !== 'playing') return;
    const activePlayers = Array.from(this.players.values()).filter((p) => p.isConnected);
    if (activePlayers.length === 0) return;

    const everyoneDone = activePlayers.every((p) => p.hasGuessedCurrent || p.lockedOutCurrent);
    if (everyoneDone) {
      this.clearPhaseTimer();
      // Small 750ms grace beat so the final player sees their green celebration before reveal
      this.phaseTimer = setTimeout(() => this.enterRevealPhase(), 750);
    }
  }

  private startCountdownForCurrent() {
    this.clearPhaseTimer();
    this.clearAllFreezeTimers();
    // Snapshot rankings before this round so Reveal can show rank climb/drop arrows
    if (this.currentRoundNumber >= 1) {
      this.previousRanks = this.computeLeaderboardRanks();
    } else {
      this.previousRanks.clear();
    }
    this.currentRoundNumber += 1;
    if (this.currentPrepared) {
      this.roundSongHistory.set(this.currentRoundNumber, {
        songId: this.currentPrepared.song.id,
        songTitle: this.currentPrepared.song.title,
        songArtist: this.currentPrepared.song.artistDisplay,
      });
    }
    this.recentGuessers = [];
    this.currentReveal = null;

    for (const p of this.players.values()) {
      this.resetPlayerForRound(p);
    }

    this.phase = 'countdown';
    this.countdownEndsAt = Date.now() + COUNTDOWN_MS;
    this.callbacks.onBroadcastState(this);

    // Pre-fetch next round's audio in the background so transitions are seamless
    const targetRounds = Math.min(this.settings.roundsCount, this.songPool.length);
    if (this.currentRoundNumber < targetRounds) {
      this.nextPreparedPromise = this.pullNextPlayableSong();
    } else {
      this.nextPreparedPromise = null;
    }

    this.phaseTimer = setTimeout(() => this.enterPlayingPhase(), COUNTDOWN_MS);
  }

  private enterPlayingPhase() {
    this.clearPhaseTimer();
    this.phase = 'playing';
    const durationMs = this.settings.roundDurationSec * 1000;
    this.roundStartedAt = Date.now();
    this.roundEndsAt = this.roundStartedAt + durationMs;
    this.callbacks.onBroadcastState(this);

    this.phaseTimer = setTimeout(() => this.enterRevealPhase(), durationMs);
  }

  private enterRevealPhase() {
    if (this.phase === 'reveal' || !this.currentPrepared) return;
    this.clearPhaseTimer();
    this.clearAllFreezeTimers();

    const song = this.currentPrepared.song;
    const audio = this.currentPrepared.audio;
    const totalRounds = Math.min(this.settings.roundsCount, this.songPool.length);

    // Reset streak for connected players who missed this round
    for (const p of this.players.values()) {
      p.frozenUntil = null;
      p.frozenByName = null;
      if (!p.hasGuessedCurrent) {
        p.streak = 0;
      }
    }

    this.catalog.recordSongOutcome(song.id, this.recentGuessers.length > 0);

    const newRanks = this.computeLeaderboardRanks();

    const roundResults: RoundPlayerResult[] = Array.from(this.players.values())
      .sort((a, b) => {
        if (a.hasGuessedCurrent !== b.hasGuessedCurrent) return a.hasGuessedCurrent ? -1 : 1;
        if (a.lastRoundPoints !== b.lastRoundPoints) return b.lastRoundPoints - a.lastRoundPoints;
        return b.score - a.score;
      })
      .map((p) => {
        const rank = newRanks.get(p.id) ?? 1;
        const prev = this.previousRanks.get(p.id);
        const rankDelta = this.currentRoundNumber > 1 && prev !== undefined ? prev - rank : 0;
        return {
          playerId: p.id,
          playerName: p.name,
          avatar: p.avatar,
          guessed: p.hasGuessedCurrent,
          timeMs: p.lastRoundTimeMs,
          pointsEarned: p.lastRoundPoints,
          isFirst: p.lastRoundIsFirst,
          streakBonus: p.lastRoundStreakBonus,
          totalScore: p.score,
          rank,
          rankDelta,
        };
      });

    const isFinalRound = this.currentRoundNumber >= totalRounds;
    this.revealEndsAt = Date.now() + REVEAL_MS;
    this.currentReveal = {
      roundNumber: this.currentRoundNumber,
      totalRounds,
      songTitle: song.title,
      artistDisplay: song.artistDisplay,
      releaseYear: song.releaseYear,
      era: song.era,
      coverUrl: audio.coverUrl || song.coverUrl,
      audioProvider: audio.provider,
      externalUrl: audio.externalUrl,
      roundResults,
      revealDurationMs: REVEAL_MS,
      nextRoundAt: this.revealEndsAt,
      isFinalRound,
    };

    this.phase = 'reveal';
    this.callbacks.onBroadcastState(this);

    this.phaseTimer = setTimeout(() => {
      void this.advanceAfterReveal();
    }, REVEAL_MS);
  }

  private async advanceAfterReveal() {
    if (this.isAdvancing || this.phase !== 'reveal') return;
    this.isAdvancing = true;
    const gen = this.gameGeneration;

    try {
      // If everyone has been disconnected for >30s, stop burning audio lookups on an abandoned room
      if (this.getConnectedCount() === 0 && Date.now() - this.lastConnectedAt > EMPTY_ROOM_ABORT_MS) {
        this.resetToLobbyInternal();
        return;
      }

      const totalRounds = Math.min(this.settings.roundsCount, this.songPool.length);
      if (this.currentRoundNumber >= totalRounds) {
        this.enterPodiumPhase();
        return;
      }

      const next = this.nextPreparedPromise
        ? await this.nextPreparedPromise
        : await this.pullNextPlayableSong();
      this.nextPreparedPromise = null;

      // Guard against returnToLobby / destroy happening while awaiting next audio track
      if (gen !== this.gameGeneration || this.phase !== 'reveal') {
        return;
      }

      if (!next) {
        this.enterPodiumPhase();
        return;
      }

      this.currentPrepared = next;
      this.startCountdownForCurrent();
    } finally {
      this.isAdvancing = false;
    }
  }

  private enterPodiumPhase() {
    this.clearPhaseTimer();
    this.clearAllFreezeTimers();
    this.phase = 'podium';

    const sorted = Array.from(this.players.values()).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      const avgA = a.correctCount > 0 ? a.totalGuessMs / a.correctCount : Number.MAX_SAFE_INTEGER;
      const avgB = b.correctCount > 0 ? b.totalGuessMs / b.correctCount : Number.MAX_SAFE_INTEGER;
      return avgA - avgB;
    });

    const awards: PodiumAward[] = [];

    const fastest = sorted
      .filter((p) => p.fastestGuessMs !== null)
      .sort((a, b) => (a.fastestGuessMs ?? 999999) - (b.fastestGuessMs ?? 999999))[0];
    if (fastest && fastest.fastestGuessMs !== null) {
      awards.push({
        icon: '⚡',
        title: 'Deget de Aur',
        playerName: fastest.name,
        avatar: fastest.avatar,
        detail: `${(fastest.fastestGuessMs / 1000).toFixed(1)}s`,
      });
    }

    const streaker = [...sorted].sort((a, b) => b.bestStreak - a.bestStreak)[0];
    if (streaker && streaker.bestStreak >= 2) {
      awards.push({
        icon: '🔥',
        title: 'De Neoprit',
        playerName: streaker.name,
        avatar: streaker.avatar,
        detail: `${streaker.bestStreak} la rând`,
      });
    }

    const mostCorrect = [...sorted].sort(
      (a, b) => b.correctCount - a.correctCount || b.score - a.score
    )[0];
    if (mostCorrect && mostCorrect.correctCount > 0) {
      awards.push({
        icon: '🎯',
        title: 'Enciclopedie',
        playerName: mostCorrect.name,
        avatar: mostCorrect.avatar,
        detail: `${mostCorrect.correctCount}/${this.currentRoundNumber} ghicite`,
      });
    }

    const playlistLabel = this.catalog.getPlaylistNames(this.settings.playlistSlugs);
    this.currentPodium = {
      standings: sorted.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        isHost: p.isHost,
        isConnected: p.isConnected,
        score: p.score,
        streak: p.streak,
        bestStreak: p.bestStreak,
        correctCount: p.correctCount,
        tokensLeft: p.tokensLeft,
        hasGuessedCurrent: p.hasGuessedCurrent,
        lockedOutCurrent: p.lockedOutCurrent,
        gaveUpCurrent: p.gaveUpCurrent,
        lastRoundPoints: p.lastRoundPoints,
        lastRoundTimeMs: p.lastRoundTimeMs,
        frozenUntil: null,
        frozenByName: null,
      })),
      awards,
      playlistLabel,
      roundsPlayed: this.currentRoundNumber,
    };

    if (sorted[0]) {
      this.catalog.recordMatchHistory({
        roomCode: this.code,
        playlistName: playlistLabel,
        winnerName: sorted[0].name,
        winnerScore: sorted[0].score,
        playerCount: this.players.size,
        roundsCount: this.currentRoundNumber,
      });
    }

    this.callbacks.onBroadcastState(this);
  }

  private async pullNextPlayableSong(): Promise<PreparedRound | null> {
    let attempts = 0;
    while (this.candidateQueue.length > 0 && attempts < 12) {
      attempts++;
      const song = this.candidateQueue.shift()!;
      const audio = await this.resolver.resolve(song);
      if (audio) {
        // Small randomized start offset (0–4s) inside the 30s preview when round <= 25s
        const maxOffset = Math.max(0, 29 - this.settings.roundDurationSec);
        const audioOffsetSec = maxOffset > 0 ? Math.floor(Math.random() * (maxOffset + 1)) : 0;
        return { song, audio, audioOffsetSec };
      }
    }
    return null;
  }

  private computeLeaderboardRanks(): Map<string, number> {
    const sorted = Array.from(this.players.values()).sort(
      (a, b) => b.score - a.score || b.correctCount - a.correctCount || a.name.localeCompare(b.name)
    );
    const ranks = new Map<string, number>();
    sorted.forEach((p, idx) => ranks.set(p.id, idx + 1));
    return ranks;
  }

  private resetPlayerForRound(p: InternalPlayer) {
    p.hasGuessedCurrent = false;
    p.lockedOutCurrent = false;
    p.gaveUpCurrent = false;
    p.lastRoundPoints = 0;
    p.lastRoundTimeMs = null;
    p.lastRoundIsFirst = false;
    p.lastRoundStreakBonus = 0;
    p.frozenUntil = null;
    p.freezeImmunityUntil = 0;
    p.frozenByName = null;
    p.privateState = { usedPowerUpThisRound: false };
  }

  private scheduleHostFailover(disconnectedHostId: string) {
    this.clearHostTransferTimer();
    const graceMs =
      this.phase === 'lobby' || this.phase === 'podium'
        ? HOST_TRANSFER_LOBBY_GRACE_MS
        : HOST_TRANSFER_GAME_GRACE_MS;

    this.hostTransferTimer = setTimeout(() => {
      this.hostTransferTimer = null;
      const oldHost = this.players.get(disconnectedHostId);
      if (!oldHost || !oldHost.isHost || oldHost.isConnected) return;

      const nextHost = Array.from(this.players.values()).find(
        (p) => p.isConnected && p.id !== disconnectedHostId
      );
      if (!nextHost) return;

      oldHost.isHost = false;
      nextHost.isHost = true;
      this.callbacks.onToast(this.code, {
        type: 'info',
        text: `${nextHost.name} este acum gazda camerei.`,
      });
      this.callbacks.onBroadcastState(this);
    }, graceMs);
  }

  private clearHostTransferTimer() {
    if (this.hostTransferTimer) {
      clearTimeout(this.hostTransferTimer);
      this.hostTransferTimer = null;
    }
  }

  private clearPhaseTimer() {
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
  }

  private clearFreezeTimer(playerId: string) {
    const t = this.freezeTimers.get(playerId);
    if (t) {
      clearTimeout(t);
      this.freezeTimers.delete(playerId);
    }
  }

  private clearAllFreezeTimers() {
    for (const t of this.freezeTimers.values()) clearTimeout(t);
    this.freezeTimers.clear();
  }

  private touch() {
    this.lastActivityAt = Date.now();
  }
}
