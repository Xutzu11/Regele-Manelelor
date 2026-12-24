import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Play, Sparkles, Square, Wine } from 'lucide-react';
import type { PublicRoomSnapshot } from '@regele/shared';
import { PlayerAvatar } from './PlayerAvatar.js';
import { KingCupGraphic } from './KingCupGraphic.js';
import { unlockMobileAudio } from '../lib/audioUnlock.js';
import { podiumAudio } from '../lib/podiumAudio.js';
import { sfx } from '../lib/sfx.js';

interface PartyIntroScreenProps {
  room: PublicRoomSnapshot;
  clockOffsetMs: number;
  onStartRounds: () => void;
  onEndGame: () => void;
}

const STEP_2_MS = 3200;
const STEP_3_MS = 6800;
const STEP_4_MS = 10800;

interface BottlePalette {
  glassTop: string;
  glassMid: string;
  glassBottom: string;
  liquid: string;
  labelBg: string;
}

const BOTTLE_PALETTES: BottlePalette[] = [
  // Emerald champagne / beer
  {
    glassTop: '#34D399',
    glassMid: '#059669',
    glassBottom: '#064E3B',
    liquid: '#10B981',
    labelBg: '#FEF3C7',
  },
  // Amber whiskey
  {
    glassTop: '#FBBF24',
    glassMid: '#D97706',
    glassBottom: '#78350F',
    liquid: '#F59E0B',
    labelBg: '#FFFBEB',
  },
  // Ruby wine
  {
    glassTop: '#FB7185',
    glassMid: '#BE123C',
    glassBottom: '#4C0519',
    liquid: '#E11D48',
    labelBg: '#FFE4E6',
  },
  // Royal amethyst
  {
    glassTop: '#C084FC',
    glassMid: '#7E22CE',
    glassBottom: '#3B0764',
    liquid: '#9333EA',
    labelBg: '#F3E8FF',
  },
  // Sapphire gin
  {
    glassTop: '#38BDF8',
    glassMid: '#0284C7',
    glassBottom: '#0C4A6E',
    liquid: '#0EA5E9',
    labelBg: '#E0F2FE',
  },
  // 24K Gold prosecco
  {
    glassTop: '#FDE68A',
    glassMid: '#CA8A04',
    glassBottom: '#713F12',
    liquid: '#EAB308',
    labelBg: '#1C102B',
  },
  // Coral aperitif
  {
    glassTop: '#FB923C',
    glassMid: '#EA580C',
    glassBottom: '#7C2D12',
    liquid: '#F97316',
    labelBg: '#FFEDD5',
  },
  // Teal cocktail
  {
    glassTop: '#2DD4BF',
    glassMid: '#0D9488',
    glassBottom: '#134E4A',
    liquid: '#14B8A6',
    labelBg: '#CCFBF1',
  },
];

/**
 * Hand-tuned circular table seat angles (degrees, -90 = top 12 o'clock)
 * so every player count from 1 to 8 looks balanced, centered, and clash-free.
 */
function getSeatAngles(count: number): number[] {
  switch (count) {
    case 1:
      return [90];
    case 2:
      return [180, 0];
    case 3:
      return [-90, 30, 150];
    case 4:
      return [-135, -45, 45, 135];
    case 5:
      return [-90, -18, 54, 126, 198];
    case 6:
      return [-90, -30, 30, 90, 150, 210];
    case 7:
      return Array.from({ length: 7 }, (_, i) => -90 + (i * 360) / 7);
    default:
      return Array.from({ length: Math.min(8, Math.max(1, count)) }, (_, i) => -90 + i * 45);
  }
}

