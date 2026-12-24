import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar,
  CheckCircle2,
  Coins,
  Disc3,
  Flag,
  Headphones,
  Lock,
  Minus,
  Plus,
  Send,
  Shield,
  Square,
  Star,
  Swords,
  Vote,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  BLUFF_WRITE_MS,
  isSocialRoundType,
  LYRIC_ANSWER_MS,
  YEAR_SLIDER_MAX,
  YEAR_SLIDER_MIN,
  type GuessEvaluation,
  type PowerUpType,
  type PublicRoomSnapshot,
  type RoundType,
} from '@regele/shared';
import { sfx } from '../lib/sfx.js';
import { useLockVisualViewport } from '../hooks/useVisualViewport.js';
import { PlayerAvatar } from './PlayerAvatar.js';
import {
  getRoundChallengeMeta,
  SPAM_HEADLINES,
  SPAM_SLOTS,
  type ActiveSpamPopup,
  type SabotageType,
} from './game/gameConstants.js';
import { SabotageOverlays } from './game/SabotageOverlays.js';
import { PowerUpSheet } from './game/PowerUpSheet.js';
import {
  BluffShufflingStage,
  BluffVoteCard,
  LyricGradingStage,
  RouletteWheelStage,
  SongDuelCard,
  SongRatingCard,
} from './game/SocialRoundCards.js';

interface GameScreenProps {
  room: PublicRoomSnapshot;
  clockOffsetMs: number;
  feedback: GuessEvaluation | null;
  onSubmitGuess: (guess: string) => void;
  onUsePowerUp: (type: PowerUpType, targetPlayerId?: string) => void;
  onSubmitOption: (option: string) => void;
  onSubmitYear: (year: number) => void;
  onSubmitRating: (rating: number) => void;
  onGiveUp: () => void;
  onEndGame: () => void;
}

