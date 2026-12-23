import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Crown,
  Disc3,
  Flag,
  Flame,
  Square,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import { YEAR_SLIDER_MAX, YEAR_SLIDER_MIN, type PublicRoomSnapshot } from '@regele/shared';
import { PlayerAvatar } from './PlayerAvatar.js';
import { SocialRevealBlocks } from './game/SocialRevealBlocks.js';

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
    window.scrollTo(0, 0);
  }, [reveal?.roundNumber]);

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
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col justify-between px-4 pb-safe-5 pt-safe-3">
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

        {/* Continuă Versul: Real Missing Verse Card */}
        {reveal.lyricReveal && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="card-royal-glow mb-3 rounded-3xl border-[#F5C542]/55 px-4 py-3 text-center"
          >
            <p className="text-base sm:text-lg font-black leading-snug text-gold-24k">
              „{reveal.lyricReveal.missingLine}”
            </p>
          </motion.div>
        )}

        {/* Clean Song Reveal Card (hidden on social rounds that embed/replace the song info cleanly) */}
        {!reveal.duelReveal && !reveal.artistUniqueReveal && !reveal.rouletteReveal && !reveal.bluffReveal && (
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
        )}

        {/* Secret Taxă de Rege Reveal Summary (only shown if someone cast Taxă de Rege!) */}
        {reveal.taxEvents && reveal.taxEvents.length > 0 && (
          <div className="mb-3.5 space-y-1.5">
            {reveal.taxEvents.map((ev, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs sm:text-sm font-bold ${
                  ev.isBackfire
                    ? 'border-rose-400/45 bg-rose-950/45 text-rose-100'
                    : ev.isCycle
                      ? 'border-white/20 bg-white/[0.07] text-[#E6D5A9]'
                      : 'border-[#F5C542]/50 bg-[#F5C542]/14 text-[#FCE38A]'
                }`}
              >
                <Crown
                  className={`h-4 w-4 shrink-0 ${
                    ev.isBackfire
                      ? 'text-rose-300'
                      : ev.isCycle
                        ? 'text-white/60'
                        : 'text-[#F5C542]'
                  }`}
                />
                <span>{ev.summary}</span>
              </motion.div>
            ))}
          </div>
        )}

        {/* Social Party Round Breakdown (Nota Manelei, Duel, Zi o Manea, Bluff) */}
        <SocialRevealBlocks reveal={reveal} isPartyDrink={false} />

        {/* Year Slider Reveal Breakdown: Timeline Pin + Everyone's Guessed Year & Distance */}
        {reveal.yearGuesses && reveal.yearGuesses.length > 0 && reveal.releaseYear && (
          <div className="card-royal mb-3.5 rounded-3xl p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#E6D5A9]/80">
                <Calendar className="h-3.5 w-3.5 text-[#F5C542]" />
                Anul lansării
              </span>
              <span className="font-royal text-lg font-black tracking-wider text-gold-24k tabular-nums">
                {reveal.releaseYear}
              </span>
            </div>

            {/* Mini Visual Timeline with Real Year Gold Pin + Player Guess Markers */}
            {(() => {
              const span = YEAR_SLIDER_MAX - YEAR_SLIDER_MIN;
              const pctOf = (yr: number) =>
                Math.max(0, Math.min(100, ((yr - YEAR_SLIDER_MIN) / span) * 100));
              const realPct = pctOf(reveal.releaseYear);
              return (
                <div className="mb-3 px-1">
                  <div className="relative h-5 flex items-center">
                    <div className="h-1.5 w-full rounded-full bg-white/12" />
                    {reveal.yearGuesses.map((g) => (
                      <span
                        key={g.playerId}
                        style={{ left: `${pctOf(g.guessedYear)}%` }}
                        className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/80 ${
                          g.diff === 0
                            ? 'bg-emerald-300 shadow-[0_0_8px_#34d399]'
                            : Math.abs(g.diff) <= 3
                              ? 'bg-[#FCE38A]'
                              : 'bg-rose-400/80'
                        }`}
                      />
                    ))}
                    <span
                      style={{ left: `${realPct}%` }}
                      className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#FFF4C2] bg-[#F5C542] shadow-[0_0_12px_rgba(245,197,66,0.85)]"
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-bold text-[#C8B998]/55 tabular-nums">
                    <span>{YEAR_SLIDER_MIN}</span>
                    <span>{YEAR_SLIDER_MAX}</span>
                  </div>
                </div>
              );
            })()}

            <div className="space-y-1.5">
              {reveal.yearGuesses.map((g) => {
                const absDiff = Math.abs(g.diff);
                const diffLabel =
                  absDiff === 0
                    ? 'Exact!'
                    : `${g.diff > 0 ? '+' : '−'}${absDiff} ${absDiff === 1 ? 'an' : 'ani'}`;
                return (
                  <div
                    key={g.playerId}
                    className={`flex items-center justify-between rounded-2xl border px-3 py-1.5 ${
                      absDiff === 0
                        ? 'border-emerald-400/45 bg-emerald-950/35'
                        : absDiff <= 3
                          ? 'border-[#F5C542]/35 bg-[#F5C542]/10'
                          : 'border-white/8 bg-black/25'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PlayerAvatar avatar={g.avatar} size={24} ringClassName="border-white/25" />
                      <span className="truncate text-xs sm:text-sm font-bold text-[#FBF7EE]">
                        {g.playerName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-xs sm:text-sm font-extrabold text-[#FCE38A]">
                        {g.guessedYear}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          absDiff === 0
                            ? 'bg-emerald-400/25 text-emerald-200'
                            : absDiff <= 3
                              ? 'bg-[#F5C542]/20 text-[#FCE38A]'
                              : 'bg-white/10 text-[#C8B998]/75'
                        }`}
                      >
                        {diffLabel}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Multiple-Choice / True-False Breakdown: Show every option & who picked it! */}
        {reveal.optionVotes && reveal.optionVotes.length > 0 && (
          <div className="card-royal mb-3.5 rounded-3xl p-3">
            {reveal.roundType === 'true_false' && reveal.promptStatement && (
              <p className="mb-2.5 rounded-xl border border-[#F5C542]/20 bg-black/35 px-3 py-2 text-center text-xs sm:text-sm font-bold text-[#FCE38A]">
                {reveal.promptStatement}
              </p>
            )}
            <div className="space-y-1.5">
              {reveal.optionVotes.map((entry, idx) => {
                const hasVoters = entry.voters.length > 0;
                const isPass = Boolean(entry.isPass);
                const isTF = reveal.roundType === 'true_false';
                return (
                  <div
                    key={entry.option}
                    className={`rounded-2xl border px-3 py-2 transition-all ${
                      entry.isCorrect
                        ? 'border-emerald-400/50 bg-emerald-950/35 shadow-sm shadow-emerald-500/10'
                        : isPass
                          ? 'border-white/20 bg-white/[0.06]'
                          : hasVoters
                            ? 'border-rose-400/35 bg-rose-950/25'
                            : 'border-white/6 bg-black/20 opacity-45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold ${
                            entry.isCorrect
                              ? 'bg-emerald-400/25 text-emerald-200'
                              : isPass
                                ? 'bg-white/15 text-white/75'
                                : hasVoters
                                  ? 'bg-rose-400/20 text-rose-200'
                                  : 'bg-white/10 text-[#C8B998]/70'
                          }`}
                        >
                          {isPass ? (
                            <Flag className="h-3 w-3" />
                          ) : isTF ? (
                            entry.option === 'Adevărat' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )
                          ) : (
                            String.fromCharCode(65 + idx)
                          )}
                        </span>
                        <span
                          className={`truncate text-xs sm:text-sm font-bold ${
                            entry.isCorrect
                              ? 'text-emerald-100'
                              : isPass
                                ? 'text-white/80'
                                : 'text-[#FBF7EE]'
                          }`}
                        >
                          {entry.option}
                        </span>
                      </div>

                      {entry.isCorrect && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                      )}
                    </div>

                    {hasVoters && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-7">
                        {entry.voters.map((v) => (
                          <span
                            key={v.playerId}
                            className={`inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2 text-[11px] font-bold ${
                              entry.isCorrect
                                ? 'border-emerald-400/35 bg-emerald-950/60 text-emerald-100'
                                : isPass
                                  ? 'border-white/20 bg-white/10 text-white/80'
                                  : 'border-rose-400/30 bg-rose-950/55 text-rose-100'
                            }`}
                          >
                            <PlayerAvatar avatar={v.avatar} size={20} ringClassName="border-white/25" />
                            <span className="max-w-[96px] truncate">{v.playerName}</span>
                            {entry.isCorrect && v.timeMs !== null && (
                              <span className="font-mono text-[10px] text-emerald-300/85">
                                {(v.timeMs / 1000).toFixed(1)}s
                              </span>
                            )}
                            {!entry.isCorrect && !isPass && v.pointsEarned < 0 && (
                              <span className="font-mono text-[10px] text-rose-300">
                                {v.pointsEarned}
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Continuă Versul Unified Guesses + AI Score + Points Breakdown */}
        {reveal.lyricReveal ? (
          <div className="card-royal rounded-3xl p-3.5">
            <div className="space-y-2">
              {reveal.lyricReveal.guesses.map((g, idx) => {
                const res = reveal.roundResults.find((r) => r.playerId === g.playerId);
                const rank = res?.rank ?? idx + 1;
                const totalScore = res?.totalScore ?? g.pointsEarned;
                const rankDelta = res?.rankDelta ?? 0;
                const scoreTierClass =
                  g.aiScore >= 80
                    ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                    : g.aiScore >= 50
                      ? 'border-[#F5C542]/45 bg-[#F5C542]/18 text-[#FCE38A]'
                      : g.aiScore >= 25
                        ? 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                        : 'border-white/15 bg-white/[0.06] text-[#C8B998]/70';

                return (
                  <motion.div
                    key={g.playerId}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className={`rounded-2xl border px-3 py-2.5 ${
                      g.aiScore >= 80
                        ? 'border-emerald-400/35 bg-emerald-950/30'
                        : g.aiScore >= 50
                          ? 'border-[#F5C542]/35 bg-[#F5C542]/10'
                          : 'border-white/8 bg-black/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-5 text-center text-xs font-extrabold text-[#E6D5A9]/70">
                          #{rank}
                        </span>
                        <PlayerAvatar
                          avatar={g.avatar}
                          size={34}
                          crown={rank === 1 && totalScore > 0}
                          ringClassName={
                            rank === 1 && totalScore > 0
                              ? 'border-2 border-[#F5C542]'
                              : 'border-[#F5C542]/40'
                          }
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-[#FBF7EE]">
                              {g.playerName}
                            </span>
                            {g.timeMs !== null && g.guessText && (
                              <span className="font-mono text-[10px] font-semibold text-[#C8B998]/70">
                                {(g.timeMs / 1000).toFixed(1)}s
                              </span>
                            )}
                          </div>
                          <p
                            className={`mt-0.5 text-xs leading-snug ${
                              res?.taxNote
                                ? 'font-semibold text-[#FCE38A]/85'
                                : g.guessText
                                  ? 'font-medium italic text-[#FBF7EE]/85'
                                  : 'italic text-[#C8B998]/45'
                            }`}
                          >
                            {res?.taxNote
                              ? res.taxNote
                              : g.guessText
                                ? `„${g.guessText}”`
                                : 'Nu a răspuns'}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {rankDelta !== 0 && (
                          <span
                            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                              rankDelta > 0
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {rankDelta > 0 ? (
                              <ArrowUp className="h-2.5 w-2.5" />
                            ) : (
                              <ArrowDown className="h-2.5 w-2.5" />
                            )}
                            {Math.abs(rankDelta)}
                          </span>
                        )}
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-black tabular-nums ${scoreTierClass}`}
                        >
                          {g.aiScore}%
                        </span>
                        <div className="min-w-[46px] text-right tabular-nums">
                          <div
                            className={`text-sm font-extrabold ${
                              g.pointsEarned > 0 ? 'text-emerald-300' : 'text-[#C8B998]/40'
                            }`}
                          >
                            {g.pointsEarned > 0 ? `+${g.pointsEarned}` : '0'}
                          </div>
                          <div className="text-[10px] font-semibold text-[#E6D5A9]/65">
                            {totalScore.toLocaleString('ro-RO')}
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Minimal Scoreboard with Live Rank Movement Arrows */
          <div className="card-royal rounded-3xl p-3.5">
            <div className="space-y-1.5">
              {reveal.roundResults.map((res, idx) => (
                <motion.div
                  key={res.playerId}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.04 }}
                  className={`flex items-center justify-between rounded-2xl border px-3 py-2 ${
                    res.pointsEarned > 0 && !res.guessed
                      ? 'border-[#F5C542]/45 bg-[#F5C542]/14'
                      : res.guessed && res.pointsEarned > 0
                        ? 'border-emerald-400/30 bg-emerald-950/30'
                        : res.pointsEarned < 0
                          ? 'border-rose-400/30 bg-rose-950/25'
                          : res.guessed && res.taxNote
                            ? 'border-amber-400/25 bg-black/35'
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
                        {res.godfatherVote && (
                          <span
                            title="Vot de Naș"
                            className="shrink-0 rounded-full border border-[#F5C542]/55 bg-[#F5C542]/18 px-1.5 py-0 text-[9.5px] font-black leading-4 text-[#FCE38A]"
                          >
                            ×2
                          </span>
                        )}
                        {res.isFirst && <Zap className="h-3 w-3 text-[#F5C542]" />}
                        {res.streakBonus > 0 && <Flame className="h-3 w-3 text-orange-400" />}
                      </div>
                      <div className="text-[11px] text-[#C8B998]/70">
                        {res.taxNote ? (
                          <span className="font-semibold text-[#FCE38A]/85">{res.taxNote}</span>
                        ) : res.guessed && res.timeMs !== null ? (
                          `${(res.timeMs / 1000).toFixed(1)}s`
                        ) : res.pointsEarned < 0 ? (
                          'Greșit'
                        ) : (
                          '—'
                        )}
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
                          res.pointsEarned > 0
                            ? 'text-emerald-300'
                            : res.pointsEarned < 0
                              ? 'text-rose-300'
                              : 'text-[#C8B998]/40'
                        }`}
                      >
                        {res.pointsEarned > 0
                          ? `+${res.pointsEarned}`
                          : res.pointsEarned < 0
                            ? `${res.pointsEarned}`
                            : '0'}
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
        )}
      </div>

      {isHost && (
        <button
          type="button"
          onClick={onNextRound}
          className="btn-gold-24k mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold uppercase tracking-widest"
        >
          {reveal.isFinalRound ? (
            <>
              <Trophy className="h-4.5 w-4.5" />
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
