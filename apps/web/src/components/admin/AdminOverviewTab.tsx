import { AlertTriangle, Flag, Gamepad2, Music, Trophy, Users } from 'lucide-react';
import type { AdminOverviewResponse } from '@regele/shared';

interface AdminOverviewTabProps {
  overview: AdminOverviewResponse | null;
  reportCounts: { open: number; resolved: number; total: number };
  onOpenReports: () => void;
  onOpenCatalog: () => void;
  onOpenDaily: () => void;
  onOpenGames: () => void;
}

export function AdminOverviewTab({
  overview,
  reportCounts,
  onOpenReports,
  onOpenCatalog,
  onOpenDaily,
  onOpenGames,
}: AdminOverviewTabProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={onOpenReports}
          className="card-royal-glow rounded-2xl p-4 text-left transition-all hover:border-[#F5C542]/60"
        >
          <div className="flex items-center justify-between text-[#C8B998]/75">
            <span className="text-[11px] font-bold uppercase tracking-wider">Deschise</span>
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-rose-300 tabular-nums">
            {reportCounts.open}
          </div>
          <div className="text-[11px] text-[#C8B998]/60">{reportCounts.resolved} rezolvate</div>
        </button>

        <button
          type="button"
          onClick={onOpenGames}
          className="card-royal-glow rounded-2xl p-4 text-left transition-all hover:border-[#F5C542]/60"
        >
          <div className="flex items-center justify-between text-[#C8B998]/75">
            <span className="text-[11px] font-bold uppercase tracking-wider">Online acum</span>
            <Users className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-emerald-300 tabular-nums">
            {overview?.live.connectedPlayers ?? 0}
          </div>
          <div className="text-[11px] text-[#C8B998]/60">
            {overview?.live.activeRooms ?? 0} camere active
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenGames}
          className="card-royal-glow rounded-2xl p-4 text-left transition-all hover:border-[#F5C542]/60"
        >
          <div className="flex items-center justify-between text-[#C8B998]/75">
            <span className="text-[11px] font-bold uppercase tracking-wider">Jocuri</span>
            <Gamepad2 className="h-4 w-4 text-sky-300" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-sky-200 tabular-nums">
            {overview?.completedGames.total ?? 0}
          </div>
          <div className="text-[11px] text-[#C8B998]/60">
            {overview?.completedGames.today ?? 0} azi
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenDaily}
          className="card-royal-glow rounded-2xl p-4 text-left transition-all hover:border-[#F5C542]/60"
        >
          <div className="flex items-center justify-between text-[#C8B998]/75">
            <span className="text-[11px] font-bold uppercase tracking-wider">Zilnică azi</span>
            <Trophy className="h-4 w-4 text-[#F5C542]" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-[#FCE38A] tabular-nums">
            {overview?.daily.stats.totalPlayers ?? 0}
          </div>
          <div className="text-[11px] text-[#C8B998]/60">
            {overview?.daily.stats.guessRatePct ?? 0}% au ghicit
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenCatalog}
          className="card-royal-glow col-span-2 sm:col-span-1 rounded-2xl p-4 text-left transition-all hover:border-[#F5C542]/60"
        >
          <div className="flex items-center justify-between text-[#C8B998]/75">
            <span className="text-[11px] font-bold uppercase tracking-wider">Catalog</span>
            <Music className="h-4 w-4 text-purple-300" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-[#FBF7EE] tabular-nums">
            {(overview?.catalog.totalSongs ?? 0).toLocaleString('ro-RO')}
          </div>
          <div className="text-[11px] text-[#C8B998]/60">
            {overview?.catalog.artistPlaylists ?? 0} artiști
          </div>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={onOpenDaily}
          className="card-royal-glow flex items-center justify-between rounded-3xl p-4 text-left transition-all hover:border-[#F5C542]/60 active:scale-[0.99]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#F5C542]/40 bg-[#F5C542]/15 text-[#FCE38A]">
              <Trophy className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#FBF7EE]">Maneaua Zilei</div>
              <div className="truncate text-xs text-[#C8B998]/75">
                {overview?.daily.songTitle
                  ? `${overview.daily.songArtist} — ${overview.daily.songTitle}`
                  : 'Cine a ghicit, ratat și reluări'}
              </div>
            </div>
          </div>
          <span className="shrink-0 rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/12 px-2.5 py-1 text-xs font-black text-[#FCE38A]">
            #{overview?.daily.dayNumber ?? '-'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenGames}
          className="card-royal-glow flex items-center justify-between rounded-3xl p-4 text-left transition-all hover:border-[#F5C542]/60 active:scale-[0.99]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
              <Gamepad2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#FBF7EE]">Jocuri & Live</div>
              <div className="truncate text-xs text-[#C8B998]/75">
                Istoric meciuri finalizate și camere live
              </div>
            </div>
          </div>
          <span className="shrink-0 rounded-xl border border-sky-400/35 bg-sky-500/12 px-2.5 py-1 text-xs font-black text-sky-200 tabular-nums">
            {overview?.completedGames.total ?? 0}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenReports}
          className="card-royal-glow flex items-center justify-between rounded-3xl p-4 text-left transition-all hover:border-[#F5C542]/60 active:scale-[0.99]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/15 text-rose-300">
              <Flag className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#FBF7EE]">Probleme</div>
              <div className="truncate text-xs text-[#C8B998]/75">
                {reportCounts.open > 0
                  ? `${reportCounts.open} raportări noi`
                  : 'Nicio problemă deschisă'}
              </div>
            </div>
          </div>
          <span className="shrink-0 rounded-xl border border-rose-400/35 bg-rose-950/50 px-2.5 py-1 text-xs font-black text-rose-200 tabular-nums">
            {reportCounts.open}
          </span>
        </button>
      </div>
    </div>
  );
}
