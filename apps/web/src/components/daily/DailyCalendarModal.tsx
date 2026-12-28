import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Calendar, ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react';
import type { DailyArchiveLiveDay, DailyArchiveResponse } from '@regele/shared';
import {
  readLocalDailyArchive,
  type LocalDailyArchiveMap,
} from '../../lib/dailyArchive.js';

export type DailyCalendarDayKind =
  | 'live_win'
  | 'live_loss'
  | 'archive_win'
  | 'archive_loss'
  | 'unplayed'
  | 'disabled';

export interface DailyCalendarSelection {
  dateKey: string;
  kind: Exclude<DailyCalendarDayKind, 'disabled'>;
  isToday: boolean;
}

interface DailyCalendarModalProps {
  open: boolean;
  activeDateKey?: string | null;
  onClose: () => void;
  onSelectDay: (selection: DailyCalendarSelection) => void;
}

const RO_MONTHS = [
  'Ianuarie',
  'Februarie',
  'Martie',
  'Aprilie',
  'Mai',
  'Iunie',
  'Iulie',
  'August',
  'Septembrie',
  'Octombrie',
  'Noiembrie',
  'Decembrie',
];

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function parseDateKey(key: string): { year: number; month: number; day: number } {
  const [y, m, d] = key.split('-').map(Number);
  return { year: y || 2026, month: (m || 12) - 1, day: d || 1 };
}

