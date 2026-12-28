import { Calendar, Crown, Flame, Gamepad2, GlassWater, Loader2, Sparkles, Trophy, Users } from 'lucide-react';
import type {
  AdminCompletedGameRecord,
  AdminGamesStatsResponse,
  AdminLiveRoomSummary,
} from '@regele/shared';

interface AdminGamesTabProps {
  stats: AdminGamesStatsResponse | null;
  liveRooms: AdminLiveRoomSummary[];
  connectedPlayers: number;
  loading: boolean;
}

function formatModeBadge(game: AdminCompletedGameRecord): { label: string; className: string } {
  if (game.gameMode === 'classic') {
    return {
      label: 'Clasic',
      className: 'border-[#F5C542]/45 bg-[#F5C542]/15 text-[#FCE38A]',
    };
  }
  if (game.gameMode === 'chaotic') {
    return {
      label: 'Suprem',
      className: 'border-purple-400/45 bg-purple-500/18 text-purple-200',
    };
  }
  if (game.partyDrinkMode === 'points') {
    return {
      label: 'Party fără alcool',
      className: 'border-sky-400/45 bg-sky-500/18 text-sky-200',
    };
  }
  return {
    label: 'Party cu alcool',
    className: 'border-amber-400/45 bg-amber-500/18 text-amber-200',
  };
}