function PartyBottleGraphic({
  paletteIndex,
  compact,
}: {
  paletteIndex: number;
  compact: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const pal = BOTTLE_PALETTES[paletteIndex % BOTTLE_PALETTES.length];
  const isDarkLabel = pal.labelBg === '#1C102B';

  return (
    <svg
      viewBox="0 0 36 56"
      className={`${
        compact ? 'h-[32px] w-[21px]' : 'h-[37px] w-[24px]'
      } overflow-visible drop-shadow-[0_4px_8px_rgba(0,0,0,0.65)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={pal.glassTop} />
          <stop offset="48%" stopColor={pal.glassMid} />
          <stop offset="100%" stopColor={pal.glassBottom} />
        </linearGradient>
        <linearGradient id={`cap-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFF4C2" />
          <stop offset="50%" stopColor="#F5C542" />
          <stop offset="100%" stopColor="#9A6208" />
        </linearGradient>
      </defs>

      {/* Soft table contact shadow */}
      <ellipse cx="18" cy="52.5" rx="11.5" ry="3.2" fill="rgba(0,0,0,0.55)" />

      {/* Bottle silhouette */}
      <path
        d="M14.5 5 H21.5 V14.5 C21.5 18 27 21 27 26.5 V47 C27 50 24.8 52 21.8 52 H14.2 C11.2 52 9 50 9 47 V26.5 C9 21 14.5 18 14.5 14.5 Z"
        fill={`url(#bg-${uid})`}
        stroke="rgba(255,244,194,0.45)"
        strokeWidth="1.2"
      />

      {/* Inner liquid sheen */}
      <path
        d="M11 29.5 H25 V46.5 C25 48.6 23.5 50 21.4 50 H14.6 C12.5 50 11 48.6 11 46.5 Z"
        fill={pal.liquid}
        fillOpacity="0.38"
      />

      {/* 24K gold neck foil & cap */}
      <path
        d="M14.2 3.5 C14.2 2.4 15.1 1.6 16.2 1.6 H19.8 C20.9 1.6 21.8 2.4 21.8 3.5 V12.5 H14.2 Z"
        fill={`url(#cap-${uid})`}
      />
      <rect x="13.5" y="11.5" width="9" height="2" rx="1" fill="#FFF4C2" fillOpacity="0.9" />

      {/* Front royal label */}
      <rect
        x="11.2"
        y="30.5"
        width="13.6"
        height="11.5"
        rx="2"
        fill={pal.labelBg}
        fillOpacity="0.92"
        stroke="#F5C542"
        strokeWidth="0.95"
      />
      {/* Tiny gold diamond emblem on label */}
      <path
        d="M18 33 L20.4 36.25 L18 39.5 L15.6 36.25 Z"
        fill={isDarkLabel ? '#F5C542' : '#B47812'}
      />

      {/* Crisp glass specular reflection */}
      <path
        d="M12.3 26.5 C12.3 23.5 14.5 21 15.6 19.2"
        fill="none"
        stroke="rgba(255,255,255,0.68)"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <line
        x1="12.2"
        y1="30"
        x2="12.2"
        y2="46.5"
        stroke="rgba(255,255,255,0.34)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PartyIntroScreen({
  room,
  clockOffsetMs,
  onStartRounds,
  onEndGame,
}: PartyIntroScreenProps) {
  const self = room.players.find((p) => p.id === room.selfPlayerId);
  const isHost = Boolean(self?.isHost);
  const shouldPlayAudio = room.settings.audioMode === 'remote' ? true : isHost;

  const fallbackStartRef = useRef<number>(Date.now() + clockOffsetMs);
  const startedAt = room.partyIntroStartedAt ?? fallbackStartRef.current;

  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 90);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  useEffect(() => {
    if (!confirmEnd) return;
    const t = setTimeout(() => setConfirmEnd(false), 3000);
    return () => clearTimeout(t);
  }, [confirmEnd]);

  const elapsedMs = Math.max(0, nowMs - startedAt);
  const step: 1 | 2 | 3 | 4 =
    elapsedMs < STEP_2_MS
      ? 1
      : elapsedMs < STEP_3_MS
        ? 2
        : elapsedMs < STEP_4_MS
          ? 3
          : 4;

  // Trigger crisp synchronized SFX once per step transition (respects Boxă vs. Online)
  const lastSoundStepRef = useRef<number>(step);
  useEffect(() => {
    if (!shouldPlayAudio) return;
    if (step <= lastSoundStepRef.current) return;
    lastSoundStepRef.current = step;
    if (step === 2) {
      sfx.playGlassClink();
    } else if (step === 3) {
      sfx.playCupPlace();
    } else if (step === 4) {
      sfx.playCorrect();
    }
  }, [step, shouldPlayAudio]);

  const players = useMemo(() => room.players.slice(0, 8), [room.players]);
  const playerCount = players.length;

  const seats = useMemo(() => {
    const angles = getSeatAngles(playerCount);
    const seatRadiusPct = playerCount <= 4 ? 40.5 : 40.8;
    const bottleRadiusPct = 21.8;
    return players.map((player, idx) => {
      const deg = angles[idx] ?? -90;
      const rad = (deg * Math.PI) / 180;
      return {
        player,
        idx,
        seatX: 50 + Math.cos(rad) * seatRadiusPct,
        seatY: 50 + Math.sin(rad) * seatRadiusPct,
        entryDx: Math.cos(rad) * 18,
        entryDy: Math.sin(rad) * 18,
        bottleX: 50 + Math.cos(rad) * bottleRadiusPct,
        bottleY: 50 + Math.sin(rad) * bottleRadiusPct,
      };
    });
  }, [players, playerCount]);

  const avatarSize = playerCount <= 4 ? 54 : playerCount <= 6 ? 48 : 44;
  const compactBottles = playerCount >= 7;

  const stepMeta = useMemo(() => {
    if (step === 1) {
      return {
        title: 'Toată lumea la masă!',
        sub:
          playerCount === 1
            ? '1 jucător pregătit de petrecere!'
            : `${playerCount} jucători pregătiți de petrecere!`,
      };
    }
    if (step === 2) {
      return {
        title: 'Pregătiți-vă băuturile!',
        sub: 'Fiecare își ține băutura aproape.',
      };
    }
    if (step === 3) {
      return {
        title: 'Așezați Paharul Regelui în mijloc!',
        sub: 'Câștigătorul fiecărei runde toarnă o gură, iar ultimul loc îl bea pe tot!',
      };
    }
    return {
      title: 'Sunteți pregătiți de Regele Manelelor!',
      sub: isHost
        ? 'Când toată masa e gata, pornește prima rundă!'
        : 'Așteptăm gazda să pornească jocul...',
    };
  }, [step, playerCount, isHost]);

  const handleLaunchClick = () => {
    if (!isHost || launching) return;
    unlockMobileAudio();
    sfx.unlock();
    podiumAudio.unlock();
    setLaunching(true);
    onStartRounds();
    setTimeout(() => setLaunching(false), 5000);
  };

  const handleEndClick = () => {
    if (!confirmEnd) {
      setConfirmEnd(true);
      return;
    }
    setConfirmEnd(false);
    onEndGame();
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl select-none flex-col justify-between px-4 pb-safe-4 pt-safe-3">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#F5C542]/40 bg-[#1B1030]/90 px-3 text-xs font-extrabold uppercase tracking-wider text-[#FCE38A]">
          <Wine className="h-3.5 w-3.5 text-[#F5C542]" />
          <span>Party · Cu alcool</span>
        </div>

        {isHost && (
          <button
            type="button"
            onClick={handleEndClick}
            title="Înapoi în lobby"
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

      {/* Main Center Composition: Step Narrative + Round Party Table */}
      <div className="flex flex-1 flex-col items-center justify-center py-2">
        {/* 4-Step Progress Dots */}
        <div className="mb-3 flex items-center gap-1.5">
          {[1, 2, 3, 4].map((n) => (
            <span
              key={n}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                n === step
                  ? 'w-7 bg-gradient-to-r from-[#F5C542] to-[#FFF4C2] shadow-[0_0_10px_rgba(245,197,66,0.75)]'
                  : n < step
                    ? 'w-3 bg-[#F5C542]/65'
                    : 'w-2 bg-white/15'
              }`}
            />
          ))}
        </div>

        {/* Fixed-Height Narrative Headline so the table never jumps vertically */}
        <div className="mb-3 flex min-h-[78px] w-full max-w-md flex-col items-center justify-center px-2 text-center">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.28, ease: 'easeOut' }}
              className="flex flex-col items-center"
            >
              <h1 className="font-royal text-lg sm:text-2xl font-black leading-tight tracking-[0.06em] text-gold-24k text-balance">
                {stepMeta.title}
              </h1>
              <p className="mt-1.5 max-w-xs text-xs sm:text-[13px] font-semibold leading-snug text-[#E6D5A9]/82 text-balance">
                {stepMeta.sub}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Royal Round Party Table Stage (1..8 players) */}
        <div className="relative aspect-square w-[min(338px,calc(100vw-2rem))] sm:w-[378px]">
          {/* Soft ambient golden aura behind table */}
          <motion.div
            aria-hidden="true"
            animate={{
              opacity: step >= 4 ? 0.95 : step >= 3 ? 0.72 : 0.42,
              scale: step >= 4 ? 1.06 : 1,
            }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-[10%] rounded-full bg-[radial-gradient(circle,rgba(245,197,66,0.28)_0%,rgba(168,85,247,0.14)_48%,transparent_72%)] blur-xl"
          />

          {/* Round Royal Velvet Table Disc */}
          <motion.div
            initial={{ scale: 0.78, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-[17.5%] rounded-full border-[3px] border-[#F5C542]/75 shadow-[0_14px_44px_rgba(0,0,0,0.75),inset_0_2px_22px_rgba(245,197,66,0.22)]"
            style={{
              background:
                'radial-gradient(circle at 42% 36%, #3A1963 0%, #220E3D 56%, #130724 100%)',
            }}
          >
            {/* Inner filigree gold rim */}
            <div className="pointer-events-none absolute inset-[6.5%] rounded-full border border-[#F5C542]/28" />
            <div className="pointer-events-none absolute inset-[10.5%] rounded-full border border-dashed border-[#F5C542]/14" />

            {/* Center Coaster / Medallion for Paharul Regelui */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <motion.div
                animate={{
                  borderColor:
                    step >= 3 ? 'rgba(252,227,138,0.68)' : 'rgba(245,197,66,0.2)',
                  boxShadow:
                    step >= 3
                      ? '0 0 26px rgba(245,197,66,0.34), inset 0 0 14px rgba(245,197,66,0.22)'
                      : 'none',
                }}
                transition={{ duration: 0.45 }}
                className="h-[33%] w-[33%] rounded-full border bg-black/25"
              />
            </div>
          </motion.div>

          {/* Step 3+: Golden Shockwave Pulse & Empty King's Cup in exact center */}
          <AnimatePresence>
            {step >= 3 && (
              <>
                <div
                  key="cup-ripple-wrap-1"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                >
                  <motion.div
                    initial={{ scale: 0.35, opacity: 0.85 }}
                    animate={{ scale: 2.05, opacity: 0 }}
                    transition={{ duration: 1.05, ease: 'easeOut' }}
                    className="h-16 w-16 rounded-full border-2 border-[#FCE38A]"
                  />
                </div>
                <div
                  key="cup-ripple-wrap-2"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                >
                  <motion.div
                    initial={{ scale: 0.35, opacity: 0.65 }}
                    animate={{ scale: 2.6, opacity: 0 }}
                    transition={{ duration: 1.3, delay: 0.14, ease: 'easeOut' }}
                    className="h-16 w-16 rounded-full border border-[#F5C542]/80"
                  />
                </div>

                <div
                  key="king-cup-center-wrap"
                  className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                >
                  <motion.div
                    initial={{ y: -32, scale: 0.45, opacity: 0 }}
                    animate={{ y: 0, scale: step >= 4 ? 1.04 : 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 20 }}
                  >
                    <KingCupGraphic fillPct={0} size="sm" />
                  </motion.div>
                </div>
              </>
            )}
          </AnimatePresence>

          {/* Step 4: Festive subtle golden sparkles flanking the King's Cup */}
          {step >= 4 && (
            <>
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: [0.35, 1, 0.35], scale: [0.85, 1.15, 0.85] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute left-[39%] top-[38%] z-20 text-[#FCE38A]"
              >
                <Sparkles className="h-3.5 w-3.5" />
              </motion.div>
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: [0.3, 1, 0.3], scale: [0.85, 1.12, 0.85] }}
                transition={{ duration: 1.8, delay: 0.75, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute right-[38%] bottom-[38%] z-20 text-[#F5C542]"
              >
                <Sparkles className="h-3 w-3" />
              </motion.div>
            </>
          )}

          {/* Step 2+: Stylized Drink Bottles placed on the table in front of each seat */}
          {step >= 2 &&
            seats.map(({ player, idx, bottleX, bottleY }) => (
              <div
                key={`bottle-${player.id}`}
                style={{ left: `${bottleX}%`, top: `${bottleY}%` }}
                className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
              >
                {/* Tiny golden clink ripple underneath the bottle when it lands */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0.5 flex justify-center"
                >
                  <motion.span
                    initial={{ scale: 0.3, opacity: 0.85 }}
                    animate={{ scale: 1.8, opacity: 0 }}
                    transition={{
                      duration: 0.65,
                      delay: idx * 0.085 + 0.14,
                      ease: 'easeOut',
                    }}
                    className="h-5 w-5 rounded-full border border-[#FCE38A]/85"
                  />
                </div>

                <motion.div
                  initial={{ y: -22, scale: 0.25, opacity: 0, rotate: idx % 2 === 0 ? -12 : 12 }}
                  animate={
                    step >= 4
                      ? {
                          y: 0,
                          scale: 1,
                          opacity: 1,
                          rotate: [0, idx % 2 === 0 ? -9 : 9, 0],
                        }
                      : { y: 0, scale: 1, opacity: 1, rotate: 0 }
                  }
                  transition={
                    step >= 4
                      ? { duration: 0.55, delay: idx * 0.04, ease: 'easeInOut' }
                      : {
                          type: 'spring',
                          stiffness: 360,
                          damping: 20,
                          delay: idx * 0.085,
                        }
                  }
                >
                  <PartyBottleGraphic paletteIndex={idx} compact={compactBottles} />
                </motion.div>
              </div>
            ))}

          {/* Step 1+: Players seated evenly around the table */}
          {seats.map(({ player, idx, seatX, seatY, entryDx, entryDy }) => {
            const isSelf = player.id === room.selfPlayerId;
            return (
              <div
                key={player.id}
                style={{ left: `${seatX}%`, top: `${seatY}%` }}
                className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.35, x: entryDx, y: entryDy }}
                  animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                  transition={{
                    type: 'spring',
                    stiffness: 310,
                    damping: 22,
                    delay: 0.14 + idx * 0.09,
                  }}
                  className="flex flex-col items-center"
                >
                  <PlayerAvatar
                    avatar={player.avatar}
                    size={avatarSize}
                    ringClassName={
                      isSelf
                        ? 'border-2 border-[#FCE38A] shadow-[0_0_16px_rgba(245,197,66,0.55)]'
                        : 'border-2 border-[#F5C542]/55 shadow-[0_4px_14px_rgba(0,0,0,0.55)]'
                    }
                  />
                  <span
                    className={`-mt-2 z-10 truncate rounded-full border px-2 py-0.5 text-[10px] font-extrabold leading-tight shadow-md ${
                      playerCount <= 4 ? 'max-w-[90px]' : 'max-w-[74px]'
                    } ${
                      isSelf
                        ? 'border-[#FCE38A]/75 bg-[#2A1748] text-[#FFF4C2]'
                        : 'border-[#F5C542]/30 bg-[#140A24]/95 text-[#FBF7EE]'
                    }`}
                  >
                    {player.name}
                  </span>
                </motion.div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Fixed-Height Bottom Action Slot (zero layout shift when Step 4 reveals CTA!) */}
      <div className="flex min-h-[64px] shrink-0 items-center justify-center">
        <AnimatePresence mode="wait">
          {step >= 4 ? (
            isHost ? (
              <motion.button
                key="host-start-btn"
                type="button"
                disabled={launching}
                onClick={handleLaunchClick}
                initial={{ opacity: 0, y: 14, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                className="btn-gold-24k flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-sm font-extrabold uppercase tracking-widest shadow-[0_8px_28px_rgba(245,197,66,0.3)]"
              >
                <Play className="h-4.5 w-4.5 fill-current" />
                {launching ? 'Se pornește...' : 'Începe Jocul'}
              </motion.button>
            ) : (
              <motion.div
                key="guest-wait-pill"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#F5C542]/30 bg-[#1B1030]/80 px-4 py-3.5 text-xs sm:text-sm font-bold text-[#FCE38A]"
              >
                <span className="h-2 w-2 rounded-full bg-[#F5C542] animate-pulse" />
                Așteptăm gazda să înceapă jocul...
              </motion.div>
            )
          ) : (
            <motion.div
              key="step-status"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C8B998]/60"
            >
              Pasul {step} din 4
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
