import { useEffect } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { Crown, ListMusic, RotateCcw } from 'lucide-react';
import type { PublicRoomSnapshot } from '@regele/shared';
import { sfx } from '../lib/sfx.js';

interface PodiumScreenProps {
  room: PublicRoomSnapshot;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

export function PodiumScreen({ room, onPlayAgain, onReturnLobby }: PodiumScreenProps) {
  const podium = room.podium;
  const self = room.players.find((p) => p.id === room.selfPlayerId);
  const isHost = Boolean(self?.isHost);

  useEffect(() => {
    sfx.playFanfare();
    const goldPalette = ['#FCE38A', '#F5C542', '#D49B1A', '#FFF4C2', '#E11D74'];
    const burst = (originX: number) =>
      confetti({
        particleCount: 50,
        spread: 68,
        origin: { x: originX, y: 0.65 },
        colors: goldPalette,
      });

    const t1 = setTimeout(() => {
      burst(0.2);
      burst(0.8);
    }, 500);
    const t2 = setTimeout(() => {
      confetti({
        particleCount: 85,
        spread: 95,
        origin: { x: 0.5, y: 0.45 },
        colors: goldPalette,
      });
    }, 1050);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (!podium) return null;

  const first = podium.standings[0];
  const second = podium.standings[1];
  const third = podium.standings[2];
  const rest = podium.standings.slice(3);

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col justify-between px-4 pb-6 pt-6">
      <div>
        {/* Minimal Royal Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 text-center"
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#E6D5A9]/65">
            {podium.playlistLabel} · {podium.roundsPlayed} runde
          </p>
          <h1 className="font-royal mt-1 text-3xl sm:text-4xl font-black tracking-[0.12em] text-gold-24k">
            REGELE MANELELOR
          </h1>
        </motion.div>

        {/* Clean Staggered 3 -> 2 -> 1 Podium */}
        <div className="mb-5 grid grid-cols-3 items-end gap-2 sm:gap-3.5 pt-4">
          {/* 2nd Place */}
          <div className="flex flex-col items-center">
            {second && (
              <motion.div
                initial={{ opacity: 0, y: 36 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4, type: 'spring', stiffness: 120 }}
                className="flex w-full flex-col items-center"
              >
                <span className="mb-1 text-3xl">{second.avatar}</span>
                <span className="max-w-full truncate text-xs sm:text-sm font-extrabold text-[#FBF7EE]">
                  {second.name}
                </span>
                <span className="mb-2 text-[11px] font-bold text-slate-300/90">
                  {second.score.toLocaleString('ro-RO')}
                </span>
                <div className="flex h-26 sm:h-32 w-full flex-col items-center justify-start rounded-t-2xl border border-slate-300/30 bg-gradient-to-b from-slate-300/20 to-black/45 pt-3">
                  <span className="font-royal text-2xl font-black text-slate-200">2</span>
                  <span className="mt-0.5 text-[9px] font-black uppercase tracking-widest text-slate-200/80">
                    Prințul
                  </span>
                </div>
              </motion.div>
            )}
          </div>

          {/* 1st Place */}
          <div className="flex flex-col items-center">
            {first && (
              <motion.div
                initial={{ opacity: 0, y: 48, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.75, type: 'spring', stiffness: 110 }}
                className="flex w-full flex-col items-center"
              >
                <motion.div
                  animate={{ y: [0, -5, 0] }}
                  transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
                  className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#FCE38A] via-[#F5C542] to-[#B87D14] shadow-lg shadow-[#F5C542]/45"
                >
                  <Crown className="h-5 w-5 text-[#160C02]" strokeWidth={2.5} />
                </motion.div>
                <span className="mb-1 text-4xl">{first.avatar}</span>
                <span className="max-w-full truncate text-sm sm:text-base font-black text-[#FCE38A]">
                  {first.name}
                </span>
                <span className="mb-2 text-xs font-extrabold text-[#F5C542]">
                  {first.score.toLocaleString('ro-RO')}
                </span>
                <div className="flex h-36 sm:h-42 w-full flex-col items-center justify-start rounded-t-2xl border-2 border-[#F5C542]/75 bg-gradient-to-b from-[#F5C542]/30 via-[#C98A12]/15 to-black/55 pt-3 shadow-[0_0_36px_rgba(245,197,66,0.28)]">
                  <span className="font-royal text-3xl font-black text-gold-24k">1</span>
                  <span className="mt-0.5 text-[9px] font-black uppercase tracking-widest text-[#FCE38A]">
                    Regele
                  </span>
                </div>
              </motion.div>
            )}
          </div>

          {/* 3rd Place */}
          <div className="flex flex-col items-center">
            {third && (
              <motion.div
                initial={{ opacity: 0, y: 26 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15, type: 'spring', stiffness: 120 }}
                className="flex w-full flex-col items-center"
              >
                <span className="mb-1 text-3xl">{third.avatar}</span>
                <span className="max-w-full truncate text-xs sm:text-sm font-extrabold text-[#FBF7EE]">
                  {third.name}
                </span>
                <span className="mb-2 text-[11px] font-bold text-amber-300/80">
                  {third.score.toLocaleString('ro-RO')}
                </span>
                <div className="flex h-20 sm:h-24 w-full flex-col items-center justify-start rounded-t-2xl border border-amber-600/40 bg-gradient-to-b from-amber-700/25 to-black/45 pt-2.5">
                  <span className="font-royal text-2xl font-black text-amber-400">3</span>
                  <span className="mt-0.5 text-[9px] font-black uppercase tracking-widest text-amber-300/80">
                    Boierul
                  </span>
                </div>
              </motion.div>
            )}
          </div>
        </div>

        {/* Compact Awards Strip */}
        {podium.awards.length > 0 && (
          <div className="card-royal mb-4 rounded-3xl p-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {podium.awards.map((award) => (
                <div
                  key={award.title}
                  className="flex items-center gap-2.5 rounded-2xl border border-[#F5C542]/18 bg-black/35 px-3 py-2.5"
                >
                  <span className="text-xl shrink-0">{award.icon}</span>
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#F5C542]">
                      {award.title}
                    </div>
                    <div className="truncate text-xs font-bold text-[#FBF7EE]">
                      {award.playerName} · <span className="font-normal text-[#C8B998]/80">{award.detail}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Remaining Standings */}
        {rest.length > 0 && (
          <div className="card-royal mb-4 rounded-3xl p-3.5 space-y-1.5">
            {rest.map((p, idx) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl bg-black/30 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="w-5 font-bold text-[#C8B998]/60">#{idx + 4}</span>
                  <span>{p.avatar}</span>
                  <span className="font-bold text-[#FBF7EE]">{p.name}</span>
                </div>
                <span className="font-extrabold text-[#FCE38A]">
                  {p.score.toLocaleString('ro-RO')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Host Rematch / Change Playlist Actions */}
      {isHost ? (
        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={onPlayAgain}
            className="btn-gold-24k flex items-center justify-center gap-1.5 rounded-2xl py-3.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider"
          >
            <RotateCcw className="h-4 w-4" />
            Joacă din nou
          </button>
          <button
            type="button"
            onClick={onReturnLobby}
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
  );
}
