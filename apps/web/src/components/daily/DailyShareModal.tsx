import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Download, Eye, EyeOff, Loader2, Share2, X } from 'lucide-react';
import type { GeneratedShareCard } from '../../lib/dailyShareCard.js';

interface DailyShareModalProps {
  open: boolean;
  dayNumber: number;
  showSongOnCard: boolean;
  generatingCard: boolean;
  shareCards: {
    hidden: GeneratedShareCard | null;
    revealed: GeneratedShareCard | null;
  };
  activeShareCard: GeneratedShareCard | null;
  canNativeShareFile: boolean;
  isIos: boolean;
  downloaded: boolean;
  copiedText: boolean;
  onClose: () => void;
  onToggleSpoilerMode: (withSong: boolean) => void;
  onNativeShare: () => void;
  onDownload: () => void;
  onCopyText: () => void;
}

export function DailyShareModal({
  open,
  dayNumber,
  showSongOnCard,
  generatingCard,
  shareCards,
  activeShareCard,
  canNativeShareFile,
  isIos,
  downloaded,
  copiedText,
  onClose,
  onToggleSpoilerMode,
  onNativeShare,
  onDownload,
  onCopyText,
}: DailyShareModalProps) {
  return (
    <AnimatePresence>
      {open && (activeShareCard || generatingCard) && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 pt-safe-4 pb-safe-5 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex w-full max-w-sm flex-col items-center gap-3"
          >
            {/* Spoiler Toggle + Close */}
            <div className="flex w-full items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-full border border-[#F5C542]/30 bg-[#120822]/95 p-0.5">
                <button
                  type="button"
                  onClick={() => onToggleSpoilerMode(false)}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                    !showSongOnCard
                      ? 'bg-[#F5C542]/22 text-[#FCE38A]'
                      : 'text-[#C8B998]/70 hover:text-[#FBF7EE]'
                  }`}
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  Fără spoiler
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSpoilerMode(true)}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                    showSongOnCard
                      ? 'bg-[#F5C542]/22 text-[#FCE38A]'
                      : 'text-[#C8B998]/70 hover:text-[#FBF7EE]'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Arată piesa
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Închide"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#F5C542]/45 bg-[#120822]/95 text-[#FCE38A] shadow-lg transition-transform hover:scale-105 active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative flex items-center justify-center">
              {shareCards.hidden || shareCards.revealed ? (
                <div className="relative grid place-items-center">
                  {shareCards.hidden && (
                    <img
                      src={shareCards.hidden.objectUrl}
                      alt={`Maneaua Zilei #${dayNumber}`}
                      className={`col-start-1 row-start-1 max-h-[62dvh] w-auto rounded-2xl border border-[#F5C542]/45 shadow-[0_24px_60px_rgba(0,0,0,0.85)] transition-opacity duration-150 ${
                        !showSongOnCard ? 'opacity-100' : 'pointer-events-none opacity-0'
                      }`}
                    />
                  )}
                  {shareCards.revealed && (
                    <img
                      src={shareCards.revealed.objectUrl}
                      alt={`Maneaua Zilei #${dayNumber}`}
                      className={`col-start-1 row-start-1 max-h-[62dvh] w-auto rounded-2xl border border-[#F5C542]/45 shadow-[0_24px_60px_rgba(0,0,0,0.85)] transition-opacity duration-150 ${
                        showSongOnCard ? 'opacity-100' : 'pointer-events-none opacity-0'
                      }`}
                    />
                  )}
                </div>
              ) : (
                <div className="flex h-[56dvh] w-64 items-center justify-center rounded-2xl border border-[#F5C542]/35 bg-[#120822]/90">
                  <Loader2 className="h-7 w-7 animate-spin text-[#F5C542]" />
                </div>
              )}
            </div>

            <div className="grid w-full grid-cols-2 gap-2.5">
              {canNativeShareFile ? (
                <>
                  <button
                    type="button"
                    disabled={!activeShareCard || generatingCard}
                    onClick={onNativeShare}
                    className="btn-gold-24k flex items-center justify-center gap-1.5 rounded-2xl py-3.5 text-xs font-extrabold uppercase tracking-wider"
                  >
                    <Share2 className="h-4 w-4" />
                    Distribuie
                  </button>
                  {isIos ? (
                    <button
                      type="button"
                      onClick={onCopyText}
                      className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#F5C542]/40 bg-[#140B24]/90 py-3.5 text-xs font-bold uppercase tracking-wider text-[#FCE38A] transition-colors hover:bg-[#F5C542]/16 active:scale-98"
                    >
                      {copiedText ? (
                        <Check className="h-4 w-4 text-emerald-300" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      {copiedText ? 'Copiat!' : 'Copiază text'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!activeShareCard || generatingCard}
                      onClick={onDownload}
                      className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#F5C542]/40 bg-[#140B24]/90 py-3.5 text-xs font-bold uppercase tracking-wider text-[#FCE38A] transition-colors hover:bg-[#F5C542]/16 active:scale-98"
                    >
                      {downloaded ? (
                        <Check className="h-4 w-4 text-emerald-300" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      {downloaded ? 'Salvată!' : 'Descarcă'}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!activeShareCard || generatingCard}
                    onClick={onDownload}
                    className="btn-gold-24k flex items-center justify-center gap-1.5 rounded-2xl py-3.5 text-xs font-extrabold uppercase tracking-wider"
                  >
                    {downloaded ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                    {downloaded ? 'Salvată!' : 'Descarcă poza'}
                  </button>
                  <button
                    type="button"
                    onClick={onCopyText}
                    className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#F5C542]/40 bg-[#140B24]/90 py-3.5 text-xs font-bold uppercase tracking-wider text-[#FCE38A] transition-colors hover:bg-[#F5C542]/16 active:scale-98"
                  >
                    {copiedText ? (
                      <Check className="h-4 w-4 text-emerald-300" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    {copiedText ? 'Copiat!' : 'Copiază text'}
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
