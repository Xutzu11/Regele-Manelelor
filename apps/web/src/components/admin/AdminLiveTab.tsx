import { Database, Trophy, Users } from 'lucide-react';
import type { AdminOverviewResponse } from '@regele/shared';
import { formatAvgSeconds, formatSeconds } from '../../lib/formatters.js';

interface AdminLiveTabProps {
  overview: AdminOverviewResponse;
}

export function AdminLiveTab({ overview }: AdminLiveTabProps) {
  return (
    <div className="space-y-4">
      <div className="card-royal-glow rounded-3xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-4.5 w-4.5 text-[#F5C542]" />
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#FCE38A]">
              Maneaua Zilei · Ziua #{overview.daily.dayNumber} ({overview.daily.dateKey})
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/40 px-2.5 py-0.5 text-[11px] text-[#C8B998]">
            <Database className="h-3 w-3 text-[#F5C542]" />
            {overview.storageBackend}
          </span>
        </div>

        <div className="mb-3 rounded-2xl border border-[#F5C542]/25 bg-black/40 px-4 py-3">
          <div className="text-sm font-extrabold text-[#FBF7EE]">
            {overview.daily.songArtist} — {overview.daily.songTitle}
          </div>
          <div className="mt-1 text-xs text-[#C8B998]/80">
            {overview.daily.stats.totalPlayers} jucători · {overview.daily.stats.guessedCount} au
            ghicit ({overview.daily.stats.guessRatePct}%)
            {overview.daily.stats.avgTimeMs
              ? ` · Medie ${formatAvgSeconds(overview.daily.stats.avgTimeMs)}`
              : ''}
          </div>
        </div>

        {overview.daily.top5.length > 0 && (
          <div className="space-y-1.5">
            {overview.daily.top5.map((entry) => (
              <div
                key={`${entry.rank}-${entry.playerName}`}
                className="flex items-center justify-between rounded-xl border border-white/8 bg-black/30 px-3 py-2 text-xs"
              >
                <span className="font-bold text-[#FBF7EE]">
                  #{entry.rank} {entry.playerName}
                </span>
                <span className="font-mono font-bold text-[#FCE38A]">
                  {formatSeconds(entry.timeMs)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card-royal-glow rounded-3xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4.5 w-4.5 text-emerald-400" />
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#FBF7EE]">
              Camere Multiplayer Live ({overview.live.activeRooms})
            </h2>
          </div>
          <span className="text-xs font-semibold text-emerald-300">
            {overview.live.connectedPlayers} jucători conectați
          </span>
        </div>

        {overview.live.rooms.length === 0 ? (
          <p className="text-xs text-[#C8B998]/70">Nicio cameră activă în acest moment.</p>
        ) : (
          <div className="space-y-2">
            {overview.live.rooms.map((r) => (
              <div
                key={r.code}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-royal rounded-lg border border-[#F5C542]/40 bg-[#F5C542]/15 px-2.5 py-1 text-xs font-black tracking-widest text-[#FCE38A]">
                    {r.code}
                  </span>
                  <span className="font-bold uppercase text-[#E6D5A9]">{r.phase}</span>
                  {r.currentRound > 0 && (
                    <span className="text-[#C8B998]/75">
                      Runda {r.currentRound}/{r.roundsCount}
                    </span>
                  )}
                </div>
                <div className="text-[#C8B998]">
                  {r.connectedCount}/{r.playerCount} jucători · {r.difficulty}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
