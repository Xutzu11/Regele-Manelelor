import crypto from 'node:crypto';
import {
  buildPartialTitleHint,
  computeStartingTokens,
  evaluateArtistGuess,
  evaluateSongGuess,
  getRoundSabotageProfile,
  LYRIC_ANSWER_MS,
  normalizeRomanian,
  PASS_OPTION_LABEL,
  YEAR_SLIDER_MAX,
  YEAR_SLIDER_MIN,
  type AdminLiveRoomSummary,
  type GuessEvaluation,
  type LyricRevealInfo,
  type PodiumState,
  type PowerUpType,
  type PublicPlayer,
  type PublicRoomSnapshot,
  type PublicRoundState,
  type RecentGuesser,
  type RoomPhase,
  type RoomSettings,
  type RoundOptionVote,
  type RoundPlayerResult,
  type RoundRevealState,
  type RoundType,
  type RoundYearGuess,
} from '@regele/shared';
import type { CatalogSong, ICatalogRepository } from '../db/index.js';
import type { AudioPreviewResolver } from '../services/audioResolver.js';
import { computeLyricRoundPoints, scoreLyricGuessesBatch } from '../services/lyricScorer.js';
import {
  CHAOTIC_POWERUPS,
  CLASSIC_POWERUPS,
  COUNTDOWN_MS,
  EMPTY_ROOM_ABORT_MS,
  FLASH_ANSWER_MS,
  FLASH_LISTEN_MS,
  GUESS_COOLDOWN_MS,
  HOST_TRANSFER_GAME_GRACE_MS,
  HOST_TRANSFER_LOBBY_GRACE_MS,
  REVEAL_MS_CHAOTIC,
  REVEAL_MS_CLASSIC,
  SIMPLE_POWERUPS,
  shuffleArray,
  weightedShuffleByRank,
  type InternalPlayer,
  type PreparedRound,
  type RoomEventCallbacks,
} from './roomTypes.js';
import { settleTaxTransfers } from './taxSettlement.js';
import {
  buildTrueFalseChallenge,
  comparePlayersForRanking,
  computePodiumAwards,
} from './roundHelpers.js';

export type { InternalPlayer, RoomEventCallbacks };

export class GameRoom {
  public readonly code: string;
  public readonly createdAt: number = Date.now();
  public lastActivityAt: number = Date.now();

