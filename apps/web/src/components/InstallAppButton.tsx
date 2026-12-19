import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall.js';

/**
 * Compact centered PWA install pill.
 * - Android (Chrome/Edge/etc.): triggers the native OS install prompt directly when available
 * - iOS Safari (or fallback): opens a clean 2-step "Add to Home Screen" guide
 * - Auto-hidden once running as an installed fullscreen app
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
      <div className="mt-4 flex justify-center">
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-2 rounded-full border border-[#F5C542]/28 bg-black/30 px-4 py-2 text-xs font-semibold text-[#E6D5A9]/90 backdrop-blur-md transition-all hover:border-[#F5C542]/55 hover:bg-[#190D2C]/80 hover:text-[#FCE38A] active:scale-95"
        >
          <Download className="h-3.5 w-3.5 text-[#FCE38A]" />
          <span>Instalează aplicația</span>
        </button>
      </div>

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
