import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar,
  CheckCircle2,
  Coins,
  Crown,
  Flag,
  Headphones,
  Lightbulb,
  ListChecks,
  Lock,
  Megaphone,
  Mic,
  Minus,
  Music,
  Plus,
  Scale,
  Send,
  Smartphone,
  Sparkles,
  Square,
  Volume2,
  Wine,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  YEAR_SLIDER_MAX,
  YEAR_SLIDER_MIN,
  type GuessEvaluation,
  type PowerUpType,
  type PublicRoomSnapshot,
  type RoundType,
} from '@regele/shared';
import { sfx } from '../lib/sfx.js';
import { MoneyRain } from './MoneyRain.js';
import { PlayerAvatar } from './PlayerAvatar.js';

type SabotageType = 'freeze' | 'hangover' | 'tax' | 'spam';

interface ActiveSpamPopup {
  id: string;
  headline: string;
  subtitle: string;
  topPct: number;
  leftPct: number;
  rotateDeg: number;
  closeSide: 'left' | 'right';
}

const SPAM_SLOTS: Array<{ topPct: number; leftPct: number; rotateDeg: number; closeSide: 'left' | 'right' }> = [
  { topPct: 12, leftPct: 5, rotateDeg: -3.5, closeSide: 'right' },
  { topPct: 52, leftPct: 13, rotateDeg: 3, closeSide: 'left' },
  { topPct: 28, leftPct: 16, rotateDeg: -2.5, closeSide: 'right' },
  { topPct: 68, leftPct: 4, rotateDeg: 4, closeSide: 'left' },
  { topPct: 20, leftPct: 7, rotateDeg: 2.5, closeSide: 'left' },
  { topPct: 42, leftPct: 4, rotateDeg: -4, closeSide: 'right' },
  { topPct: 60, leftPct: 15, rotateDeg: -2, closeSide: 'right' },
  { topPct: 16, leftPct: 14, rotateDeg: 3.5, closeSide: 'left' },
  { topPct: 36, leftPct: 10, rotateDeg: 2, closeSide: 'left' },
  { topPct: 64, leftPct: 9, rotateDeg: -3, closeSide: 'right' },
];

const SPAM_HEADLINES = [
  'FĂRĂ NUMĂR!',
  'SĂ MOARĂ DUȘMANII!',
  'PENTRU ȘEFU’ BANILOR!',
  'DIN PARTEA NAȘULUI!',
  'SE ȘTIE VALOAREA!',
  'ARUNCĂ CU BANI!',
  'DEDICAȚIE SPECIALĂ!',
  'SĂ CÂNTE FORMAȚIA!',
  'DIN SUFLET ȘI VALOARE!',
  'LA MULTI ANI, BOSS!',
];

const SABOTAGE_META: Record<
  SabotageType,
  { title: string; pickerTitle: string; ctaLabel: string; accentBorder: string; accentBg: string; accentPill: string }
> = {
  freeze: {
    title: 'Sechestru',
    pickerTitle: 'SECHESTRU · ALEGE ȚINTA',
    ctaLabel: 'Sechestru',
    accentBorder: 'border-slate-400/40 hover:border-slate-300',
    accentBg: 'bg-slate-900/55',
    accentPill: 'bg-slate-400/20 text-slate-100',
  },
  hangover: {
    title: 'Mahmureală',
    pickerTitle: 'MAHMUREALĂ · ALEGE ȚINTA',
    ctaLabel: 'Mahmureală',
    accentBorder: 'border-purple-400/35 hover:border-purple-300',
    accentBg: 'bg-purple-950/40',
    accentPill: 'bg-purple-400/20 text-purple-200',
  },
  tax: {
    title: 'Taxă de Rege',
    pickerTitle: 'TAXĂ DE REGE · ALEGE ȚINTA',
    ctaLabel: 'Taxează',
    accentBorder: 'border-[#F5C542]/40 hover:border-[#F5C542]',
    accentBg: 'bg-[#F5C542]/12',
    accentPill: 'bg-[#F5C542]/25 text-[#FCE38A]',
  },
  spam: {
    title: 'Fără Număr!',
    pickerTitle: 'FĂRĂ NUMĂR! · ALEGE ȚINTA',
    ctaLabel: 'Trimite',
    accentBorder: 'border-rose-400/40 hover:border-rose-300',
    accentBg: 'bg-rose-950/40',
    accentPill: 'bg-rose-400/20 text-rose-200',
  },
};

