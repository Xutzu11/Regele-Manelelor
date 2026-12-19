import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall.js';

function AppleIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M16.365 12.695c-.022-2.203 1.797-3.266 1.878-3.318-1.024-1.497-2.617-1.696-3.184-1.719-1.353-.138-2.644.797-3.332.797-.688 0-1.751-.777-2.878-.756-1.482.022-2.848.862-3.61 2.189-1.539 2.668-.393 6.621 1.106 8.785.733 1.059 1.606 2.248 2.753 2.205 1.105-.044 1.523-.714 2.859-.714 1.335 0 1.711.714 2.879.692 1.189-.022 1.943-1.079 2.671-2.142.842-1.229 1.188-2.419 1.209-2.481-.027-.012-2.327-.893-2.351-3.538zM14.178 6.135c.609-.737 1.019-1.763.907-2.785-.877.036-1.939.584-2.567 1.321-.563.651-1.056 1.695-.924 2.697.979.076 1.976-.496 2.584-1.233z" />
    </svg>
  );
}

function AndroidIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.523 15.341a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7zm-11.046 0a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7zm11.405-6.02 1.997-3.46a.416.416 0 0 0-.152-.567.416.416 0 0 0-.568.152L17.122 8.98A11.45 11.45 0 0 0 12 7.82c-1.855 0-3.597.418-5.122 1.16L4.841 5.446a.416.416 0 0 0-.568-.152.416.416 0 0 0-.152.567l1.997 3.46C2.688 11.186.343 14.658 0 18.761h24c-.344-4.103-2.688-7.575-6.118-9.44z" />
    </svg>
  );
}

/**
 * Cohesive full-width Royal Velvet install bar matching HomeScreen cards,
 * featuring crisp Download emblem + iOS & Android platform badges.
 * Auto-hidden once running inside the installed fullscreen app.
 */
export function InstallAppButton() {
  const { isIos, canPromptNative, shouldShowInstallButton, triggerNativeInstall } = usePwaInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (!shouldShowInstallButton) return null;

  const handleClick = async () => {
    if (canPromptNative) {
      const outcome = await triggerNativeInstall();
      if (outcome !== 'unavailable') return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="group mt-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-[#F5C542]/24 bg-black/35 px-4 py-2.5 text-left backdrop-blur-md transition-all hover:border-[#F5C542]/55 hover:bg-[#190D2C]/80 active:scale-[0.99]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/12 text-[#FCE38A] transition-colors group-hover:bg-[#F5C542]/20">
            <Download className="h-4 w-4" />
          </span>
          <span className="text-xs sm:text-sm font-bold text-[#E6D5A9] transition-colors group-hover:text-[#FCE38A]">
            Instalează aplicația
          </span>
        </div>

        <span
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-black/45 px-2.5 py-1.5 text-[#E6D5A9]/80"
          aria-label="Disponibil pe iOS și Android"
        >
          <AppleIcon className="h-3.5 w-3.5" />
          <span className="h-3 w-px bg-white/15" />
          <AndroidIcon className="h-3.5 w-3.5" />
        </span>
      </button>

      <AnimatePresence>
        {guideOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setGuideOpen(false)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ y: 40, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 30, opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="card-royal-glow w-full max-w-sm rounded-3xl p-5"
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-2xl border border-[#F5C542]/45 bg-[#F5C542]/15 text-[#FCE38A]">
                    <Smartphone className="h-4.5 w-4.5" />
                  </span>
                  <h3 className="font-royal text-sm font-black tracking-wider text-gold-24k">
                    INSTALEAZĂ PE TELEFON
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  aria-label="Închide"
                  className="rounded-lg p-1 text-[#C8B998] hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {isIos ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/35 px-3.5 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F5C542]/18 text-[#FCE38A]">
                      <Share className="h-4 w-4" />
                    </span>
                    <p className="text-xs font-semibold leading-snug text-[#FBF7EE]">
                      1. Apasă butonul <span className="text-[#FCE38A]">Share</span> din bara Safari
                    </p>
                  </div>
                  <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/35 px-3.5 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F5C542]/18 text-[#FCE38A]">
                      <PlusSquare className="h-4 w-4" />
                    </span>
                    <p className="text-xs font-semibold leading-snug text-[#FBF7EE]">
                      2. Alege <span className="text-[#FCE38A]">Adaugă pe ecranul principal</span>
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/35 px-3.5 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F5C542]/18 text-[#FCE38A]">
                      <MoreVertical className="h-4 w-4" />
                    </span>
                    <p className="text-xs font-semibold leading-snug text-[#FBF7EE]">
                      1. Deschide meniul browserului (<span className="text-[#FCE38A]">⋮</span>)
                    </p>
                  </div>
                  <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/35 px-3.5 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F5C542]/18 text-[#FCE38A]">
                      <Download className="h-4 w-4" />
                    </span>
                    <p className="text-xs font-semibold leading-snug text-[#FBF7EE]">
                      2. Apasă <span className="text-[#FCE38A]">Instalează aplicația</span>
                    </p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="btn-gold-24k mt-4 w-full rounded-2xl py-3 text-xs font-extrabold uppercase tracking-widest"
              >
                Am înțeles
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