export function GameScreen({
  room,
  clockOffsetMs,
  feedback,
  onSubmitGuess,
  onUsePowerUp,
  onSubmitOption,
  onSubmitYear,
  onSubmitRating,
  onGiveUp,
  onEndGame,
}: GameScreenProps) {
  const [guessText, setGuessText] = useState('');
  const [selectedYear, setSelectedYear] = useState(2012);
  const [selectedRating, setSelectedRating] = useState(5);
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [powerUpOpen, setPowerUpOpen] = useState(false);
  const [targetPickerType, setTargetPickerType] = useState<SabotageType | null>(null);
  const [activeSpamPopups, setActiveSpamPopups] = useState<ActiveSpamPopup[]>([]);
  const [spamMoneyBurstKey, setSpamMoneyBurstKey] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const lastTickSecRef = useRef<number>(-1);
  const prevFrozenRef = useRef<boolean>(false);
  const prevHungoverRef = useRef<boolean>(false);
  const prevLyricListeningRef = useRef<boolean>(false);
  const lyricAutoSubmittedRef = useRef<boolean>(false);
  const seenSpamBurstIdsRef = useRef<Set<string>>(new Set());
  const spamWaveTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const self = room.players.find((p) => p.id === room.selfPlayerId);
  const isHost = Boolean(self?.isHost);
  const selfRank = room.players.findIndex((p) => p.id === room.selfPlayerId) + 1;
  const round = room.round;

  // Lock app viewport shell to iOS visualViewport during active playing so the keyboard never
  // pans the page into an empty purple 100dvh gap underneath the guessing stage.
  useLockVisualViewport(room.phase === 'playing');

  // Auto-reset 2-tap end-game confirmation after 3s
  useEffect(() => {
    if (!confirmEnd) return;
    const t = setTimeout(() => setConfirmEnd(false), 3000);
    return () => clearTimeout(t);
  }, [confirmEnd]);

  const handleEndClick = () => {
    if (!confirmEnd) {
      setConfirmEnd(true);
      return;
    }
    setConfirmEnd(false);
    onEndGame();
  };

  // High-frequency local timer tick synced to server clock
  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 80);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  // Reset local input & sabotage popup state on new round
  useEffect(() => {
    setGuessText('');
    setSelectedYear(2012);
    setSelectedRating(5);
    setPowerUpOpen(false);
    setTargetPickerType(null);
    setActiveSpamPopups([]);
    setSpamMoneyBurstKey(0);
    seenSpamBurstIdsRef.current.clear();
    for (const t of spamWaveTimersRef.current) clearTimeout(t);
    spamWaveTimersRef.current = [];
    lastTickSecRef.current = -1;
    prevLyricListeningRef.current = false;
    lyricAutoSubmittedRef.current = false;
  }, [round?.roundNumber, room.phase === 'countdown']);

  // Cleanup staggered spam timers on unmount
  useEffect(() => {
    return () => {
      for (const t of spamWaveTimersRef.current) clearTimeout(t);
    };
  }, []);

  // Spawn staggered "Fără Număr!" golden dedication pop-ups whenever new spam bursts arrive
  useEffect(() => {
    const bursts = room.privateState.spamBursts;
    if (!bursts || bursts.length === 0) return;

    for (const burst of bursts) {
      if (seenSpamBurstIdsRef.current.has(burst.id)) continue;
      seenSpamBurstIdsRef.current.add(burst.id);
      sfx.playFreeze();
      setSpamMoneyBurstKey((k) => k + 1);
      const rainTimer = setTimeout(() => setSpamMoneyBurstKey(0), 3400);
      spamWaveTimersRef.current.push(rainTimer);

      const buildItem = (idx: number): ActiveSpamPopup => {
        const slot = SPAM_SLOTS[(idx + Math.floor(Math.random() * 2)) % SPAM_SLOTS.length];
        const jitterTop = (Math.random() - 0.5) * 6;
        const jitterLeft = (Math.random() - 0.5) * 4;
        const headline = SPAM_HEADLINES[idx % SPAM_HEADLINES.length];
        return {
          id: `${burst.id}-${idx}`,
          headline,
          subtitle: `Dedicație de la ${burst.fromName}`,
          topPct: Math.max(10, Math.min(70, slot.topPct + jitterTop)),
          leftPct: Math.max(3, Math.min(18, slot.leftPct + jitterLeft)),
          rotateDeg: slot.rotateDeg,
          closeSide: slot.closeSide,
        };
      };

      const wave1Count = Math.min(5, burst.count);
      const wave2Count = burst.secondWave === false ? 0 : Math.max(0, burst.count - wave1Count);
      const wave1 = Array.from({ length: wave1Count }, (_, i) => buildItem(i));
      setActiveSpamPopups((prev) => [...prev, ...wave1]);

      if (wave2Count > 0) {
        const timer = setTimeout(() => {
          const wave2 = Array.from({ length: wave2Count }, (_, i) => buildItem(wave1Count + i));
          setActiveSpamPopups((prev) => [...prev, ...wave2]);
        }, 1000);
        spamWaveTimersRef.current.push(timer);
      }
    }
  }, [room.privateState.spamBursts]);

  // Smart input behavior on feedback:
  // - wrong -> auto-clear input & keep keyboard open so user doesn't waste time with backspace
  // - close / artist -> KEEP text & focus so user can quickly fix 1-2 letters!
  useEffect(() => {
    if (!feedback) return;
    if (feedback.status === 'correct') {
      sfx.playCorrect();
      setGuessText('');
    } else if (feedback.status === 'close' || feedback.status === 'artist') {
      sfx.playClose();
      setShakeKey((k) => k + 1);
      inputRef.current?.focus({ preventScroll: true });
    } else {
      sfx.playWrong();
      setGuessText('');
      setShakeKey((k) => k + 1);
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [feedback]);

  const isRoundFinishedForSelf = Boolean(self?.hasGuessedCurrent || self?.lockedOutCurrent);

  const isFrozen = Boolean(!isRoundFinishedForSelf && self?.frozenUntil && self.frozenUntil > nowMs);
  const freezeRemainingSec = isFrozen && self?.frozenUntil
    ? Math.max(0, (self.frozenUntil - nowMs) / 1000)
    : 0;

  const isHungover = Boolean(
    !isRoundFinishedForSelf && self?.hangoverUntil && self.hangoverUntil > nowMs
  );
  const hangoverRemainingSec = isHungover && self?.hangoverUntil
    ? Math.max(0, (self.hangoverUntil - nowMs) / 1000)
    : 0;

  // Immediately clear any remaining pop-up / money-rain sabotage once this player finishes the round
  useEffect(() => {
    if (isRoundFinishedForSelf) {
      setActiveSpamPopups([]);
      setSpamMoneyBurstKey(0);
    }
  }, [isRoundFinishedForSelf]);

  // Play effect sound when freshly hit by Sechestru or Mahmureală
  useEffect(() => {
    if (isFrozen && !prevFrozenRef.current) {
      sfx.playFreeze();
      setPowerUpOpen(false);
      setTargetPickerType(null);
      inputRef.current?.blur();
    }
    prevFrozenRef.current = isFrozen;
  }, [isFrozen]);

  useEffect(() => {
    if (isHungover && !prevHungoverRef.current) {
      sfx.playFreeze();
    }
    prevHungoverRef.current = isHungover;
  }, [isHungover]);

  // Countdown tick SFX — clamp to durationMs so frame 0 of playing never flashes 0s or duration+1
  const effectiveNow = Math.max(nowMs, room.serverNow);
  const remainingPlayingMs = round?.endsAt
    ? Math.min(round.durationMs, Math.max(0, round.endsAt - effectiveNow))
    : round?.durationMs ?? 0;
  const remainingPlayingSec = Math.ceil(remainingPlayingMs / 1000);
  const countdownSec = round?.countdownEndsAt
    ? Math.min(3, Math.max(1, Math.ceil((round.countdownEndsAt - effectiveNow) / 1000)))
    : 3;

  useEffect(() => {
    if (room.phase === 'countdown') {
      if (countdownSec !== lastTickSecRef.current) {
        lastTickSecRef.current = countdownSec;
        sfx.playTick(false);
      }
    } else if (
      room.phase === 'playing' &&
      !isHungover &&
      !isRoundFinishedForSelf &&
      round?.roundType !== 'party_roulette' &&
      !round?.lyricGrading &&
      round?.bluff?.subPhase !== 'preparing' &&
      !(round?.roundType === 'song_duel' && round.duel && effectiveNow < round.duel.voteUnlockAtMs) &&
      remainingPlayingSec <= 5 &&
      remainingPlayingSec >= 1
    ) {
      if (remainingPlayingSec !== lastTickSecRef.current) {
        lastTickSecRef.current = remainingPlayingSec;
        sfx.playTick(true);
      }
    }
  }, [
    room.phase,
    countdownSec,
    remainingPlayingSec,
    isHungover,
    isRoundFinishedForSelf,
    round?.roundType,
    round?.lyricGrading,
    round?.bluff?.subPhase,
    round?.duel,
    effectiveNow,
  ]);

  const progressRatio = useMemo(() => {
    if (!round?.durationMs) return 1;
    return Math.max(0, Math.min(1, remainingPlayingMs / round.durationMs));
  }, [remainingPlayingMs, round?.durationMs]);

  // Active rivals for disruption sabotages (Sechestru, Mahmureală, Taxă, Fără Număr!)
  const targetableRivals = useMemo(
    () =>
      room.players.filter(
        (p) =>
          p.id !== room.selfPlayerId &&
          p.isConnected &&
          !p.hasGuessedCurrent &&
          !p.lockedOutCurrent
      ),
    [room.players, room.selfPlayerId]
  );

  // All connected rivals for Party drinking secret abilities (Frăție, Țintă Vie — resolve at Reveal!)
  const partyAllRivals = useMemo(
    () => room.players.filter((p) => p.id !== room.selfPlayerId && p.isConnected),
    [room.players, room.selfPlayerId]
  );

  const leaderScore = useMemo(() => {
    let max = 0;
    for (const p of room.players) if (p.score > max) max = p.score;
    return max;
  }, [room.players]);

  const connectedPlayersCount = useMemo(
    () => room.players.filter((p) => p.isConnected).length,
    [room.players]
  );
  const guessedCount = useMemo(
    () => room.players.filter((p) => p.hasGuessedCurrent).length,
    [room.players]
  );
  const answeredCount = useMemo(
    () => room.players.filter((p) => p.isConnected && (p.hasGuessedCurrent || p.lockedOutCurrent)).length,
    [room.players]
  );

  const isBluffRound =
    round?.roundType === 'bluff_lyric' || round?.roundType === 'bluff_title';
  const bluffSubPhase = round?.bluff?.subPhase;
  const isLyricRound =
    round?.roundType === 'lyric_complete' ||
    (round?.roundType === 'bluff_lyric' && bluffSubPhase !== 'voting' && bluffSubPhase !== 'preparing');
  const isLyricListening = Boolean(isLyricRound && round?.lyricListening);
  const isLyricAnswering = Boolean(isLyricRound && room.phase === 'playing' && !round?.lyricListening);
  const isFlashRoundEarly = round?.roundType === 'flash_options';
  const isFlashListeningEarly = Boolean(isFlashRoundEarly && round?.flashListening);

  const modeHasPowerUps = room.settings.powerUpsEnabled;

  const canUsePowerUp =
    room.phase === 'playing' &&
    modeHasPowerUps &&
    !isFlashListeningEarly &&
    !isLyricListening &&
    !round?.lyricGrading &&
    round?.roundType !== 'party_roulette' &&
    bluffSubPhase !== 'preparing' &&
    Boolean(self && self.tokensLeft > 0) &&
    !self?.hasGuessedCurrent &&
    !self?.lockedOutCurrent &&
    !room.privateState.usedPowerUpThisRound &&
    !isFrozen;
  const lyricCutRemainingSec =
    isLyricListening && round?.lyricCutAtMs
      ? Math.max(1, Math.ceil((round.lyricCutAtMs - effectiveNow) / 1000))
      : remainingPlayingSec;

  // When Continuă Versul hits the cut line: play vinyl-stop SFX + focus typing input cleanly
  useEffect(() => {
    if (isLyricRound && room.phase === 'playing') {
      if (prevLyricListeningRef.current && !isLyricListening) {
        sfx.playVinylStop();
        setTimeout(() => {
          inputRef.current?.focus({ preventScroll: true });
        }, 60);
      }
      prevLyricListeningRef.current = isLyricListening;
    } else {
      prevLyricListeningRef.current = false;
    }
  }, [isLyricRound, room.phase, isLyricListening]);

  // Drop mobile keyboard cleanly as soon as an automated AI grading / shuffling stage starts
  useEffect(() => {
    if (round?.lyricGrading || round?.bluff?.subPhase === 'preparing') {
      inputRef.current?.blur();
      setPowerUpOpen(false);
      setTargetPickerType(null);
    }
  }, [round?.lyricGrading, round?.bluff?.subPhase]);

  // Auto-submit whatever the player has typed right as the lyric / bluff writing timer expires
  useEffect(() => {
    const canAutoSubmitLyric = round?.roundType === 'lyric_complete' && isLyricAnswering;
    const canAutoSubmitBluff = isBluffRound && bluffSubPhase === 'writing';
    if ((!canAutoSubmitLyric && !canAutoSubmitBluff) || lyricAutoSubmittedRef.current || isFrozen) {
      return;
    }
    if (
      self?.hasGuessedCurrent ||
      self?.lockedOutCurrent ||
      room.privateState.submittedLyric !== undefined ||
      room.privateState.submittedBluff !== undefined
    ) {
      return;
    }
    const minChars = canAutoSubmitBluff ? 2 : 1;
    if (remainingPlayingMs <= 260 && guessText.trim().length >= minChars) {
      lyricAutoSubmittedRef.current = true;
      onSubmitGuess(guessText.trim());
    }
  }, [
    round?.roundType,
    isLyricAnswering,
    isBluffRound,
    bluffSubPhase,
    isFrozen,
    remainingPlayingMs,
    guessText,
    self?.hasGuessedCurrent,
    self?.lockedOutCurrent,
    room.privateState.submittedLyric,
    room.privateState.submittedBluff,
    onSubmitGuess,
  ]);

  const handleGuessSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = guessText.trim();
    if (!cleaned || isFrozen || self?.hasGuessedCurrent || self?.lockedOutCurrent) return;
    if (isLyricRound) {
      if (isLyricListening) return;
      if (round?.roundType === 'lyric_complete') {
        lyricAutoSubmittedRef.current = true;
      }
    }
    onSubmitGuess(cleaned);
  };

  if (!round || !self) return null;

  const roundType: RoundType = round.roundType ?? 'song_classic';
  const isPartyDrinking =
    room.settings.gameMode === 'party' && room.settings.partyDrinking !== false;
  const challengeMeta = getRoundChallengeMeta(roundType);
  const ChallengeIcon = challengeMeta.Icon;
  const isChaoticMode = room.settings.gameMode === 'chaotic' || room.settings.gameMode === 'party';

  const isBluffPreparing = Boolean(isBluffRound && bluffSubPhase === 'preparing');
  const isLyricGrading = Boolean(round.lyricGrading);

  const urgent =
    room.phase === 'playing' &&
    !isHungover &&
    !isLyricListening &&
    !isLyricGrading &&
    !isBluffPreparing &&
    remainingPlayingSec <= 5;
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const dashOffset = isHungover ? 0 : ringCircumference * (1 - progressRatio);

  // Two-zone ring geometry for Continuă Versul / Versul Fals: gold listening arc -> glowing cut line -> rose typing arc
  const lyricPhaseAnswerMs = roundType === 'bluff_lyric' ? BLUFF_WRITE_MS : LYRIC_ANSWER_MS;
  const lyricCutRatio =
    isLyricRound && round.durationMs > 0
      ? Math.max(0.15, Math.min(0.85, lyricPhaseAnswerMs / round.durationMs))
      : 0;
  const lyricCutAngleRad = lyricCutRatio * 2 * Math.PI;
  const lyricCutX1 = 64 + (ringRadius - 6.5) * Math.cos(lyricCutAngleRad);
  const lyricCutY1 = 64 + (ringRadius - 6.5) * Math.sin(lyricCutAngleRad);
  const lyricCutX2 = 64 + (ringRadius + 6.5) * Math.cos(lyricCutAngleRad);
  const lyricCutY2 = 64 + (ringRadius + 6.5) * Math.sin(lyricCutAngleRad);
  const lyricAnswerArcLen = Math.min(progressRatio, lyricCutRatio) * ringCircumference;
  const lyricListenArcLen = Math.max(0, progressRatio - lyricCutRatio) * ringCircumference;

  const options = room.privateState.options ?? round.options;
  const isTrueFalse = roundType === 'true_false';
  const isYearSlider = roundType === 'year_slider';
  const isSongRating = roundType === 'song_rating';
  const isSongDuel = roundType === 'song_duel';
  const isPartyRoulette = roundType === 'party_roulette';
  const isFlashRound = roundType === 'flash_options';
  const isFlashListening = Boolean(isFlashRound && round.flashListening);
  const isFlashSilentAnswer = Boolean(isFlashRound && !round.flashListening);
  const showChallengePill = isChaoticMode || isLyricRound;
  const yearMin = round.yearRange?.min ?? YEAR_SLIDER_MIN;
  const yearMax = round.yearRange?.max ?? YEAR_SLIDER_MAX;

  const renderVinylCore = (isGhost: boolean) => (
    <>
      {/* Spinning 24K Gold Vinyl Disc inside ring (conic sheen makes rotation unmistakably visible!) */}
      <div
        style={{
          backgroundImage: urgent
            ? 'conic-gradient(from 0deg, #1b0b18 0deg, #4b152a 48deg, #160916 95deg, #2e111f 180deg, #5c1934 228deg, #120714 275deg, #1b0b18 360deg)'
            : round.isGoldenRound
              ? 'conic-gradient(from 0deg, #241605 0deg, #6e4e10 46deg, #2e1d08 92deg, #1b1004 175deg, #7d5b14 225deg, #291a06 272deg, #241605 360deg)'
              : 'conic-gradient(from 0deg, #120a1f 0deg, #45310f 45deg, #1a1026 92deg, #0d0718 175deg, #523b12 225deg, #150c22 272deg, #120a1f 360deg)',
        }}
        className={`absolute inset-[10.5%] flex items-center justify-center rounded-full border-2 transition-opacity ${
          urgent
            ? 'border-rose-400/80 shadow-[0_0_44px_rgba(244,63,94,0.48)]'
            : isLyricAnswering
              ? 'border-rose-400/65 shadow-[0_0_42px_rgba(251,113,133,0.34)]'
              : round.isGoldenRound
                ? 'border-[#FFF4C2]/90 shadow-[0_0_54px_rgba(245,197,66,0.52)]'
                : 'border-[#F5C542]/75 shadow-[0_0_46px_rgba(245,197,66,0.34)]'
        } ${isFlashSilentAnswer || isLyricAnswering ? 'opacity-65' : 'animate-vinyl'}`}
      >
        {/* Vinyl grooves */}
        <div className="absolute inset-[8%] rounded-full border border-[#F5C542]/24" />
        <div className="absolute inset-[16%] rounded-full border border-[#F5C542]/18" />
        <div className="absolute inset-[24%] rounded-full border border-[#F5C542]/15" />
        <div className="absolute inset-[31%] rounded-full border border-[#F5C542]/12" />
        {/* Rotating subtle 24K gold marker dot on vinyl rim */}
        <span className="absolute top-[11%] left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-[#FCE38A] shadow-[0_0_10px_#F5C542]" />
        <span className="absolute bottom-[11%] left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#F5C542]/65" />
      </div>

      {/* Stationary Center 24K Gold Timer Label (hidden in fog during Mahmureală!) */}
      <div className="vinyl-hub pointer-events-none absolute flex flex-col items-center justify-center rounded-full border border-[#FFF4C2]/65 bg-gradient-to-br from-[#FCE38A] via-[#F5C542] to-[#B47812] text-[#140B02] shadow-[0_0_24px_rgba(245,197,66,0.45),inset_0_1px_2px_rgba(255,255,255,0.65)]">
        <span
          className={`kb-timer-num font-black leading-none tabular-nums transition-all ${
            isHungover || isGhost ? 'blur-md opacity-35 select-none' : ''
          }`}
        >
          {isLyricListening ? lyricCutRemainingSec : remainingPlayingSec}
        </span>
        <span
          className={`kb-timer-unit mt-0.5 font-extrabold uppercase leading-none tracking-widest opacity-80 ${
            isHungover || isGhost ? 'blur-sm opacity-30 select-none' : ''
          }`}
        >
          {isLyricListening ? 'ascultă' : 'sec'}
        </span>
      </div>
    </>
  );

  const renderActiveControls = (isGhost: boolean) => {
    const cardSurface = isGhost ? 'drunk-ghost-card' : 'card-royal-glow';

    if (isBluffRound && bluffSubPhase === 'voting' && round.bluff?.options) {
      return (
        <BluffVoteCard
          cardSurface={cardSurface}
          kind={round.bluff.kind}
          promptLine={round.bluff.promptLine}
          options={round.bluff.options}
          onVote={onSubmitOption}
          isGhost={isGhost}
          isFrozen={isFrozen}
          isHungover={isHungover}
          modeHasPowerUps={modeHasPowerUps}
          canUsePowerUp={canUsePowerUp}
          tokensLeft={self.tokensLeft}
          onOpenPowerUps={() => {
            setTargetPickerType(null);
            setPowerUpOpen(true);
          }}
        />
      );
    }

    if (isSongDuel && round.duel) {
      return (
        <SongDuelCard
          cardSurface={cardSurface}
          duel={round.duel}
          syncedNowMs={effectiveNow}
          onVote={onSubmitOption}
          isGhost={isGhost}
          isFrozen={isFrozen}
          isHungover={isHungover}
          modeHasPowerUps={modeHasPowerUps}
          canUsePowerUp={canUsePowerUp}
          tokensLeft={self.tokensLeft}
          onOpenPowerUps={() => {
            setTargetPickerType(null);
            setPowerUpOpen(true);
          }}
        />
      );
    }

    if (isSongRating) {
      return (
        <SongRatingCard
          cardSurface={cardSurface}
          rating={selectedRating}
          onChangeRating={setSelectedRating}
          onSubmitRating={onSubmitRating}
          isGhost={isGhost}
          isFrozen={isFrozen}
          isHungover={isHungover}
          modeHasPowerUps={modeHasPowerUps}
          canUsePowerUp={canUsePowerUp}
          tokensLeft={self.tokensLeft}
          onOpenPowerUps={() => {
            setTargetPickerType(null);
            setPowerUpOpen(true);
          }}
        />
      );
    }

    if (isYearSlider) {
      return (
        /* Year Slider Card (1995–2026) with direct swipe bar + fine-tune −/+ taps */
        <div className={`${cardSurface} rounded-3xl p-3.5`}>
          {modeHasPowerUps && (
            <div className="mb-1 flex items-center justify-end px-1">
              <button
                type="button"
                tabIndex={isGhost ? -1 : undefined}
                disabled={isGhost || !canUsePowerUp}
                onClick={
                  isGhost
                    ? undefined
                    : () => {
                        setTargetPickerType(null);
                        setPowerUpOpen(true);
                      }
                }
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-extrabold transition-all active:scale-95 ${
                  canUsePowerUp
                    ? 'border-[#F5C542]/60 bg-[#F5C542]/20 text-[#FCE38A]'
                    : 'border-white/10 bg-black/35 text-[#C8B998]/40'
                }`}
              >
                <Zap className="h-3.5 w-3.5 text-[#F5C542]" />
                <span>{self.tokensLeft}</span>
              </button>
            </div>
          )}

          {/* Big Gold Year Readout */}
          <div className="my-1.5 text-center">
            <span
              className={`font-royal text-4xl sm:text-5xl font-black tracking-wider text-gold-24k tabular-nums transition-all ${
                isHungover ? 'blur-[11px] select-none' : ''
              }`}
            >
              {selectedYear}
            </span>
          </div>

          {/* Direct-Swipe Range Slider flanked by optional − / + fine-tune taps */}
          <div className="mt-2 flex items-center gap-2.5">
            <button
              type="button"
              tabIndex={isGhost ? -1 : undefined}
              disabled={isGhost || isFrozen || selectedYear <= yearMin}
              onClick={isGhost ? undefined : () => setSelectedYear((y) => Math.max(yearMin, y - 1))}
              aria-label={isGhost ? undefined : 'An anterior'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-black/50 text-[#FCE38A] transition-all hover:border-[#F5C542] active:scale-90 disabled:opacity-35"
            >
              <Minus className="h-4 w-4" />
            </button>

            {isGhost ? (
              <div className="slider-royal min-w-0 flex-1" aria-hidden="true" />
            ) : (
              <input
                type="range"
                min={yearMin}
                max={yearMax}
                step={1}
                value={selectedYear}
                disabled={isFrozen}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="slider-royal min-w-0 flex-1"
              />
            )}

            <button
              type="button"
              tabIndex={isGhost ? -1 : undefined}
              disabled={isGhost || isFrozen || selectedYear >= yearMax}
              onClick={isGhost ? undefined : () => setSelectedYear((y) => Math.min(yearMax, y + 1))}
              aria-label={isGhost ? undefined : 'An următor'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-black/50 text-[#FCE38A] transition-all hover:border-[#F5C542] active:scale-90 disabled:opacity-35"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {/* Decade Anchor Labels */}
          <div
            className={`mt-1.5 mb-3 flex items-center justify-between px-12 text-[10px] font-bold text-[#C8B998]/65 tabular-nums transition-all ${
              isHungover ? 'blur-[5px] select-none' : ''
            }`}
          >
            <span>{yearMin}</span>
            <span>2005</span>
            <span>2015</span>
            <span>{yearMax}</span>
          </div>

          <button
            type="button"
            tabIndex={isGhost ? -1 : undefined}
            disabled={!isGhost && isFrozen}
            onClick={isGhost ? undefined : () => onSubmitYear(selectedYear)}
            className="btn-gold-24k flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold uppercase tracking-widest"
          >
            Confirmă
          </button>
        </div>
      );
    }

    if (options && isTrueFalse) {
      return (
        /* True / False Grid (±1x) + Translucent "Nu știu" 3rd Option */
        <div className={`${cardSurface} rounded-3xl p-3`}>
          {modeHasPowerUps && (
            <div className="mb-2 flex items-center justify-end px-1">
              <button
                type="button"
                tabIndex={isGhost ? -1 : undefined}
                disabled={isGhost || !canUsePowerUp}
                onClick={
                  isGhost
                    ? undefined
                    : () => {
                        setTargetPickerType(null);
                        setPowerUpOpen(true);
                      }
                }
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-extrabold transition-all active:scale-95 ${
                  canUsePowerUp
                    ? 'border-[#F5C542]/60 bg-[#F5C542]/20 text-[#FCE38A]'
                    : 'border-white/10 bg-black/35 text-[#C8B998]/40'
                }`}
              >
                <Zap className="h-3.5 w-3.5 text-[#F5C542]" />
                <span>{self.tokensLeft}</span>
              </button>
            </div>
          )}

          {round.promptStatement && (
            <div className="mb-3 rounded-2xl border border-[#F5C542]/25 bg-black/45 px-3.5 py-2.5 text-center text-sm sm:text-base font-extrabold leading-snug text-balance text-[#FBF7EE]">
              <span className={isHungover ? 'blur-[9px] select-none transition-all' : ''}>
                {round.promptStatement}
              </span>
            </div>
          )}

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                tabIndex={isGhost ? -1 : undefined}
                disabled={!isGhost && isFrozen}
                onClick={isGhost ? undefined : () => onSubmitOption('Adevărat')}
                className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-400/45 bg-emerald-950/45 py-3.5 text-sm sm:text-base font-extrabold text-emerald-100 transition-all hover:border-emerald-300 hover:bg-emerald-900/55 active:scale-[0.98]"
              >
                <CheckCircle2 className="h-4.5 w-4.5 text-emerald-300" />
                <span className={isHungover ? 'blur-[8.5px] select-none' : ''}>Adevărat</span>
              </button>
              <button
                type="button"
                tabIndex={isGhost ? -1 : undefined}
                disabled={!isGhost && isFrozen}
                onClick={isGhost ? undefined : () => onSubmitOption('Fals')}
                className="flex items-center justify-center gap-2 rounded-2xl border border-rose-400/45 bg-rose-950/45 py-3.5 text-sm sm:text-base font-extrabold text-rose-100 transition-all hover:border-rose-300 hover:bg-rose-900/55 active:scale-[0.98]"
              >
                <XCircle className="h-4.5 w-4.5 text-rose-300" />
                <span className={isHungover ? 'blur-[8.5px] select-none' : ''}>Fals</span>
              </button>
            </div>

            <button
              type="button"
              tabIndex={isGhost ? -1 : undefined}
              disabled={!isGhost && isFrozen}
              onClick={isGhost ? undefined : onGiveUp}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/22 bg-white/[0.08] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-white/85 transition-all hover:border-white/40 hover:bg-white/[0.14] active:scale-[0.98]"
            >
              <Flag className="h-4 w-4 text-white/70" />
              Nu știu
            </button>
          </div>
        </div>
      );
    }

    if (options) {
      return (
        /* 4-Option Multiple-Choice Grid + Translucent 5th "Nu știu" Card */
        <div className={`${cardSurface} rounded-3xl p-2.5 sm:p-3`}>
          {modeHasPowerUps && (
            <div className="mb-1.5 flex items-center justify-end gap-2 px-1">
              <button
                type="button"
                tabIndex={isGhost ? -1 : undefined}
                disabled={isGhost || !canUsePowerUp}
                onClick={
                  isGhost
                    ? undefined
                    : () => {
                        setTargetPickerType(null);
                        setPowerUpOpen(true);
                      }
                }
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-extrabold transition-all active:scale-95 ${
                  canUsePowerUp
                    ? 'border-[#F5C542]/60 bg-[#F5C542]/20 text-[#FCE38A]'
                    : 'border-white/10 bg-black/35 text-[#C8B998]/40'
                }`}
              >
                <Zap className="h-3.5 w-3.5 text-[#F5C542]" />
                <span>{self.tokensLeft}</span>
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2">
            {options.map((opt, idx) => (
              <button
                key={opt}
                type="button"
                tabIndex={isGhost ? -1 : undefined}
                disabled={!isGhost && isFrozen}
                onClick={isGhost ? undefined : () => onSubmitOption(opt)}
                className="flex items-center gap-2.5 rounded-2xl border border-[#F5C542]/38 bg-black/50 px-3 py-2.5 text-left text-xs sm:text-sm font-bold text-[#FBF7EE] transition-all hover:border-[#F5C542] hover:bg-[#F5C542]/15 active:scale-[0.98]"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F5C542]/20 text-xs font-extrabold text-[#FCE38A]">
                  {String.fromCharCode(65 + idx)}
                </span>
                <span
                  className={`line-clamp-2 leading-tight transition-all ${
                    isHungover ? 'blur-[8.5px] select-none' : ''
                  }`}
                >
                  {opt}
                </span>
              </button>
            ))}

            <button
              type="button"
              tabIndex={isGhost ? -1 : undefined}
              disabled={!isGhost && isFrozen}
              onClick={isGhost ? undefined : onGiveUp}
              className="sm:col-span-2 flex items-center justify-center gap-2 rounded-2xl border border-white/22 bg-white/[0.08] px-3 py-2 text-xs sm:text-sm font-bold text-white/85 transition-all hover:border-white/40 hover:bg-white/[0.14] active:scale-[0.98]"
            >
              <Flag className="h-3.5 w-3.5 text-white/75" />
              Nu știu
            </button>
          </div>
        </div>
      );
    }

    const feedbackPillClass =
      feedback?.status === 'close'
        ? 'border border-amber-400/50 bg-amber-950/70 text-amber-200'
        : feedback?.status === 'artist'
          ? 'border border-purple-400/50 bg-purple-950/70 text-purple-200'
          : 'border border-rose-500/40 bg-rose-950/60 text-rose-200';

    const inputBorderClass = isLyricRound ? 'border-rose-400/50' : 'border-[#F5C542]/40';

    return (
      /* Standard Fast-Typing Input + Power-Up Button (Clasic, Haotic & Continuă Versul) */
      <div className="space-y-2">
        {isLyricRound && round.lyricPromptLine && (
          <div className="rounded-2xl border border-[#F5C542]/30 bg-[#1B1030]/85 px-3.5 py-2 text-center shadow-md shadow-black/25">
            <p
              className={`text-sm sm:text-base font-bold italic text-[#FCE38A] transition-all ${
                isHungover ? 'blur-[7px] select-none' : ''
              }`}
            >
              „{round.lyricPromptLine}”
            </p>
          </div>
        )}

        {/* Live Feedback Pill */}
        {isGhost ? (
          feedback && feedback.status !== 'correct' ? (
            <div className={`rounded-xl px-3 py-1.5 text-center text-xs font-bold ${feedbackPillClass}`}>
              <span className="blur-[6px] select-none">{feedback.message}</span>
            </div>
          ) : null
        ) : (
          <AnimatePresence mode="wait">
            {feedback && feedback.status !== 'correct' && (
              <motion.div
                key={`${feedback.message}-${shakeKey}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
                className={`rounded-xl px-3 py-1.5 text-center text-xs font-bold ${feedbackPillClass}`}
              >
                <span className={isHungover ? 'blur-[6px] select-none transition-all' : ''}>
                  {feedback.message}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        )}

        {isGhost ? (
          <div className="flex items-center gap-2" aria-hidden="true">
            {modeHasPowerUps && (
              <div
                className={`flex h-14 shrink-0 items-center gap-1 rounded-2xl border px-3.5 text-sm font-extrabold ${
                  canUsePowerUp
                    ? 'border-[#F5C542]/60 bg-gradient-to-b from-[#F5C542]/25 to-[#B87D14]/20 text-[#FCE38A]'
                    : 'border-white/10 bg-black/35 text-[#C8B998]/40'
                }`}
              >
                <Zap className="h-4.5 w-4.5 text-[#F5C542]" />
                <span>{self.tokensLeft}</span>
              </div>
            )}

            <div
              className={`flex h-14 min-w-0 flex-1 items-center overflow-hidden rounded-2xl border ${inputBorderClass} bg-[#120920]/95 px-4 text-base font-semibold text-[#FBF7EE]/65`}
            >
              <span className="truncate blur-[4px] select-none">
                {guessText ? '•'.repeat(Math.min(18, guessText.length)) : '••••••••••••'}
              </span>
            </div>

            <div className="btn-gold-24k flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl">
              <Send className="h-5 w-5" />
            </div>
          </div>
        ) : (
          <form onSubmit={handleGuessSubmit} className="flex items-center gap-2">
            {modeHasPowerUps && (
              <button
                type="button"
                disabled={!canUsePowerUp}
                onClick={() => {
                  inputRef.current?.blur();
                  setTargetPickerType(null);
                  setPowerUpOpen(true);
                }}
                className={`flex h-14 shrink-0 items-center gap-1 rounded-2xl border px-3.5 text-sm font-extrabold transition-all active:scale-95 ${
                  canUsePowerUp
                    ? 'border-[#F5C542]/60 bg-gradient-to-b from-[#F5C542]/25 to-[#B87D14]/20 text-[#FCE38A] shadow-lg shadow-[#F5C542]/15'
                    : 'border-white/10 bg-black/35 text-[#C8B998]/40'
                }`}
                title="Șmecherii"
              >
                <Zap className="h-4.5 w-4.5 text-[#F5C542]" />
                <span>{self.tokensLeft}</span>
              </button>
            )}

            <input
              ref={inputRef}
              type="text"
              value={guessText}
              onChange={(e) => setGuessText(e.target.value)}
              disabled={isFrozen}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="send"
              placeholder={
                isHungover ? '••••••••••••' : challengeMeta.placeholder || 'Numele piesei...'
              }
              className={`h-14 min-w-0 flex-1 rounded-2xl border ${inputBorderClass} bg-[#120920]/95 px-4 text-base font-semibold text-[#FBF7EE] placeholder:text-[#A99B7D]/55 focus:border-[#F5C542] focus:outline-none focus:ring-2 focus:ring-[#F5C542]/25 ${
                isHungover ? 'hangover-input-mask' : ''
              }`}
            />

            <button
              type="submit"
              disabled={isFrozen || !guessText.trim()}
              aria-label="Trimite răspuns"
              className="btn-gold-24k flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl"
            >
              <Send className="h-5 w-5" />
            </button>
          </form>
        )}

        {/* Discreet Give-Up Trigger (hidden on all social & bluff rounds — nothing to pass!) */}
        {!isSocialRoundType(roundType) && (
          <div className="flex justify-center pt-0.5">
            <button
              type="button"
              tabIndex={isGhost ? -1 : undefined}
              disabled={!isGhost && isFrozen}
              onClick={isGhost ? undefined : onGiveUp}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#C8B998]/65 transition-colors hover:bg-white/5 hover:text-[#FCE38A] disabled:opacity-40"
            >
              <Flag className="h-3.5 w-3.5" />
              Nu știu
            </button>
          </div>
        )}
      </div>
    );
  };

  return room.phase === 'countdown' ? (
        <motion.div
          key={`phase-countdown-${round.roundNumber}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="relative flex min-h-vvh flex-col items-center justify-center px-6 text-center"
        >
          {isHost && (
            <div className="pointer-events-none absolute inset-x-0 top-safe-3 z-40">
              <div
                className={`mx-auto flex max-w-xl items-center justify-end px-3.5 ${
                  round.shouldPlayAudio ? 'pr-16' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={handleEndClick}
                  title="Încheie jocul"
                  className={`pointer-events-auto flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold backdrop-blur-md transition-all active:scale-95 ${
                    confirmEnd
                      ? 'border-rose-400 bg-rose-600/90 text-white'
                      : 'border-white/12 bg-black/40 text-[#C8B998]/85 hover:border-rose-400/50 hover:text-rose-200'
                  }`}
                >
                  <Square className="h-3 w-3 fill-current" />
                  {confirmEnd ? 'Sigur?' : 'Încheie'}
                </button>
              </div>
            </div>
          )}

          {round.isGoldenRound ? (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                <div className="golden-countdown-aura h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(245,197,66,0.28)_0%,rgba(252,227,138,0.1)_44%,transparent_72%)] blur-2xl" />
              </div>
              <div className="relative z-10 mb-4 flex flex-col items-center">
                <div className="chip-secret inline-flex items-center gap-2 rounded-full border border-[#FCE38A]/80 bg-gradient-to-r from-[#F5C542]/30 via-[#FCE38A]/24 to-[#F5C542]/30 px-5 py-1.5 shadow-[0_0_32px_rgba(245,197,66,0.42)]">
                  <Star className="h-4 w-4 fill-[#FCE38A] text-[#FCE38A]" />
                  <span className="font-royal text-sm font-black uppercase tracking-[0.2em] text-[#FFF4C2]">
                    Runda de Aur · ×2
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="mb-4 rounded-full border border-[#F5C542]/40 bg-[#F5C542]/12 py-1.5 pl-[calc(1.25rem+0.2em)] pr-5 text-sm font-extrabold uppercase tracking-[0.2em] text-[#FCE38A]">
              Runda {round.roundNumber} / {round.totalRounds}
            </div>
          )}

          {(isChaoticMode || roundType !== 'song_classic') && (
            <div className="mb-5 inline-flex items-center gap-2 rounded-2xl border border-[#F5C542]/35 bg-black/45 px-5 py-2.5 text-base sm:text-lg font-extrabold tracking-wide text-[#FFF4C2] backdrop-blur-md">
              <ChallengeIcon className="h-4.5 w-4.5 text-[#F5C542]" />
              <span>{challengeMeta.title}</span>
            </div>
          )}

          <div className="flex h-32 items-center justify-center">
            <AnimatePresence mode="popLayout">
              <motion.div
                key={countdownSec}
                initial={{ scale: 0.55, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 1.3, opacity: 0 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="font-royal text-8xl sm:text-9xl font-black text-gold-24k drop-shadow-[0_0_45px_rgba(245,197,66,0.45)]"
              >
                {countdownSec}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      ) : (
        <motion.div
          key={`phase-playing-${round.roundNumber}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className={`kb-lock-scroll relative h-full w-full overflow-y-auto overflow-x-hidden ${
            isHungover
              ? 'shadow-[inset_0_0_80px_rgba(168,85,247,0.36),inset_0_0_36px_rgba(245,197,66,0.22)]'
              : ''
          }`}
        >
        <div className="mx-auto flex min-h-full max-w-xl flex-col justify-between px-3.5 pb-safe-3 pt-safe-3">
      {/* Top Status Strip (volume + report buttons live fixed top-right) */}
      <div
        className={`flex shrink-0 items-center justify-between gap-2 ${
          round.shouldPlayAudio ? 'pr-24' : 'pr-12'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <span className="flex h-9 items-center rounded-xl border border-[#F5C542]/35 bg-[#1B1030]/90 px-3 text-xs sm:text-sm font-extrabold text-[#FCE38A]">
            <span className={isHungover ? 'blur-[5px] select-none transition-all' : ''}>
              {round.roundNumber}/{round.totalRounds}
            </span>
          </span>
          <span className="flex h-9 items-center rounded-xl border border-white/10 bg-black/40 px-3 text-xs sm:text-sm font-bold text-[#E6D5A9]">
            <span className={isHungover ? 'blur-[5px] select-none transition-all' : ''}>
              {isPartyDrinking
                ? `${self.partySipsTaken ?? 0} ${(self.partySipsTaken ?? 0) === 1 ? 'gură' : 'guri'}`
                : `#${selfRank} · ${self.score.toLocaleString('ro-RO')}`}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {isHost && (
            <button
              type="button"
              onClick={handleEndClick}
              title="Încheie jocul"
              className={`flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition-all active:scale-95 ${
                confirmEnd
                  ? 'border-rose-400 bg-rose-600/90 text-white'
                  : 'border-white/12 bg-black/40 text-[#C8B998]/85 hover:border-rose-400/50 hover:text-rose-200'
              }`}
            >
              <Square className="h-3 w-3 fill-current" />
              {confirmEnd ? 'Sigur?' : 'Încheie'}
            </button>
          )}
        </div>
      </div>

      {/* Center Stage: Large Spinning 24K Gold Vinyl + Countdown Ring + Private Clues */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-1">
        {(round.isGoldenRound || showChallengePill) && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-2 flex flex-wrap items-center justify-center gap-1.5"
          >
            {round.isGoldenRound && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FCE38A]/65 bg-[#F5C542]/16 px-3 py-1 shadow-[0_0_22px_rgba(245,197,66,0.28)]">
                <Star className="h-3.5 w-3.5 fill-[#FCE38A] text-[#FCE38A]" />
                <span className="font-royal text-[11px] font-black uppercase tracking-[0.16em] text-[#FFF4C2]">
                  Runda de Aur · ×2
                </span>
              </span>
            )}
            {showChallengePill && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#FCE38A]">
                <ChallengeIcon className="h-3.5 w-3.5 text-[#F5C542]" />
                <span className={isHungover ? 'blur-[6px] select-none transition-all' : ''}>
                  {challengeMeta.title}
                </span>
              </span>
            )}
            {room.privateState.partyMirrorActive && (
              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/50 bg-cyan-950/60 px-2.5 py-1 text-[11px] font-extrabold text-cyan-200">
                <Shield className="h-3 w-3" />
                Deochi
              </span>
            )}
            {room.privateState.partyTargetName && (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/55 bg-rose-950/60 px-2.5 py-1 text-[11px] font-extrabold text-rose-200">
                Țintă: {room.privateState.partyTargetName}
              </span>
            )}
            {room.privateState.partyBuddyTargetName && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-950/60 px-2.5 py-1 text-[11px] font-extrabold text-amber-200">
                Frăție: {room.privateState.partyBuddyTargetName}
              </span>
            )}
            {room.privateState.godfatherVoteActive && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#F5C542]/60 bg-[#F5C542]/18 px-2.5 py-1 text-[11px] font-extrabold text-[#FFF4C2]">
                Vot de Naș ×2
              </span>
            )}
          </motion.div>
        )}

        {isPartyRoulette && round.roulette ? (
          <RouletteWheelStage
            roulette={round.roulette}
            syncedNowMs={effectiveNow}
            playAudio={room.settings.audioMode === 'remote' || isHost}
          />
        ) : isBluffPreparing ? (
          <BluffShufflingStage />
        ) : isLyricGrading ? (
          <LyricGradingStage />
        ) : (
        <>
        <div
          className={`${options || isYearSlider || isSongRating || isSongDuel || (isBluffRound && bluffSubPhase === 'voting') ? 'vinyl-stage-options' : 'vinyl-stage'} relative flex items-center justify-center`}
        >
          {/* SVG Circular Countdown Ring — two-zone ring + glowing cut line for Continuă Versul! */}
          <svg
            className={`h-full w-full -rotate-90 transition-all ${
              isHungover ? 'opacity-20 blur-md' : ''
            }`}
            viewBox="0 0 128 128"
          >
            {isLyricRound ? (
              <>
                {/* Background tracks: rose typing zone [0..cutRatio] + gold listen zone [cutRatio..1] */}
                <circle
                  cx="64"
                  cy="64"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(251,113,133,0.22)"
                  strokeWidth="5"
                  strokeDasharray={`${lyricCutRatio * ringCircumference} ${ringCircumference}`}
                />
                <circle
                  cx="64"
                  cy="64"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(245,197,66,0.16)"
                  strokeWidth="5"
                  strokeDasharray={`${(1 - lyricCutRatio) * ringCircumference} ${ringCircumference}`}
                  strokeDashoffset={-lyricCutRatio * ringCircumference}
                />
                {/* Active rose typing segment [0..min(progress, cutRatio)] */}
                {lyricAnswerArcLen > 0.5 && (
                  <circle
                    cx="64"
                    cy="64"
                    r={ringRadius}
                    fill="none"
                    stroke={urgent ? '#F43F5E' : '#FB7185'}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={`${lyricAnswerArcLen} ${ringCircumference}`}
                    className="transition-[stroke-dasharray] duration-75"
                  />
                )}
                {/* Active 24K gold listening segment [cutRatio..progress] */}
                {lyricListenArcLen > 0.5 && (
                  <circle
                    cx="64"
                    cy="64"
                    r={ringRadius}
                    fill="none"
                    stroke={round.isGoldenRound ? '#FCE38A' : '#F5C542'}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={`${lyricListenArcLen} ${ringCircumference}`}
                    strokeDashoffset={-lyricCutRatio * ringCircumference}
                    className="transition-[stroke-dasharray] duration-75"
                  />
                )}
                {/* Contrasting Cut Line Marker right on the vinyl disc ring */}
                <line
                  x1={lyricCutX1}
                  y1={lyricCutY1}
                  x2={lyricCutX2}
                  y2={lyricCutY2}
                  stroke="#FB7185"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  style={{ filter: 'drop-shadow(0 0 6px rgba(251,113,133,0.95))' }}
                />
                <line
                  x1={lyricCutX1}
                  y1={lyricCutY1}
                  x2={lyricCutX2}
                  y2={lyricCutY2}
                  stroke="#FFF1F2"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <circle
                  cx="64"
                  cy="64"
                  r={ringRadius}
                  fill="none"
                  stroke={
                    isHungover
                      ? 'rgba(168,85,247,0.35)'
                      : round.isGoldenRound
                        ? 'rgba(252,227,138,0.24)'
                        : 'rgba(245,197,66,0.14)'
                  }
                  strokeWidth="5"
                />
                {!isHungover && (
                  <circle
                    cx="64"
                    cy="64"
                    r={ringRadius}
                    fill="none"
                    stroke={urgent ? '#F43F5E' : round.isGoldenRound ? '#FCE38A' : '#F5C542'}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={dashOffset}
                    className="transition-[stroke-dashoffset] duration-75"
                  />
                )}
              </>
            )}
          </svg>

          {/* Dynamic 1 -> 2 -> 3 -> 4 -> 3 -> 2 -> 1 drunk multi-vision ghosts of the spinning vinyl */}
          {isHungover && (
            <>
              <div
                aria-hidden="true"
                className="drunk-vinyl-ghost-1 pointer-events-none absolute inset-0 flex items-center justify-center mix-blend-screen"
              >
                {renderVinylCore(true)}
              </div>
              <div
                aria-hidden="true"
                className="drunk-vinyl-ghost-2 pointer-events-none absolute inset-0 flex items-center justify-center mix-blend-screen"
              >
                {renderVinylCore(true)}
              </div>
              <div
                aria-hidden="true"
                className="drunk-vinyl-ghost-3 pointer-events-none absolute inset-0 flex items-center justify-center mix-blend-screen"
              >
                {renderVinylCore(true)}
              </div>
            </>
          )}

          {/* Main Spinning 24K Gold Vinyl Disc + Center Timer (with subtle liquid ~ ~ ~ wobble during Mahmureală) */}
          <div
            style={isHungover ? { filter: 'url(#drunk-wobble)' } : undefined}
            className="absolute inset-0 flex items-center justify-center"
          >
            {renderVinylCore(false)}
          </div>
        </div>

        {/* Equalizer Pulse Bars (settles flat when Rundă Fulger cuts audio!) */}
        <div
          style={isHungover ? { filter: 'url(#drunk-wobble)' } : undefined}
          className="kb-hide mt-3 flex h-5 items-end gap-1.5"
        >
          {[0, 0.14, 0.28, 0.08, 0.36, 0.18, 0.32, 0.12, 0.24].map((delay, i) => (
            <span
              key={i}
              style={{ animationDelay: `${delay}s` }}
              className={`w-1.5 rounded-full transition-all ${
                isFlashSilentAnswer || isLyricAnswering
                  ? 'h-1.5 bg-[#C8B998]/30'
                  : `eq-bar h-full ${urgent ? 'bg-rose-400' : 'bg-gradient-to-t from-[#C98A12] to-[#FCE38A]'}`
              }`}
            />
          ))}
        </div>
        </>
        )}

        {/* Song Title Banner for Nota Manelei */}
        {round.displaySong && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-2.5 flex max-w-sm items-center gap-2.5 rounded-2xl border border-[#F5C542]/30 bg-black/50 px-3 py-2"
          >
            {round.displaySong.coverUrl ? (
              <img
                src={round.displaySong.coverUrl}
                alt={round.displaySong.title}
                className="h-10 w-10 shrink-0 rounded-xl border border-[#F5C542]/40 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-black/60">
                <Disc3 className="h-5 w-5 text-[#F5C542]" />
              </div>
            )}
            <div className="min-w-0 text-left">
              <div className="truncate text-xs sm:text-sm font-extrabold text-[#FBF7EE]">
                {round.displaySong.title}
              </div>
              <div className="truncate text-[11px] font-semibold text-[#FCE38A]/85">
                {round.displaySong.artistDisplay}
              </div>
            </div>
          </motion.div>
        )}

        {/* Prompt Banner for Numește o Manea de la [Artist] */}
        {round.uniqueArtistName && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-2.5 w-full max-w-sm rounded-2xl border border-[#F5C542]/45 bg-[#1B1030]/85 px-4 py-2.5 text-center shadow-[0_0_24px_rgba(245,197,66,0.16)]"
          >
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#E6D5A9]/75">
              Numește o manea de la
            </div>
            <div
              className={`mt-0.5 font-royal text-xl sm:text-2xl font-black text-gold-24k ${
                isHungover ? 'blur-[8px] select-none' : ''
              }`}
            >
              {round.uniqueArtistName}
            </div>
            <p className="kb-hide mt-1 text-[11px] font-semibold text-[#D8C9A4]/80">
              Încearcă să alegi o manea diferită de ceilalți jucători!
            </p>
          </motion.div>
        )}

        {/* Bluff Write Prompt Subtitle */}
        {isBluffRound && bluffSubPhase === 'writing' && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="kb-hide mt-2 rounded-full border border-[#F5C542]/35 bg-black/45 px-3.5 py-1 text-center text-[11px] font-bold text-[#FCE38A]"
          >
            {round.bluff?.kind === 'lyric'
              ? 'Inventează o continuare falsă care să-i păcălească pe ceilalți!'
              : 'Inventează un titlu fals care să-i păcălească pe ceilalți!'}
          </motion.div>
        )}

        {/* Live Round Progress Counter (hidden on Roulette & listen-only sub-phases; accurate verb per round!) */}
        {connectedPlayersCount > 1 &&
          !isPartyRoulette &&
          !isFlashListening &&
          !isLyricListening &&
          !isLyricGrading &&
          !(isBluffRound && (bluffSubPhase === 'listening' || bluffSubPhase === 'preparing')) &&
          !(isSongDuel && round.duel && effectiveNow < round.duel.voteUnlockAtMs) && (
            <div
              className={`mt-2 text-[11px] font-bold tracking-wide text-[#E6D5A9]/70 transition-all ${
                isHungover ? 'blur-[5px] select-none' : ''
              }`}
            >
              {isSongDuel || (isBluffRound && bluffSubPhase === 'voting')
                ? `${answeredCount}/${connectedPlayersCount} au votat`
                : isSongRating ||
                    isYearSlider ||
                    roundType === 'lyric_complete' ||
                    roundType === 'artist_unique_song' ||
                    isBluffRound
                  ? `${answeredCount}/${connectedPlayersCount} au răspuns`
                  : `${guessedCount}/${connectedPlayersCount} au ghicit`}
            </div>
          )}

        {/* Private Clues Revealed via "La Ureche" Power-Up */}
        {room.privateState.revealedHint && (
          <div className="mt-2.5 flex w-full flex-col items-center gap-1.5">
            <div
              className={`flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl border border-[#F5C542]/45 bg-black/55 px-4 py-2 ${
                isHungover ? 'blur-[6px] select-none' : ''
              }`}
            >
              {room.privateState.revealedHint
                .split(/\s{2,}/)
                .filter(Boolean)
                .map((word, wIdx) => (
                  <span
                    key={wIdx}
                    className="inline-flex items-baseline gap-[3px] font-mono text-sm sm:text-base font-extrabold text-[#FCE38A]"
                  >
                    {word.split(' ').map((ch, cIdx) =>
                      ch === '_' ? (
                        <span
                          key={cIdx}
                          className="inline-block h-[2px] w-2.5 translate-y-[-1px] rounded-full bg-[#F5C542]/60"
                        />
                      ) : (
                        <span key={cIdx}>{ch}</span>
                      )
                    )}
                  </span>
                ))}
            </div>
          </div>
        )}

        {/* Live Guesser Ticker */}
        {round.recentGuessers.length > 0 && (
          <div className="mt-2.5 flex max-w-full flex-wrap items-center justify-center gap-1.5">
            {round.recentGuessers.slice(-4).map((g) => (
              <motion.span
                key={g.playerId}
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-950/60 py-0.5 pl-1 pr-2.5 text-[11px] font-bold text-emerald-200"
              >
                <PlayerAvatar avatar={g.avatar} size={20} ringClassName="border-emerald-400/50" />
                {g.isFirst && <Zap className="h-3 w-3 text-[#F5C542]" />}
                <span className={isHungover ? 'blur-[5px] select-none transition-all' : ''}>
                  {g.playerName} · {(g.timeMs / 1000).toFixed(1)}s
                </span>
              </motion.span>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Interactive Area (Keyboard-Safe — hidden during automated Roulette spin, Bluff shuffle & AI lyric grading) */}
      {!isPartyRoulette && !isBluffPreparing && !isLyricGrading && (
      <div className="relative shrink-0">
        {/* Already Guessed Right State */}
        {self.hasGuessedCurrent ? (
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card-royal-glow rounded-3xl border-emerald-400/50 p-4 text-center"
          >
            <div className="flex items-center justify-center gap-2 text-emerald-300">
              <CheckCircle2 className="h-6 w-6" />
              <span className="font-royal text-lg font-extrabold tracking-wide">
                {isPartyDrinking ? 'AI GHICIT!' : `AI GHICIT! +${self.lastRoundPoints} PCT`}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#E6D5A9]/80">
              Așteptăm ceilalți jucători...
            </p>
          </motion.div>
        ) : room.privateState.taxTargetName ? (
          /* Secret Taxă de Rege Waiting Card */
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card-royal-glow rounded-3xl border-[#F5C542]/55 p-4 text-center"
          >
            <div className="flex items-center justify-center gap-2 text-[#FCE38A]">
              <Coins className="h-5 w-5 text-[#F5C542]" />
              <span className="font-royal text-base font-extrabold tracking-wide">
                TAXĂ DE REGE PE {room.privateState.taxTargetName.toUpperCase()}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#E6D5A9]/80">
              Secret până la final
            </p>
          </motion.div>
        ) : isBluffRound && bluffSubPhase === 'writing' && room.privateState.submittedBluff ? (
          /* Bluff Written Locked-In Waiting Card */
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card-royal-glow rounded-3xl border-[#F5C542]/55 p-4 text-center"
          >
            <div className="flex items-center justify-center gap-2 text-[#FCE38A]">
              <CheckCircle2 className="h-5 w-5 text-[#F5C542]" />
              <span className="font-royal text-base font-extrabold tracking-wide">
                CACEALMA TRIMISĂ
              </span>
            </div>
            <p className="mt-1 truncate text-xs sm:text-sm font-semibold italic text-[#FBF7EE]/90">
              „{room.privateState.submittedBluff}”
            </p>
            <p className="mt-0.5 text-xs text-[#E6D5A9]/75">
              Așteptăm restul mesei pentru vot...
            </p>
          </motion.div>
        ) : isBluffRound && bluffSubPhase === 'voting' && room.privateState.selectedOption ? (
          /* Bluff Vote Locked-In Waiting Card */
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card-royal-glow rounded-3xl border-[#F5C542]/55 p-4 text-center"
          >
            <div className="flex items-center justify-center gap-2 text-[#FCE38A]">
              <Vote className="h-5 w-5 text-[#F5C542]" />
              <span className="font-royal text-base font-extrabold tracking-wide">
                VOT TRIMIS
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#E6D5A9]/75">
              Așteptăm ceilalți jucători...
            </p>
          </motion.div>
        ) : room.privateState.submittedUniqueSongTitle ? (
          /* Zi o Manea de la [Artist] Validated Waiting Card */
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card-royal-glow rounded-3xl border-emerald-400/50 p-4 text-center"
          >
            <div className="flex items-center justify-center gap-2 text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
              <span className="font-royal text-base font-extrabold tracking-wide">
                PIESĂ VALIDATĂ
              </span>
            </div>
            <p className="mt-1 truncate text-sm font-bold text-[#FCE38A]">
              „{room.privateState.submittedUniqueSongTitle}”
            </p>
            <p className="mt-0.5 text-xs text-[#E6D5A9]/75">
              Așteptăm ceilalți jucători...
            </p>
          </motion.div>
        ) : isSongDuel && room.privateState.selectedOption ? (
          /* Duelul Manelelor Locked-In Waiting Card */
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card-royal-glow rounded-3xl border-[#F5C542]/55 p-4 text-center"
          >
            <div className="flex items-center justify-center gap-2 text-[#FCE38A]">
              <Swords className="h-5 w-5 text-[#F5C542]" />
              <span className="font-royal text-lg font-extrabold tracking-wide">
                AI VOTAT VARIANTA {room.privateState.selectedOption}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#E6D5A9]/80">
              Așteptăm restul mesei...
            </p>
          </motion.div>
        ) : room.privateState.submittedRating !== undefined ? (
          /* Nota Manelei Locked-In Waiting Card */
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card-royal-glow rounded-3xl border-[#F5C542]/55 p-4 text-center"
          >
            <div className="flex items-center justify-center gap-2 text-[#FCE38A]">
              <Star className="h-5 w-5 text-[#F5C542]" />
              <span className="font-royal text-lg font-extrabold tracking-wide tabular-nums">
                AI DAT NOTA {room.privateState.submittedRating}/10
              </span>
            </div>
          </motion.div>
        ) : room.privateState.submittedYear !== undefined ? (
          /* Year Slider Locked-In Waiting Card (never spoils real year mid-round!) */
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card-royal-glow rounded-3xl border-[#F5C542]/55 p-4 text-center"
          >
            <div className="flex items-center justify-center gap-2 text-[#FCE38A]">
              <Calendar className="h-5 w-5 text-[#F5C542]" />
              <span className="font-royal text-lg font-extrabold tracking-wide tabular-nums">
                AI ALES {room.privateState.submittedYear}
              </span>
            </div>
          </motion.div>
        ) : room.privateState.submittedLyric !== undefined ? (
          /* Continuă Versul Submitted Waiting Card */
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card-royal-glow rounded-3xl border-[#F5C542]/55 p-4 text-center"
          >
            <div className="flex items-center justify-center gap-2 text-[#FCE38A]">
              <CheckCircle2 className="h-5 w-5 text-[#F5C542]" />
              <span className="font-royal text-base font-extrabold tracking-wide">
                RĂSPUNS TRIMIS
              </span>
            </div>
            {room.privateState.submittedLyric && (
              <p className="mt-1.5 truncate text-xs sm:text-sm font-semibold italic text-[#FBF7EE]/90">
                „{room.privateState.submittedLyric}”
              </p>
            )}
          </motion.div>
        ) : self.lockedOutCurrent ? (
          <div className="card-royal rounded-3xl border-white/15 p-4 text-center">
            <div
              className={`flex items-center justify-center gap-2 ${
                self.gaveUpCurrent ? 'text-[#E6D5A9]' : 'text-rose-300'
              }`}
            >
              {self.gaveUpCurrent ? <Flag className="h-4.5 w-4.5" /> : <Lock className="h-5 w-5" />}
              <span className="text-sm font-extrabold">
                {self.gaveUpCurrent
                  ? 'Ai ales „Nu știu”'
                  : !isPartyDrinking && self.lastRoundPoints < 0
                    ? `Răspuns greșit · ${self.lastRoundPoints} pct`
                    : 'Răspuns greșit'}
              </span>
            </div>
          </div>
        ) : isFlashListening || isLyricListening ? (
          /* Listen-Only Sub-Phase Card (Rundă Fulger & Continuă Versul) */
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="card-royal-glow rounded-3xl border-[#F5C542]/45 p-5 text-center"
          >
            <div className="flex items-center justify-center gap-2 text-[#FCE38A]">
              <Headphones className="h-5 w-5 animate-pulse text-[#F5C542]" />
              <span className="font-royal text-base sm:text-lg font-extrabold tracking-wider">
                ASCULTĂ ATENT...
              </span>
            </div>
            <p className="mt-1 text-xs font-semibold text-[#D8C9A4]/80">
              {roundType === 'bluff_lyric'
                ? 'Inventează următorul vers la oprirea piesei!'
                : isLyricListening
                  ? 'Continuă versul la oprirea piesei'
                  : 'Variantele apar imediat'}
            </p>
          </motion.div>
        ) : (
          /* Active Interactive Controls + Dynamic 1 -> 2 -> 3 -> 4 -> 3 -> 2 -> 1 Multi-Vision Ghosts during Mahmureală */
          <div className="relative">
            <div className="relative z-10">{renderActiveControls(false)}</div>
            {isHungover && (
              <>
                <div
                  aria-hidden="true"
                  className="drunk-card-ghost-1 pointer-events-none absolute inset-0 z-20 select-none mix-blend-screen"
                >
                  {renderActiveControls(true)}
                </div>
                <div
                  aria-hidden="true"
                  className="drunk-card-ghost-2 pointer-events-none absolute inset-0 z-20 select-none mix-blend-screen"
                >
                  {renderActiveControls(true)}
                </div>
                <div
                  aria-hidden="true"
                  className="drunk-card-ghost-3 pointer-events-none absolute inset-0 z-20 select-none mix-blend-screen"
                >
                  {renderActiveControls(true)}
                </div>
              </>
            )}
          </div>
        )}
      </div>
      )}
      </div>

      <SabotageOverlays
        isFrozen={isFrozen}
        frozenByName={self.frozenByName}
        frozenDurationMs={self.frozenDurationMs}
        freezeRemainingSec={freezeRemainingSec}
        isHungover={isHungover}
        hangoverRemainingSec={hangoverRemainingSec}
        isRoundFinishedForSelf={isRoundFinishedForSelf}
        spamMoneyBurstKey={spamMoneyBurstKey}
        activeSpamPopups={activeSpamPopups}
        onDismissSpamPopup={(id) =>
          setActiveSpamPopups((prev) => prev.filter((item) => item.id !== id))
        }
      />

      <PowerUpSheet
        open={powerUpOpen}
        tokensLeft={self.tokensLeft}
        gameMode={room.settings.gameMode ?? 'classic'}
        partyDrinking={room.settings.partyDrinking !== false}
        roundType={roundType}
        targetPickerType={targetPickerType}
        targetableRivals={targetableRivals}
        partyAllRivals={partyAllRivals}
        leaderScore={leaderScore}
        nowMs={nowMs}
        onClose={() => setPowerUpOpen(false)}
        onSelectTargetPicker={setTargetPickerType}
        onUsePowerUp={onUsePowerUp}
      />
        </motion.div>
  );
}
