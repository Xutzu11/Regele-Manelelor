import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { ListMusic, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { parseAvatar, type PublicRoomSnapshot } from '@regele/shared';
import { podiumAudio } from '../lib/podiumAudio.js';
import { PlayerAvatar } from './PlayerAvatar.js';
import { MoneyRain } from './MoneyRain.js';
import { AwardIcon } from './RoyalIcons.js';

interface PodiumScreenProps {
  room: PublicRoomSnapshot;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

export function PodiumScreen({ room, onPlayAgain, onReturnLobby }: PodiumScreenProps) {
  const podium = room.podium;
  const self = room.players.find((p) => p.id === room.selfPlayerId);
  const isHost = Boolean(self?.isHost);
  const shouldPlayAudio = room.settings.audioMode === 'remote' ? true : isHost;

  const first = podium?.standings[0];
  const second = podium?.standings[1];
  const third = podium?.standings[2];
  const rest = podium ? podium.standings.slice(3) : [];

  const firstTitle = first && parseAvatar(first.avatar).gender === 'f' ? 'Regina' : 'Regele';
  const secondTitle = second && parseAvatar(second.avatar).gender === 'f' ? 'Prințesa' : 'Prințul';
  const thirdTitle = third && parseAvatar(third.avatar).gender === 'f' ? 'Domnița' : 'Boierul';

  const [showThird, setShowThird] = useState(false);
  const [showSecond, setShowSecond] = useState(false);
  const [showFirst, setShowFirst] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [muted, setMuted] = useState(() => podiumAudio.isMuted());

  // Stable key per completed match so players disconnecting/reconnecting on the Podium
  // NEVER restart the 3->2->1 choreography, confetti, or looping victory beat!
  const podiumKey = podium
    ? `${podium.playlistLabel}|${podium.roundsPlayed}|${first?.id ?? ''}:${first?.score ?? 0}|${second?.id ?? ''}:${second?.score ?? 0}|${third?.id ?? ''}:${third?.score ?? 0}`
    : '';

  useEffect(() => {
    if (!podiumKey) return;
    setShowThird(false);
    setShowSecond(false);
    setShowFirst(false);
    setShowDetails(false);

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const goldPalette = ['#FCE38A', '#F5C542', '#D49B1A', '#FFF4C2', '#E11D74'];

    const fireGoldConfetti = () => {
      confetti({
        particleCount: 55,
        spread: 72,
        origin: { x: 0.2, y: 0.62 },
        colors: goldPalette,
      });
      confetti({
        particleCount: 55,
        spread: 72,
        origin: { x: 0.8, y: 0.62 },
        colors: goldPalette,
      });
      timers.push(
        setTimeout(() => {
          confetti({
            particleCount: 90,
            spread: 100,
            origin: { x: 0.5, y: 0.42 },
            colors: goldPalette,
          });
        }, 420)
      );
    };

    const hasThird = Boolean(third);
    const hasSecond = Boolean(second);
    const isSolo = !hasSecond && !hasThird;

    // Solo: reveal immediately (no awkward empty podium pause);
    // Multiplayer: start first place in sequence almost immediately (140ms) then build drama to #1
    const tThird = hasThird ? 140 : 0;
    const tSecond = hasThird ? 1950 : hasSecond ? 140 : 0;
    const tFirst = hasThird ? 3850 : hasSecond ? 2050 : 0;

    if (hasThird) {
      timers.push(
        setTimeout(() => {
          setShowThird(true);
          if (shouldPlayAudio) podiumAudio.playApplause('medium');
        }, tThird)
      );
    }

    if (hasSecond) {
      timers.push(
        setTimeout(() => {
          setShowSecond(true);
          if (shouldPlayAudio) podiumAudio.playApplauseWithCheers();
        }, tSecond)
      );
    }

    if (isSolo) {
      setShowFirst(true);
      setShowDetails(true);
      fireGoldConfetti();
      if (shouldPlayAudio) podiumAudio.startVictoryBeat();
    } else {
      timers.push(
        setTimeout(() => {
          setShowFirst(true);
          fireGoldConfetti();
          if (shouldPlayAudio) podiumAudio.startVictoryBeat();
        }, tFirst)
      );

      timers.push(
        setTimeout(() => {
          setShowDetails(true);
        }, tFirst + 650)
      );
    }

    return () => {
      for (const t of timers) clearTimeout(t);
      podiumAudio.stopAll();
    };
  }, [podiumKey, shouldPlayAudio]);

  // Mute victory beat cleanly while phone screen is locked / tab is backgrounded
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        podiumAudio.setMuted(true);
      } else {
        podiumAudio.setMuted(muted);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [muted]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    podiumAudio.setMuted(next);
  };

  if (!podium) return null;

  return (
    <div className="relative min-h-[100dvh] w-full">
      {/* Continuous Money Rain once #1 (Regele) is crowned */}
      <MoneyRain active={showFirst} />

      {/* Mute / Unmute toggle anchored top-right next to Report button */}
      {shouldPlayAudio && (
        <div className="absolute top-safe-3 right-14 z-50">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Pornește sunetul' : 'Oprește sunetul'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F5C542]/40 bg-[#160D28]/90 text-[#FCE38A] shadow-lg backdrop-blur-md active:scale-95"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#F5C542]" />
            )}
          </button>
        </div>
      )}

      <div className="relative z-10 mx-auto flex min-h-[100dvh] max-w-xl flex-col justify-between px-4 pb-safe-5 pt-safe-4 sm:pt-5">
      <div>
        {/* Royal Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-3 text-center"
        >
          <p className="px-16 text-[11px] font-bold uppercase tracking-[0.22em] text-[#E6D5A9]/65 truncate">
            {podium.playlistLabel} · {podium.roundsPlayed} runde
          </p>
          <h1 className="font-royal mt-1 text-3xl sm:text-4xl font-black tracking-[0.12em] text-gold-24k">
            REGELE MANELELOR
          </h1>
        </motion.div>

        {/* Staged 3 -> 2 -> 1 Royal Podium */}
        <div className="mb-4 grid grid-cols-3 items-end gap-2.5 sm:gap-4 pt-6">
          {/* 2nd Place — Prințul / Prințesa */}
          <div className="flex flex-col items-center">
            {second && showSecond && (
              <motion.div
                initial={{ opacity: 0, y: 28, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 150, damping: 16 }}
                className="mb-2 flex w-full flex-col items-center"
              >
                <PlayerAvatar
                  avatar={second.avatar}
                  size={64}
                  ringClassName="border-2 border-slate-300/75 shadow-[0_0_18px_rgba(203,213,225,0.28)]"
                />
                <span className="mt-2 max-w-full truncate text-xs sm:text-sm font-extrabold text-[#FBF7EE]">
                  {second.name}
                </span>
              </motion.div>
            )}
            <div
              className={`flex min-h-[140px] sm:min-h-[154px] w-full flex-col items-center rounded-t-2xl border border-slate-300/35 bg-gradient-to-b from-slate-300/22 via-slate-400/10 to-black/50 px-1.5 py-2.5 ${
                second ? 'justify-between' : 'justify-center opacity-45'
              }`}
            >
              <div className="flex flex-col items-center">
                <span className="font-royal text-2xl sm:text-3xl font-black leading-none text-slate-100">
                  2
                </span>
                {second && showSecond && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mt-1 text-[9px] font-black uppercase tracking-[0.14em] text-slate-200/85"
                  >
                    {secondTitle}
                  </motion.span>
                )}
              </div>

              {second && showSecond && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12 }}
                  className="flex w-full flex-col items-center"
                >
                  <div className="mb-2 h-px w-10 bg-gradient-to-r from-transparent via-slate-300/45 to-transparent" />
                  <div className="flex items-baseline gap-0.5 tabular-nums">
                    <span className="text-sm sm:text-base font-black leading-none text-slate-100">
                      {second.score.toLocaleString('ro-RO')}
                    </span>
                    <span className="text-[9px] font-bold uppercase text-slate-300/70">pct</span>
                  </div>
                  <span className="mt-1.5 rounded-full border border-slate-300/20 bg-black/35 px-2 py-0.5 text-[10px] font-semibold text-slate-200/80 tabular-nums">
                    {second.correctCount}/{podium.roundsPlayed} ghicite
                  </span>
                </motion.div>
              )}
            </div>
          </div>

          {/* 1st Place — Regele / Regina (Grand Reveal + Descending 24K Crown + Money Rain + Victory Beat) */}
          <div className="flex flex-col items-center">
            {first && showFirst && (
              <motion.div
                initial={{ opacity: 0, y: 36, scale: 0.85 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 130, damping: 14 }}
                className="relative mb-2.5 flex w-full flex-col items-center"
              >
                {/* Golden Winner Halo */}
                <div className="pointer-events-none absolute -top-4 h-24 w-24 rounded-full bg-[#F5C542]/30 blur-2xl" />
                <PlayerAvatar
                  avatar={first.avatar}
                  size={86}
                  crown
                  crownAnimate
                  crownDelay={0.32}
                  ringClassName="border-[3px] border-[#FCE38A] shadow-[0_0_32px_rgba(245,197,66,0.55)]"
                />
                <span className="mt-2 max-w-full truncate text-sm sm:text-base font-black text-[#FCE38A]">
                  {first.name}
                </span>
              </motion.div>
            )}
            <div
              className={`flex min-h-[172px] sm:min-h-[190px] w-full flex-col items-center justify-between rounded-t-2xl border-2 px-1.5 py-3 transition-shadow duration-500 ${
                showFirst
                  ? 'border-[#F5C542]/85 bg-gradient-to-b from-[#F5C542]/35 via-[#C98A12]/18 to-black/60 shadow-[0_0_44px_rgba(245,197,66,0.38)]'
                  : 'border-[#F5C542]/35 bg-gradient-to-b from-[#F5C542]/12 to-black/55'
              }`}
            >
              <div className="flex flex-col items-center">
                <span className="font-royal text-3xl sm:text-4xl font-black leading-none text-gold-24k">
                  1
                </span>
                {first && showFirst && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mt-1 text-[10px] font-black uppercase tracking-[0.16em] text-[#FCE38A]"
                  >
                    {firstTitle}
                  </motion.span>
                )}
              </div>

              {first && showFirst && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.16 }}
                  className="flex w-full flex-col items-center"
                >
                  <div className="mb-2.5 flex items-center gap-1.5">
                    <span className="h-px w-5 bg-gradient-to-r from-transparent to-[#F5C542]/70" />
                    <span className="h-1.5 w-1.5 rotate-45 bg-[#FCE38A]/85" />
                    <span className="h-px w-5 bg-gradient-to-l from-transparent to-[#F5C542]/70" />
                  </div>
                  <div className="flex items-baseline gap-0.5 tabular-nums">
                    <span className="text-base sm:text-lg font-black leading-none text-[#FFF4C2]">
                      {first.score.toLocaleString('ro-RO')}
                    </span>
                    <span className="text-[9px] font-bold uppercase text-[#F5C542]/85">pct</span>
                  </div>
                  <span className="mt-2 rounded-full border border-[#F5C542]/35 bg-black/40 px-2.5 py-0.5 text-[10px] font-bold text-[#FCE38A] tabular-nums">
                    {first.correctCount}/{podium.roundsPlayed} ghicite
                  </span>
                </motion.div>
              )}
            </div>
          </div>

          {/* 3rd Place — Boierul / Domnița */}
          <div className="flex flex-col items-center">
            {third && showThird && (
              <motion.div
                initial={{ opacity: 0, y: 24, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 150, damping: 16 }}
                className="mb-2 flex w-full flex-col items-center"
              >
                <PlayerAvatar
                  avatar={third.avatar}
                  size={58}
                  ringClassName="border-2 border-amber-500/70 shadow-[0_0_14px_rgba(217,119,6,0.28)]"
                />
                <span className="mt-2 max-w-full truncate text-xs sm:text-sm font-extrabold text-[#FBF7EE]">
                  {third.name}
                </span>
              </motion.div>
            )}
            <div
              className={`flex min-h-[116px] sm:min-h-[126px] w-full flex-col items-center rounded-t-2xl border border-amber-600/45 bg-gradient-to-b from-amber-700/28 via-amber-900/12 to-black/50 px-1.5 py-2 ${
                third ? 'justify-between' : 'justify-center opacity-45'
              }`}
            >
              <div className="flex flex-col items-center">
                <span className="font-royal text-2xl font-black leading-none text-amber-400">
                  3
                </span>
                {third && showThird && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mt-0.5 text-[9px] font-black uppercase tracking-[0.14em] text-amber-300/85"
                  >
                    {thirdTitle}
                  </motion.span>
                )}
              </div>

              {third && showThird && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12 }}
                  className="flex w-full flex-col items-center"
                >
                  <div className="mb-1.5 h-px w-9 bg-gradient-to-r from-transparent via-amber-500/50 to-transparent" />
                  <div className="flex items-baseline gap-0.5 tabular-nums">
                    <span className="text-xs sm:text-sm font-black leading-none text-amber-100">
                      {third.score.toLocaleString('ro-RO')}
                    </span>
                    <span className="text-[8px] font-bold uppercase text-amber-300/75">pct</span>
                  </div>
                  <span className="mt-1 rounded-full border border-amber-500/25 bg-black/35 px-2 py-0.5 text-[9px] sm:text-[10px] font-semibold text-amber-200/80 tabular-nums">
                    {third.correctCount}/{podium.roundsPlayed} ghicite
                  </span>
                </motion.div>
              )}
            </div>
          </div>
        </div>

        {/* Compact Awards Strip (fades in after #1 reveal) */}
        {showDetails && podium.awards.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="card-royal mb-4 rounded-3xl p-3.5"
          >
            <div
              className={`grid grid-cols-1 gap-2 ${
                podium.awards.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
              }`}
            >
              {podium.awards.map((award) => (
                <div
                  key={award.title}
                  className="flex items-center gap-2.5 rounded-2xl border border-[#F5C542]/18 bg-black/35 px-3 py-2.5"
                >
                  <AwardIcon title={award.title} />
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#F5C542]">
                      {award.title}
                    </div>
                    <div className="truncate text-xs font-bold text-[#FBF7EE]">
                      {award.playerName} ·{' '}
                      <span className="font-normal text-[#C8B998]/80">{award.detail}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* Remaining Standings */}
        {showDetails && rest.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="card-royal mb-4 rounded-3xl p-3.5 space-y-1.5"
          >
            {rest.map((p, idx) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl bg-black/30 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-5 font-bold text-[#C8B998]/60">#{idx + 4}</span>
                  <PlayerAvatar avatar={p.avatar} size={28} />
                  <span className="font-bold text-[#FBF7EE]">{p.name}</span>
                </div>
                <span className="font-extrabold text-[#FCE38A] tabular-nums">
                  {p.score.toLocaleString('ro-RO')}
                </span>
              </div>
            ))}
          </motion.div>
        )}
      </div>

      {/* Host Rematch / Change Playlist Actions */}
      <div className="relative z-10">
        {isHost ? (
          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                podiumAudio.stopAll();
                onPlayAgain();
              }}
              className="btn-gold-24k flex items-center justify-center gap-1.5 rounded-2xl py-3.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider"
            >
              <RotateCcw className="h-4 w-4" />
              Joacă din nou
            </button>
            <button
              type="button"
              onClick={() => {
                podiumAudio.stopAll();
                onReturnLobby();
              }}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#F5C542]/45 bg-black/45 py-3.5 text-xs sm:text-sm font-bold text-[#FCE38A] hover:bg-[#F5C542]/15 active:scale-98"
            >
              <ListMusic className="h-4 w-4" />
              Schimbă Playlist-ul
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#F5C542]/20 bg-black/35 py-3 text-center text-xs font-semibold text-[#E6D5A9]/75">
            Așteptăm gazda pentru următorul meci...
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