function getRoundChallengeMeta(roundType: RoundType) {
  switch (roundType) {
    case 'song_options':
      return {
        title: 'Ghicește Piesa',
        placeholder: '',
        Icon: ListChecks,
      };
    case 'artist_classic':
      return {
        title: 'Ghicește Artistul',
        placeholder: 'Numele artistului...',
        Icon: Mic,
      };
    case 'artist_options':
      return {
        title: 'Ghicește Artistul',
        placeholder: '',
        Icon: Mic,
      };
    case 'true_false':
      return {
        title: 'Adevărat sau Fals',
        placeholder: '',
        Icon: Scale,
      };
    case 'year_slider':
      return {
        title: 'Ghicește Anul',
        placeholder: '',
        Icon: Calendar,
      };
    case 'flash_options':
      return {
        title: 'Rundă Fulger',
        placeholder: '',
        Icon: Zap,
      };
    case 'song_classic':
    default:
      return {
        title: 'Ghicește Piesa',
        placeholder: 'Numele manelei...',
        Icon: Music,
      };
  }
}

interface GameScreenProps {
  room: PublicRoomSnapshot;
  clockOffsetMs: number;
  feedback: GuessEvaluation | null;
  onSubmitGuess: (guess: string) => void;
  onUsePowerUp: (type: PowerUpType, targetPlayerId?: string) => void;
  onSubmitOption: (option: string) => void;
  onSubmitYear: (year: number) => void;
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
  onGiveUp,
  onEndGame,
}: GameScreenProps) {
  const [guessText, setGuessText] = useState('');
  const [selectedYear, setSelectedYear] = useState(2012);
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
  const seenSpamBurstIdsRef = useRef<Set<string>>(new Set());
  const spamWaveTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const self = room.players.find((p) => p.id === room.selfPlayerId);
  const isHost = Boolean(self?.isHost);
  const selfRank = room.players.findIndex((p) => p.id === room.selfPlayerId) + 1;
  const round = room.round;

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
    setPowerUpOpen(false);
    setTargetPickerType(null);
    setActiveSpamPopups([]);
    setSpamMoneyBurstKey(0);
    seenSpamBurstIdsRef.current.clear();
    for (const t of spamWaveTimersRef.current) clearTimeout(t);
    spamWaveTimersRef.current = [];
    lastTickSecRef.current = -1;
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
      const wave2Count = Math.max(0, burst.count - wave1Count);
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
      inputRef.current?.focus();
    } else {
      sfx.playWrong();
      setGuessText('');
      setShakeKey((k) => k + 1);
      inputRef.current?.focus();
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
      remainingPlayingSec <= 5 &&
      remainingPlayingSec >= 1
    ) {
      if (remainingPlayingSec !== lastTickSecRef.current) {
        lastTickSecRef.current = remainingPlayingSec;
        sfx.playTick(true);
      }
    }
  }, [room.phase, countdownSec, remainingPlayingSec, isHungover]);

  const progressRatio = useMemo(() => {
    if (!round?.durationMs) return 1;
    return Math.max(0, Math.min(1, remainingPlayingMs / round.durationMs));
  }, [remainingPlayingMs, round?.durationMs]);

  // All active rivals can be targeted (including already-frozen/hungover rivals so durations stack cleanly!)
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

  const modeHasPowerUps =
    room.settings.gameMode !== 'simple' &&
    room.settings.powerUpsEnabled &&
    round?.roundType !== 'flash_options';

  const canUsePowerUp =
    room.phase === 'playing' &&
    modeHasPowerUps &&
    Boolean(self && self.tokensLeft > 0) &&
    !self?.hasGuessedCurrent &&
    !self?.lockedOutCurrent &&
    !room.privateState.usedPowerUpThisRound &&
    !isFrozen;

  const handleGuessSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = guessText.trim();
    if (!cleaned || isFrozen || self?.hasGuessedCurrent || self?.lockedOutCurrent) return;
    onSubmitGuess(cleaned);
  };

  if (!round || !self) return null;

  const roundType: RoundType = round.roundType ?? 'song_classic';
  const challengeMeta = getRoundChallengeMeta(roundType);
  const ChallengeIcon = challengeMeta.Icon;
  const isChaoticMode = room.settings.gameMode === 'chaotic';

  const urgent = room.phase === 'playing' && !isHungover && remainingPlayingSec <= 5;
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const dashOffset = isHungover ? 0 : ringCircumference * (1 - progressRatio);
  const options = room.privateState.options ?? round.options;
  const isTrueFalse = roundType === 'true_false';
  const isYearSlider = roundType === 'year_slider';
  const isFlashRound = roundType === 'flash_options';
  const isFlashListening = Boolean(isFlashRound && round.flashListening);
  const isFlashSilentAnswer = Boolean(isFlashRound && !round.flashListening);
  const showChallengePill = isChaoticMode;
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
            : round.isGoldenRound
              ? 'border-[#FFF4C2]/90 shadow-[0_0_54px_rgba(245,197,66,0.52)]'
              : 'border-[#F5C542]/75 shadow-[0_0_46px_rgba(245,197,66,0.34)]'
        } ${isFlashSilentAnswer ? 'opacity-65' : 'animate-vinyl'}`}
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
      <div className="pointer-events-none absolute flex h-[36%] w-[36%] flex-col items-center justify-center rounded-full border border-[#FFF4C2]/65 bg-gradient-to-br from-[#FCE38A] via-[#F5C542] to-[#B47812] text-[#140B02] shadow-[0_0_24px_rgba(245,197,66,0.45),inset_0_1px_2px_rgba(255,255,255,0.65)]">
        <span
          className={`text-3xl sm:text-4xl font-black leading-none tabular-nums transition-all ${
            isHungover || isGhost ? 'blur-md opacity-35 select-none' : ''
          }`}
        >
          {remainingPlayingSec}
        </span>
        <span
          className={`mt-0.5 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-widest opacity-80 ${
            isHungover || isGhost ? 'blur-sm opacity-30 select-none' : ''
          }`}
        >
          sec
        </span>
      </div>
    </>
  );

  const renderActiveControls = (isGhost: boolean) => {
    const cardSurface = isGhost ? 'drunk-ghost-card' : 'card-royal-glow';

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

            <input
              type="range"
              tabIndex={isGhost ? -1 : undefined}
              min={yearMin}
              max={yearMax}
              step={1}
              value={selectedYear}
              readOnly={isGhost}
              disabled={!isGhost && isFrozen}
              onChange={isGhost ? undefined : (e) => setSelectedYear(Number(e.target.value))}
              className="slider-royal min-w-0 flex-1"
            />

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
          {(!isChaoticMode || modeHasPowerUps) && (
            <div
              className={`mb-1.5 flex items-center gap-2 px-1 ${
                !isChaoticMode ? 'justify-between' : 'justify-end'
              }`}
            >
              {!isChaoticMode && (
                <span
                  className={`text-[11px] font-extrabold uppercase tracking-wider text-[#FCE38A] transition-all ${
                    isHungover ? 'blur-[6px] select-none' : ''
                  }`}
                >
                  Alege piesa
                </span>
              )}
              {modeHasPowerUps && (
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
              )}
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
                  className={`line-clamp-1 leading-tight transition-all ${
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

    return (
      /* Standard Fast-Typing Input + Power-Up Button (Clasic & Haotic) */
      <div className="space-y-2">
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

        <form onSubmit={isGhost ? undefined : handleGuessSubmit} className="flex items-center gap-2">
          {modeHasPowerUps && (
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
              className={`flex h-14 shrink-0 items-center gap-1 rounded-2xl border px-3.5 text-sm font-extrabold transition-all active:scale-95 ${
                canUsePowerUp
                  ? 'border-[#F5C542]/60 bg-gradient-to-b from-[#F5C542]/25 to-[#B87D14]/20 text-[#FCE38A] shadow-lg shadow-[#F5C542]/15'
                  : 'border-white/10 bg-black/35 text-[#C8B998]/40'
              }`}
              title={isGhost ? undefined : 'Power-up-uri'}
            >
              <Zap className="h-4.5 w-4.5 text-[#F5C542]" />
              <span>{self.tokensLeft}</span>
            </button>
          )}

          <input
            ref={isGhost ? undefined : inputRef}
            type={isHungover ? 'password' : 'text'}
            tabIndex={isGhost ? -1 : undefined}
            value={guessText}
            readOnly={isGhost}
            onChange={isGhost ? undefined : (e) => setGuessText(e.target.value)}
            disabled={!isGhost && isFrozen}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="send"
            placeholder={
              isHungover ? '••••••••••••' : challengeMeta.placeholder || 'Numele manelei...'
            }
            className="h-14 min-w-0 flex-1 rounded-2xl border border-[#F5C542]/40 bg-[#120920]/95 px-4 text-base font-semibold text-[#FBF7EE] placeholder:text-[#A99B7D]/55 focus:border-[#F5C542] focus:outline-none focus:ring-2 focus:ring-[#F5C542]/25"
          />

          <button
            type={isGhost ? 'button' : 'submit'}
            tabIndex={isGhost ? -1 : undefined}
            disabled={!isGhost && (isFrozen || !guessText.trim())}
            aria-label={isGhost ? undefined : 'Trimite răspuns'}
            className="btn-gold-24k flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl"
          >
            <Send className="h-5 w-5" />
          </button>
        </form>

        {/* Discreet Give-Up Trigger */}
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
      </div>
    );
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {room.phase === 'countdown' ? (
        <motion.div
          key={`phase-countdown-${round.roundNumber}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="relative flex h-[100dvh] flex-col items-center justify-center px-6 text-center"
        >
          {isHost && (
            <div className="fixed top-3 left-3.5 z-40">
              <button
                type="button"
                onClick={handleEndClick}
                className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold backdrop-blur-md transition-all active:scale-95 ${
                  confirmEnd
                    ? 'border-rose-400 bg-rose-600/90 text-white'
                    : 'border-white/15 bg-black/45 text-[#C8B998] hover:border-rose-400/50 hover:text-rose-200'
                }`}
              >
                <Square className="h-3 w-3 fill-current" />
                {confirmEnd ? 'Sigur?' : 'Încheie'}
              </button>
            </div>
          )}

          {round.isGoldenRound ? (
            <div className="mb-4 flex flex-col items-center gap-1.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#FCE38A]/75 bg-gradient-to-r from-[#F5C542]/28 via-[#FCE38A]/22 to-[#F5C542]/28 px-5 py-1.5 shadow-[0_0_28px_rgba(245,197,66,0.35)]">
                <Crown className="h-4 w-4 text-[#FCE38A]" />
                <span className="font-royal text-sm font-black uppercase tracking-[0.2em] text-[#FFF4C2]">
                  Runda de Aur
                </span>
              </div>
              <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#F5C542]/85">
                Puncte duble
              </span>
            </div>
          ) : (
            <div className="mb-4 rounded-full border border-[#F5C542]/40 bg-[#F5C542]/12 px-5 py-1.5 text-sm font-extrabold uppercase tracking-[0.2em] text-[#FCE38A]">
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

          <p className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#E6D5A9]/80">
            {round.shouldPlayAudio ? (
              <>
                <Volume2 className="h-4 w-4 text-[#F5C542]" />
                Pregătește boxa!
              </>
            ) : (
              <>
                <Smartphone className="h-4 w-4 text-[#F5C542]" />
                Ascultă și fii gata!
              </>
            )}
          </p>
        </motion.div>
      ) : (
        <motion.div
          key={`phase-playing-${round.roundNumber}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className={`relative h-[100dvh] w-full overflow-hidden ${
            isHungover
              ? 'shadow-[inset_0_0_80px_rgba(168,85,247,0.36),inset_0_0_36px_rgba(245,197,66,0.22)]'
              : ''
          }`}
        >
        <div className="mx-auto flex h-full max-w-xl flex-col justify-between px-3.5 pb-3 pt-3">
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
              #{selfRank} · {self.score.toLocaleString('ro-RO')}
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
                <Crown className="h-3.5 w-3.5 text-[#FCE38A]" />
                <span className="font-royal text-[11px] font-black uppercase tracking-[0.16em] text-[#FFF4C2]">
                  Runda de Aur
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
          </motion.div>
        )}

        <div
          className={`${options || isYearSlider ? 'vinyl-stage-options' : 'vinyl-stage'} relative flex items-center justify-center`}
        >
          {/* SVG Circular Countdown Ring — completely masked during Mahmureală so remaining time stays hidden! */}
          <svg
            className={`h-full w-full -rotate-90 transition-all ${
              isHungover ? 'opacity-20 blur-md' : ''
            }`}
            viewBox="0 0 128 128"
          >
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
          className="mt-3 flex h-5 items-end gap-1.5"
        >
          {[0, 0.14, 0.28, 0.08, 0.36, 0.18, 0.32, 0.12, 0.24].map((delay, i) => (
            <span
              key={i}
              style={{ animationDelay: `${delay}s` }}
              className={`w-1.5 rounded-full transition-all ${
                isFlashSilentAnswer
                  ? 'h-1.5 bg-[#C8B998]/30'
                  : `eq-bar h-full ${urgent ? 'bg-rose-400' : 'bg-gradient-to-t from-[#C98A12] to-[#FCE38A]'}`
              }`}
            />
          ))}
        </div>

        {/* Live Round Progress Counter */}
        {connectedPlayersCount > 1 && (
          <div
            className={`mt-2 text-[11px] font-bold tracking-wide text-[#E6D5A9]/70 transition-all ${
              isHungover ? 'blur-[5px] select-none' : ''
            }`}
          >
            {guessedCount}/{connectedPlayersCount} au ghicit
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

      {/* Bottom Interactive Area (Keyboard-Safe) */}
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
                AI GHICIT! +{self.lastRoundPoints} PCT
              </span>
            </div>
            <p className="mt-1 text-xs text-[#E6D5A9]/80">
              {round.shouldPlayAudio
                ? 'Muzica continuă pentru ceilalți jucători...'
                : 'Așteptăm să ghicească și ceilalți...'}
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
                  : self.lastRoundPoints < 0
                    ? `Răspuns greșit · ${self.lastRoundPoints} pct`
                    : 'Răspuns greșit'}
              </span>
            </div>
          </div>
        ) : isFlashListening ? (
          /* Rundă Fulger Sub-Phase 1 (5s listen only before options unlock) */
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
              Variantele apar imediat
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
      </div>

      {/* Full-Screen Royal Wrought-Iron Prison Bars Slamming Down during Sechestru (brushed gunmetal grey + subtle 24K gold forged collars) */}
      <AnimatePresence>
        {isFrozen && !self.hasGuessedCurrent && !self.lockedOutCurrent && (
          <motion.div
            initial={{ y: '-100%', opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '-100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 250, damping: 24 }}
            className="fixed inset-0 z-45 flex items-center justify-center overflow-hidden bg-[#090512]/62 backdrop-blur-[1.5px] select-none"
          >
            {/* Vertical Forged Gunmetal-Grey Iron Bars with Subtle Collar Rings */}
            <div className="pointer-events-none absolute inset-0 flex justify-evenly px-2">
              {[0, 1, 2, 3, 4, 5, 6].map((barIdx) => (
                <div
                  key={barIdx}
                  className="relative h-full w-3.5 sm:w-4.5 shadow-[5px_0_18px_rgba(0,0,0,0.9),-2px_0_10px_rgba(0,0,0,0.7)]"
                  style={{
                    background:
                      'linear-gradient(90deg, #0b0d12 0%, #2d3340 24%, #8d97a8 46%, #454d5e 68%, #090b10 100%)',
                  }}
                >
                  {/* Brushed steel specular line */}
                  <div className="absolute inset-y-0 left-[42%] w-[1.5px] bg-white/32" />
                  {/* Subtle forged gunmetal + hairline gold collar rings */}
                  <div className="absolute top-[15.2%] -inset-x-[2px] h-1.5 rounded-sm border-y border-[#F5C542]/45 bg-gradient-to-r from-[#1f242e] via-[#6b7280] to-[#11141a]" />
                  <div className="absolute top-[19.4%] -inset-x-[2px] h-1.5 rounded-sm border-y border-[#F5C542]/45 bg-gradient-to-r from-[#1f242e] via-[#6b7280] to-[#11141a]" />
                  <div className="absolute top-[81.2%] -inset-x-[2px] h-1.5 rounded-sm border-y border-[#F5C542]/45 bg-gradient-to-r from-[#1f242e] via-[#6b7280] to-[#11141a]" />
                  <div className="absolute top-[85.4%] -inset-x-[2px] h-1.5 rounded-sm border-y border-[#F5C542]/45 bg-gradient-to-r from-[#1f242e] via-[#6b7280] to-[#11141a]" />
                </div>
              ))}
            </div>

            {/* Top & Bottom Heavy Forged Grey Steel Cross-Beams with Fine Gold Etched Seam + Rivets */}
            {[16, 82].map((topPct) => (
              <div
                key={topPct}
                style={{
                  top: `${topPct}%`,
                  background:
                    'linear-gradient(180deg, #0e1118 0%, #3d4554 32%, #8690a0 50%, #323946 74%, #0b0d13 100%)',
                }}
                className="pointer-events-none absolute inset-x-0 flex h-6 sm:h-7 items-center justify-evenly border-y border-[#F5C542]/30 px-2 shadow-[0_10px_24px_rgba(0,0,0,0.85)]"
              >
                {[0, 1, 2, 3, 4, 5, 6].map((rIdx) => (
                  <span
                    key={rIdx}
                    className="h-3 w-3 rounded-full border border-black/80 bg-gradient-to-br from-slate-200 via-slate-400 to-slate-800 shadow-[0_0_0_1px_rgba(245,197,66,0.28)]"
                  />
                ))}
              </div>
            ))}

            {/* Central Royal Vault / Jail Placard matching dark-velvet & 24K gold aesthetic */}
            <div className="card-royal-glow relative z-10 mx-4 w-full max-w-xs rounded-3xl border border-[#F5C542]/45 px-5 py-4 text-center shadow-[0_22px_55px_rgba(0,0,0,0.92)]">
              <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#F5C542]/45 bg-gradient-to-b from-slate-700/80 to-slate-900/95 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_0_18px_rgba(245,197,66,0.22)]">
                <Lock className="h-5.5 w-5.5 text-[#FCE38A]" />
              </div>
              <div className="font-royal text-base sm:text-lg font-black tracking-wider text-gold-24k">
                SECHESTRU DE LA {self.frozenByName?.toUpperCase()}!
              </div>
              <p className="mt-1 text-xs font-extrabold text-[#E6D5A9]/90 tabular-nums">
                După gratii încă {freezeRemainingSec.toFixed(1)}s
              </p>
              <div className="mx-auto mt-3 h-2 w-44 overflow-hidden rounded-full border border-white/10 bg-black/60">
                <div
                  className="h-full bg-gradient-to-r from-slate-400 via-[#F5C542] to-[#FCE38A] transition-all duration-75"
                  style={{
                    width: `${Math.min(
                      100,
                      (freezeRemainingSec / Math.max(10, Math.ceil(freezeRemainingSec / 10) * 10)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Nightclub Color Strobe + Liquid SVG Wobble Filter + Unblurred Live Timer Pill */}
      {isHungover && (
        <>
          <svg
            aria-hidden="true"
            width="0"
            height="0"
            className="pointer-events-none fixed h-0 w-0 overflow-hidden"
          >
            <defs>
              <filter id="drunk-wobble" x="-22%" y="-22%" width="144%" height="144%">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.014 0.036"
                  numOctaves="1"
                  seed="3"
                  result="noise"
                >
                  <animate
                    attributeName="baseFrequency"
                    values="0.012 0.032; 0.022 0.052; 0.015 0.04; 0.024 0.03; 0.012 0.032"
                    dur="2.4s"
                    repeatCount="indefinite"
                  />
                </feTurbulence>
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="noise"
                  scale="16"
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </filter>
            </defs>
          </svg>
          <div className="animate-hangover-strobe pointer-events-none fixed inset-0 z-30" />
          <div className="pointer-events-none fixed inset-x-0 top-14 z-40 flex justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C542]/55 bg-[#160B29]/92 px-3.5 py-1 text-xs font-extrabold tracking-wide text-[#FCE38A] shadow-[0_6px_24px_rgba(0,0,0,0.75)] backdrop-blur-md tabular-nums">
              <Wine className="h-3.5 w-3.5 text-[#F5C542]" />
              Mahmureală · {hangoverRemainingSec.toFixed(1)}s
            </span>
          </div>
        </>
      )}

      {/* Brief intense money-rain burst right when hit by "Fără Număr!" */}
      {spamMoneyBurstKey > 0 && !isRoundFinishedForSelf && (
        <MoneyRain key={`spam-rain-${spamMoneyBurstKey}`} active burst zIndexClass="z-[49]" />
      )}

      {/* "Fără Număr!" Pop-up Storm Overlay — victim must dismiss every dedication to continue! */}
      <AnimatePresence>
        {activeSpamPopups.length > 0 && !self.hasGuessedCurrent && !self.lockedOutCurrent && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]"
          >
            <div className="pointer-events-none flex justify-center pt-14">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C542]/65 bg-[#190D2E]/95 px-3.5 py-1 text-xs font-extrabold text-[#FCE38A] shadow-xl">
                <Megaphone className="h-3.5 w-3.5 text-[#F5C542]" />
                Închide dedicațiile ({activeSpamPopups.length})
              </span>
            </div>

            {activeSpamPopups.map((popup, idx) => (
              <motion.div
                key={popup.id}
                initial={{ scale: 0.65, opacity: 0 }}
                animate={{ scale: 1, opacity: 1, rotate: popup.rotateDeg }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={{ duration: 0.16 }}
                style={{
                  top: `${popup.topPct}%`,
                  left: `${popup.leftPct}%`,
                  zIndex: 41 + idx,
                }}
                className="fixed w-[min(80vw,285px)] rounded-2xl border-2 border-[#F5C542] bg-gradient-to-br from-[#2B144A]/98 via-[#1A0B30]/98 to-[#2F1A06]/98 p-3.5 shadow-[0_12px_36px_rgba(0,0,0,0.8),0_0_25px_rgba(245,197,66,0.35)]"
              >
                <div
                  className={`flex items-start justify-between gap-2 ${
                    popup.closeSide === 'left' ? 'flex-row-reverse' : ''
                  }`}
                >
                  <div className={popup.closeSide === 'left' ? 'text-right' : 'text-left'}>
                    <div className="font-royal text-sm sm:text-base font-black tracking-wide text-gold-24k">
                      {popup.headline}
                    </div>
                    <div className="mt-0.5 text-[11px] font-bold text-[#E6D5A9]/90">
                      {popup.subtitle}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSpamPopups((prev) => prev.filter((item) => item.id !== popup.id))
                    }
                    aria-label="Închide dedicația"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/60 bg-[#F5C542]/20 text-[#FFF4C2] transition-all hover:bg-[#F5C542]/35 active:scale-90"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Power-Up Selection Bottom Sheet (Clasic: 2 helper + 2 sabotage · Haotic: 4 sabotage) */}
      <AnimatePresence>
        {powerUpOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPowerUpOpen(false)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm"
          >
            <motion.div
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="card-royal-glow w-full max-w-md rounded-3xl p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#F5C542]" />
                  <h3 className="font-royal text-sm font-extrabold tracking-wider text-gold-24k">
                    {targetPickerType
                      ? SABOTAGE_META[targetPickerType].pickerTitle
                      : `POWER-UP-URI (${self.tokensLeft} ${self.tokensLeft === 1 ? 'JETON' : 'JETOANE'})`}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPowerUpOpen(false)}
                  className="rounded-lg p-1 text-[#C8B998] hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {targetPickerType ? (
                <div className="space-y-2">
                  {targetableRivals.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#C8B998]">
                      Nu există adversari eligibili în acest moment.
                    </p>
                  ) : (
                    targetableRivals.map((rival) => {
                      const meta = SABOTAGE_META[targetPickerType];
                      const rivalFrozenSec =
                        rival.frozenUntil && rival.frozenUntil > nowMs
                          ? Math.ceil((rival.frozenUntil - nowMs) / 1000)
                          : 0;
                      const rivalHungoverSec =
                        rival.hangoverUntil && rival.hangoverUntil > nowMs
                          ? Math.ceil((rival.hangoverUntil - nowMs) / 1000)
                          : 0;
                      return (
                        <button
                          key={rival.id}
                          type="button"
                          onClick={() => {
                            onUsePowerUp(targetPickerType, rival.id);
                            setPowerUpOpen(false);
                            setTargetPickerType(null);
                          }}
                          className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition-all active:scale-98 ${meta.accentBorder} ${meta.accentBg}`}
                        >
                          <div className="flex items-center gap-2.5">
                            <PlayerAvatar
                              avatar={rival.avatar}
                              size={36}
                              crown={leaderScore > 0 && rival.score === leaderScore}
                            />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-bold text-[#FBF7EE]">{rival.name}</span>
                                {leaderScore > 0 && rival.score === leaderScore && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full bg-[#F5C542]/25 px-1.5 py-0.5 text-[10px] font-extrabold text-[#FCE38A]">
                                    <Crown className="h-2.5 w-2.5 text-[#F5C542]" /> #1
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-[#D8C9A4]/80">
                                <span>{rival.score.toLocaleString('ro-RO')} pct</span>
                                {rivalFrozenSec > 0 && (
                                  <span className="text-cyan-300 font-bold">
                                    · Sechestru {rivalFrozenSec}s
                                  </span>
                                )}
                                {rivalHungoverSec > 0 && (
                                  <span className="text-purple-300 font-bold">
                                    · Mahmur {rivalHungoverSec}s
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-extrabold ${meta.accentPill}`}
                          >
                            {meta.ctaLabel}
                          </span>
                        </button>
                      );
                    })
                  )}
                  <button
                    type="button"
                    onClick={() => setTargetPickerType(null)}
                    className="mt-1 w-full rounded-xl border border-white/10 py-2 text-xs font-bold text-[#C8B998]"
                  >
                    ← Înapoi
                  </button>
                </div>
              ) : isChaoticMode ? (
                /* HAOTIC: 4 Sabotage Power-Ups */
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={targetableRivals.length === 0}
                    onClick={() => setTargetPickerType('freeze')}
                    className="flex flex-col items-start rounded-2xl border border-slate-400/40 bg-slate-900/55 p-3.5 text-left transition-all hover:border-slate-300 disabled:opacity-40 active:scale-95"
                  >
                    <Lock className="mb-1.5 h-5 w-5 text-slate-200" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Sechestru</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Blochează un rival 10s
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={targetableRivals.length === 0}
                    onClick={() => setTargetPickerType('hangover')}
                    className="flex flex-col items-start rounded-2xl border border-purple-400/35 bg-purple-950/35 p-3.5 text-left transition-all hover:border-purple-300 disabled:opacity-40 active:scale-95"
                  >
                    <Wine className="mb-1.5 h-5 w-5 text-purple-300" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Mahmureală</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Încețoșează ecranul 15s
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={targetableRivals.length === 0}
                    onClick={() => setTargetPickerType('tax')}
                    className="flex flex-col items-start rounded-2xl border border-[#F5C542]/40 bg-[#F5C542]/12 p-3.5 text-left transition-all hover:border-[#F5C542] disabled:opacity-40 active:scale-95"
                  >
                    <Coins className="mb-1.5 h-5 w-5 text-[#F5C542]" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Taxă de Rege</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Iei punctele rivalului
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={targetableRivals.length === 0}
                    onClick={() => setTargetPickerType('spam')}
                    className="flex flex-col items-start rounded-2xl border border-rose-400/40 bg-rose-950/35 p-3.5 text-left transition-all hover:border-rose-300 disabled:opacity-40 active:scale-95"
                  >
                    <Megaphone className="mb-1.5 h-5 w-5 text-rose-300" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Fără Număr!</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Dedicații spam pe ecran
                    </span>
                  </button>
                </div>
              ) : (
                /* CLASIC: 2 Helper + 2 Sabotage Power-Ups */
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onUsePowerUp('options');
                      setPowerUpOpen(false);
                    }}
                    className="flex flex-col items-start rounded-2xl border border-fuchsia-400/35 bg-fuchsia-950/35 p-3.5 text-left transition-all hover:border-fuchsia-300 active:scale-95"
                  >
                    <ListChecks className="mb-1.5 h-5 w-5 text-fuchsia-300" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Patru Ași</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Alegi din 4 titluri
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onUsePowerUp('hint');
                      setPowerUpOpen(false);
                    }}
                    className="flex flex-col items-start rounded-2xl border border-amber-400/35 bg-amber-950/35 p-3.5 text-left transition-all hover:border-amber-300 active:scale-95"
                  >
                    <Lightbulb className="mb-1.5 h-5 w-5 text-amber-300" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">La Ureche</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Șoptește litere din titlu
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={targetableRivals.length === 0}
                    onClick={() => setTargetPickerType('freeze')}
                    className="flex flex-col items-start rounded-2xl border border-slate-400/40 bg-slate-900/55 p-3.5 text-left transition-all hover:border-slate-300 disabled:opacity-40 active:scale-95"
                  >
                    <Lock className="mb-1.5 h-5 w-5 text-slate-200" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Sechestru</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Blochează un rival 10s
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={targetableRivals.length === 0}
                    onClick={() => setTargetPickerType('tax')}
                    className="flex flex-col items-start rounded-2xl border border-[#F5C542]/40 bg-[#F5C542]/12 p-3.5 text-left transition-all hover:border-[#F5C542] disabled:opacity-40 active:scale-95"
                  >
                    <Coins className="mb-1.5 h-5 w-5 text-[#F5C542]" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Taxă de Rege</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Iei punctele rivalului
                    </span>
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
