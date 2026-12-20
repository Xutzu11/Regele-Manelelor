import { AlertTriangle, Flag, Music, Trophy, Users } from 'lucide-react';
import type { AdminOverviewResponse } from '@regele/shared';

interface AdminOverviewTabProps {
  overview: AdminOverviewResponse | null;
  reportCounts: { open: number; resolved: number; total: number };
  onOpenReports: () => void;
  onOpenCatalog: () => void;
  onOpenLive: () => void;
}

export function AdminOverviewTab({
  overview,
  reportCounts,
  onOpenReports,
  onOpenCatalog,
  onOpenLive,
}: AdminOverviewTabProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card-royal-glow rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#C8B998]/75">
            <span className="text-[11px] font-bold uppercase tracking-wider">Deschise</span>
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-rose-300">{reportCounts.open}</div>
          <div className="text-[11px] text-[#C8B998]/60">{reportCounts.resolved} rezolvate</div>
        </div>

        <div className="card-royal-glow rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#C8B998]/75">
            <span className="text-[11px] font-bold uppercase tracking-wider">Online acum</span>
            <Users className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-emerald-300">
            {overview?.live.connectedPlayers ?? 0}
          </div>
          <div className="text-[11px] text-[#C8B998]/60">
            {overview?.live.activeRooms ?? 0} camere active
          </div>
        </div>

        <div className="card-royal-glow rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#C8B998]/75">
            <span className="text-[11px] font-bold uppercase tracking-wider">Zilnică azi</span>
            <Trophy className="h-4 w-4 text-[#F5C542]" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-[#FCE38A]">
            {overview?.daily.stats.totalPlayers ?? 0}
          </div>
          <div className="text-[11px] text-[#C8B998]/60">
            {overview?.daily.stats.guessRatePct ?? 0}% au ghicit
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCatalog}
          className="card-royal-glow rounded-2xl p-4 text-left transition-all hover:border-[#F5C542]/60"
        >
          <div className="flex items-center justify-between text-[#C8B998]/75">
            <span className="text-[11px] font-bold uppercase tracking-wider">Catalog</span>
            <Music className="h-4 w-4 text-purple-300" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-[#FBF7EE]">
            {(overview?.catalog.totalSongs ?? 0).toLocaleString('ro-RO')}
          </div>
          <div className="text-[11px] text-[#C8B998]/60">
            {overview?.catalog.artistPlaylists ?? 0} artiști
          </div>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onOpenReports}
          className="card-royal-glow flex items-center justify-between rounded-3xl p-5 text-left transition-all hover:border-[#F5C542]/60 active:scale-[0.99]"
        >
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/15 text-rose-300">
              <Flag className="h-5 w-5" />
            </span>
            <div>
              <div className="text-sm font-extrabold text-[#FBF7EE]">Probleme raportate</div>
              <div className="text-xs text-[#C8B998]/75">
                {reportCounts.open > 0
                  ? `${reportCounts.open} raportări noi de verificat`
                  : 'Nicio problemă deschisă momentan'}
              </div>
            </div>
          </div>
          <span className="rounded-xl border border-rose-400/35 bg-rose-950/50 px-3 py-1 text-xs font-black text-rose-200">
            {reportCounts.open}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenLive}
          className="card-royal-glow flex items-center justify-between rounded-3xl p-5 text-left transition-all hover:border-[#F5C542]/60 active:scale-[0.99]"
        >
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#F5C542]/40 bg-[#F5C542]/15 text-[#FCE38A]">
              <Trophy className="h-5 w-5" />
            </span>
            <div>
              <div className="text-sm font-extrabold text-[#FBF7EE]">Live & Maneaua Zilei</div>
              <div className="text-xs text-[#C8B998]/75">
                {overview?.daily.songTitle
                  ? `${overview.daily.songArtist} — ${overview.daily.songTitle}`
                  : 'Camere active și clasamentul zilei'}
              </div>
            </div>
          </div>
          <span className="rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/12 px-3 py-1 text-xs font-black text-[#FCE38A]">
            Ziua #{overview?.daily.dayNumber ?? '-'}
          </span>
        </button>
      </div>
    </div>
  );
}
