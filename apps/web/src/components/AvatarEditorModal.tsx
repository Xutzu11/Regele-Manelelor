import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Dices, X } from 'lucide-react';
import {
  AVATAR_ACCESSORIES,
  AVATAR_HAIR_STYLES,
  AVATAR_OUTFITS,
  AVATAR_SKIN_TONES,
  randomAvatar,
  type AvatarConfig,
  type AvatarGender,
} from '@regele/shared';
import { PlayerAvatar } from './PlayerAvatar.js';

interface AvatarEditorModalProps {
  open: boolean;
  config: AvatarConfig;
  onChange: (next: AvatarConfig) => void;
  onClose: () => void;
}

function cycle(current: number, delta: number, count: number): number {
  return (current + delta + count) % count;
}

export function AvatarEditorModal({
  open,
  config,
  onChange,
  onClose,
}: AvatarEditorModalProps) {
  const hairCount = AVATAR_HAIR_STYLES[config.gender].length;
  const accCount = AVATAR_ACCESSORIES.length;
  const outfitCount = AVATAR_OUTFITS[config.gender].length;

  const setGender = (gender: AvatarGender) => {
    if (gender === config.gender) return;
    onChange({ ...config, gender, hair: 0, outfit: 0 });
  };

  const arrowBtnClass =
    'flex h-11 w-11 items-center justify-center rounded-full border border-[#F5C542]/40 bg-black/50 text-[#FCE38A] shadow-md transition-all hover:border-[#F5C542] hover:bg-[#F5C542]/18 active:scale-90';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.92, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 16, opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="card-royal-glow w-full max-w-sm rounded-3xl p-5"
          >
            {/* Top Bar */}
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => onChange(randomAvatar(config.gender))}
                aria-label="Aleatoriu"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/12 text-[#FCE38A] active:scale-90"
              >
                <Dices className="h-4.5 w-4.5" />
              </button>
              <span className="font-royal pl-[0.1em] text-sm font-extrabold tracking-widest text-gold-24k">
                AVATAR
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Închide"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#C8B998] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Avatar flanked directly by 3 aligned pairs of < > arrows (Hair / Accessories / Outfit) */}
            <div className="my-2 flex items-center justify-center gap-3.5">
              {/* Left arrows column */}
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...config, hair: cycle(config.hair, -1, hairCount) })
                  }
                  aria-label="Păr anterior"
                  className={arrowBtnClass}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...config, accessory: cycle(config.accessory, -1, accCount) })
                  }
                  aria-label="Accesoriu anterior"
                  className={arrowBtnClass}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...config, outfit: cycle(config.outfit, -1, outfitCount) })
                  }
                  aria-label="Haină anterioară"
                  className={arrowBtnClass}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              </div>

              {/* Center Hero Avatar Preview */}
              <PlayerAvatar
                avatar={config}
                size={156}
                ringClassName="border-2 border-[#F5C542]/85 shadow-[0_0_32px_rgba(245,197,66,0.28)]"
              />

              {/* Right arrows column */}
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...config, hair: cycle(config.hair, 1, hairCount) })
                  }
                  aria-label="Păr următor"
                  className={arrowBtnClass}
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...config, accessory: cycle(config.accessory, 1, accCount) })
                  }
                  aria-label="Accesoriu următor"
                  className={arrowBtnClass}
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...config, outfit: cycle(config.outfit, 1, outfitCount) })
                  }
                  aria-label="Haină următoare"
                  className={arrowBtnClass}
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Gender Symbols (Mathematically centered SVG Mars / Venus — avoids iOS Unicode baseline shift) */}
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setGender('m')}
                aria-label="Masculin"
                className={`flex h-11 w-14 items-center justify-center rounded-2xl border-2 transition-all active:scale-90 ${
                  config.gender === 'm'
                    ? 'border-sky-400 bg-sky-500/25 text-sky-300 shadow-[0_0_18px_rgba(56,189,248,0.35)]'
                    : 'border-white/12 bg-black/35 text-sky-300/45 hover:text-sky-300/80'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="10" cy="14" r="5.5" />
                  <path d="M14 10 L19.5 4.5" />
                  <path d="M15 4.5 H19.5 V9" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setGender('f')}
                aria-label="Feminin"
                className={`flex h-11 w-14 items-center justify-center rounded-2xl border-2 transition-all active:scale-90 ${
                  config.gender === 'f'
                    ? 'border-pink-400 bg-pink-500/25 text-pink-300 shadow-[0_0_18px_rgba(244,114,182,0.35)]'
                    : 'border-white/12 bg-black/35 text-pink-300/45 hover:text-pink-300/80'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="9" r="5.5" />
                  <path d="M12 14.5 V21" />
                  <path d="M9 18 H15" />
                </svg>
              </button>
            </div>

            {/* 5 Skin Tone Dots */}
            <div className="mt-4 flex items-center justify-center gap-3">
              {AVATAR_SKIN_TONES.map((tone) => {
                const active = config.skin === tone.id;
                return (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => onChange({ ...config, skin: tone.id })}
                    aria-label={tone.label}
                    className={`h-8 w-8 rounded-full border-2 transition-all active:scale-90 ${
                      active
                        ? 'scale-115 border-[#F5C542] ring-2 ring-[#F5C542]/45'
                        : 'border-white/20 opacity-85 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: tone.base }}
                  />
                );
              })}
            </div>

            {/* Primary Done CTA */}
            <button
              type="button"
              onClick={onClose}
              className="btn-gold-24k mt-5 w-full rounded-2xl py-3.5 text-sm font-extrabold uppercase tracking-widest"
            >
              Gata
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