function formatCompletedAt(ms: number): string {
  const dt = new Date(ms);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('ro-RO', {
      timeZone: 'Europe/Bucharest',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(dt);
  } catch {
    return dt.toISOString().slice(0, 16);
  }
}

export function AdminGamesTab({
  stats,
  liveRooms,
  connectedPlayers,
  loading,
}: AdminGamesTabProps) {
  return (
    <div className="space-y-4">
      {/* Live Active Rooms Strip */}
      <div className="card-royal-glow rounded-3xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4.5 w-4.5 text-emerald-400" />
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#FBF7EE]">
              Camere Live Acum ({liveRooms.length})
            </h2>
          </div>
          <span className="text-xs font-semibold text-emerald-300">
            {connectedPlayers} jucători conectați
          </span>
        </div>

        {liveRooms.length === 0 ? (
          <p className="text-xs text-[#C8B998]/70">Nicio cameră activă în acest moment.</p>
        ) : (
          <div className="space-y-2">
            {liveRooms.map((r) => (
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

      {/* Completed Games KPIs */}
      {!stats ? (
        <div className="card-royal-glow flex items-center justify-center rounded-3xl p-10 text-xs font-bold text-[#C8B998]/75">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#F5C542]" />
          Se încarcă statisticile jocurilor...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="card-royal-glow rounded-2xl p-4">
              <div className="flex items-center justify-between text-[#C8B998]/75">
                <span className="text-[11px] font-bold uppercase tracking-wider">Finalizate</span>
                <Gamepad2 className="h-4 w-4 text-[#F5C542]" />
              </div>
              <div className="mt-1.5 text-2xl font-black text-[#FCE38A] tabular-nums">
                {stats.totalGames}
              </div>
              <div className="text-[11px] text-[#C8B998]/60">doar meciuri duse la capăt</div>
            </div>

            <div className="card-royal-glow rounded-2xl p-4">
              <div className="flex items-center justify-between text-[#C8B998]/75">
                <span className="text-[11px] font-bold uppercase tracking-wider">Azi</span>
                <Calendar className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-1.5 text-2xl font-black text-emerald-300 tabular-nums">
                {stats.todayGames}
              </div>
              <div className="text-[11px] text-[#C8B998]/60">
                {stats.last7DaysGames} în ultimele 7 zile
              </div>
            </div>

            <div className="card-royal-glow rounded-2xl p-4">
              <div className="flex items-center justify-between text-[#C8B998]/75">
                <span className="text-[11px] font-bold uppercase tracking-wider">Medie jucători</span>
                <Users className="h-4 w-4 text-sky-300" />
              </div>
              <div className="mt-1.5 text-2xl font-black text-[#FBF7EE] tabular-nums">
                {stats.avgPlayers}
              </div>
              <div className="text-[11px] text-[#C8B998]/60">persoane / meci</div>
            </div>

            <div className="card-royal-glow rounded-2xl p-4">
              <div className="flex items-center justify-between text-[#C8B998]/75">
                <span className="text-[11px] font-bold uppercase tracking-wider">Medie runde</span>
                <Trophy className="h-4 w-4 text-purple-300" />
              </div>
              <div className="mt-1.5 text-2xl font-black text-[#FBF7EE] tabular-nums">
                {stats.avgRounds}
              </div>
              <div className="text-[11px] text-[#C8B998]/60">runde / meci</div>
            </div>
          </div>

          {/* Breakdown by Mode */}
          <div className="card-royal-glow rounded-3xl p-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-[#F5C542]/25 bg-[#F5C542]/8 px-3 py-2.5">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#FCE38A]">
                  <Crown className="h-3.5 w-3.5" />
                  Clasic
                </span>
                <span className="font-black text-[#FBF7EE] tabular-nums">
                  {stats.byMode.classic}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-purple-400/25 bg-purple-500/10 px-3 py-2.5">
                <span className="inline-flex items-center gap-1.5 font-bold text-purple-200">
                  <Flame className="h-3.5 w-3.5" />
                  Suprem
                </span>
                <span className="font-black text-[#FBF7EE] tabular-nums">
                  {stats.byMode.chaotic}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2.5">
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-200">
                  <GlassWater className="h-3.5 w-3.5" />
                  Party alcool
                </span>
                <span className="font-black text-[#FBF7EE] tabular-nums">
                  {stats.byMode.partyDrinking}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-2.5">
                <span className="inline-flex items-center gap-1.5 font-bold text-sky-200">
                  <Sparkles className="h-3.5 w-3.5" />
                  Party puncte
                </span>
                <span className="font-black text-[#FBF7EE] tabular-nums">
                  {stats.byMode.partyPoints}
                </span>
              </div>
            </div>
          </div>

          {/* Recent Completed Matches Log */}
          <div className="card-royal-glow rounded-3xl p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gamepad2 className="h-4.5 w-4.5 text-[#F5C542]" />
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#FCE38A]">
                  Jocuri finalizate ({stats.recentGames.length})
                </h2>
              </div>
              {loading && <Loader2 className="h-4 w-4 animate-spin text-[#F5C542]" />}
            </div>

            {stats.recentGames.length === 0 ? (
              <p className="rounded-2xl border border-white/8 bg-black/30 px-4 py-6 text-center text-xs text-[#C8B998]/70">
                Niciun joc finalizat înregistrat încă. Meciurile apar aici automat când ajung pe podium.
              </p>
            ) : (
              <div className="space-y-2.5">
                {stats.recentGames.map((g) => {
                  const badge = formatModeBadge(g);
                  return (
                    <div
                      key={g.id}
                      className="rounded-2xl border border-white/10 bg-black/40 p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-extrabold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <span className="rounded-lg border border-white/10 bg-black/45 px-2 py-0.5 font-bold text-[#FBF7EE] tabular-nums">
                            {g.roundsPlayed} {g.roundsPlayed === 1 ? 'rundă' : 'runde'}
                          </span>
                          <span className="rounded-lg border border-white/10 bg-black/45 px-2 py-0.5 font-bold text-[#E6D5A9] tabular-nums">
                            {g.playerCount} {g.playerCount === 1 ? 'persoană' : 'persoane'}
                          </span>
                          {g.playlistLabel && (
                            <span className="truncate max-w-[200px] text-[11px] text-[#C8B998]/70">
                              · {g.playlistLabel}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-[#C8B998]/65 tabular-nums">
                          {formatCompletedAt(g.completedAt)}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {g.players.map((name, idx) => (
                          <span
                            key={`${g.id}-${idx}-${name}`}
                            className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-semibold text-[#FBF7EE]"
                          >
                            {name}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
