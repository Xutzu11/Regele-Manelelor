import { AnimatePresence, motion } from 'framer-motion';
import { Lock, Megaphone, Wine, X } from 'lucide-react';
import { MoneyRain } from '../MoneyRain.js';
import type { ActiveSpamPopup } from './gameConstants.js';

interface SabotageOverlaysProps {
  isFrozen: boolean;
  frozenByName?: string | null;
  frozenDurationMs?: number | null;
  freezeRemainingSec: number;
  isHungover: boolean;
  hangoverRemainingSec: number;
  isRoundFinishedForSelf: boolean;
  spamMoneyBurstKey: number;
  activeSpamPopups: ActiveSpamPopup[];
  onDismissSpamPopup: (id: string) => void;
}

export function SabotageOverlays({
  isFrozen,
  frozenByName,
  frozenDurationMs,
  freezeRemainingSec,
  isHungover,
  hangoverRemainingSec,
  isRoundFinishedForSelf,
  spamMoneyBurstKey,
  activeSpamPopups,
  onDismissSpamPopup,
}: SabotageOverlaysProps) {
  return (
    <>
      {/* Full-Screen Royal Wrought-Iron Prison Bars during Sechestru */}
      <AnimatePresence>
        {isFrozen && !isRoundFinishedForSelf && (
          <motion.div
            initial={{ y: '-100%', opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '-100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 250, damping: 24 }}
            className="vvh-overlay z-45 flex items-center justify-center overflow-hidden bg-[#090512]/62 backdrop-blur-[1.5px] select-none"
          >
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
                  <div className="absolute inset-y-0 left-[42%] w-[1.5px] bg-white/32" />
                  <div className="absolute top-[15.2%] -inset-x-[2px] h-1.5 rounded-sm border-y border-[#F5C542]/45 bg-gradient-to-r from-[#1f242e] via-[#6b7280] to-[#11141a]" />
                  <div className="absolute top-[19.4%] -inset-x-[2px] h-1.5 rounded-sm border-y border-[#F5C542]/45 bg-gradient-to-r from-[#1f242e] via-[#6b7280] to-[#11141a]" />
                  <div className="absolute top-[81.2%] -inset-x-[2px] h-1.5 rounded-sm border-y border-[#F5C542]/45 bg-gradient-to-r from-[#1f242e] via-[#6b7280] to-[#11141a]" />
                  <div className="absolute top-[85.4%] -inset-x-[2px] h-1.5 rounded-sm border-y border-[#F5C542]/45 bg-gradient-to-r from-[#1f242e] via-[#6b7280] to-[#11141a]" />
                </div>
              ))}
            </div>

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

            <div className="card-royal-glow relative z-10 mx-4 w-full max-w-xs rounded-3xl border border-[#F5C542]/45 px-5 py-4 text-center shadow-[0_22px_55px_rgba(0,0,0,0.92)]">
              <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#F5C542]/45 bg-gradient-to-b from-slate-700/80 to-slate-900/95 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_0_18px_rgba(245,197,66,0.22)]">
                <Lock className="h-5.5 w-5.5 text-[#FCE38A]" />
              </div>
              <div className="font-royal text-base sm:text-lg font-black tracking-wider text-gold-24k">
                SECHESTRU DE LA {frozenByName?.toUpperCase()}!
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
                      (freezeRemainingSec / Math.max(10, (frozenDurationMs ?? 10_000) / 1000)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Nightclub Color Strobe + Liquid SVG Wobble Filter + Live Timer Pill */}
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
          <div className="animate-hangover-strobe vvh-overlay pointer-events-none z-30" />
          <div
            style={{ top: 'calc(var(--vv-top, 0px) + var(--sat) + 3.5rem)' }}
            className="pointer-events-none fixed inset-x-0 z-40 flex justify-center"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C542]/55 bg-[#160B29]/92 px-3.5 py-1 text-xs font-extrabold tracking-wide text-[#FCE38A] shadow-[0_6px_24px_rgba(0,0,0,0.75)] backdrop-blur-md tabular-nums">
              <Wine className="h-3.5 w-3.5 text-[#F5C542]" />
              Mahmureală · {hangoverRemainingSec.toFixed(1)}s
            </span>
          </div>
        </>
      )}

      {/* Brief intense money-rain burst right when hit by "Fără Număr!" */}
      {spamMoneyBurstKey > 0 && !isRoundFinishedForSelf && (
        <MoneyRain key={`spam-rain-${spamMoneyBurstKey}`} active burst zIndexClass="z-[43]" />
      )}

      {/* "Fără Număr!" Pop-up Storm Overlay */}
      <AnimatePresence>
        {activeSpamPopups.length > 0 && !isRoundFinishedForSelf && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="vvh-overlay z-30 bg-black/30 backdrop-blur-[2px]"
          >
            <div className="relative mx-auto h-full w-full max-w-xl">
              <div className="pointer-events-none flex justify-center pt-safe-14">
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
                    zIndex: 31 + Math.min(idx, 11),
                  }}
                  className="absolute w-[min(80%,285px)] rounded-2xl border-2 border-[#F5C542] bg-gradient-to-br from-[#2B144A]/98 via-[#1A0B30]/98 to-[#2F1A06]/98 p-3.5 shadow-[0_12px_36px_rgba(0,0,0,0.8),0_0_25px_rgba(245,197,66,0.35)]"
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
                      onClick={() => onDismissSpamPopup(popup.id)}
                      aria-label="Închide dedicația"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/60 bg-[#F5C542]/20 text-[#FFF4C2] transition-all hover:bg-[#F5C542]/35 active:scale-90"
                    >
                      <X className="h-4.5 w-4.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
