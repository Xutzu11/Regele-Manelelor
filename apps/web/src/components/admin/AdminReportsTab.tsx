import { CheckCircle2, Music, RotateCcw, Trash2 } from 'lucide-react';
import type { ProblemReportRecord, ReportCategory, ReportStatus } from '@regele/shared';

const CATEGORY_LABELS: Record<ReportCategory, { label: string; color: string }> = {
  not_manea: { label: 'Nu e manea', color: 'border-rose-400/45 bg-rose-950/60 text-rose-200' },
  audio_broken: { label: 'Audio defect', color: 'border-amber-400/45 bg-amber-950/60 text-amber-200' },
  wrong_title_or_match: { label: 'Titlu / răspuns', color: 'border-purple-400/45 bg-purple-950/60 text-purple-200' },
  ui_or_connection: { label: 'Bug / conexiune', color: 'border-sky-400/45 bg-sky-950/60 text-sky-200' },
  suggestion: { label: 'Sugestie', color: 'border-emerald-400/45 bg-emerald-950/60 text-emerald-200' },
  other_bug: { label: 'Altele', color: 'border-white/20 bg-white/10 text-[#E6D5A9]' },
};

const SCREEN_LABELS: Record<string, string> = {
  home: 'Acasă',
  lobby: 'Lobby',
  playing: 'În timpul piesei',
  reveal: 'După piesă (Reveal)',
  podium: 'Podium',
  daily: 'Maneaua Zilei',
};

function formatRoTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('ro-RO', {
      timeZone: 'Europe/Bucharest',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString('ro-RO');
  }
}

interface AdminReportsTabProps {
  reports: ProblemReportRecord[];
  reportCounts: { open: number; resolved: number; total: number };
  statusFilter: ReportStatus | 'all';
  categoryFilter: ReportCategory | 'all';
  actionBusyId: number | null;
  confirmDeleteId: number | null;
  onStatusFilterChange: (status: ReportStatus | 'all') => void;
  onCategoryFilterChange: (cat: ReportCategory | 'all') => void;
  onToggleResolve: (report: ProblemReportRecord) => void;
  onDeleteReport: (id: number) => void;
}

export function AdminReportsTab({
  reports,
  reportCounts,
  statusFilter,
  categoryFilter,
  actionBusyId,
  confirmDeleteId,
  onStatusFilterChange,
  onCategoryFilterChange,
  onToggleResolve,
  onDeleteReport,
}: AdminReportsTabProps) {
  return (
    <div className="space-y-3">
      <div className="card-royal-glow flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
        <div className="flex items-center gap-1.5">
          {(
            [
              ['open', `Deschise (${reportCounts.open})`],
              ['resolved', `Rezolvate (${reportCounts.resolved})`],
              ['all', `Toate (${reportCounts.total})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onStatusFilterChange(key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                statusFilter === key
                  ? 'border border-[#F5C542]/45 bg-[#F5C542]/20 text-[#FCE38A]'
                  : 'border border-white/10 bg-black/35 text-[#C8B998]/75 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => onCategoryFilterChange(e.target.value as ReportCategory | 'all')}
          className="rounded-xl border border-white/15 bg-black/50 px-3 py-1.5 text-xs font-bold text-[#E6D5A9] focus:border-[#F5C542] focus:outline-none"
        >
          <option value="all">Toate categoriile</option>
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>

      {reports.length === 0 ? (
        <div className="card-royal-glow flex flex-col items-center justify-center rounded-3xl py-12 text-center">
          <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-400/75" />
          <p className="text-sm font-bold text-[#FBF7EE]">Nicio problemă în filtrul curent</p>
          <p className="mt-0.5 text-xs text-[#C8B998]/65">Totul arată curat.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {reports.map((rep) => {
            const catInfo = CATEGORY_LABELS[rep.category] ?? CATEGORY_LABELS.other_bug;
            const isBusy = actionBusyId === rep.id;
            return (
              <div
                key={rep.id}
                className={`card-royal-glow rounded-2xl p-4 transition-opacity ${
                  rep.status === 'resolved' ? 'opacity-70' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-black text-[#C8B998]/55">#{rep.id}</span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${catInfo.color}`}
                    >
                      {catInfo.label}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        rep.status === 'open'
                          ? 'border-rose-400/40 bg-rose-950/40 text-rose-200'
                          : 'border-emerald-400/40 bg-emerald-950/40 text-emerald-200'
                      }`}
                    >
                      {rep.status === 'open' ? 'Deschis' : 'Rezolvat'}
                    </span>
                    <span className="text-[11px] font-semibold text-[#C8B998]/65">
                      · {SCREEN_LABELS[rep.contextScreen] || rep.contextScreen}
                      {rep.roomCode ? ` (${rep.roomCode})` : ''}
                    </span>
                  </div>

                  <span className="text-[11px] font-semibold text-[#C8B998]/60">
                    {formatRoTime(rep.createdAt)}
                  </span>
                </div>

                {(rep.songTitle || rep.songId) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-[#F5C542]/20 bg-black/40 px-3 py-2 text-xs">
                    <Music className="h-3.5 w-3.5 shrink-0 text-[#F5C542]" />
                    <span className="font-bold text-[#FCE38A]">
                      {rep.songArtist ? `${rep.songArtist} — ` : ''}
                      {rep.songTitle || 'Piesă necunoscută'}
                    </span>
                    {rep.songId && (
                      <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#C8B998]">
                        song_id: {rep.songId}
                      </span>
                    )}
                  </div>
                )}

                {rep.details && (
                  <p className="mt-2 rounded-xl border border-white/8 bg-black/30 px-3 py-2 text-xs text-[#FBF7EE]/90">
                    {rep.details}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-[#C8B998]/65">
                    {rep.reporterName ? `De la: ${rep.reporterName}` : 'Anonim'}
                    {rep.resolvedBy && rep.resolvedAt
                      ? ` · Rezolvat de ${rep.resolvedBy} (${formatRoTime(rep.resolvedAt)})`
                      : ''}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onToggleResolve(rep)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all active:scale-95 disabled:opacity-50 ${
                        rep.status === 'open'
                          ? 'border-emerald-400/45 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/70'
                          : 'border-amber-400/35 bg-amber-950/45 text-amber-200 hover:bg-amber-900/60'
                      }`}
                    >
                      {rep.status === 'open' ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Rezolvat
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" />
                          Redeschide
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDeleteReport(rep.id)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all active:scale-95 disabled:opacity-50 ${
                        confirmDeleteId === rep.id
                          ? 'border-rose-400 bg-rose-600 text-white'
                          : 'border-white/12 bg-black/40 text-[#C8B998]/75 hover:border-rose-400/45 hover:text-rose-200'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {confirmDeleteId === rep.id ? 'Sigur?' : ''}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
