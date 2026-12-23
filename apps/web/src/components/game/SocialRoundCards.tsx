import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Coins, Disc3, Gift, Minus, Plus, Quote, Shuffle, Volume2, Wine, Zap } from 'lucide-react';
import {
  SONG_RATING_MAX,
  SONG_RATING_MIN,
  type BluffVoteOption,
  type DuelRoundPayload,
  type RouletteRoundPayload,
} from '@regele/shared';
import { sfx } from '../../lib/sfx.js';
import { PlayerAvatar } from '../PlayerAvatar.js';

interface SongRatingCardProps {
  cardSurface: string;
  rating: number;
  onChangeRating: (rating: number) => void;
  onSubmitRating: (rating: number) => void;
  isGhost: boolean;
  isFrozen: boolean;
  isHungover: boolean;
  modeHasPowerUps: boolean;
  canUsePowerUp: boolean;
  tokensLeft: number;
  onOpenPowerUps: () => void;
}

export function SongRatingCard({
  cardSurface,
  rating,
  onChangeRating,
  onSubmitRating,
  isGhost,
  isFrozen,
  isHungover,
  modeHasPowerUps,
  canUsePowerUp,
  tokensLeft,
  onOpenPowerUps,
}: SongRatingCardProps) {
  return (
    <div className={`${cardSurface} rounded-3xl p-3.5`}>
      {modeHasPowerUps && (
        <div className="mb-1 flex items-center justify-end px-1">
          <button
            type="button"
            tabIndex={isGhost ? -1 : undefined}
            disabled={isGhost || !canUsePowerUp}
            onClick={isGhost ? undefined : onOpenPowerUps}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-extrabold transition-all active:scale-95 ${
              canUsePowerUp
                ? 'border-[#F5C542]/60 bg-[#F5C542]/20 text-[#FCE38A]'
                : 'border-white/10 bg-black/35 text-[#C8B998]/40'
            }`}
          >
            <Zap className="h-3.5 w-3.5 text-[#F5C542]" />
            <span>{tokensLeft}</span>
          </button>
        </div>
      )}

      {/* Subtle Goal Hint + Big Gold Rating Readout */}
      <p className="text-center text-[11px] font-bold text-[#D8C9A4]/80">
        Încearcă să ghicești media grupului!
      </p>
      <div className="my-1 flex items-baseline justify-center gap-1">
        <span
          className={`font-royal text-5xl font-black tracking-wider text-gold-24k tabular-nums transition-all ${
            isHungover ? 'blur-[11px] select-none' : ''
          }`}
        >
          {rating}
        </span>
        <span className="text-base font-extrabold text-[#C8B998]/60">/10</span>
      </div>

      {/* Direct-Swipe 1–10 Slider + − / + taps */}
      <div className="mt-2 flex items-center gap-2.5">
        <button
          type="button"
          tabIndex={isGhost ? -1 : undefined}
          disabled={isGhost || isFrozen || rating <= SONG_RATING_MIN}
          onClick={
            isGhost ? undefined : () => onChangeRating(Math.max(SONG_RATING_MIN, rating - 1))
          }
          aria-label={isGhost ? undefined : 'Notă mai mică'}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-black/50 text-[#FCE38A] transition-all hover:border-[#F5C542] active:scale-90 disabled:opacity-35"
        >
          <Minus className="h-4 w-4" />
        </button>

        {isGhost ? (
          <div className="slider-royal min-w-0 flex-1" aria-hidden="true" />
        ) : (
          <input
            type="range"
            min={SONG_RATING_MIN}
            max={SONG_RATING_MAX}
            step={1}
            value={rating}
            disabled={isFrozen}
            onChange={(e) => onChangeRating(Number(e.target.value))}
            className="slider-royal min-w-0 flex-1"
          />
        )}

        <button
          type="button"
          tabIndex={isGhost ? -1 : undefined}
          disabled={isGhost || isFrozen || rating >= SONG_RATING_MAX}
          onClick={
            isGhost ? undefined : () => onChangeRating(Math.min(SONG_RATING_MAX, rating + 1))
          }
          aria-label={isGhost ? undefined : 'Notă mai mare'}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-black/50 text-[#FCE38A] transition-all hover:border-[#F5C542] active:scale-90 disabled:opacity-35"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {/* Anchor Labels */}
      <div
        className={`mt-1.5 mb-3 flex items-center justify-between px-12 text-[10px] font-bold text-[#C8B998]/65 tabular-nums transition-all ${
          isHungover ? 'blur-[5px] select-none' : ''
        }`}
      >
        <span>1</span>
        <span>5</span>
        <span>10</span>
      </div>

      <button
        type="button"
        tabIndex={isGhost ? -1 : undefined}
        disabled={!isGhost && isFrozen}
        onClick={isGhost ? undefined : () => onSubmitRating(rating)}
        className="btn-gold-24k flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold uppercase tracking-widest"
      >
        Confirmă
      </button>
    </div>
  );
}

interface SongDuelCardProps {
  cardSurface: string;
  duel: DuelRoundPayload;
  syncedNowMs: number;
  onVote: (side: 'A' | 'B') => void;
  isGhost: boolean;
  isFrozen: boolean;
  isHungover: boolean;
  modeHasPowerUps: boolean;
  canUsePowerUp: boolean;
  tokensLeft: number;
  onOpenPowerUps: () => void;
}

export function SongDuelCard({
  cardSurface,
  duel,
  syncedNowMs,
  onVote,
  isGhost,
  isFrozen,
  isHungover,
  modeHasPowerUps,
  canUsePowerUp,
  tokensLeft,
  onOpenPowerUps,
}: SongDuelCardProps) {
  const playingSide: 'A' | 'B' | 'done' =
    syncedNowMs < duel.switchAtMs
      ? 'A'
      : syncedNowMs < duel.audioStopAtMs
        ? 'B'
        : 'done';
  const voteUnlocked = syncedNowMs >= duel.voteUnlockAtMs;
  const unlockInSec = Math.max(1, Math.ceil((duel.voteUnlockAtMs - syncedNowMs) / 1000));

  const sides: Array<{ key: 'A' | 'B'; track: DuelRoundPayload['trackA'] }> = [
    { key: 'A', track: duel.trackA },
    { key: 'B', track: duel.trackB },
  ];

  return (
    <div className={`${cardSurface} rounded-3xl p-3`}>
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FCE38A]/85">
          {!voteUnlocked
            ? playingSide === 'A'
              ? `Ascultă Piesa A · Vot în ${unlockInSec}s`
              : `Ascultă Piesa B · Vot în ${unlockInSec}s`
            : 'Votează preferata!'}
        </span>
        {modeHasPowerUps && (
          <button
            type="button"
            tabIndex={isGhost ? -1 : undefined}
            disabled={isGhost || !canUsePowerUp}
            onClick={isGhost ? undefined : onOpenPowerUps}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-extrabold transition-all active:scale-95 ${
              canUsePowerUp
                ? 'border-[#F5C542]/60 bg-[#F5C542]/20 text-[#FCE38A]'
                : 'border-white/10 bg-black/35 text-[#C8B998]/40'
            }`}
          >
            <Zap className="h-3.5 w-3.5 text-[#F5C542]" />
            <span>{tokensLeft}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {sides.map(({ key, track }) => {
          const isNowPlaying = playingSide === key;
          const locked = !voteUnlocked || (!isGhost && isFrozen);
          return (
            <button
              key={key}
              type="button"
              tabIndex={isGhost || !voteUnlocked ? -1 : undefined}
              disabled={locked}
              onClick={isGhost || !voteUnlocked ? undefined : () => onVote(key)}
              className={`relative flex flex-col items-center rounded-2xl border p-3 text-center transition-all duration-300 ${
                !voteUnlocked
                  ? isNowPlaying
                    ? 'border-[#F5C542]/55 bg-[#F5C542]/10 shadow-[0_0_16px_rgba(245,197,66,0.16)] cursor-wait'
                    : 'border-white/10 bg-black/35 opacity-50 cursor-wait'
                  : 'border-[#F5C542] bg-[#F5C542]/18 shadow-[0_0_26px_rgba(245,197,66,0.32)] hover:bg-[#F5C542]/24 active:scale-[0.97]'
              }`}
            >
              <div className="mb-2 flex w-full items-center justify-between">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-lg text-xs font-black transition-colors ${
                    voteUnlocked
                      ? 'bg-[#F5C542] text-[#140B02]'
                      : isNowPlaying
                        ? 'bg-[#F5C542]/40 text-[#FFF4C2]'
                        : 'bg-white/10 text-[#C8B998]/70'
                  }`}
                >
                  {key}
                </span>
                {isNowPlaying && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C542]/25 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#FFF4C2]">
                    <Volume2 className="h-2.5 w-2.5 animate-pulse text-[#F5C542]" />
                    Live
                  </span>
                )}
              </div>

              {track.coverUrl ? (
                <img
                  src={track.coverUrl}
                  alt={track.title}
                  className={`mb-2 h-16 w-16 sm:h-20 sm:w-20 rounded-xl border object-cover shadow-md ${
                    isNowPlaying ? 'border-[#FCE38A]/80' : 'border-white/15'
                  }`}
                />
              ) : (
                <div className="mb-2 flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-black/55">
                  <Disc3 className="h-7 w-7 text-[#F5C542]" />
                </div>
              )}

              <span
                className={`line-clamp-2 text-xs sm:text-sm font-extrabold leading-tight text-[#FBF7EE] ${
                  isHungover ? 'blur-[8px] select-none' : ''
                }`}
              >
                {track.title}
              </span>
              <span
                className={`mt-0.5 line-clamp-1 text-[10.5px] font-semibold text-[#FCE38A]/80 ${
                  isHungover ? 'blur-[6px] select-none' : ''
                }`}
              >
                {track.artistDisplay}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const WHEEL_SLICE_FILLS = ['#1E1036', '#33143F', '#24143D', '#3D173A', '#1B1436', '#2D1930'];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function buildSlicePath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

interface RouletteWheelStageProps {
  roulette: RouletteRoundPayload;
  syncedNowMs: number;
  playAudio?: boolean;
}

export function RouletteWheelStage({
  roulette,
  syncedNowMs,
  playAudio = true,
}: RouletteWheelStageProps) {
  const {
    mode,
    participants,
    giverId,
    drinkerId,
    giveSips,
    drinkSips,
    winPoints = 500,
    losePoints = 400,
    spin1EndsAt,
    spin2StartsAt,
    spin2EndsAt,
  } = roulette;
  const isPoints = mode === 'points';
  const n = Math.max(1, participants.length);
  const sliceDeg = 360 / n;

  const giverIdx = Math.max(
    0,
    participants.findIndex((p) => p.playerId === giverId)
  );
  const drinkerIdx = Math.max(
    0,
    participants.findIndex((p) => p.playerId === drinkerId)
  );
  const giver = participants[giverIdx];
  const drinker = participants[drinkerIdx];

  // Deterministic slight off-center jitter inside slice so landings look natural yet 100% synced
  const jitter1 = (((spin1EndsAt % 17) / 17) - 0.5) * sliceDeg * 0.35;
  const jitter2 = (((spin2EndsAt % 19) / 19) - 0.5) * sliceDeg * 0.35;
  const targetAngleFor = (idx: number, jitter: number) =>
    (360 - ((idx + 0.5) * sliceDeg + jitter) + 720) % 360;

  const rot1 = 6 * 360 + targetAngleFor(giverIdx, jitter1);
  const target2Mod = targetAngleFor(drinkerIdx, jitter2);
  const delta2 = (target2Mod - (rot1 % 360) + 360) % 360;
  const rot2 = rot1 + 6 * 360 + delta2;

  const spin1Done = syncedNowMs >= spin1EndsAt;
  const spin2Active = syncedNowMs >= spin2StartsAt;
  const spin2Done = syncedNowMs >= spin2EndsAt;
  const currentRotation = spin2Active ? rot2 : rot1;
  const spinDurationSec = 5.4;

  // Schedule decelerating roulette peg SFX + stop chimes cleanly once per round (respects Boxă vs. Online!)
  const playedRoundRef = useRef<number>(0);
  useEffect(() => {
    if (!playAudio) return;
    if (playedRoundRef.current === spin1EndsAt) return;
    playedRoundRef.current = spin1EndsAt;

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const scheduleSpinTicks = (startDelayMs: number, durMs: number, finishSfx: 'giver' | 'drinker') => {
      const tickCount = 46;
      for (let i = 0; i < tickCount; i++) {
        // Cubic-out wheel deceleration spacing: rapid pegs at start, suspenseful slow pegs at end
        const t = i / tickCount;
        const offsetMs = startDelayMs + Math.round(durMs * (1 - Math.pow(1 - t, 2.65)));
        const speedRatio = 1 - t;
        if (offsetMs >= 0) {
          timers.push(setTimeout(() => sfx.playWheelPeg(speedRatio), offsetMs));
        }
      }
      const endDelay = startDelayMs + durMs;
      if (endDelay >= 0) {
        timers.push(
          setTimeout(() => {
            sfx.playWheelStop(finishSfx === 'drinker');
          }, endDelay)
        );
      }
    };

    const now = syncedNowMs;
    const spin1StartOffset = spin1EndsAt - 5500 - now;
    const spin2StartOffset = spin2StartsAt - now;
    scheduleSpinTicks(Math.max(0, spin1StartOffset), Math.max(600, spin1EndsAt - now), 'giver');
    if (spin2EndsAt > now) {
      scheduleSpinTicks(
        Math.max(0, spin2StartOffset),
        Math.max(600, spin2EndsAt - Math.max(now, spin2StartsAt)),
        'drinker'
      );
    }

    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [playAudio, spin1EndsAt, spin2StartsAt, spin2EndsAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const accentCrimson = spin2Active;
  const centerWinner = spin2Done ? drinker : spin1Done && !spin2Active ? giver : null;

  return (
    <div className="flex w-full flex-col items-center">
      {/* Phase Headline */}
      <div
        className={`mb-3 inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs font-black uppercase tracking-wider transition-colors duration-300 ${
          accentCrimson
            ? 'border-rose-400/60 bg-rose-950/65 text-rose-200'
            : 'border-[#F5C542]/60 bg-[#F5C542]/18 text-[#FCE38A]'
        }`}
      >
        {isPoints ? (
          <Coins className={`h-3.5 w-3.5 ${accentCrimson ? 'text-rose-300' : 'text-[#F5C542]'}`} />
        ) : (
          <Wine className={`h-3.5 w-3.5 ${accentCrimson ? 'text-rose-300' : 'text-[#F5C542]'}`} />
        )}
        {isPoints
          ? !spin1Done
            ? `Cine ia +${winPoints} pct?`
            : !spin2Active
              ? `${giver?.playerName ?? ''} ia +${winPoints} pct!`
              : !spin2Done
                ? `Cine pierde −${losePoints} pct?`
                : `${drinker?.playerName ?? ''} pierde −${losePoints} pct!`
          : !spin1Done
            ? `Cine dă ${giveSips} ${giveSips === 1 ? 'gură' : 'guri'}?`
            : !spin2Active
              ? `${giver?.playerName ?? ''} dă ${giveSips}!`
              : !spin2Done
                ? `Cine bea ${drinkSips} guri?`
                : `${drinker?.playerName ?? ''} bea ${drinkSips} guri!`}
      </div>

      {/* 24K Gold Roulette Wheel */}
      <div className="relative h-64 w-64 sm:h-72 sm:w-72">
        {/* Top Pointer Needle */}
        <div className="pointer-events-none absolute -top-2.5 left-1/2 z-20 -translate-x-1/2">
          <div
            className={`h-0 w-0 border-l-[11px] border-r-[11px] border-t-[20px] border-l-transparent border-r-transparent drop-shadow-[0_2px_10px_rgba(245,197,66,0.85)] transition-colors duration-300 ${
              accentCrimson ? 'border-t-rose-400' : 'border-t-[#FCE38A]'
            }`}
          />
        </div>

        {/* Outer Glowing Rim */}
        <div
          className={`relative h-full w-full rounded-full border-4 p-1 transition-all duration-300 ${
            accentCrimson
              ? 'border-rose-400/80 shadow-[0_0_45px_rgba(244,63,94,0.38)]'
              : 'border-[#F5C542]/85 shadow-[0_0_45px_rgba(245,197,66,0.34)]'
          }`}
        >
          <motion.div
            className="h-full w-full"
            style={{ transformOrigin: '50% 50%' }}
            initial={{ rotate: 0 }}
            animate={{ rotate: currentRotation }}
            transition={{ duration: spinDurationSec, ease: [0.1, 0.86, 0.16, 1] }}
          >
            <svg viewBox="0 0 240 240" className="block h-full w-full">
              {participants.map((p, i) => {
                const startDeg = i * sliceDeg;
                const endDeg = (i + 1) * sliceDeg;
                const midDeg = startDeg + sliceDeg / 2;
                const labelPos = polarToCartesian(120, 120, 76, midDeg);
                const isHighlighted =
                  (spin1Done && !spin2Active && p.playerId === giverId) ||
                  (spin2Done && p.playerId === drinkerId);
                const fill = isHighlighted
                  ? spin2Done
                    ? '#881337'
                    : '#6B4E10'
                  : WHEEL_SLICE_FILLS[i % WHEEL_SLICE_FILLS.length];

                return (
                  <g key={p.playerId}>
                    <path
                      d={buildSlicePath(120, 120, 118, startDeg, endDeg)}
                      fill={fill}
                      stroke="#F5C542"
                      strokeOpacity="0.45"
                      strokeWidth="1.5"
                    />
                    <text
                      x={labelPos.x}
                      y={labelPos.y}
                      fill={isHighlighted ? '#FFF4C2' : '#FBF7EE'}
                      fontSize={n > 8 ? '9' : n > 5 ? '11' : '12.5'}
                      fontWeight="800"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${midDeg - 90}, ${labelPos.x}, ${labelPos.y})`}
                    >
                      {p.playerName.length > 10 ? `${p.playerName.slice(0, 9)}…` : p.playerName}
                    </text>
                  </g>
                );
              })}
            </svg>
          </motion.div>

          {/* Unified Pixel-Centered Hub Medallion (Gold Core while spinning -> Landed Avatar!) */}
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <div
              className={`flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-[3px] bg-[#140B02] transition-all duration-300 ${
                centerWinner
                  ? spin2Done
                    ? 'border-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.65)]'
                    : 'border-[#FCE38A] shadow-[0_0_24px_rgba(245,197,66,0.7)]'
                  : 'border-[#FCE38A]'
              }`}
            >
              {centerWinner ? (
                <motion.div
                  key={centerWinner.playerId + (spin2Done ? '-d' : '-g')}
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className="flex h-full w-full items-center justify-center"
                >
                  <PlayerAvatar
                    avatar={centerWinner.avatar}
                    size={50}
                    className="!flex"
                    ringClassName="border-0"
                  />
                </motion.div>
              ) : (
                <div className="h-7 w-7 rounded-full bg-[#F5C542]" />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Live Outcome Cards with Avatars */}
      <div className="mt-4 grid w-full max-w-sm grid-cols-2 gap-2">
        <div
          className={`flex items-center justify-center gap-2 rounded-2xl border px-2.5 py-2 transition-all ${
            spin1Done
              ? 'border-[#F5C542]/65 bg-[#F5C542]/16'
              : 'border-white/10 bg-black/35 opacity-60'
          }`}
        >
          {spin1Done && giver && (
            <PlayerAvatar avatar={giver.avatar} size={28} ringClassName="border-[#F5C542]/70" />
          )}
          <div className="min-w-0 text-center">
            <div className="flex items-center justify-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#FCE38A]/80">
              {isPoints ? (
                <Coins className="h-3 w-3 text-[#F5C542]" />
              ) : (
                <Gift className="h-3 w-3 text-[#F5C542]" />
              )}
              {isPoints
                ? `+${winPoints} pct`
                : `Dă ${giveSips} ${giveSips === 1 ? 'gură' : 'guri'}`}
            </div>
            <div className="mt-0.5 truncate text-sm font-black text-[#FFF4C2]">
              {spin1Done ? giver?.playerName : '—'}
            </div>
          </div>
        </div>

        <div
          className={`flex items-center justify-center gap-2 rounded-2xl border px-2.5 py-2 transition-all ${
            spin2Done
              ? 'border-rose-400/65 bg-rose-950/55'
              : 'border-white/10 bg-black/35 opacity-60'
          }`}
        >
          {spin2Done && drinker && (
            <PlayerAvatar avatar={drinker.avatar} size={28} ringClassName="border-rose-400/70" />
          )}
          <div className="min-w-0 text-center">
            <div className="flex items-center justify-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-rose-200/80">
              {isPoints ? (
                <Coins className="h-3 w-3 text-rose-300" />
              ) : (
                <Wine className="h-3 w-3 text-rose-300" />
              )}
              {isPoints ? `−${losePoints} pct` : `Bea ${drinkSips} guri`}
            </div>
            <div className="mt-0.5 truncate text-sm font-black text-rose-100">
              {spin2Done ? drinker?.playerName : '—'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BluffShufflingStage() {
  return (
    <div className="flex flex-col items-center justify-center py-6">
      <div className="relative mb-5 h-24 w-44">
        {[
          { idx: 0, dx: [-22, 22, -22], rot: [-9, 7, -9], z: 10 },
          { idx: 1, dx: [22, -22, 22], rot: [9, -7, 9], z: 20 },
          { idx: 2, dx: [0, 0, 0], rot: [0, 4, -4, 0], z: 30 },
        ].map((card) => (
          <motion.div
            key={card.idx}
            animate={{ x: card.dx, rotate: card.rot }}
            transition={{
              duration: 1.15,
              repeat: Infinity,
              ease: 'easeInOut',
              delay: card.idx * 0.12,
            }}
            style={{ zIndex: card.z }}
            className="absolute inset-x-6 top-2 flex h-20 items-center justify-center rounded-2xl border border-[#F5C542]/60 bg-gradient-to-br from-[#271546] via-[#1B0E33] to-[#120822] shadow-[0_8px_24px_rgba(0,0,0,0.55)]"
          >
            {card.idx === 2 ? (
              <Shuffle className="h-7 w-7 text-[#FCE38A]" />
            ) : (
              <div className="h-1.5 w-14 rounded-full bg-[#F5C542]/30" />
            )}
          </motion.div>
        ))}
      </div>
      <div className="font-royal text-base sm:text-lg font-black tracking-wider text-gold-24k">
        SE AMESTECĂ VARIANTELE...
      </div>
    </div>
  );
}

/**
 * Animated royal lyric-sheet scanner shown on Continuă Versul while Gemini AI scores every verse
 * (eliminates sitting awkwardly on a frozen 0s vinyl disc).
 */
export function LyricGradingStage() {
  return (
    <div className="flex flex-col items-center justify-center py-6">
      <div className="relative mb-5 flex h-24 w-48 flex-col justify-center gap-2.5 overflow-hidden rounded-2xl border border-[#F5C542]/55 bg-gradient-to-br from-[#271546] via-[#1B0E33] to-[#120822] px-5 shadow-[0_8px_28px_rgba(0,0,0,0.6)]">
        {/* Three stylized verse lines pulsing as the AI scanner sweeps over them */}
        {[
          { w: 'w-28', delay: 0 },
          { w: 'w-36', delay: 0.22 },
          { w: 'w-24', delay: 0.44 },
        ].map((line, i) => (
          <motion.div
            key={i}
            animate={{ opacity: [0.3, 0.95, 0.3], scaleX: [0.96, 1, 0.96] }}
            transition={{
              duration: 1.35,
              repeat: Infinity,
              ease: 'easeInOut',
              delay: line.delay,
            }}
            className={`h-2 ${line.w} origin-left rounded-full bg-gradient-to-r from-[#F5C542]/75 via-[#FCE38A] to-[#F5C542]/25`}
          />
        ))}

        {/* Floating Quote emblem */}
        <motion.div
          animate={{ scale: [1, 1.12, 1], opacity: [0.75, 1, 0.75] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute right-3 top-2.5 flex h-7 w-7 items-center justify-center rounded-xl border border-[#F5C542]/45 bg-[#F5C542]/18 text-[#FCE38A]"
        >
          <Quote className="h-3.5 w-3.5" />
        </motion.div>

        {/* Smooth 24K golden scanner beam sweeping top -> bottom */}
        <motion.div
          aria-hidden="true"
          animate={{ y: [-24, 96, -24] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-transparent via-[#F5C542]/35 to-transparent"
        >
          <div className="mt-4 h-[2px] w-full bg-gradient-to-r from-transparent via-[#FFF4C2] to-transparent shadow-[0_0_10px_#F5C542]" />
        </motion.div>
      </div>

      <div className="font-royal pl-[0.06em] text-base sm:text-lg font-black tracking-wider text-gold-24k">
        SE VERIFICĂ VERSURILE...
      </div>
    </div>
  );
}

interface BluffVoteCardProps {
  cardSurface: string;
  kind: 'lyric' | 'title';
  promptLine?: string;
  options: BluffVoteOption[];
  onVote: (optionId: string) => void;
  isGhost: boolean;
  isFrozen: boolean;
  isHungover: boolean;
  modeHasPowerUps: boolean;
  canUsePowerUp: boolean;
  tokensLeft: number;
  onOpenPowerUps: () => void;
}

export function BluffVoteCard({
  cardSurface,
  kind,
  promptLine,
  options,
  onVote,
  isGhost,
  isFrozen,
  isHungover,
  modeHasPowerUps,
  canUsePowerUp,
  tokensLeft,
  onOpenPowerUps,
}: BluffVoteCardProps) {
  return (
    <div className={`${cardSurface} rounded-3xl p-3`}>
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FCE38A]/85">
          {kind === 'lyric' ? 'Care e versul real?' : 'Care e titlul real?'}
        </span>
        {modeHasPowerUps && (
          <button
            type="button"
            tabIndex={isGhost ? -1 : undefined}
            disabled={isGhost || !canUsePowerUp}
            onClick={isGhost ? undefined : onOpenPowerUps}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-extrabold transition-all active:scale-95 ${
              canUsePowerUp
                ? 'border-[#F5C542]/60 bg-[#F5C542]/20 text-[#FCE38A]'
                : 'border-white/10 bg-black/35 text-[#C8B998]/40'
            }`}
          >
            <Zap className="h-3.5 w-3.5 text-[#F5C542]" />
            <span>{tokensLeft}</span>
          </button>
        )}
      </div>

      {kind === 'lyric' && promptLine && (
        <div className="mb-2 rounded-xl border border-[#F5C542]/25 bg-black/35 px-3 py-1.5 text-center">
          <p
            className={`truncate text-xs font-bold italic text-[#FCE38A]/90 ${
              isHungover ? 'blur-[6px] select-none' : ''
            }`}
          >
            „{promptLine}”
          </p>
        </div>
      )}

      <div className={`${options.length >= 6 ? 'max-h-[42dvh] overflow-y-auto pr-0.5 ' : ''}space-y-1.5`}>
        {options.map((opt, idx) => (
          <button
            key={opt.optionId}
            type="button"
            tabIndex={isGhost || opt.isOwn ? -1 : undefined}
            disabled={opt.isOwn || (!isGhost && isFrozen)}
            onClick={isGhost || opt.isOwn ? undefined : () => onVote(opt.optionId)}
            className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border px-3 ${
              options.length >= 6 ? 'py-2' : 'py-2.5'
            } text-left text-xs sm:text-sm font-bold transition-all ${
              opt.isOwn
                ? 'border-white/10 bg-black/25 text-[#C8B998]/55 cursor-not-allowed'
                : 'border-[#F5C542]/38 bg-black/50 text-[#FBF7EE] hover:border-[#F5C542] hover:bg-[#F5C542]/15 active:scale-[0.98]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                  opt.isOwn ? 'bg-white/8 text-[#C8B998]/50' : 'bg-[#F5C542]/20 text-[#FCE38A]'
                }`}
              >
                {String.fromCharCode(65 + idx)}
              </span>
              <span
                className={`leading-snug transition-all ${
                  isHungover && !opt.isOwn ? 'blur-[8.5px] select-none' : ''
                }`}
              >
                {kind === 'lyric' ? `„${opt.text}”` : opt.text}
              </span>
            </div>
            {opt.isOwn && (
              <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#C8B998]/70">
                A ta
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
