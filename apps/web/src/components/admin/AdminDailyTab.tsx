import { Calendar, CheckCircle2, ChevronLeft, ChevronRight, History, Loader2, Trophy, XCircle } from 'lucide-react';
import type { AdminDailyDetailsResponse, AdminDailyPlayerAttempt } from '@regele/shared';
import { PlayerAvatar } from '../PlayerAvatar.js';
import { formatRoDate, formatSeconds, formatShortRoDate } from '../../lib/formatters.js';

interface AdminDailyTabProps {
  data: AdminDailyDetailsResponse | null;
  loading: boolean;
  onSelectDate: (dateKey: string) => void;
}

function formatRoClock(iso: string, includeDate = false): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('ro-RO', {
      timeZone: 'Europe/Bucharest',
      ...(includeDate ? { day: '2-digit', month: 'short' } : {}),
      hour: '2-digit',
      minute: '2-digit',
    }).format(dt);
  } catch {
    return iso.slice(11, 16);
  }
}

function PlayerAttemptList({
  title,
  count,
  items,
  emptyText,
  tone,
  showDateInTime = false,
}: {
  title: string;
  count: number;
  items: AdminDailyPlayerAttempt[];
  emptyText: string;
  tone: 'emerald' | 'rose' | 'archive_win' | 'archive_loss';
  showDateInTime?: boolean;
}) {
  const headerTone =
    tone === 'emerald'
      ? 'text-emerald-300 border-emerald-400/30 bg-emerald-500/12'
      : tone === 'rose'
        ? 'text-rose-300 border-rose-400/30 bg-rose-500/12'
        : tone === 'archive_win'
          ? 'text-[#FCE38A] border-[#F5C542]/30 bg-[#F5C542]/10'
          : 'text-slate-300 border-slate-400/25 bg-slate-500/10';

  const Icon = tone === 'emerald' || tone === 'archive_win' ? CheckCircle2 : XCircle;

  return (
    <div className="rounded-2xl border border-white/10 bg-black/35 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex h-6 w-6 items-center justify-center rounded-lg border ${headerTone}`}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#FBF7EE]">
            {title}
          </h3>
        </div>
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-black tabular-nums ${headerTone}`}
        >
          {count}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-white/6 bg-black/25 px-3 py-4 text-center text-xs text-[#C8B998]/60">
          {emptyText}
        </p>
      ) : (
        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
          {items.map((item, idx) => (
            <div
              key={`${item.playerName}-${item.createdAt}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-black/35 px-3 py-2 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2">
                <PlayerAvatar
                  avatar={item.avatar}
                  size={26}
                  ringClassName="border border-white/15"
                />
                <span className="truncate font-bold text-[#FBF7EE]">{item.playerName}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {item.guessed && item.timeMs !== null && (
                  <span className="rounded-lg bg-[#F5C542]/18 px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#FCE38A] tabular-nums">
                    {formatSeconds(item.timeMs)}
                  </span>
                )}
                <span className="text-[10.5px] font-medium text-[#C8B998]/65 tabular-nums">
                  {formatRoClock(item.createdAt, showDateInTime)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminDailyTab({ data, loading, onSelectDate }: AdminDailyTabProps) {
  if (!data) {
    return (
      <div className="card-royal-glow flex items-center justify-center rounded-3xl p-10 text-xs font-bold text-[#C8B998]/75">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#F5C542]" />
        Se încarcă statisticile Maneaua Zilei...
      </div>
    );
  }

  const currentIdx = data.availableDays.findIndex((d) => d.dateKey === data.dateKey);
  const newerDay = currentIdx > 0 ? data.availableDays[currentIdx - 1] : null;
  const olderDay =
    currentIdx >= 0 && currentIdx < data.availableDays.length - 1
      ? data.availableDays[currentIdx + 1]
      : null;

  const liveTotal = data.liveGuessed.length + data.liveMissed.length;
  const archiveTotal = data.archiveGuessed.length + data.archiveMissed.length;
  const liveRate = liveTotal > 0 ? Math.round((data.liveGuessed.length / liveTotal) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Header + Day Picker */}
      <div className="card-royal-glow rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl border border-[#F5C542]/45 bg-[#F5C542]/15 text-[#FCE38A]">
              <Trophy className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#FCE38A]">
                Maneaua Zilei · #{data.dayNumber}
              </h2>
              <p className="text-xs text-[#C8B998]/75">{formatRoDate(data.dateKey)}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!olderDay || loading}
              onClick={() => olderDay && onSelectDate(olderDay.dateKey)}
              aria-label="Ziua anterioară"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-black/40 text-[#FCE38A] transition-colors hover:border-[#F5C542]/50 disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="relative flex items-center">
              <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#F5C542]" />
              <select
                value={data.dateKey}
                disabled={loading}
                onChange={(e) => onSelectDate(e.target.value)}
                className="h-9 rounded-xl border border-[#F5C542]/35 bg-[#140B24] pl-8 pr-3 text-xs font-bold text-[#FBF7EE] focus:border-[#F5C542] focus:outline-none"
              >
                {data.availableDays.map((d, idx) => (
                  <option key={d.dateKey} value={d.dateKey}>
                    #{d.dayNumber} · {formatShortRoDate(d.dateKey)}
                    {idx === 0 ? ' (Azi)' : ''} — {d.liveTotal} live
                    {d.archiveTotal > 0 ? `, ${d.archiveTotal} rel.` : ''}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={!newerDay || loading}
              onClick={() => newerDay && onSelectDate(newerDay.dateKey)}
              aria-label="Ziua următoare"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-black/40 text-[#FCE38A] transition-colors hover:border-[#F5C542]/50 disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Song Info + Compact KPI Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5C542]/22 bg-black/40 px-4 py-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#C8B998]/60">
              Piesa zilei
            </div>
            <div className="text-sm font-extrabold text-[#FBF7EE]">
              {data.songArtist && data.songTitle
                ? `${data.songArtist} — ${data.songTitle}`
                : 'Se determină la prima accesare'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
            <span className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-1 text-emerald-200">
              Live: {data.liveGuessed.length}/{liveTotal} ({liveRate}%)
            </span>
            <span className="inline-flex items-center gap-1 rounded-xl border border-slate-400/30 bg-slate-500/12 px-2.5 py-1 text-slate-200">
              <History className="h-3 w-3" />
              Reluări: {data.archiveGuessed.length}/{archiveTotal}
            </span>
            {loading && <Loader2 className="h-4 w-4 animate-spin text-[#F5C542]" />}
          </div>
        </div>
      </div>

      {/* Live Players (played on the actual day) */}
      <div className="card-royal-glow rounded-3xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#FCE38A]">
            Jucat Live în ziua #{data.dayNumber} ({liveTotal})
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <PlayerAttemptList
            title="Au ghicit"
            count={data.liveGuessed.length}
            items={data.liveGuessed}
            emptyText="Nimeni nu a ghicit live în această zi."
            tone="emerald"
          />
          <PlayerAttemptList
            title="Nu au ghicit"
            count={data.liveMissed.length}
            items={data.liveMissed}
            emptyText="Niciun jucător nu a ratat live în această zi."
            tone="rose"
          />
        </div>
      </div>

      {/* Archive Replays (played on a later date via Calendar) */}
      <div className="card-royal-glow rounded-3xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-slate-300" />
            <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-200">
              Jucat în Reluare / Arhivă ({archiveTotal})
            </h3>
          </div>
          <span className="text-[11px] text-[#C8B998]/60">
            Separat de clasamentul oficial al zilei
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <PlayerAttemptList
            title="Reluare — Au ghicit"
            count={data.archiveGuessed.length}
            items={data.archiveGuessed}
            emptyText="Nicio reluare ghicită încă pentru această zi."
            tone="archive_win"
            showDateInTime
          />
          <PlayerAttemptList
            title="Reluare — Nu au ghicit"
            count={data.archiveMissed.length}
            items={data.archiveMissed}
            emptyText="Nicio reluare ratată încă pentru această zi."
            tone="archive_loss"
            showDateInTime
          />
        </div>
      </div>
    </div>
  );
}