  private phase: RoomPhase = 'lobby';
  private settings: RoomSettings = {
    gameMode: 'classic',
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
  private currentRoundType: RoundType = 'song_classic';
  private currentRoundOptions: string[] | null = null;
  private currentCorrectOption: string | null = null;
  private currentPromptStatement: string | null = null;
  private flashListening = false;
  private flashAudioStopAt = 0;
  private lyricListening = false;
  private lyricCutAtMs = 0;
  private lyricAnswerStartedAt = 0;
  private chaoticTypeBag: RoundType[] = [];
  private lastChaoticType: RoundType | null = null;
  private isSingleArtistPool = false;
  private distinctArtistCount = 0;
  private hasSongsWithYear = false;
  private hasLyricSongs = false;
  private roundTaxRefundCasters = new Set<string>();
  private currentRoundGolden = false;
  private nextPreparedPromise: Promise<PreparedRound | null> | null = null;
  private nextPreparedResolved: PreparedRound | null | undefined = undefined;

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

  private phaseTimer: ReturnType<typeof setTimeout> | null = null;
  private hostTransferTimer: ReturnType<typeof setTimeout> | null = null;
  private freezeTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private hangoverTimers = new Map<string, ReturnType<typeof setTimeout>>();

  // Guards against concurrent async startGame / enterReveal / advanceAfterReveal & stale awaits
  private gameGeneration = 0;
  private isStarting = false;
  private isEnteringReveal = false;
  private isAdvancing = false;
  private lastConnectedAt: number = Date.now();

  constructor(
    code: string,
    private readonly catalog: ICatalogRepository,
    private readonly resolver: AudioPreviewResolver,
    private readonly callbacks: RoomEventCallbacks
  ) {
    this.code = code;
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

  private computeEffectiveTokens(): number {
    return computeStartingTokens(this.settings.roundsCount, this.settings.powerUpsEnabled);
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
      if (existing.name.toLowerCase() === cleanName.toLowerCase()) {
        return { error: 'Există deja un jucător cu acest nume în cameră.' };
      }
    }

    const id = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(16).toString('hex');
    const tokensLeft =
      this.phase === 'lobby'
        ? this.computeEffectiveTokens()
        : Math.max(0, Math.floor(this.computeEffectiveTokens() / 2));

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
      roundStartScore: 0,
      rawRoundDelta: 0,
      taxTargetId: null,
      hasGuessedCurrent: false,
      lockedOutCurrent: false,
      gaveUpCurrent: false,
      chosenOption: null,
      submittedYear: null,
      submittedLyric: null,
      lastRoundPoints: 0,
      lastRoundTimeMs: null,
      lastRoundIsFirst: false,
      lastRoundStreakBonus: 0,
      lastGuessAtMs: 0,
      frozenUntil: null,
      frozenByName: null,
      frozenDurationMs: null,
      hangoverUntil: null,
      hangoverByName: null,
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
    this.clearHangoverTimer(pid);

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
    this.clearHangoverTimer(targetPlayerId);

    this.callbacks.onBroadcastState(this);
    return { ok: true, kickedSocketId, kickedName };
  }

  public updateSettings(socketId: string, patch: Partial<RoomSettings>): { ok: boolean; error?: string } {
    this.touch();
    const player = this.getPlayerBySocket(socketId);
    if (!player?.isHost) return { ok: false, error: 'Doar gazda poate schimba setările.' };
    if (this.phase !== 'lobby') return { ok: false, error: 'Setările pot fi schimbate doar în lobby.' };

    // Ignore undefined keys defensively so partial updates can never wipe existing settings
    const cleanPatch: Partial<RoomSettings> = {};
    for (const [k, v] of Object.entries(patch) as Array<[keyof RoomSettings, RoomSettings[keyof RoomSettings] | undefined]>) {
      if (v !== undefined) {
        (cleanPatch as Record<string, unknown>)[k] = v;
      }
    }

    this.settings = {
      ...this.settings,
      ...cleanPatch,
      playlistSlugs:
        cleanPatch.playlistSlugs !== undefined ? cleanPatch.playlistSlugs : this.settings.playlistSlugs,
    };

    const startTokens = this.computeEffectiveTokens();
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
      this.currentRoundType = this.settings.gameMode === 'simple' ? 'song_options' : 'song_classic';
      this.currentRoundOptions = null;
      this.currentCorrectOption = null;
      this.currentPromptStatement = null;
      this.chaoticTypeBag = [];
      this.lastChaoticType = null;
      this.currentReveal = null;
      this.currentPodium = null;
      this.previousRanks.clear();
      this.roundSongHistory.clear();

      // Detect single-artist & small-artist rooms so Haotic skips redundant/spoiling artist rounds
      const singleArtistSlug =
        this.settings.playlistSlugs.length === 1 &&
        this.settings.playlistSlugs[0].startsWith('artist-');
      const distinctArtists = new Set<string>();
      for (const s of pool) {
        const primary = s.artists[0] ?? s.artistDisplay;
        const norm = normalizeRomanian(primary, false);
        if (norm) distinctArtists.add(norm);
        if (distinctArtists.size >= 4) break;
      }
      this.distinctArtistCount = singleArtistSlug ? 1 : distinctArtists.size;
      this.isSingleArtistPool = this.distinctArtistCount < 2;
      this.hasSongsWithYear = pool.some(
        (s) =>
          s.releaseYear !== null &&
          s.releaseYear >= YEAR_SLIDER_MIN &&
          s.releaseYear <= YEAR_SLIDER_MAX
      );
      this.hasLyricSongs =
        typeof this.catalog.getLyricCutsForSong === 'function' &&
        pool.some((s) => (this.catalog.getLyricCutsForSong?.(s.id)?.length ?? 0) > 0);

      const startTokens = this.computeEffectiveTokens();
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
      const firstRoundType = this.drawNextRoundType();
      const firstPrepared = await this.pullNextPlayableSong(firstRoundType);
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
    } catch (err) {
      console.error(`[GameRoom ${this.code}] startGame error:`, err);
      return { ok: false, error: 'Nu s-a putut porni jocul. Încearcă din nou.' };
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
    this.isEnteringReveal = false;
    this.isAdvancing = false;
    this.clearPhaseTimer();
    this.clearAllEffectTimers();
    this.phase = 'lobby';
    this.currentRoundNumber = 0;
    this.currentPrepared = null;
    this.currentRoundType = this.settings.gameMode === 'simple' ? 'song_options' : 'song_classic';
    this.currentRoundOptions = null;
    this.currentCorrectOption = null;
    this.currentPromptStatement = null;
    this.flashListening = false;
    this.flashAudioStopAt = 0;
    this.lyricListening = false;
    this.lyricCutAtMs = 0;
    this.lyricAnswerStartedAt = 0;
    this.currentRoundGolden = false;
    this.roundTaxRefundCasters.clear();
    this.chaoticTypeBag = [];
    this.lastChaoticType = null;
    this.nextPreparedPromise = null;
    this.nextPreparedResolved = undefined;
    this.currentReveal = null;
    this.currentPodium = null;
    this.previousRanks.clear();
    this.roundSongHistory.clear();
    this.recentGuessers = [];

    const startTokens = this.computeEffectiveTokens();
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
    if (this.phase !== 'playing' || !this.currentPrepared || this.isEnteringReveal) {
      return { ok: false, error: 'Runda nu este activă.' };
    }
    const player = this.getPlayerBySocket(socketId);
    if (!player) return { ok: false, error: 'Jucător necunoscut.' };
    if (player.hasGuessedCurrent) return { ok: false, error: 'Ai ghicit deja această piesă!' };
    if (player.lockedOutCurrent) return { ok: false, error: 'Ai folosit deja varianta finală în această rundă.' };

    const now = Date.now();
    if (player.frozenUntil && now < player.frozenUntil) {
      const secs = Math.ceil((player.frozenUntil - now) / 1000);
      return { ok: false, error: `Ai Sechestru încă ${secs}s!` };
    }

    // Continuă Versul: 1-shot lyric answer after the audio cut, scored in batch on Reveal
    if (this.currentRoundType === 'lyric_complete') {
      if (this.lyricListening) {
        return { ok: false, error: 'Ascultă piesa — scrii imediat ce se oprește!' };
      }
      if (player.submittedLyric !== null) {
        return { ok: false, error: 'Ai trimis deja versul în această rundă.' };
      }
      const cleanGuess = rawGuess.trim().slice(0, 180);
      if (!cleanGuess) {
        return { ok: false, error: 'Scrie continuarea versului!' };
      }
      const elapsedMs = Math.max(
        100,
        Math.min(LYRIC_ANSWER_MS, now - (this.lyricAnswerStartedAt || this.roundStartedAt))
      );
      player.submittedLyric = cleanGuess;
      player.privateState.submittedLyric = cleanGuess;
      player.lastRoundTimeMs = elapsedMs;
      player.lockedOutCurrent = true;
      this.clearActiveEffectsOnPlayer(player);
      this.callbacks.onBroadcastState(this);
      this.checkIfAllFinished();
      return { ok: true };
    }

    if (now - player.lastGuessAtMs < GUESS_COOLDOWN_MS) {
      return { ok: false, error: 'Prea repede! Încearcă din nou.' };
    }
    player.lastGuessAtMs = now;

    // Option-based, flash, and year-slider rounds do not accept text guesses
    if (this.currentRoundOptions || this.currentRoundType === 'year_slider') {
      return { ok: false, error: 'Folosește controalele acestei runde!' };
    }
    if (player.privateState.options && !player.privateState.selectedOption) {
      return { ok: false, error: 'Alege una dintre cele 4 variante!' };
    }

    const song = this.currentPrepared.song;
    const evaluation =
      this.currentRoundType === 'artist_classic'
        ? evaluateArtistGuess(
            rawGuess,
            {
              title: song.title,
              aliases: song.aliases,
              artists: song.artists,
              artistDisplay: song.artistDisplay,
            },
            this.settings.matchStrictness
          )
        : evaluateSongGuess(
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
    if (this.flashListening) {
      return { ok: false, error: 'Ascultă piesa — variantele apar imediat!' };
    }
    const player = this.getPlayerBySocket(socketId);
    if (!player) return { ok: false, error: 'Jucător necunoscut.' };
    if (player.hasGuessedCurrent || player.lockedOutCurrent) {
      return { ok: false, error: 'Ai răspuns deja în această rundă.' };
    }

    const now = Date.now();
    if (player.frozenUntil && now < player.frozenUntil) {
      return { ok: false, error: 'Ai Sechestru! Așteaptă să expire blocarea.' };
    }
    const availableOptions = player.privateState.options ?? this.currentRoundOptions;
    if (!availableOptions || !availableOptions.includes(chosenOption)) {
      return { ok: false, error: 'Opțiune invalidă.' };
    }
    if (player.privateState.eliminatedOptions?.includes(chosenOption)) {
      return { ok: false, error: 'Această variantă a fost eliminată.' };
    }

    player.chosenOption = chosenOption;
    player.privateState.selectedOption = chosenOption;

    const correctOption = player.privateState.options
      ? this.currentPrepared.song.title
      : (this.currentCorrectOption ?? this.currentPrepared.song.title);

    if (chosenOption === correctOption) {
      this.awardCorrectGuess(player, now);
      if (player.socketId) {
        this.callbacks.onPlayerFeedback(player.socketId, {
          status: 'correct',
          score: 1,
          message:
            this.currentRoundType === 'true_false'
              ? `Corect! +${player.lastRoundPoints} pct!`
              : 'Corect! Varianta bună!',
        });
      }
    } else {
      const { basePoints, elapsedMs, goldenMultiplier } = this.computeRoundBasePoints(now);
      // In Classic mode, "Patru Ași" is a helper power-up — never deduct points on a wrong pick!
      const isClassicHelperPick =
        this.settings.gameMode === 'classic' && Boolean(player.privateState.options);
      const penaltyFactor = isClassicHelperPick
        ? 0
        : this.currentRoundType === 'true_false'
          ? 1
          : 0.3;
      const rawPenalty =
        penaltyFactor > 0 ? Math.round(basePoints * penaltyFactor) * goldenMultiplier : 0;
      const actualLoss = Math.min(player.score, rawPenalty);

      player.rawRoundDelta = rawPenalty > 0 ? -rawPenalty : 0;
      player.score = Math.max(0, player.score - rawPenalty);
      player.lockedOutCurrent = true;
      player.lastRoundTimeMs = elapsedMs;
      player.lastRoundPoints = actualLoss > 0 ? -actualLoss : 0;
      player.streak = 0;
      this.clearActiveEffectsOnPlayer(player);

      if (player.socketId) {
        this.callbacks.onPlayerFeedback(player.socketId, {
          status: 'wrong',
          score: 0,
          message:
            actualLoss > 0
              ? `Răspuns greșit! −${actualLoss} pct`
              : 'Răspuns greșit — blocat runda asta.',
        });
      }
      this.callbacks.onBroadcastState(this);
      this.checkIfAllFinished();
    }

    return { ok: true };
  }

  public submitYear(socketId: string, year: number): { ok: boolean; error?: string } {
    this.touch();
    if (
      this.phase !== 'playing' ||
      !this.currentPrepared ||
      this.currentRoundType !== 'year_slider'
    ) {
      return { ok: false, error: 'Runda cu anul nu este activă.' };
    }
    const player = this.getPlayerBySocket(socketId);
    if (!player) return { ok: false, error: 'Jucător necunoscut.' };
    if (player.hasGuessedCurrent || player.lockedOutCurrent || player.submittedYear !== null) {
      return { ok: false, error: 'Ai confirmat deja anul în această rundă.' };
    }

    const now = Date.now();
    if (player.frozenUntil && now < player.frozenUntil) {
      return { ok: false, error: 'Ai Sechestru! Așteaptă să expire blocarea.' };
    }
    if (!Number.isInteger(year) || year < YEAR_SLIDER_MIN || year > YEAR_SLIDER_MAX) {
      return { ok: false, error: `Alege un an între ${YEAR_SLIDER_MIN} și ${YEAR_SLIDER_MAX}.` };
    }

    const actualYear = this.currentPrepared.song.releaseYear;
    const diff = actualYear !== null ? Math.abs(year - actualYear) : 99;
    const accuracyFactor =
      diff === 0
        ? 1.0
        : diff === 1
          ? 0.85
          : diff === 2
            ? 0.7
            : diff === 3
              ? 0.55
              : diff === 4
                ? 0.4
                : diff === 5
                  ? 0.3
                  : diff === 6
                    ? 0.2
                    : diff === 7
                      ? 0.1
                      : 0;

    const durationMs = this.settings.roundDurationSec * 1000;
    const elapsedMs = Math.max(100, now - this.roundStartedAt);
    const remainingMs = Math.max(0, this.roundEndsAt - now);
    const goldenMultiplier = this.isCurrentRoundGolden() ? 2 : 1;
    // Strictly monotonic by accuracy tier (900..1000 exact, 765..850 ±1yr, etc.), speed breaks ties within tier
    const totalEarned =
      accuracyFactor > 0
        ? Math.round((900 + 100 * (remainingMs / durationMs)) * accuracyFactor) * goldenMultiplier
        : 0;

    player.submittedYear = year;
    player.privateState.submittedYear = year;
    player.rawRoundDelta = totalEarned;
    player.lastRoundTimeMs = elapsedMs;
    player.lockedOutCurrent = true;
    // Defer revealing points/real year until Reveal so players in the same room can't spoil the year!
    this.clearActiveEffectsOnPlayer(player);

    this.callbacks.onBroadcastState(this);
    this.checkIfAllFinished();
    return { ok: true };
  }

  public giveUp(socketId: string): { ok: boolean; error?: string } {
    this.touch();
    if (this.phase !== 'playing' || !this.currentPrepared || this.isEnteringReveal) {
      return { ok: false, error: 'Runda nu este activă.' };
    }
    if (this.flashListening || this.lyricListening) {
      return { ok: false, error: 'Ascultă piesa!' };
    }
    const player = this.getPlayerBySocket(socketId);
    if (!player) return { ok: false, error: 'Jucător necunoscut.' };
    if (player.hasGuessedCurrent || player.lockedOutCurrent || player.gaveUpCurrent) {
      return { ok: false, error: 'Ai terminat deja runda curentă.' };
    }
    if (player.frozenUntil && Date.now() < player.frozenUntil) {
      return { ok: false, error: 'Ai Sechestru! Așteaptă să expire blocarea.' };
    }

    player.gaveUpCurrent = true;
    player.lockedOutCurrent = true;
    player.chosenOption = PASS_OPTION_LABEL;
    player.rawRoundDelta = 0;
    player.lastRoundPoints = 0;
    player.streak = 0;
    this.clearActiveEffectsOnPlayer(player);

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
      return { ok: false, error: 'Șmecheriile sunt dezactivate în această cameră.' };
    }
    if (this.phase !== 'playing' || !this.currentPrepared || this.isEnteringReveal) {
      return { ok: false, error: 'Poți folosi șmecherii doar în timpul rundei!' };
    }
    if (this.flashListening || this.lyricListening) {
      return { ok: false, error: 'Așteaptă să poți răspunde!' };
    }

    const allowedSet =
      this.settings.gameMode === 'simple'
        ? SIMPLE_POWERUPS
        : this.settings.gameMode === 'chaotic'
          ? CHAOTIC_POWERUPS
          : CLASSIC_POWERUPS;
    if (!allowedSet.has(type)) {
      return { ok: false, error: 'Această șmecherie nu este disponibilă în modul curent.' };
    }

    const player = this.getPlayerBySocket(socketId);
    if (!player) return { ok: false, error: 'Jucător necunoscut.' };
    if (player.tokensLeft <= 0) return { ok: false, error: 'Nu mai ai șmecherii!' };
    if (player.hasGuessedCurrent || player.lockedOutCurrent) {
      return { ok: false, error: 'Ai terminat deja runda curentă.' };
    }
    if (player.privateState.usedPowerUpThisRound) {
      return { ok: false, error: 'Poți folosi maxim 1 șmecherie pe rundă.' };
    }
    const now = Date.now();
    if (player.frozenUntil && now < player.frozenUntil) {
      return { ok: false, error: 'Nu poți folosi șmecherii cât timp ai Sechestru!' };
    }

    const song = this.currentPrepared.song;
    const sabotage = getRoundSabotageProfile(this.currentRoundType);

    // Helper: validate rival target for all 4 sabotage power-ups (keeps Taxă de Rege secret!)
    const resolveTarget = (): InternalPlayer | { error: string } => {
      if (!targetPlayerId) return { error: 'Alege jucătorul țintă.' };
      const target = this.players.get(targetPlayerId);
      if (!target || !target.isConnected) return { error: 'Jucătorul țintă nu este disponibil.' };
      if (target.id === player.id) return { error: 'Nu poți folosi această șmecherie pe tine!' };
      // If target only cast secret Taxă de Rege, treat as still active (allows chains C->A->B & cycles A<->B!)
      const visiblyFinished =
        target.hasGuessedCurrent || (target.lockedOutCurrent && target.taxTargetId === null);
      if (visiblyFinished) {
        return { error: `${target.name} a terminat deja runda.` };
      }
      return target;
    };

    if (type === 'freeze') {
      const target = resolveTarget();
      if ('error' in target) return { ok: false, error: target.error };

      player.tokensLeft--;
      player.powerUpsUsedTotal++;
      player.privateState.usedPowerUpThisRound = true;

      // If target secretly cast Taxă de Rege, keep secret intact during round and refund token at Reveal
      if (target.taxTargetId !== null) {
        this.roundTaxRefundCasters.add(player.id);
      } else {
        // Accumulate cleanly if multiple players cast Sechestru on the same target (e.g. 2x = 10s/20s)
        const baseUntil = target.frozenUntil && target.frozenUntil > now ? target.frozenUntil : now;
        target.frozenUntil = baseUntil + sabotage.freezeMs;
        target.frozenByName = player.name;

        this.clearFreezeTimer(target.id);
        const remainingMs = Math.max(50, target.frozenUntil - now);
        target.frozenDurationMs = remainingMs;
        this.freezeTimers.set(
          target.id,
          setTimeout(() => {
            target.frozenUntil = null;
            target.frozenByName = null;
            target.frozenDurationMs = null;
            this.freezeTimers.delete(target.id);
            this.callbacks.onBroadcastState(this);
          }, remainingMs)
        );
      }

      const totalSecs =
        target.taxTargetId !== null
          ? Math.round(sabotage.freezeMs / 1000)
          : Math.round(Math.max(50, (target.frozenUntil ?? now) - now) / 1000);
      this.callbacks.onToast(this.code, {
        type: 'freeze',
        text: `${player.name} i-a pus Sechestru lui ${target.name} (${totalSecs}s)!`,
      });
      this.callbacks.onBroadcastState(this);
      return { ok: true };
    }

    if (type === 'hangover') {
      const target = resolveTarget();
      if ('error' in target) return { ok: false, error: target.error };

      player.tokensLeft--;
      player.powerUpsUsedTotal++;
      player.privateState.usedPowerUpThisRound = true;

      if (target.taxTargetId !== null) {
        this.roundTaxRefundCasters.add(player.id);
      } else {
        // Accumulate cleanly if multiple players cast Mahmureală on the same target
        const baseUntil =
          target.hangoverUntil && target.hangoverUntil > now ? target.hangoverUntil : now;
        target.hangoverUntil = baseUntil + sabotage.hangoverMs;
        target.hangoverByName = player.name;

        this.clearHangoverTimer(target.id);
        const remainingMs = Math.max(50, target.hangoverUntil - now);
        this.hangoverTimers.set(
          target.id,
          setTimeout(() => {
            target.hangoverUntil = null;
            target.hangoverByName = null;
            this.hangoverTimers.delete(target.id);
            this.callbacks.onBroadcastState(this);
          }, remainingMs)
        );
      }

      const totalSecs =
        target.taxTargetId !== null
          ? Math.round(sabotage.hangoverMs / 1000)
          : Math.round(Math.max(50, (target.hangoverUntil ?? now) - now) / 1000);
      this.callbacks.onToast(this.code, {
        type: 'hangover',
        text: `${player.name} i-a dat Mahmureală lui ${target.name} (${totalSecs}s)!`,
      });
      this.callbacks.onBroadcastState(this);
      return { ok: true };
    }

    if (type === 'spam') {
      const target = resolveTarget();
      if ('error' in target) return { ok: false, error: target.error };

      player.tokensLeft--;
      player.powerUpsUsedTotal++;
      player.privateState.usedPowerUpThisRound = true;

      if (target.taxTargetId !== null) {
        this.roundTaxRefundCasters.add(player.id);
      } else {
        const existingBursts = target.privateState.spamBursts ?? [];
        const secondWave = existingBursts.length === 0 ? sabotage.spamSecondWave : false;
        const count =
          existingBursts.length === 0
            ? sabotage.spamWaveSize * (secondWave ? 2 : 1)
            : sabotage.spamStackCount;
        target.privateState.spamBursts = [
          ...existingBursts,
          { id: crypto.randomUUID(), fromName: player.name, count, secondWave },
        ];
      }

      this.callbacks.onToast(this.code, {
        type: 'info',
        text: `${player.name} i-a dat „Fără Număr!” lui ${target.name}!`,
      });
      this.callbacks.onBroadcastState(this);
      return { ok: true };
    }

    if (type === 'tax') {
      const target = resolveTarget();
      if ('error' in target) return { ok: false, error: target.error };

      player.tokensLeft--;
      player.powerUpsUsedTotal++;
      player.privateState.usedPowerUpThisRound = true;
      // Secret until Reveal: caster no longer answers this round, steals target's round outcome
      player.taxTargetId = target.id;
      player.privateState.taxTargetName = target.name;
      player.lockedOutCurrent = true;
      player.rawRoundDelta = 0;
      this.clearActiveEffectsOnPlayer(player);

      // Intentionally NO room toast so target stays completely unaware until Reveal!
      this.callbacks.onBroadcastState(this);
      this.checkIfAllFinished();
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

    if (type === 'fifty_fifty') {
      if (
        !this.currentRoundOptions ||
        this.currentRoundOptions.length < 4 ||
        !this.currentCorrectOption
      ) {
        return { ok: false, error: 'Nu poți folosi Doi Ași în această rundă.' };
      }
      const wrongOptions = shuffleArray(
        this.currentRoundOptions.filter((opt) => opt !== this.currentCorrectOption)
      );
      player.tokensLeft--;
      player.powerUpsUsedTotal++;
      player.privateState.usedPowerUpThisRound = true;
      player.privateState.eliminatedOptions = wrongOptions.slice(0, 2);
      this.callbacks.onBroadcastState(this);
      return { ok: true };
    }

    return { ok: false, error: 'Șmecherie necunoscută.' };
  }

  public getSnapshotForPlayer(playerId: string): PublicRoomSnapshot {
    const self = this.players.get(playerId);
    const shouldPlayAudio =
      this.settings.audioMode === 'remote' ? true : Boolean(self?.isHost);
    const now = Date.now();

    const playersList: PublicPlayer[] = Array.from(this.players.values())
      .sort(comparePlayersForRanking)
      .map((p) => {
        // Keep secret Taxă de Rege hidden from other players during 'playing'
        const hideSecretTaxLock =
          this.phase === 'playing' &&
          p.id !== playerId &&
          p.taxTargetId !== null &&
          !p.hasGuessedCurrent &&
          !p.gaveUpCurrent;
        return {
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
          lockedOutCurrent: hideSecretTaxLock ? false : p.lockedOutCurrent,
          gaveUpCurrent: p.gaveUpCurrent,
          lastRoundPoints: p.lastRoundPoints,
          lastRoundTimeMs: p.lastRoundTimeMs,
          frozenUntil: p.frozenUntil && p.frozenUntil > now ? p.frozenUntil : null,
          frozenByName: p.frozenUntil && p.frozenUntil > now ? p.frozenByName : null,
          frozenDurationMs: p.frozenUntil && p.frozenUntil > now ? p.frozenDurationMs : null,
          hangoverUntil: p.hangoverUntil && p.hangoverUntil > now ? p.hangoverUntil : null,
          hangoverByName: p.hangoverUntil && p.hangoverUntil > now ? p.hangoverByName : null,
        };
      });

    let round: PublicRoundState | null = null;
    if (
      (this.phase === 'countdown' || this.phase === 'playing' || this.phase === 'reveal') &&
      this.currentPrepared
    ) {
      const lyricCut = this.currentPrepared.lyricCut;
      const lyricListenMs = lyricCut
        ? Math.max(3000, Math.round((lyricCut.cutAtSec - lyricCut.playFromSec) * 1000))
        : 0;
      const durationMs =
        this.currentRoundType === 'flash_options'
          ? this.flashListening
            ? FLASH_LISTEN_MS
            : FLASH_ANSWER_MS
          : this.currentRoundType === 'lyric_complete' && lyricCut
            ? lyricListenMs + LYRIC_ANSWER_MS
            : this.settings.roundDurationSec * 1000;
      const totalRounds = Math.min(this.settings.roundsCount, this.songPool.length);
      const isOptionRound = Boolean(
        this.currentRoundOptions ||
          (self?.privateState.options && this.settings.gameMode !== 'classic')
      );
      const wrongPenaltyFactor =
        this.currentRoundType === 'true_false' ? 1 : isOptionRound ? 0.3 : 0;
      const rewardMultiplier = 1;

      round = {
        roundNumber: this.currentRoundNumber,
        totalRounds,
        roundType: this.currentRoundType,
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
        options:
          this.phase === 'playing' && !this.flashListening && this.currentRoundOptions
            ? this.currentRoundOptions
            : undefined,
        promptStatement:
          this.phase === 'playing' && this.currentPromptStatement
            ? this.currentPromptStatement
            : undefined,
        audioStopAt:
          this.currentRoundType === 'flash_options' && this.flashAudioStopAt > 0
            ? this.flashAudioStopAt
            : undefined,
        flashListening:
          this.currentRoundType === 'flash_options' && this.phase === 'playing'
            ? this.flashListening
            : undefined,
        lyricPromptLine:
          this.currentRoundType === 'lyric_complete' && lyricCut
            ? lyricCut.promptLine
            : undefined,
        lyricCutAtSec:
          this.currentRoundType === 'lyric_complete' && lyricCut
            ? lyricCut.cutAtSec
            : undefined,
        lyricRevealEndSec:
          this.currentRoundType === 'lyric_complete' && lyricCut
            ? Math.min(29.8, lyricCut.cutAtSec + 7.6, Math.round((lyricCut.lineEndSec + 2.8) * 100) / 100)
            : undefined,
        lyricCutAtMs:
          this.currentRoundType === 'lyric_complete' &&
          this.phase === 'playing' &&
          this.lyricCutAtMs > 0
            ? this.lyricCutAtMs
            : undefined,
        lyricListening:
          this.currentRoundType === 'lyric_complete' && this.phase === 'playing'
            ? this.lyricListening
            : undefined,
        yearRange:
          this.currentRoundType === 'year_slider'
            ? { min: YEAR_SLIDER_MIN, max: YEAR_SLIDER_MAX }
            : undefined,
        wrongPenaltyFactor: wrongPenaltyFactor > 0 ? wrongPenaltyFactor : undefined,
        rewardMultiplier: rewardMultiplier !== 1 ? rewardMultiplier : undefined,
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
    };
  }

  public destroy() {
    this.gameGeneration += 1;
    this.clearPhaseTimer();
    this.clearHostTransferTimer();
    this.clearAllEffectTimers();
  }

  private hasMorePlayableSongs(): boolean {
    if (this.candidateQueue.length > 0) return true;
    return this.nextPreparedPromise !== null && this.nextPreparedResolved !== null;
  }

  private computeIsGoldenNow(): boolean {
    const totalRounds = Math.min(this.settings.roundsCount, this.songPool.length);
    if (totalRounds < 2) return false;
    return this.currentRoundNumber >= totalRounds || !this.hasMorePlayableSongs();
  }

  private isCurrentRoundGolden(): boolean {
    return this.currentRoundGolden;
  }

  private computeRoundBasePoints(now: number): {
    basePoints: number;
    elapsedMs: number;
    goldenMultiplier: number;
  } {
    const durationMs =
      this.currentRoundType === 'flash_options'
        ? FLASH_ANSWER_MS
        : this.settings.roundDurationSec * 1000;
    const elapsedMs = Math.max(100, now - this.roundStartedAt);
    const remainingMs = Math.max(0, this.roundEndsAt - now);
    const basePoints = 500 + Math.round(500 * (remainingMs / durationMs));
    const goldenMultiplier = this.isCurrentRoundGolden() ? 2 : 1;
    return { basePoints, elapsedMs, goldenMultiplier };
  }

  private awardCorrectGuess(player: InternalPlayer, now: number) {
    const { basePoints, elapsedMs, goldenMultiplier } = this.computeRoundBasePoints(now);
    const isFirst = this.recentGuessers.length === 0;

    player.streak += 1;
    if (player.streak > player.bestStreak) player.bestStreak = player.streak;

    let firstBonus = 0;
    let streakBonus = 0;
    let totalEarned: number;

    if (this.currentRoundType === 'true_false') {
      // Exact symmetric ±1x risk/reward stake
      totalEarned = basePoints * goldenMultiplier;
    } else {
      firstBonus = isFirst ? 100 : 0;
      streakBonus = player.streak >= 3 ? 50 : 0;
      totalEarned = (basePoints + firstBonus + streakBonus) * goldenMultiplier;
    }

    player.rawRoundDelta = totalEarned;
    player.score += totalEarned;
    player.correctCount += 1;
    player.hasGuessedCurrent = true;
    this.clearActiveEffectsOnPlayer(player);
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
    if (this.phase !== 'playing' || this.isEnteringReveal) return;
    if (this.lyricListening) return;
    const activePlayers = Array.from(this.players.values()).filter((p) => p.isConnected);
    if (activePlayers.length === 0) return;

    const everyoneDone = activePlayers.every((p) => p.hasGuessedCurrent || p.lockedOutCurrent);
    if (everyoneDone) {
      this.clearPhaseTimer();
      const delayMs = this.currentRoundType === 'lyric_complete' ? 150 : 750;
      this.phaseTimer = setTimeout(() => {
        void this.enterRevealPhase();
      }, delayMs);
    }
  }

  private startCountdownForCurrent() {
    this.clearPhaseTimer();
    this.clearAllEffectTimers();
    // Snapshot rankings before this round so Reveal can show rank climb/drop arrows
    if (this.currentRoundNumber >= 1) {
      this.previousRanks = this.computeLeaderboardRanks();
    } else {
      this.previousRanks.clear();
    }
    this.currentRoundNumber += 1;
    this.isEnteringReveal = false;
    this.currentRoundOptions = null;
    this.currentCorrectOption = null;
    this.currentPromptStatement = null;
    this.flashListening = false;
    this.flashAudioStopAt = 0;
    this.lyricListening = false;
    this.lyricCutAtMs = 0;
    this.lyricAnswerStartedAt = 0;
    this.roundTaxRefundCasters.clear();

    if (this.currentPrepared) {
      const song = this.currentPrepared.song;
      this.currentRoundType = this.currentPrepared.roundType;
      this.roundSongHistory.set(this.currentRoundNumber, {
        songId: song.id,
        songTitle: song.title,
        songArtist: song.artistDisplay,
      });

      if (this.currentRoundType === 'song_options' || this.currentRoundType === 'flash_options') {
        const distractors = this.catalog.getDistractorTitles(song, this.songPool, 3);
        this.currentCorrectOption = song.title;
        this.currentRoundOptions = shuffleArray([song.title, ...distractors]);
      } else if (this.currentRoundType === 'artist_options') {
        const correctArtist =
          song.artists.length === 1 ? song.artists[0] : song.artistDisplay;
        const distractors = this.catalog.getDistractorArtists(song, this.songPool, 3);
        this.currentCorrectOption = correctArtist;
        this.currentRoundOptions = shuffleArray([correctArtist, ...distractors]);
      } else if (this.currentRoundType === 'true_false') {
        const tf = buildTrueFalseChallenge(
          song,
          this.catalog,
          this.songPool,
          this.isSingleArtistPool
        );
        this.currentPromptStatement = tf.statement;
        this.currentCorrectOption = tf.isTrue ? 'Adevărat' : 'Fals';
        this.currentRoundOptions = ['Adevărat', 'Fals'];
      }
    } else {
      this.currentRoundType = this.settings.gameMode === 'simple' ? 'song_options' : 'song_classic';
    }
    this.recentGuessers = [];
    this.currentReveal = null;

    for (const p of this.players.values()) {
      this.resetPlayerForRound(p);
    }

    this.phase = 'countdown';
    this.countdownEndsAt = Date.now() + COUNTDOWN_MS;

    // Pre-fetch next round's audio in the background so transitions are seamless
    const targetRounds = Math.min(this.settings.roundsCount, this.songPool.length);
    if (this.currentRoundNumber < targetRounds) {
      const nextType = this.drawNextRoundType();
      this.nextPreparedResolved = undefined;
      const gen = this.gameGeneration;
      this.nextPreparedPromise = this.pullNextPlayableSong(nextType).then((res) => {
        if (gen === this.gameGeneration) {
          this.nextPreparedResolved = res;
          // Promote to Golden ONLY while still in countdown (before anyone has guessed!),
          // never mid-round during 'playing' so all players always share the exact same multiplier.
          if (res === null && this.candidateQueue.length === 0 && this.phase === 'countdown') {
            this.currentRoundGolden = this.computeIsGoldenNow();
            this.callbacks.onBroadcastState(this);
          }
        }
        return res;
      });
    } else {
      this.nextPreparedPromise = null;
      this.nextPreparedResolved = null;
    }

    this.currentRoundGolden = this.computeIsGoldenNow();
    this.callbacks.onBroadcastState(this);

    this.phaseTimer = setTimeout(() => this.enterPlayingPhase(), COUNTDOWN_MS);
  }

  private enterPlayingPhase() {
    this.clearPhaseTimer();
    this.isEnteringReveal = false;
    // Freeze Golden Round status right as guessing opens — never mutates mid-round!
    this.currentRoundGolden = this.computeIsGoldenNow();
    this.phase = 'playing';
    for (const p of this.players.values()) {
      p.roundStartScore = p.score;
      p.rawRoundDelta = 0;
      p.taxTargetId = null;
      p.submittedYear = null;
      p.submittedLyric = null;
    }

    const now = Date.now();
    if (this.currentRoundType === 'flash_options') {
      // Sub-phase 1: 5s listen only (options hidden, audio cuts cleanly at +5s)
      this.flashListening = true;
      this.lyricListening = false;
      this.roundStartedAt = now;
      this.flashAudioStopAt = now + FLASH_LISTEN_MS;
      this.roundEndsAt = this.flashAudioStopAt;
      this.callbacks.onBroadcastState(this);
      this.phaseTimer = setTimeout(() => this.enterFlashAnswerPhase(), FLASH_LISTEN_MS);
      return;
    }

    if (this.currentRoundType === 'lyric_complete' && this.currentPrepared?.lyricCut) {
      // Sub-phase 1: listen up to exact silence-valley cut, then 15s 1-shot lyric typing!
      const cut = this.currentPrepared.lyricCut;
      const listenDurationMs = Math.max(3000, Math.round((cut.cutAtSec - cut.playFromSec) * 1000));
      this.flashListening = false;
      this.flashAudioStopAt = 0;
      this.lyricListening = true;
      this.roundStartedAt = now;
      this.lyricCutAtMs = now + listenDurationMs;
      this.lyricAnswerStartedAt = 0;
      this.roundEndsAt = this.lyricCutAtMs + LYRIC_ANSWER_MS;
      this.callbacks.onBroadcastState(this);
      this.phaseTimer = setTimeout(() => this.enterLyricAnswerPhase(), listenDurationMs);
      return;
    }

    this.flashListening = false;
    this.flashAudioStopAt = 0;
    this.lyricListening = false;
    this.lyricCutAtMs = 0;
    this.lyricAnswerStartedAt = 0;
    this.roundTaxRefundCasters.clear();
    const durationMs = this.settings.roundDurationSec * 1000;
    this.roundStartedAt = now;
    this.roundEndsAt = now + durationMs;
    this.callbacks.onBroadcastState(this);

    this.phaseTimer = setTimeout(() => {
      void this.enterRevealPhase();
    }, durationMs);
  }

  private enterFlashAnswerPhase() {
    if (this.phase !== 'playing' || this.currentRoundType !== 'flash_options') return;
    this.clearPhaseTimer();
    this.flashListening = false;
    const now = Date.now();
    this.roundStartedAt = now;
    this.roundEndsAt = now + FLASH_ANSWER_MS;
    this.callbacks.onBroadcastState(this);

    this.phaseTimer = setTimeout(() => {
      void this.enterRevealPhase();
    }, FLASH_ANSWER_MS);
  }

  private enterLyricAnswerPhase() {
    if (this.phase !== 'playing' || this.currentRoundType !== 'lyric_complete') return;
    this.clearPhaseTimer();
    this.lyricListening = false;
    const now = Date.now();
    this.lyricAnswerStartedAt = now;
    this.roundEndsAt = now + LYRIC_ANSWER_MS;
    this.callbacks.onBroadcastState(this);

    this.phaseTimer = setTimeout(() => {
      void this.enterRevealPhase();
    }, LYRIC_ANSWER_MS);
  }

  private async enterRevealPhase() {
    if (this.phase === 'reveal' || this.isEnteringReveal || !this.currentPrepared) return;
    this.isEnteringReveal = true;
    this.clearPhaseTimer();
    this.clearAllEffectTimers();

    const gen = this.gameGeneration;
    const song = this.currentPrepared.song;
    const audio = this.currentPrepared.audio;
    const lyricCut = this.currentPrepared.lyricCut;
    const totalRounds = Math.min(this.settings.roundsCount, this.songPool.length);

    try {
      this.flashListening = false;
      this.lyricListening = false;

      let lyricReveal: LyricRevealInfo | undefined;
      let lyricAiById: Map<string, { aiScore: number; feedback: string }> | null = null;
      let anyoneLyricCorrect = false;
      if (this.currentRoundType === 'lyric_complete' && lyricCut) {
        const playersArr = Array.from(this.players.values());
        const aiResults = await scoreLyricGuessesBatch({
          songTitle: song.title,
          artistDisplay: song.artistDisplay,
          promptLine: lyricCut.promptLine,
          missingLine: lyricCut.missingLine,
          nextLine: lyricCut.nextLine,
          guesses: playersArr.map((p) => ({
            playerId: p.id,
            guessText: p.submittedLyric ?? '',
          })),
        });
        // Guard against returnToLobby / destroy while awaiting batched AI evaluation
        if (gen !== this.gameGeneration || this.phase !== 'playing') return;

        lyricAiById = new Map(aiResults.map((r) => [r.playerId, r]));
        const goldenMultiplier = this.isCurrentRoundGolden() ? 2 : 1;

        for (const p of playersArr) {
          const ai = lyricAiById.get(p.id);
          const aiScore = ai?.aiScore ?? 0;
          const pointsEarned =
            p.submittedLyric && p.lastRoundTimeMs !== null
              ? computeLyricRoundPoints(aiScore, p.lastRoundTimeMs, LYRIC_ANSWER_MS, goldenMultiplier)
              : 0;
          p.rawRoundDelta = pointsEarned;
          p.score = Math.max(0, p.roundStartScore + pointsEarned);
          p.lastRoundPoints = p.score - p.roundStartScore;
          if (aiScore >= 50) {
            p.hasGuessedCurrent = true;
            p.correctCount += 1;
            p.streak += 1;
            if (p.streak > p.bestStreak) p.bestStreak = p.streak;
            if (p.lastRoundTimeMs !== null) {
              p.totalGuessMs += p.lastRoundTimeMs;
              if (p.fastestGuessMs === null || p.lastRoundTimeMs < p.fastestGuessMs) {
                p.fastestGuessMs = p.lastRoundTimeMs;
              }
            }
            anyoneLyricCorrect = true;
          } else if (p.taxTargetId === null) {
            p.streak = 0;
          }
        }
      }

      // Clear active sabotage visuals & apply deferred Year Slider scores before Taxă de Rege settlement
      let anyoneYearCorrect = false;
      for (const p of this.players.values()) {
        p.frozenUntil = null;
        p.frozenByName = null;
        p.frozenDurationMs = null;
        p.hangoverUntil = null;
        p.hangoverByName = null;
        p.privateState.spamBursts = undefined;

        if (this.currentRoundType === 'lyric_complete') {
          // Already scored & streak-updated above
        } else if (this.currentRoundType === 'year_slider' && p.submittedYear !== null) {
          const diff =
            song.releaseYear !== null ? Math.abs(p.submittedYear - song.releaseYear) : 99;
          if (p.rawRoundDelta > 0) {
            p.hasGuessedCurrent = true;
            p.score = Math.max(0, p.roundStartScore + p.rawRoundDelta);
            p.lastRoundPoints = p.score - p.roundStartScore;
            if (diff <= 2) {
              p.correctCount += 1;
              p.streak += 1;
              if (p.streak > p.bestStreak) p.bestStreak = p.streak;
              if (p.lastRoundTimeMs !== null) {
                p.totalGuessMs += p.lastRoundTimeMs;
                if (p.fastestGuessMs === null || p.lastRoundTimeMs < p.fastestGuessMs) {
                  p.fastestGuessMs = p.lastRoundTimeMs;
                }
              }
              anyoneYearCorrect = true;
            } else {
              p.streak = 0;
            }
          } else {
            p.lastRoundPoints = 0;
            p.streak = 0;
          }
        } else if (!p.hasGuessedCurrent && p.taxTargetId === null) {
          p.streak = 0;
        }
      }

      const { taxNotes, taxEvents } = settleTaxTransfers(this.players);

      // Build lyricReveal AFTER Taxă de Rege settlement so final points reflect tax transfers cleanly!
      if (this.currentRoundType === 'lyric_complete' && lyricCut && lyricAiById) {
        const revealPlayUntilSec = Math.min(
          29.8,
          lyricCut.cutAtSec + 7.6,
          Math.round((lyricCut.lineEndSec + 2.8) * 100) / 100
        );
        lyricReveal = {
          promptLine: lyricCut.promptLine,
          missingLine: lyricCut.missingLine,
          nextLine: lyricCut.nextLine,
          cutAtSec: lyricCut.cutAtSec,
          revealPlayUntilSec,
          guesses: Array.from(this.players.values())
            .map((p) => {
              const ai = lyricAiById!.get(p.id);
              return {
                playerId: p.id,
                playerName: p.name,
                avatar: p.avatar,
                guessText: p.submittedLyric ?? '',
                aiScore: ai?.aiScore ?? 0,
                timeMs: p.submittedLyric ? p.lastRoundTimeMs : null,
                pointsEarned: p.lastRoundPoints,
                feedback: ai?.feedback,
              };
            })
            .sort((a, b) => b.pointsEarned - a.pointsEarned || b.aiScore - a.aiScore),
        };
      }

      // Preserve streak when a player successfully profited from Taxă de Rege; reset if 0 or negative
      for (const p of this.players.values()) {
        if (p.taxTargetId !== null && p.lastRoundPoints <= 0) {
          p.streak = 0;
        }
      }

      // Refund tokens for sabotages that landed on a player who had secretly cast Taxă de Rege
      if (this.roundTaxRefundCasters.size > 0) {
        for (const casterId of this.roundTaxRefundCasters) {
          const caster = this.players.get(casterId);
          if (caster) {
            caster.tokensLeft += 1;
            caster.powerUpsUsedTotal = Math.max(0, caster.powerUpsUsedTotal - 1);
            this.callbacks.onToast(this.code, {
              type: 'info',
              text: `${caster.name} a primit șmecheria înapoi (ținta avea Taxă de Rege).`,
            });
          }
        }
        this.roundTaxRefundCasters.clear();
      }

      this.catalog.recordSongOutcome(
        song.id,
        this.recentGuessers.length > 0 || anyoneYearCorrect || anyoneLyricCorrect
      );

      const newRanks = this.computeLeaderboardRanks();

      const roundResults: RoundPlayerResult[] = Array.from(this.players.values())
        .sort((a, b) => {
          if (a.lastRoundPoints !== b.lastRoundPoints) return b.lastRoundPoints - a.lastRoundPoints;
          if (a.hasGuessedCurrent !== b.hasGuessedCurrent) return a.hasGuessedCurrent ? -1 : 1;
          return comparePlayersForRanking(a, b);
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
            taxNote: taxNotes.get(p.id),
          };
        });

      let optionVotes: RoundOptionVote[] | undefined;
      if (this.currentRoundOptions) {
        const correctOpt = this.currentCorrectOption ?? song.title;
        optionVotes = this.currentRoundOptions.map((opt) => ({
          option: opt,
          isCorrect: opt === correctOpt,
          voters: Array.from(this.players.values())
            .filter((p) => p.chosenOption === opt)
            .sort((a, b) => (a.lastRoundTimeMs ?? 999_999) - (b.lastRoundTimeMs ?? 999_999))
            .map((p) => ({
              playerId: p.id,
              playerName: p.name,
              avatar: p.avatar,
              timeMs: p.lastRoundTimeMs,
              pointsEarned: p.lastRoundPoints,
            })),
        }));

        const passVoters = Array.from(this.players.values())
          .filter((p) => p.chosenOption === PASS_OPTION_LABEL)
          .map((p) => ({
            playerId: p.id,
            playerName: p.name,
            avatar: p.avatar,
            timeMs: null,
            pointsEarned: 0,
          }));
        if (passVoters.length > 0) {
          optionVotes.push({
            option: PASS_OPTION_LABEL,
            isCorrect: false,
            isPass: true,
            voters: passVoters,
          });
        }
      }

      let yearGuesses: RoundYearGuess[] | undefined;
      if (this.currentRoundType === 'year_slider' && song.releaseYear !== null) {
        const actualYear = song.releaseYear;
        const list = Array.from(this.players.values())
          .filter((p) => p.submittedYear !== null)
          .map((p) => ({
            playerId: p.id,
            playerName: p.name,
            avatar: p.avatar,
            guessedYear: p.submittedYear!,
            diff: p.submittedYear! - actualYear,
            pointsEarned: p.lastRoundPoints,
          }))
          .sort(
            (a, b) =>
              Math.abs(a.diff) - Math.abs(b.diff) ||
              b.pointsEarned - a.pointsEarned ||
              a.playerName.localeCompare(b.playerName, 'ro')
          );
        if (list.length > 0) yearGuesses = list;
      }

      const isFinalRound =
        this.currentRoundNumber >= totalRounds || !this.hasMorePlayableSongs();
      const revealDurationMs =
        this.settings.gameMode === 'chaotic' ? REVEAL_MS_CHAOTIC : REVEAL_MS_CLASSIC;
      this.revealEndsAt = Date.now() + revealDurationMs;
      this.currentReveal = {
        roundNumber: this.currentRoundNumber,
        totalRounds,
        roundType: this.currentRoundType,
        promptStatement: this.currentPromptStatement ?? undefined,
        songTitle: song.title,
        artistDisplay: song.artistDisplay,
        releaseYear: song.releaseYear,
        era: song.era,
        coverUrl: audio.coverUrl || song.coverUrl,
        audioProvider: audio.provider,
        externalUrl: audio.externalUrl,
        roundResults,
        optionVotes,
        yearGuesses,
        lyricReveal,
        taxEvents: taxEvents.length > 0 ? taxEvents : undefined,
        revealDurationMs,
        nextRoundAt: this.revealEndsAt,
        isFinalRound,
      };

      this.phase = 'reveal';
      this.callbacks.onBroadcastState(this);

      this.phaseTimer = setTimeout(() => {
        void this.advanceAfterReveal();
      }, revealDurationMs);
    } finally {
      this.isEnteringReveal = false;
    }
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
        : await this.pullNextPlayableSong(this.drawNextRoundType());
      this.nextPreparedPromise = null;
      this.nextPreparedResolved = undefined;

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
    } catch (err) {
      console.error(`[GameRoom ${this.code}] advanceAfterReveal error:`, err);
      if (gen === this.gameGeneration && this.phase === 'reveal') {
        this.enterPodiumPhase();
      }
    } finally {
      this.isAdvancing = false;
    }
  }

  private enterPodiumPhase() {
    this.clearPhaseTimer();
    this.clearAllEffectTimers();
    this.phase = 'podium';

    const sorted = Array.from(this.players.values()).sort(comparePlayersForRanking);
    const awards = computePodiumAwards(sorted, this.currentRoundNumber);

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
        hangoverUntil: null,
        hangoverByName: null,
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

  private drawNextRoundType(): RoundType {
    if (this.settings.gameMode === 'simple') return 'song_options';
    if (this.settings.gameMode === 'classic') return 'song_classic';

    const eligible: RoundType[] = ['song_classic', 'song_options', 'true_false', 'flash_options'];
    if (!this.isSingleArtistPool) {
      eligible.push('artist_classic');
      // Only offer 4-artist multiple choice when pool itself has >= 4 distinct artists (prevents outside spoilers!)
      if (this.distinctArtistCount >= 4) {
        eligible.push('artist_options');
      }
    }
    if (this.hasSongsWithYear) {
      eligible.push('year_slider');
    }
    if (this.hasLyricSongs) {
      eligible.push('lyric_complete');
    }

    if (this.chaoticTypeBag.length === 0) {
      this.chaoticTypeBag = shuffleArray(eligible);
      if (
        this.lastChaoticType &&
        this.chaoticTypeBag.length > 1 &&
        this.chaoticTypeBag[0] === this.lastChaoticType
      ) {
        const swapIdx = 1 + Math.floor(Math.random() * (this.chaoticTypeBag.length - 1));
        [this.chaoticTypeBag[0], this.chaoticTypeBag[swapIdx]] = [
          this.chaoticTypeBag[swapIdx],
          this.chaoticTypeBag[0],
        ];
      }
    }

    const picked = this.chaoticTypeBag.shift() ?? 'song_classic';
    this.lastChaoticType = picked;
    return picked;
  }

  private buildTrueFalseChallenge(song: CatalogSong): { statement: string; isTrue: boolean } {
    return buildTrueFalseChallenge(song, this.catalog, this.songPool, this.isSingleArtistPool);
  }

  private async pullNextPlayableSong(roundType: RoundType): Promise<PreparedRound | null> {
    let effectiveType: RoundType = roundType;
    let attempts = 0;
    while (this.candidateQueue.length > 0 && attempts < 12) {
      attempts++;
      // For artist_options, prefer single-artist songs so all 4 buttons are clean single names
      if (effectiveType === 'artist_options' && this.candidateQueue[0].artists.length !== 1) {
        const searchLimit = Math.min(25, this.candidateQueue.length);
        const soloIdx = this.candidateQueue
          .slice(0, searchLimit)
          .findIndex((s) => s.artists.length === 1);
        if (soloIdx > 0) {
          const [solo] = this.candidateQueue.splice(soloIdx, 1);
          this.candidateQueue.unshift(solo);
        }
      }

      // For year_slider, scan entire remaining queue for a song with valid release_year; fallback to song_classic if none left
      if (
        effectiveType === 'year_slider' &&
        (this.candidateQueue[0].releaseYear === null ||
          this.candidateQueue[0].releaseYear < YEAR_SLIDER_MIN ||
          this.candidateQueue[0].releaseYear > YEAR_SLIDER_MAX)
      ) {
        const yearIdx = this.candidateQueue.findIndex(
          (s) =>
            s.releaseYear !== null &&
            s.releaseYear >= YEAR_SLIDER_MIN &&
            s.releaseYear <= YEAR_SLIDER_MAX
        );
        if (yearIdx > 0) {
          const [withYr] = this.candidateQueue.splice(yearIdx, 1);
          this.candidateQueue.unshift(withYr);
        } else if (yearIdx === -1) {
          effectiveType = 'song_classic';
        }
      }

      // For lyric_complete, scan remaining queue for a song with verified lyric cuts; fallback to song_classic if none left
      if (effectiveType === 'lyric_complete') {
        const lyricIdx = this.candidateQueue.findIndex(
          (s) => (this.catalog.getLyricCutsForSong?.(s.id)?.length ?? 0) > 0
        );
        if (lyricIdx > 0) {
          const [withLyric] = this.candidateQueue.splice(lyricIdx, 1);
          this.candidateQueue.unshift(withLyric);
        } else if (lyricIdx === -1) {
          effectiveType = 'song_classic';
        }
      }

      const song = this.candidateQueue.shift()!;
      if (effectiveType === 'lyric_complete') {
        const cuts = this.catalog.getLyricCutsForSong?.(song.id) ?? [];
        if (cuts.length > 0) {
          const cut = cuts[Math.floor(Math.random() * cuts.length)];
          const audio = await this.resolver.resolveForProvider(
            song,
            cut.provider,
            cut.itunesPreviewUrl
          );
          if (audio) {
            return {
              song,
              audio,
              audioOffsetSec: cut.playFromSec,
              roundType: 'lyric_complete',
              lyricCut: cut,
            };
          }
          continue;
        }
        effectiveType = 'song_classic';
      }

      const audio = await this.resolver.resolve(song);
      if (audio) {
        // For flash_options (5s clip), jump 0–5s in; otherwise small randomized offset inside 30s preview
        const audioOffsetSec =
          effectiveType === 'flash_options'
            ? Math.floor(Math.random() * 6)
            : (() => {
                const maxOffset = Math.max(0, 29 - this.settings.roundDurationSec);
                return maxOffset > 0 ? Math.floor(Math.random() * (maxOffset + 1)) : 0;
              })();
        return { song, audio, audioOffsetSec, roundType: effectiveType };
      }
    }
    return null;
  }

  private computeLeaderboardRanks(): Map<string, number> {
    const sorted = Array.from(this.players.values()).sort(comparePlayersForRanking);
    const ranks = new Map<string, number>();
    sorted.forEach((p, idx) => ranks.set(p.id, idx + 1));
    return ranks;
  }

  private resetPlayerForRound(p: InternalPlayer) {
    p.roundStartScore = p.score;
    p.rawRoundDelta = 0;
    p.taxTargetId = null;
    p.hasGuessedCurrent = false;
    p.lockedOutCurrent = false;
    p.gaveUpCurrent = false;
    p.chosenOption = null;
    p.submittedYear = null;
    p.submittedLyric = null;
    p.lastRoundPoints = 0;
    p.lastRoundTimeMs = null;
    p.lastRoundIsFirst = false;
    p.lastRoundStreakBonus = 0;
    p.frozenUntil = null;
    p.frozenByName = null;
    p.frozenDurationMs = null;
    p.hangoverUntil = null;
    p.hangoverByName = null;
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

  private clearHangoverTimer(playerId: string) {
    const t = this.hangoverTimers.get(playerId);
    if (t) {
      clearTimeout(t);
      this.hangoverTimers.delete(playerId);
    }
  }

  private clearActiveEffectsOnPlayer(player: InternalPlayer) {
    player.frozenUntil = null;
    player.frozenByName = null;
    player.frozenDurationMs = null;
    player.hangoverUntil = null;
    player.hangoverByName = null;
    player.privateState.spamBursts = undefined;
    this.clearFreezeTimer(player.id);
    this.clearHangoverTimer(player.id);
  }

  private clearAllEffectTimers() {
    for (const t of this.freezeTimers.values()) clearTimeout(t);
    this.freezeTimers.clear();
    for (const t of this.hangoverTimers.values()) clearTimeout(t);
    this.hangoverTimers.clear();
  }

  private touch() {
    this.lastActivityAt = Date.now();
  }
}
