import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Crown,
  Disc3,
  Flame,
  Square,
  Zap,
} from 'lucide-react';
import type { PublicRoomSnapshot } from '@regele/shared';
import { PlayerAvatar } from './PlayerAvatar.js';

interface RevealScreenProps {
  room: PublicRoomSnapshot;
  clockOffsetMs: number;
  onNextRound: () => void;
  onEndGame: () => void;
}

export function RevealScreen({
  room,
  clockOffsetMs,
  onNextRound,
  onEndGame,
}: RevealScreenProps) {
  const reveal = room.reveal;
  const self = room.players.find((p) => p.id === room.selfPlayerId);
  const isHost = Boolean(self?.isHost);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [remainingMs, setRemainingMs] = useState(() =>
    reveal ? Math.max(0, reveal.nextRoundAt - (Date.now() + clockOffsetMs)) : 5000
  );

  useEffect(() => {
    if (!confirmEnd) return;
    const t = setTimeout(() => setConfirmEnd(false), 3000);
    return () => clearTimeout(t);
  }, [confirmEnd]);

  useEffect(() => {
    if (!reveal) return;
    const tick = () => {
      setRemainingMs(Math.max(0, reveal.nextRoundAt - (Date.now() + clockOffsetMs)));
    };
    tick();
    const id = setInterval(tick, 50);
    return () => clearInterval(id);
  }, [reveal, clockOffsetMs]);

  if (!reveal) return null;

  const secsLeft = Math.ceil(remainingMs / 1000);
  const totalMs = reveal.revealDurationMs || 5000;
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col justify-between px-4 pb-5 pt-3">
      <div>
        <div
          className={`mb-2.5 flex items-center justify-between gap-2 ${
            room.round?.shouldPlayAudio ? 'pr-24' : 'pr-12'
          }`}
        >
          <span className="flex h-9 items-center rounded-xl border border-[#F5C542]/30 bg-[#F5C542]/10 px-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#FCE38A]">
            Runda {reveal.roundNumber}/{reveal.totalRounds}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm font-semibold text-[#C8B998]/75 tabular-nums">
              {reveal.isFinalRound ? `Podium ${secsLeft}s` : `${secsLeft}s`}
            </span>
            {isHost && (
              <button
                type="button"
                onClick={() => {
                  if (!confirmEnd) {
                    setConfirmEnd(true);
                    return;
                  }
                  setConfirmEnd(false);
                  onEndGame();
                }}
                className={`flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition-all active:scale-95 ${
                  confirmEnd
                    ? 'border-rose-400 bg-rose-600/90 text-white'
                    : 'border-white/12 bg-black/40 text-[#C8B998]/85 hover:border-rose-400/50 hover:text-rose-200'
                }`}
              >
                <Square className="h-3 w-3 fill-current" />
                {confirmEnd ? 'Sigur?' : 'Încheie'}
              </button>
            )}
          </div>
        </div>

        {/* Sleek 24K Gold Reveal Timer Bar */}
        <div className="mb-3.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#C98A12] via-[#F5C542] to-[#FCE38A] transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Clean Song Reveal Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="card-royal-glow mb-4 rounded-3xl p-4"
        >
          <div className="flex items-center gap-4">
            {reveal.coverUrl ? (
              <img
                src={reveal.coverUrl}
                alt={reveal.songTitle}
                className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 rounded-2xl border border-[#F5C542]/45 object-cover shadow-lg shadow-black/60"
              />
            ) : (
              <div className="flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center rounded-2xl border border-[#F5C542]/40 bg-black/50">
                <Disc3 className="h-9 w-9 text-[#F5C542]" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <h2 className="text-lg sm:text-xl font-extrabold leading-snug text-[#FBF7EE]">
                {reveal.songTitle}
              </h2>
              <p className="mt-0.5 text-sm font-semibold text-[#FCE38A]/90">
                {reveal.artistDisplay}
              </p>
              {reveal.releaseYear && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] font-bold text-[#E6D5A9]/80">
                    {reveal.releaseYear}
                  </span>
                </div>
              )}
            </div>
          </div>
        </motion.div>

        {/* Minimal Scoreboard with Live Rank Movement Arrows */}
        <div className="card-royal rounded-3xl p-3.5">
          <div className="space-y-1.5">
            {reveal.roundResults.map((res, idx) => (
              <motion.div
                key={res.playerId}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.04 }}
                className={`flex items-center justify-between rounded-2xl border px-3 py-2 ${
                  res.guessed
                    ? 'border-emerald-400/30 bg-emerald-950/30'
                    : 'border-white/6 bg-black/25 opacity-65'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-5 text-center text-xs font-extrabold text-[#E6D5A9]/70">
                    #{res.rank}
                  </span>
                  <PlayerAvatar
                    avatar={res.avatar}
                    size={36}
                    crown={res.rank === 1 && res.totalScore > 0}
                    ringClassName={
                      res.rank === 1 && res.totalScore > 0
                        ? 'border-2 border-[#F5C542]'
                        : 'border-[#F5C542]/40'
                    }
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-[#FBF7EE]">
                        {res.playerName}
                      </span>
                      {res.isFirst && <Zap className="h-3 w-3 text-[#F5C542]" />}
                      {res.streakBonus > 0 && <Flame className="h-3 w-3 text-orange-400" />}
                    </div>
                    <div className="text-[11px] text-[#C8B998]/70">
                      {res.guessed && res.timeMs !== null
                        ? `${(res.timeMs / 1000).toFixed(1)}s`
                        : '—'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {res.rankDelta !== 0 && (
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                        res.rankDelta > 0
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {res.rankDelta > 0 ? (
                        <ArrowUp className="h-2.5 w-2.5" />
                      ) : (
                        <ArrowDown className="h-2.5 w-2.5" />
                      )}
                      {Math.abs(res.rankDelta)}
                    </span>
                  )}

                  <div className="text-right">
                    <div
                      className={`text-sm font-extrabold ${
                        res.pointsEarned > 0 ? 'text-emerald-300' : 'text-[#C8B998]/40'
                      }`}
                    >
                      {res.pointsEarned > 0 ? `+${res.pointsEarned}` : '0'}
                    </div>
                    <div className="text-[10px] font-semibold text-[#E6D5A9]/65">
                      {res.totalScore.toLocaleString('ro-RO')}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {isHost && (
        <button
          type="button"
          onClick={onNextRound}
          className="btn-gold-24k mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold uppercase tracking-widest"
        >
          {reveal.isFinalRound ? (
            <>
              <Crown className="h-4.5 w-4.5" />
              Vezi Podiumul
            </>
          ) : (
            <>
              Continuă
              <ArrowRight className="h-4.5 w-4.5" />
            </>
          )}
        </button>
      )}
    </div>
  );
}