function toDateKey(year: number, monthIndex: number, day: number): string {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function DailyCalendarModal({
  open,
  activeDateKey = null,
  onClose,
  onSelectDay,
}: DailyCalendarModalProps) {
  const [archive, setArchive] = useState<DailyArchiveResponse | null>(null);
  const [localArchive, setLocalArchive] = useState<LocalDailyArchiveMap>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(11);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLocalArchive(readLocalDailyArchive());
    setLoading(true);
    setError(null);

    fetch('/api/daily/archive')
      .then(async (resp) => {
        const data = (await resp.json()) as DailyArchiveResponse & { error?: string };
        if (!resp.ok) throw new Error(data.error || 'Nu s-a putut încărca arhiva.');
        if (cancelled) return;
        setArchive(data);
        const focusKey = activeDateKey || data.todayKey;
        const parsed = parseDateKey(focusKey);
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Eroare de conexiune.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, activeDateKey]);

  const liveByDate = useMemo(() => {
    const map = new Map<string, DailyArchiveLiveDay>();
    for (const d of archive?.liveDays ?? []) {
      map.set(d.dateKey, d);
    }
    return map;
  }, [archive]);

  const launchParsed = archive ? parseDateKey(archive.launchDateKey) : null;
  const todayParsed = archive ? parseDateKey(archive.todayKey) : null;

  const canPrevMonth = Boolean(
    launchParsed &&
      (viewYear > launchParsed.year ||
        (viewYear === launchParsed.year && viewMonth > launchParsed.month))
  );
  const canNextMonth = Boolean(
    todayParsed &&
      (viewYear < todayParsed.year ||
        (viewYear === todayParsed.year && viewMonth < todayParsed.month))
  );

  const shiftMonth = (delta: number) => {
    let nextM = viewMonth + delta;
    let nextY = viewYear;
    if (nextM < 0) {
      nextM = 11;
      nextY -= 1;
    } else if (nextM > 11) {
      nextM = 0;
      nextY += 1;
    }
    setViewYear(nextY);
    setViewMonth(nextM);
  };

  const playedUniqueCount = useMemo(() => {
    if (!archive) return 0;
    const set = new Set<string>();
    for (const d of archive.liveDays) {
      if (d.dateKey >= archive.launchDateKey && d.dateKey <= archive.todayKey) {
        set.add(d.dateKey);
      }
    }
    for (const k of Object.keys(localArchive)) {
      if (k >= archive.launchDateKey && k < archive.todayKey) {
        set.add(k);
      }
    }
    return set.size;
  }, [archive, localArchive]);

  const cells = useMemo(() => {
    const firstOfMonth = new Date(Date.UTC(viewYear, viewMonth, 1));
    // Monday = 0 ... Sunday = 6
    const leadingBlanks = (firstOfMonth.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const list: Array<
      | { blank: true; key: string }
      | {
          blank: false;
          key: string;
          day: number;
          dateKey: string;
          kind: DailyCalendarDayKind;
          isToday: boolean;
        }
    > = [];

    for (let i = 0; i < leadingBlanks; i++) {
      list.push({ blank: true, key: `blank-${i}` });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = toDateKey(viewYear, viewMonth, day);
      let kind: DailyCalendarDayKind = 'disabled';
      const isToday = Boolean(archive && dateKey === archive.todayKey);

      if (archive && dateKey >= archive.launchDateKey && dateKey <= archive.todayKey) {
        const live = liveByDate.get(dateKey);
        if (live) {
          kind = live.guessed ? 'live_win' : 'live_loss';
        } else if (!isToday && localArchive[dateKey]) {
          kind = localArchive[dateKey].guessed ? 'archive_win' : 'archive_loss';
        } else {
          kind = 'unplayed';
        }
      }

      list.push({
        blank: false,
        key: dateKey,
        day,
        dateKey,
        kind,
        isToday,
      });
    }

    return list;
  }, [viewYear, viewMonth, archive, liveByDate, localArchive]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/80 px-3 pt-4 pb-safe-4 sm:p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ y: 32, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="card-royal-glow flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[#F5C542]/20 bg-[#140A24]/90 px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl border border-[#F5C542]/50 bg-gradient-to-br from-[#F5C542]/25 via-[#C98A12]/15 to-[#140A24] text-[#FCE38A]">
                  <Calendar className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h2 className="font-royal text-sm sm:text-base font-black tracking-[0.12em] text-gold-24k">
                    ARHIVĂ ZILNICĂ
                  </h2>
                  {archive && (
                    <p className="text-[11px] font-semibold text-[#C8B998]/80 tabular-nums">
                      {playedUniqueCount}/{archive.todayDayNumber}{' '}
                      {archive.todayDayNumber === 1 ? 'zi jucată' : 'zile jucate'}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Închide calendarul"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-black/35 text-[#C8B998] transition-colors hover:border-[#F5C542]/45 hover:text-white active:scale-95"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Body */}
            <div data-allow-scroll="true" className="overflow-y-auto overscroll-contain p-4">
              {loading && !archive ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <Loader2 className="h-7 w-7 animate-spin text-[#F5C542]" />
                  <p className="mt-2.5 text-xs font-semibold text-[#C8B998]/80">
                    Se încarcă calendarul...
                  </p>
                </div>
              ) : error ? (
                <div className="rounded-2xl border border-rose-500/35 bg-rose-950/45 px-4 py-6 text-center text-xs font-semibold text-rose-200">
                  {error}
                </div>
              ) : (
                <>
                  {/* Month Navigation */}
                  <div className="mb-3 flex items-center justify-between">
                    <button
                      type="button"
                      disabled={!canPrevMonth}
                      onClick={() => shiftMonth(-1)}
                      aria-label="Luna anterioară"
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-black/35 text-[#FCE38A] transition-colors hover:border-[#F5C542]/45 disabled:opacity-25 active:scale-90"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    <span className="font-royal text-sm font-extrabold tracking-[0.12em] text-[#FFF4C2] uppercase">
                      {RO_MONTHS[viewMonth]} {viewYear}
                    </span>

                    <button
                      type="button"
                      disabled={!canNextMonth}
                      onClick={() => shiftMonth(1)}
                      aria-label="Luna următoare"
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-black/35 text-[#FCE38A] transition-colors hover:border-[#F5C542]/45 disabled:opacity-25 active:scale-90"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Weekday Labels (Mon-Sun) */}
                  <div className="mb-1.5 grid grid-cols-7 gap-1.5 text-center">
                    {WEEKDAYS.map((w, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] font-extrabold uppercase tracking-wider text-[#C8B998]/55"
                      >
                        {w}
                      </span>
                    ))}
                  </div>

                  {/* Calendar Grid */}
                  <div className="grid grid-cols-7 gap-1.5">
                    {cells.map((cell) => {
                      if (cell.blank) {
                        return <div key={cell.key} className="aspect-square" />;
                      }

                      const isSelected = activeDateKey === cell.dateKey;
                      const styleByKind: Record<DailyCalendarDayKind, string> = {
                        live_win:
                          'border-emerald-400/65 bg-emerald-500/22 text-emerald-100 hover:bg-emerald-500/32',
                        live_loss:
                          'border-rose-400/60 bg-rose-500/22 text-rose-100 hover:bg-rose-500/32',
                        archive_win:
                          'border-slate-400/45 bg-slate-400/18 text-slate-200 hover:bg-slate-400/28',
                        archive_loss:
                          'border-slate-400/45 bg-slate-400/18 text-slate-200 hover:bg-slate-400/28',
                        unplayed:
                          'border-[#F5C542]/55 bg-[#F5C542]/16 text-[#FCE38A] hover:bg-[#F5C542]/28',
                        disabled:
                          'border-white/[0.04] bg-black/20 text-[#C8B998]/22 cursor-default',
                      };

                      const isDisabled = cell.kind === 'disabled' || loading;

                      return (
                        <button
                          key={cell.key}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => {
                            if (cell.kind === 'disabled') return;
                            onSelectDay({
                              dateKey: cell.dateKey,
                              kind: cell.kind,
                              isToday: cell.isToday,
                            });
                          }}
                          className={`relative flex aspect-square flex-col items-center justify-center rounded-xl border text-xs sm:text-sm font-extrabold tabular-nums transition-all ${
                            styleByKind[cell.kind]
                          } ${!isDisabled ? 'active:scale-90' : ''} ${
                            cell.isToday
                              ? 'ring-2 ring-[#FCE38A] ring-offset-1 ring-offset-[#140A24]'
                              : isSelected
                                ? 'ring-2 ring-white/70 ring-offset-1 ring-offset-[#140A24]'
                                : ''
                          }`}
                        >
                          <span className="leading-none">{cell.day}</span>
                          {cell.isToday && (
                            <span className="mt-0.5 text-[7.5px] font-black uppercase leading-none tracking-wider text-[#FFF4C2]">
                              AZI
                            </span>
                          )}
                          {(cell.kind === 'archive_win' || cell.kind === 'archive_loss') && (
                            <span
                              className={`absolute top-1 right-1 h-1.5 w-1.5 rounded-full ${
                                cell.kind === 'archive_win' ? 'bg-emerald-400' : 'bg-rose-400'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Compact Legend */}
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 border-t border-white/8 pt-3 text-[10.5px] font-bold text-[#C8B998]/85">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full border border-emerald-400/80 bg-emerald-500/45" />
                      Ghicit
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full border border-rose-400/80 bg-rose-500/45" />
                      Ratat
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full border border-slate-400/75 bg-slate-400/35" />
                      Reluare
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full border border-[#F5C542]/80 bg-[#F5C542]/40" />
                      Nejucată
                    </span>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
