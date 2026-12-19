import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Crown,
  Flag,
  Lightbulb,
  ListChecks,
  Lock,
  Mic,
  Send,
  Smartphone,
  Snowflake,
  Sparkles,
  Square,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type {
  GuessEvaluation,
  PowerUpType,
  PublicRoomSnapshot,
} from '@regele/shared';
import { sfx } from '../lib/sfx.js';
import { PlayerAvatar } from './PlayerAvatar.js';

interface GameScreenProps {
  room: PublicRoomSnapshot;
  clockOffsetMs: number;
  feedback: GuessEvaluation | null;
  onSubmitGuess: (guess: string) => void;
  onUsePowerUp: (type: PowerUpType, targetPlayerId?: string) => void;
  onSubmitOption: (option: string) => void;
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
  onGiveUp,
  onEndGame,
}: GameScreenProps) {
  const [guessText, setGuessText] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [powerUpOpen, setPowerUpOpen] = useState(false);
  const [freezePickerOpen, setFreezePickerOpen] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const lastTickSecRef = useRef<number>(-1);
  const prevFrozenRef = useRef<boolean>(false);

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

  // Reset local input state on new round
  useEffect(() => {
    setGuessText('');
    setPowerUpOpen(false);
    setFreezePickerOpen(false);
    lastTickSecRef.current = -1;
  }, [round?.roundNumber]);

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

  const isFrozen = Boolean(self?.frozenUntil && self.frozenUntil > nowMs);
  const freezeRemainingSec = isFrozen && self?.frozenUntil
    ? Math.max(0, (self.frozenUntil - nowMs) / 1000)
    : 0;

  // Play ice sound when freshly frozen
  useEffect(() => {
    if (isFrozen && !prevFrozenRef.current) {
      sfx.playFreeze();
      setPowerUpOpen(false);
      setFreezePickerOpen(false);
    }
    prevFrozenRef.current = isFrozen;
  }, [isFrozen]);

  // Countdown tick SFX
  const remainingPlayingMs = round?.endsAt ? Math.max(0, round.endsAt - nowMs) : 0;
  const remainingPlayingSec = Math.ceil(remainingPlayingMs / 1000);
  const countdownSec = round?.countdownEndsAt
    ? Math.min(3, Math.max(1, Math.ceil((round.countdownEndsAt - nowMs) / 1000)))
    : 3;

  useEffect(() => {
    if (room.phase === 'countdown') {
      if (countdownSec !== lastTickSecRef.current) {
        lastTickSecRef.current = countdownSec;
        sfx.playTick(false);
      }
    } else if (room.phase === 'playing' && remainingPlayingSec <= 5 && remainingPlayingSec >= 1) {
      if (remainingPlayingSec !== lastTickSecRef.current) {
        lastTickSecRef.current = remainingPlayingSec;
        sfx.playTick(true);
      }
    }
  }, [room.phase, countdownSec, remainingPlayingSec]);

  const progressRatio = useMemo(() => {
    if (!round?.durationMs) return 1;
    return Math.max(0, Math.min(1, remainingPlayingMs / round.durationMs));
  }, [remainingPlayingMs, round?.durationMs]);

  const freezableRivals = useMemo(
    () =>
      room.players.filter(
        (p) =>
          p.id !== room.selfPlayerId &&
          p.isConnected &&
          !p.hasGuessedCurrent &&
          !p.lockedOutCurrent &&
          !(p.frozenUntil && p.frozenUntil > nowMs)
      ),
    [room.players, room.selfPlayerId, nowMs]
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

  const canUsePowerUp =
    room.phase === 'playing' &&
    room.settings.powerUpsEnabled &&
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

  // Dramatic 3-2-1 Countdown Screen
  if (room.phase === 'countdown') {
    return (
      <div className="relative flex h-[100dvh] flex-col items-center justify-center px-6 text-center">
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
          <motion.div
            key={`round-badge-${round.roundNumber}`}
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="mb-6 flex flex-col items-center gap-1.5"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#FCE38A]/75 bg-gradient-to-r from-[#F5C542]/28 via-[#FCE38A]/22 to-[#F5C542]/28 px-5 py-1.5 shadow-[0_0_28px_rgba(245,197,66,0.35)]">
              <Crown className="h-4 w-4 text-[#FCE38A]" />
              <span className="font-royal text-sm font-black uppercase tracking-[0.2em] text-[#FFF4C2]">
                Runda de Aur
              </span>
            </div>
            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#F5C542]/85">
              Puncte duble
            </span>
          </motion.div>
        ) : (
          <motion.div
            key={`round-badge-${round.roundNumber}`}
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 rounded-full border border-[#F5C542]/40 bg-[#F5C542]/12 px-5 py-1.5 text-sm font-extrabold uppercase tracking-[0.2em] text-[#FCE38A]"
          >
            Runda {round.roundNumber} / {round.totalRounds}
          </motion.div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={countdownSec}
            initial={{ scale: 0.45, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 1.4, opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="font-royal text-8xl sm:text-9xl font-black text-gold-24k drop-shadow-[0_0_45px_rgba(245,197,66,0.45)]"
          >
            {countdownSec}
          </motion.div>
        </AnimatePresence>

        <p className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#E6D5A9]/80">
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
      </div>
    );
  }

  const urgent = remainingPlayingSec <= 5;
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const dashOffset = ringCircumference * (1 - progressRatio);
  const options = room.privateState.options;

  return (
    <div className="mx-auto flex h-[100dvh] max-w-xl flex-col justify-between overflow-hidden px-3.5 pb-3 pt-3">
      {/* Top Status Strip (single volume button lives in PersistentAudio when shouldPlayAudio) */}
      <div
        className={`flex shrink-0 items-center justify-between gap-2 ${
          round.shouldPlayAudio ? 'pr-12' : ''
        }`}
      >
        <div className="flex items-center gap-1.5">
          <span className="flex h-9 items-center rounded-xl border border-[#F5C542]/35 bg-[#1B1030]/90 px-3 text-xs sm:text-sm font-extrabold text-[#FCE38A]">
            {round.roundNumber}/{round.totalRounds}
          </span>
          <span className="flex h-9 items-center rounded-xl border border-white/10 bg-black/40 px-3 text-xs sm:text-sm font-bold text-[#E6D5A9]">
            #{selfRank} · {self.score.toLocaleString('ro-RO')}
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
        {round.isGoldenRound && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#FCE38A]/65 bg-[#F5C542]/16 px-3.5 py-1 shadow-[0_0_22px_rgba(245,197,66,0.28)]"
          >
            <Crown className="h-3.5 w-3.5 text-[#FCE38A]" />
            <span className="font-royal text-[11px] font-black uppercase tracking-[0.18em] text-[#FFF4C2]">
              Runda de Aur
            </span>
          </motion.div>
        )}

        <div className="vinyl-stage relative flex items-center justify-center">
          {/* SVG Circular Countdown Ring */}
          <svg className="h-full w-full -rotate-90" viewBox="0 0 128 128">
            <circle
              cx="64"
              cy="64"
              r={ringRadius}
              fill="none"
              stroke={round.isGoldenRound ? 'rgba(252,227,138,0.24)' : 'rgba(245,197,66,0.14)'}
              strokeWidth="5"
            />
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
          </svg>

          {/* Spinning 24K Gold Vinyl Disc inside ring (conic sheen makes rotation unmistakably visible!) */}
          <div
            style={{
              backgroundImage: urgent
                ? 'conic-gradient(from 0deg, #1b0b18 0deg, #4b152a 48deg, #160916 95deg, #2e111f 180deg, #5c1934 228deg, #120714 275deg, #1b0b18 360deg)'
                : round.isGoldenRound
                  ? 'conic-gradient(from 0deg, #241605 0deg, #6e4e10 46deg, #2e1d08 92deg, #1b1004 175deg, #7d5b14 225deg, #291a06 272deg, #241605 360deg)'
                  : 'conic-gradient(from 0deg, #120a1f 0deg, #45310f 45deg, #1a1026 92deg, #0d0718 175deg, #523b12 225deg, #150c22 272deg, #120a1f 360deg)',
            }}
            className={`absolute inset-[10.5%] flex items-center justify-center rounded-full border-2 ${
              urgent
                ? 'border-rose-400/80 shadow-[0_0_44px_rgba(244,63,94,0.48)]'
                : round.isGoldenRound
                  ? 'border-[#FFF4C2]/90 shadow-[0_0_54px_rgba(245,197,66,0.52)]'
                  : 'border-[#F5C542]/75 shadow-[0_0_46px_rgba(245,197,66,0.34)]'
            } animate-vinyl`}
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

          {/* Stationary Center 24K Gold Timer Label (crisp & readable while vinyl spins) */}
          <div className="pointer-events-none absolute flex h-[36%] w-[36%] flex-col items-center justify-center rounded-full border border-[#FFF4C2]/65 bg-gradient-to-br from-[#FCE38A] via-[#F5C542] to-[#B47812] text-[#140B02] shadow-[0_0_24px_rgba(245,197,66,0.45),inset_0_1px_2px_rgba(255,255,255,0.65)]">
            <span className="text-3xl sm:text-4xl font-black leading-none tabular-nums">
              {remainingPlayingSec}
            </span>
            <span className="mt-0.5 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-widest opacity-80">
              sec
            </span>
          </div>
        </div>

        {/* Equalizer Pulse Bars */}
        <div className="mt-3 flex h-5 items-end gap-1.5">
          {[0, 0.14, 0.28, 0.08, 0.36, 0.18, 0.32, 0.12, 0.24].map((delay, i) => (
            <span
              key={i}
              style={{ animationDelay: `${delay}s` }}
              className={`eq-bar h-full w-1.5 rounded-full ${
                urgent ? 'bg-rose-400' : 'bg-gradient-to-t from-[#C98A12] to-[#FCE38A]'
              }`}
            />
          ))}
        </div>

        {/* Live Round Progress Counter */}
        {connectedPlayersCount > 1 && (
          <div className="mt-2 text-[11px] font-bold tracking-wide text-[#E6D5A9]/70">
            {guessedCount}/{connectedPlayersCount} au ghicit
          </div>
        )}

        {/* Private Clues Revealed via Power-Ups */}
        {(room.privateState.revealedArtist || room.privateState.revealedHint) && (
          <div className="mt-2.5 flex w-full flex-col items-center gap-1.5">
            {room.privateState.revealedArtist && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C542]/55 bg-[#F5C542]/18 px-3.5 py-1 text-xs font-extrabold text-[#FCE38A] shadow-md">
                <Mic className="h-3.5 w-3.5 text-[#F5C542]" />
                Artist: {room.privateState.revealedArtist}
              </div>
            )}
            {room.privateState.revealedHint && (
              <div className="flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl border border-[#F5C542]/45 bg-black/55 px-4 py-2">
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
            )}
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
                <span>{g.playerName} · {(g.timeMs / 1000).toFixed(1)}s</span>
              </motion.span>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Interactive Area (Keyboard-Safe) */}
      <div className="relative shrink-0">
        {/* Dramatic 10s Frozen Overlay */}
        <AnimatePresence>
          {isFrozen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-3xl border-2 border-cyan-300/75 bg-[#091b2e]/92 p-4 text-center backdrop-blur-md shadow-[0_0_40px_rgba(34,211,238,0.35)]"
            >
              <Snowflake className="mb-1.5 h-8 w-8 animate-spin text-cyan-300" style={{ animationDuration: '5s' }} />
              <div className="font-royal text-base font-extrabold tracking-wider text-cyan-100">
                ÎNGHEȚAT DE {self.frozenByName?.toUpperCase()}!
              </div>
              <p className="mt-0.5 text-xs font-bold text-cyan-200/85 tabular-nums">
                Tastatura blocată încă {freezeRemainingSec.toFixed(1)}s
              </p>
              <div className="mt-2.5 h-1.5 w-40 overflow-hidden rounded-full bg-cyan-950">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-sky-200 transition-all duration-75"
                  style={{ width: `${Math.min(100, (freezeRemainingSec / 10) * 100)}%` }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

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
                  ? 'Ai pasat runda asta'
                  : 'Variantă greșită — blocat runda asta'}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#C8B998]/75">
              Așteptăm să termine și ceilalți...
            </p>
          </div>
        ) : options ? (
          /* 4-Options Power-Up Final Choice Grid */
          <div className="card-royal-glow rounded-3xl p-3">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FCE38A]">
                Alege varianta corectă
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {options.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  disabled={isFrozen}
                  onClick={() => onSubmitOption(opt)}
                  className="flex items-center gap-2.5 rounded-2xl border border-[#F5C542]/40 bg-black/50 px-3.5 py-3 text-left text-sm font-bold text-[#FBF7EE] transition-all hover:border-[#F5C542] hover:bg-[#F5C542]/15 active:scale-[0.98]"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F5C542]/20 text-xs font-extrabold text-[#FCE38A]">
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span className="line-clamp-2 leading-tight">{opt}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Standard Fast-Typing Input + Power-Up Button */
          <div className="space-y-2">
            {/* Live Feedback Pill */}
            <AnimatePresence mode="wait">
              {feedback && feedback.status !== 'correct' && (
                <motion.div
                  key={`${feedback.message}-${shakeKey}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  className={`rounded-xl px-3 py-1.5 text-center text-xs font-bold ${
                    feedback.status === 'close'
                      ? 'border border-amber-400/50 bg-amber-950/70 text-amber-200'
                      : feedback.status === 'artist'
                        ? 'border border-purple-400/50 bg-purple-950/70 text-purple-200'
                        : 'border border-rose-500/40 bg-rose-950/60 text-rose-200'
                  }`}
                >
                  {feedback.message}
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleGuessSubmit} className="flex items-center gap-2">
              {room.settings.powerUpsEnabled && (
                <button
                  type="button"
                  disabled={!canUsePowerUp}
                  onClick={() => {
                    setFreezePickerOpen(false);
                    setPowerUpOpen(true);
                  }}
                  className={`flex h-14 shrink-0 items-center gap-1 rounded-2xl border px-3.5 text-sm font-extrabold transition-all active:scale-95 ${
                    canUsePowerUp
                      ? 'border-[#F5C542]/60 bg-gradient-to-b from-[#F5C542]/25 to-[#B87D14]/20 text-[#FCE38A] shadow-lg shadow-[#F5C542]/15'
                      : 'border-white/10 bg-black/35 text-[#C8B998]/40'
                  }`}
                  title="Power-up-uri"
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
                placeholder="Numele manelei..."
                className="h-14 min-w-0 flex-1 rounded-2xl border border-[#F5C542]/40 bg-[#120920]/95 px-4 text-base font-semibold text-[#FBF7EE] placeholder:text-[#A99B7D]/55 focus:border-[#F5C542] focus:outline-none focus:ring-2 focus:ring-[#F5C542]/25"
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

            {/* Discreet Give-Up Trigger */}
            <div className="flex justify-center pt-0.5">
              <button
                type="button"
                disabled={isFrozen}
                onClick={onGiveUp}
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#C8B998]/65 transition-colors hover:bg-white/5 hover:text-[#FCE38A] disabled:opacity-40"
              >
                <Flag className="h-3.5 w-3.5" />
                Nu știu
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Power-Up Selection Bottom Sheet */}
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
                    {freezePickerOpen ? 'ALEGE ȚINTA DE ÎNGHEȚAT (10S)' : `POWER-UP-URI (${self.tokensLeft} JETOANE)`}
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

              {freezePickerOpen ? (
                <div className="space-y-2">
                  {freezableRivals.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#C8B998]">
                      Nu există adversari eligibili în acest moment.
                    </p>
                  ) : (
                    freezableRivals.map((rival) => (
                      <button
                        key={rival.id}
                        type="button"
                        onClick={() => {
                          onUsePowerUp('freeze', rival.id);
                          setPowerUpOpen(false);
                          setFreezePickerOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-2xl border border-cyan-400/35 bg-cyan-950/40 px-4 py-3 text-left transition-all hover:border-cyan-300 active:scale-98"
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
                            <div className="text-[11px] text-cyan-200/75">
                              {rival.score.toLocaleString('ro-RO')} pct
                            </div>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-xl bg-cyan-400/20 px-2.5 py-1 text-xs font-extrabold text-cyan-200">
                          <Snowflake className="h-3.5 w-3.5" />
                          Îngheață 10s
                        </span>
                      </button>
                    ))
                  )}
                  <button
                    type="button"
                    onClick={() => setFreezePickerOpen(false)}
                    className="mt-1 w-full rounded-xl border border-white/10 py-2 text-xs font-bold text-[#C8B998]"
                  >
                    ← Înapoi
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={freezableRivals.length === 0}
                    onClick={() => setFreezePickerOpen(true)}
                    className="flex flex-col items-start rounded-2xl border border-cyan-400/35 bg-cyan-950/35 p-3.5 text-left transition-all hover:border-cyan-300 disabled:opacity-40 active:scale-95"
                  >
                    <Snowflake className="mb-1.5 h-5 w-5 text-cyan-300" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Blochează 10s</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Îngheață tastatura unui rival
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onUsePowerUp('artist');
                      setPowerUpOpen(false);
                    }}
                    className="flex flex-col items-start rounded-2xl border border-[#F5C542]/35 bg-[#F5C542]/12 p-3.5 text-left transition-all hover:border-[#F5C542] active:scale-95"
                  >
                    <Mic className="mb-1.5 h-5 w-5 text-[#F5C542]" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Cine Cântă?</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Îți arată numele artistului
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
                    <span className="text-sm font-extrabold text-[#FBF7EE]">Indiciu Litere</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Dezvăluie o parte din titlu
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onUsePowerUp('options');
                      setPowerUpOpen(false);
                    }}
                    className="flex flex-col items-start rounded-2xl border border-fuchsia-400/35 bg-fuchsia-950/35 p-3.5 text-left transition-all hover:border-fuchsia-300 active:scale-95"
                  >
                    <ListChecks className="mb-1.5 h-5 w-5 text-fuchsia-300" />
                    <span className="text-sm font-extrabold text-[#FBF7EE]">4 Variante</span>
                    <span className="mt-0.5 text-[11px] text-[#C8B998]">
                      Alegi din 4 titluri
                    </span>
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
