import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Ban,
  Bug,
  CheckCircle2,
  FileWarning,
  Flag,
  Lightbulb,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import type { ReportCategory, ReportContextScreen } from '@regele/shared';

export interface ReportContextSnapshot {
  contextScreen: ReportContextScreen;
  roomCode?: string;
  roundNumber?: number;
  songTitle?: string;
  songArtist?: string;
  reporterName?: string;
}

interface ReportProblemButtonProps {
  context: ReportContextSnapshot;
  /** Hide trigger button during 3-2-1 countdown (if modal is already open, keep it open!) */
  hideTrigger?: boolean;
}

interface ReportOption {
  category: ReportCategory;
  label: string;
  icon: typeof Ban;
}

const SONG_REPORT_OPTIONS: ReportOption[] = [
  { category: 'not_manea', label: 'Melodia nu este manea', icon: Ban },
  { category: 'audio_broken', label: 'Melodia nu se aude / audio defect', icon: VolumeX },
  { category: 'wrong_title_or_match', label: 'Titlu greșit sau nu acceptă răspunsul', icon: FileWarning },
  { category: 'other_bug', label: 'Altă problemă tehnică', icon: Bug },
];

const GENERAL_REPORT_OPTIONS: ReportOption[] = [
  { category: 'audio_broken', label: 'Problemă de sunet / audio', icon: VolumeX },
  { category: 'ui_or_connection', label: 'Bug vizual sau de conexiune', icon: WifiOff },
  { category: 'suggestion', label: 'Sugestie piesă / artist', icon: Lightbulb },
  { category: 'other_bug', label: 'Altă problemă', icon: Bug },
];

/**
 * Floating discreet crimson report button anchored bottom-right across the app.
 * - Hidden during 3-2-1 countdowns
 * - Opens a lightweight non-blocking overlay while the active round, audio, and timers
 *   keep running smoothly in parallel underneath
 * - Snapshots exact song/round context at the moment the button is tapped
 */
export function ReportProblemButton({ context, hideTrigger = false }: ReportProblemButtonProps) {
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const frozenContextRef = useRef<ReportContextSnapshot>(context);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleOpen = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    frozenContextRef.current = { ...context };
    setDetails('');
    setSubmitted(false);
    setError(null);
    setOpen(true);
  };

  const handleClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpen(false);
  };

  const handleSelectOption = async (category: ReportCategory) => {
    if (submitting || submitted) return;
    setSubmitting(true);
    setError(null);

    const snap = frozenContextRef.current;
    try {
      const resp = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          contextScreen: snap.contextScreen,
          roomCode: snap.roomCode || undefined,
          roundNumber: snap.roundNumber || undefined,
          songTitle: snap.songTitle || undefined,
          songArtist: snap.songArtist || undefined,
          reporterName: snap.reporterName || undefined,
          details: details.trim() || undefined,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok) {
        setError(data.error || 'Nu s-a putut trimite raportarea.');
        return;
      }

      setSubmitted(true);
      closeTimerRef.current = setTimeout(() => {
        setOpen(false);
      }, 1100);
    } catch {
      setError('Eroare de conexiune. Încearcă din nou.');
    } finally {
      setSubmitting(false);
    }
  };

  const snap = open ? frozenContextRef.current : context;
  const isSongContext =
    snap.contextScreen === 'playing' ||
    snap.contextScreen === 'reveal' ||
    snap.contextScreen === 'daily';
  const options = isSongContext ? SONG_REPORT_OPTIONS : GENERAL_REPORT_OPTIONS;

  return (
    <>
      {!hideTrigger && !open && (
        <button
          type="button"
          onClick={handleOpen}
          title="Raportează o problemă"
          aria-label="Raportează o problemă"
          className="absolute top-safe-3 right-3.5 z-50 flex h-9 w-9 items-center justify-center rounded-full border border-rose-500/45 bg-rose-950/75 text-rose-300 shadow-lg shadow-black/50 backdrop-blur-md transition-all hover:border-rose-400 hover:bg-rose-900/85 hover:text-rose-100 active:scale-90"
        >
          <Flag className="h-3.5 w-3.5" />
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={handleClose}
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 px-4 pt-4 pb-safe-4 sm:p-4 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ y: 24, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 18, opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-rose-500/35 bg-[#150B24]/98 p-4 shadow-2xl shadow-black/80"
            >
              {/* Header */}
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-300">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                  <h3 className="text-sm font-extrabold tracking-wide text-[#FBF7EE]">
                    Raportează o problemă
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Închide"
                  className="rounded-xl p-1.5 text-[#C8B998]/80 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {submitted ? (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <span className="mb-2 flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/45 bg-emerald-500/15 text-emerald-300">
                    <CheckCircle2 className="h-6 w-6" />
                  </span>
                  <p className="text-sm font-bold text-[#FBF7EE]">Mulțumim!</p>
                  <p className="mt-0.5 text-xs text-[#C8B998]/80">
                    Problema a fost trimisă spre verificare.
                  </p>
                </div>
              ) : (
                <>
                  {/* Context chip only when revealed (never leaks title during active guessing!) */}
                  {snap.songTitle && snap.contextScreen === 'reveal' && (
                    <div className="mb-3 truncate rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 text-[11px] font-semibold text-[#E6D5A9]/85">
                      {snap.songArtist ? `${snap.songArtist} — ` : ''}
                      {snap.songTitle}
                    </div>
                  )}

                  {/* Optional short detail note above the 1-tap category options */}
                  <input
                    type="text"
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    maxLength={240}
                    placeholder="Detalii opționale..."
                    className="mb-2.5 w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-base sm:text-xs text-[#FBF7EE] placeholder:text-[#A99B7D]/50 focus:border-rose-400/55 focus:outline-none"
                  />

                  {/* Quick 1-tap category options */}
                  <div className="space-y-1.5">
                    {options.map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.category}
                          type="button"
                          disabled={submitting}
                          onClick={() => handleSelectOption(opt.category)}
                          className="flex w-full items-center gap-2.5 rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-left text-xs font-bold text-[#FBF7EE] transition-all hover:border-rose-400/55 hover:bg-rose-950/45 active:scale-[0.98] disabled:opacity-50"
                        >
                          <Icon className="h-4 w-4 shrink-0 text-rose-300" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {error && (
                    <p className="mt-2 text-center text-[11px] font-semibold text-rose-300">
                      {error}
                    </p>
                  )}
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
