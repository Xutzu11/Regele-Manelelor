import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { ArrowRight, Car, Crown, ListMusic, RotateCcw, Swords, Wine } from 'lucide-react';
import type { PublicRoomSnapshot } from '@regele/shared';
import { PlayerAvatar } from './PlayerAvatar.js';
import { KingCupGraphic } from './KingCupGraphic.js';
import { MuteToggleButton } from './MuteToggleButton.js';
import { podiumAudio } from '../lib/podiumAudio.js';
import { isAppMuted, setAppMuted, unlockMobileAudio } from '../lib/audioUnlock.js';
import { sfx } from '../lib/sfx.js';

interface PartyPodiumScreenProps {
  room: PublicRoomSnapshot;
  starting: boolean;
  error: string | null;
  onAdvanceFinale: () => void;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

function getRankStyle(rank: number, drinksKingCup: boolean) {
  if (drinksKingCup) {
    return {
      row: 'border-rose-400/50 bg-rose-950/35',
      badge: 'text-rose-200',
      ring: 'border-2 border-rose-400',
    };
  }
  if (rank === 1) {
    return {
      row: 'border-[#F5C542]/65 bg-[#F5C542]/16',
      badge: 'text-[#FCE38A]',
      ring: 'border-2 border-[#F5C542]',
    };
  }
  if (rank === 2) {
    return {
      row: 'border-slate-300/45 bg-slate-300/12',
      badge: 'text-slate-200',
      ring: 'border-2 border-slate-300',
    };
  }
  if (rank === 3) {
    return {
      row: 'border-amber-600/55 bg-amber-700/16',
      badge: 'text-amber-300',
      ring: 'border-2 border-amber-600',
    };
  }
  return {
    row: 'border-white/10 bg-black/30',
    badge: 'text-[#C8B998]/80',
    ring: 'border-white/20',
  };
}

export function PartyPodiumScreen({
  room,
  starting,
  error,
  onAdvanceFinale,
  onPlayAgain,
  onReturnLobby,
}: PartyPodiumScreenProps) {
  const summary = room.podium?.partySummary;
  const self = room.players.find((p) => p.id === room.selfPlayerId);
  const isHost = Boolean(self?.isHost);
  const shouldPlayAudio = room.settings.audioMode === 'remote' ? true : isHost;

  const standings = summary?.standings ?? [];
  const stage = summary?.finaleStage ?? 'verdict';
  const safeCount = standings.length >= 3 ? standings.length - 2 : 0;

  // Step-by-step choreography during 'ready': reveal #1 -> #2 -> #3 -> ... -> then Final 2 card!
  const [revealedCount, setRevealedCount] = useState(0);
  const [showFinalDuel, setShowFinalDuel] = useState(safeCount === 0);
  const [flickerSide, setFlickerSide] = useState<0 | 1>(0);
  const [muted, setMuted] = useState(isAppMuted);

  // Sync mute state & silence podium audio cleanly whenever the phone screen is locked/backgrounded
  useEffect(() => {
    podiumAudio.setMuted(document.visibilityState === 'hidden' ? true : muted);
    const onVisibility = () => {
      podiumAudio.setMuted(document.visibilityState === 'hidden' ? true : muted);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      podiumAudio.setMuted(isAppMuted());
    };
  }, [muted]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setAppMuted(next);
    podiumAudio.setMuted(next);
  };

  const bottomTwo = useMemo(
    () =>
      standings.length >= 2
        ? [...standings.slice(-2)].sort((a, b) => a.playerName.localeCompare(b.playerName, 'ro'))
        : [],
    [standings]
  );

  // Choreographed top-down reveal (#1 applause+cheers, #2 big applause, #3 medium applause, #4+ silent)
  useEffect(() => {
    if (stage !== 'ready') {
      setRevealedCount(safeCount);
      setShowFinalDuel(true);
      return;
    }
    if (safeCount === 0) {
      setRevealedCount(0);
      setShowFinalDuel(true);
      return;
    }

    setRevealedCount(0);
    setShowFinalDuel(false);
    const timers: Array<ReturnType<typeof setTimeout>> = [];

    for (let i = 1; i <= safeCount; i++) {
      const delayMs = 350 + (i - 1) * 1250;
      timers.push(
        setTimeout(() => {
          setRevealedCount(i);
          if (shouldPlayAudio) {
            if (i === 1) podiumAudio.playApplauseWithCheers();
            else if (i === 2) podiumAudio.playApplause('big');
            else if (i === 3) podiumAudio.playApplause('medium');
          }
        }, delayMs)
      );
    }

    const duelDelayMs = 350 + safeCount * 1250;
    timers.push(
      setTimeout(() => {
        setShowFinalDuel(true);
      }, duelDelayMs)
    );

    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [stage, safeCount, shouldPlayAudio]);

  // Synchronized decelerating spotlight flicker + snare drum roll!
  useEffect(() => {
    if (stage !== 'flicker' || bottomTwo.length < 2) return;
    if (shouldPlayAudio) podiumAudio.playDrumRoll(3.35);

    const loserSide: 0 | 1 = bottomTwo[0].drinksKingCup ? 0 : 1;
    const delays = [85, 95, 105, 115, 130, 145, 165, 190, 220, 260, 310, 370, 440, 520];
    let currentSide: 0 | 1 = (delays.length % 2 === 0 ? loserSide : 1 - loserSide) as 0 | 1;
    setFlickerSide(currentSide);

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    let elapsed = 0;
    delays.forEach((d) => {
      elapsed += d;
      timers.push(
        setTimeout(() => {
          currentSide = (1 - currentSide) as 0 | 1;
          setFlickerSide(currentSide);
        }, elapsed)
      );
    });

    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [stage, bottomTwo, shouldPlayAudio]);

  useEffect(() => {
    if (stage !== 'verdict') return;
    if (shouldPlayAudio) podiumAudio.startVictoryBeat();
    const timer = setTimeout(() => {
      confetti({
        particleCount: 85,
        spread: 75,
        origin: { y: 0.35 },
        colors: ['#F5C542', '#FCE38A', '#FB7185', '#FFFFFF'],
      });
    }, 180);
    return () => {
      clearTimeout(timer);
      podiumAudio.stopAll();
    };
  }, [stage, shouldPlayAudio]);

  if (!summary || !room.podium) return null;

  const cupDrinker = standings.find((p) => p.drinksKingCup) ?? null;
  const visibleSafePlayers = safeCount > 0 ? standings.slice(0, revealedCount) : [];

  return (
    <div className="relative mx-auto flex min-h-[100dvh] max-w-xl flex-col justify-between px-4 pb-safe-6 pt-safe-14 sm:pt-5">
      {shouldPlayAudio && <MuteToggleButton muted={muted} onToggle={toggleMute} />}
      <div>
        <div className="mb-4 text-center">
          <h1 className="font-royal text-2xl sm:text-3xl font-black tracking-wider text-gold-24k">
            {stage === 'verdict' ? 'PAHARUL REGELUI' : 'FINAL PARTY'}
          </h1>
        </div>

        {stage !== 'verdict' ? (
          <div className="space-y-3.5">
            {/* 3+ Players: #1 Final Ceremonial Pour + One-by-One Cascading Safe Rankings */}
            {summary.kingFinalPourByName && revealedCount >= 1 && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="card-royal-glow flex items-center gap-3.5 rounded-3xl border-[#F5C542]/50 px-4 py-3"
              >
                <KingCupGraphic fillPct={summary.cup.fillPct} pouring size="sm" />
                <div className="space-y-1">
                  <div className="font-royal text-xs font-black tracking-wider text-gold-24k">
                    PAHARUL REGELUI
                  </div>
                  <span className="inline-block rounded-lg border border-[#F5C542]/45 bg-[#F5C542]/18 px-2.5 py-0.5 text-xs sm:text-sm font-extrabold text-[#FFF4C2]">
                    +1 {summary.kingFinalPourByName}
                  </span>
                </div>
              </motion.div>
            )}

            {visibleSafePlayers.length > 0 && (
              <div className="card-royal rounded-3xl p-3">
                <div className="space-y-1.5">
                  {visibleSafePlayers.map((p) => {
                    const style = getRankStyle(p.rank, false);
                    return (
                      <motion.div
                        key={p.playerId}
                        initial={{ opacity: 0, scale: 0.94, y: -8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ duration: 0.3 }}
                        className={`flex items-center justify-between rounded-2xl border px-3 py-2 ${style.row}`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className={`w-6 text-xs font-black ${style.badge}`}>#{p.rank}</span>
                          <PlayerAvatar
                            avatar={p.avatar}
                            size={34}
                            crown={p.rank === 1}
                            ringClassName={style.ring}
                          />
                          <span className="truncate text-sm font-extrabold text-[#FBF7EE]">
                            {p.playerName}
                          </span>
                        </div>
                        <span className="shrink-0 text-xs font-bold text-[#E6D5A9]/80 tabular-nums">
                          {p.sipsTaken} {p.sipsTaken === 1 ? 'gură' : 'guri'}
                        </span>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Final 2 Suspense Showdown + Synchronized Flicker */}
            {showFinalDuel && bottomTwo.length >= 2 && (
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="card-royal-glow rounded-3xl border-rose-400/45 p-4 text-center"
              >
                {stage === 'ready' && (
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-rose-200">
                    Ultimii 2 la Pahar
                  </span>
                )}

                <div
                  className={`${stage === 'ready' ? 'mt-4' : 'my-2'} grid grid-cols-[1fr_auto_1fr] items-center gap-2`}
                >
                  <motion.div
                    animate={
                      stage === 'flicker'
                        ? {
                            scale: flickerSide === 0 ? 1.12 : 0.9,
                            opacity: flickerSide === 0 ? 1 : 0.35,
                          }
                        : { scale: 1, opacity: 1 }
                    }
                    transition={{ duration: 0.08 }}
                    className={`flex flex-col items-center rounded-2xl border p-3 transition-colors ${
                      stage === 'flicker' && flickerSide === 0
                        ? 'border-rose-400 bg-rose-500/20 shadow-[0_0_28px_rgba(244,63,94,0.55)]'
                        : 'border-white/10 bg-black/25'
                    }`}
                  >
                    <PlayerAvatar
                      avatar={bottomTwo[0].avatar}
                      size={58}
                      ringClassName={
                        stage === 'flicker' && flickerSide === 0
                          ? 'border-2 border-rose-400'
                          : 'border-white/25'
                      }
                    />
                    <span className="mt-2 max-w-[100px] truncate text-sm font-extrabold text-[#FBF7EE]">
                      {bottomTwo[0].playerName}
                    </span>
                  </motion.div>

                  <KingCupGraphic fillPct={summary.cup.fillPct} size="md" />

                  <motion.div
                    animate={
                      stage === 'flicker'
                        ? {
                            scale: flickerSide === 1 ? 1.12 : 0.9,
                            opacity: flickerSide === 1 ? 1 : 0.35,
                          }
                        : { scale: 1, opacity: 1 }
                    }
                    transition={{ duration: 0.08 }}
                    className={`flex flex-col items-center rounded-2xl border p-3 transition-colors ${
                      stage === 'flicker' && flickerSide === 1
                        ? 'border-rose-400 bg-rose-500/20 shadow-[0_0_28px_rgba(244,63,94,0.55)]'
                        : 'border-white/10 bg-black/25'
                    }`}
                  >
                    <PlayerAvatar
                      avatar={bottomTwo[1].avatar}
                      size={58}
                      ringClassName={
                        stage === 'flicker' && flickerSide === 1
                          ? 'border-2 border-rose-400'
                          : 'border-white/25'
                      }
                    />
                    <span className="mt-2 max-w-[100px] truncate text-sm font-extrabold text-[#FBF7EE]">
                      {bottomTwo[1].playerName}
                    </span>
                  </motion.div>
                </div>

                {stage === 'ready' &&
                  (isHost ? (
                    <button
                      type="button"
                      onClick={() => {
                        unlockMobileAudio();
                        sfx.unlock();
                        podiumAudio.unlock();
                        onAdvanceFinale();
                      }}
                      className="btn-gold-24k mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold uppercase tracking-widest"
                    >
                      Cine bea Paharul Regelui?
                      <ArrowRight className="h-4.5 w-4.5" />
                    </button>
                  ) : (
                    <p className="mt-4 text-xs font-semibold text-[#C8B998]/75">
                      Gazda pornește verdictul...
                    </p>
                  ))}
              </motion.div>
            )}
          </div>
        ) : (
          /* Final Verdict + Clean 2-Column Split: Standings (Left) | Statistics (Right) */
          <div className="space-y-4">
            {cupDrinker && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="card-royal-glow rounded-3xl border-rose-400/60 p-4 text-center shadow-[0_0_45px_rgba(244,63,94,0.28)]"
              >
                <div className="flex items-center justify-center gap-4">
                  <PlayerAvatar
                    avatar={cupDrinker.avatar}
                    size={72}
                    ringClassName="border-2 border-rose-400"
                  />
                  <KingCupGraphic fillPct={summary.cup.fillPct} draining size="lg" />
                </div>
                <div className="mt-2.5 font-royal text-2xl font-black tracking-wide text-[#FFF4C2]">
                  {cupDrinker.playerName}
                </div>
                <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-rose-400/55 bg-rose-500/20 px-4 py-1 text-xs sm:text-sm font-black uppercase tracking-wider text-rose-100">
                  <Wine className="h-4 w-4 text-rose-300" />
                  Bea Paharul Regelui!
                </div>
              </motion.div>
            )}

            {/* 2-Column Split: Left = Clasament | Right = Statistici */}
            <div className="grid grid-cols-2 gap-2.5 items-start">
              {/* Left Column: Ranked Standings (Gold / Silver / Bronze) */}
              <div className="card-royal rounded-3xl p-3">
                <span className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#FCE38A]/80">
                  Clasament
                </span>
                <div className="space-y-1.5">
                  {standings.map((p) => {
                    const style = getRankStyle(p.rank, p.drinksKingCup);
                    return (
                      <div
                        key={p.playerId}
                        className={`flex items-center justify-between gap-1.5 rounded-xl border px-2 py-1.5 ${style.row}`}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className={`w-5 shrink-0 text-[11px] font-black ${style.badge}`}>
                            #{p.rank}
                          </span>
                          <span className="truncate text-xs font-bold text-[#FBF7EE]">
                            {p.playerName}
                          </span>
                          {p.rank === 1 && (
                            <Crown className="h-3 w-3 shrink-0 text-[#F5C542]" />
                          )}
                          {p.drinksKingCup && (
                            <Wine className="h-3 w-3 shrink-0 text-rose-300" />
                          )}
                        </div>
                        <span className="shrink-0 text-[10px] font-extrabold text-[#E6D5A9]/80 tabular-nums">
                          {p.sipsTaken} {p.sipsTaken === 1 ? 'gură' : 'guri'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: 4 Clean 1-Word Party Statistics with Gold Vector Icons */}
              <div className="card-royal rounded-3xl p-3">
                <span className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#FCE38A]/80">
                  Statistici
                </span>
                <div className="space-y-1.5">
                  {summary.awards.map((aw, idx) => {
                    const StatIcon =
                      aw.icon === 'sponge'
                        ? Wine
                        : aw.icon === 'driver'
                          ? Car
                          : aw.icon === 'godfather'
                            ? Crown
                            : Swords;
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#F5C542]/18 bg-black/35 px-2.5 py-2"
                      >
                        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#F5C542]">
                          <StatIcon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{aw.title}</span>
                        </div>
                        <div className="mt-0.5 truncate text-xs font-bold text-[#FBF7EE]">
                          {aw.playerName}
                        </div>
                        <div className="truncate text-[10px] font-semibold text-[#C8B998]/75">
                          {aw.detail}
                        </div>
                      </div>
                    );
                  })}
                  {summary.awards.length === 0 && (
                    <p className="py-3 text-center text-[11px] text-[#C8B998]/60">—</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Host Rematch / Back to Lobby Actions (Side-by-Side like PodiumScreen!) */}
      {stage === 'verdict' && (
        <div className="mt-4">
          {error && (
            <div className="mb-2.5 rounded-2xl border border-rose-500/40 bg-rose-950/65 px-4 py-2 text-center text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}
          {isHost ? (
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                disabled={starting}
                onClick={() => {
                  unlockMobileAudio();
                  sfx.unlock();
                  podiumAudio.stopAll();
                  onPlayAgain();
                }}
                className="btn-gold-24k flex items-center justify-center gap-1.5 rounded-2xl py-3.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider disabled:opacity-60"
              >
                <RotateCcw className={`h-4 w-4 ${starting ? 'animate-spin' : ''}`} />
                {starting ? 'Se încarcă...' : 'Joacă din nou'}
              </button>
              <button
                type="button"
                disabled={starting}
                onClick={() => {
                  podiumAudio.stopAll();
                  onReturnLobby();
                }}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#F5C542]/45 bg-black/45 py-3.5 text-xs sm:text-sm font-bold text-[#FCE38A] hover:bg-[#F5C542]/15 active:scale-98 disabled:opacity-50"
              >
                <ListMusic className="h-4 w-4" />
                Înapoi în Lobby
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#F5C542]/20 bg-black/35 py-3 text-center text-xs font-semibold text-[#E6D5A9]/75">
              Așteptăm gazda pentru următorul meci...
            </div>
          )}
        </div>
      )}
    </div>
  );
}
