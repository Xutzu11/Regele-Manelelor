import { useState } from 'react';
import { motion } from 'framer-motion';
import { Crown, DoorOpen, Sparkles, Users } from 'lucide-react';
import { ROYAL_AVATARS } from '@regele/shared';
import { GoldCrownLogo } from './GoldCrownLogo.js';
import { unlockMobileAudio } from '../lib/audioUnlock.js';
import { sfx } from '../lib/sfx.js';

interface HomeScreenProps {
  initialName: string;
  initialAvatar: string;
  initialRoomCode: string;
  totalCatalogSongs: number;
  loading: boolean;
  error: string | null;
  onCreateRoom: (name: string, avatar: string) => void;
  onJoinRoom: (code: string, name: string, avatar: string) => void;
}

export function HomeScreen({
  initialName,
  initialAvatar,
  initialRoomCode,
  totalCatalogSongs,
  loading,
  error,
  onCreateRoom,
  onJoinRoom,
}: HomeScreenProps) {
  const [mode, setMode] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [name, setName] = useState(initialName);
  const [avatar, setAvatar] = useState(initialAvatar || '👑');
  const [roomCode, setRoomCode] = useState(initialRoomCode.toUpperCase());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockMobileAudio();
    sfx.unlock();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    if (mode === 'create') {
      onCreateRoom(trimmedName, avatar);
    } else {
      const code = roomCode.trim().toUpperCase();
      if (!code) return;
      onJoinRoom(code, trimmedName, avatar);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-sm"
      >
        <div className="mb-8">
          <GoldCrownLogo />
        </div>

        <div className="card-royal-glow rounded-3xl p-5">
          {/* Minimalist Mode Tabs */}
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-black/45 p-1 border border-[#F5C542]/15">
            <button
              type="button"
              onClick={() => setMode('create')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider transition-all ${
                mode === 'create'
                  ? 'bg-[#F5C542]/20 text-[#FCE38A] border border-[#F5C542]/45'
                  : 'text-[#C8B998]/65 hover:text-[#FBF7EE]'
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              Creează
            </button>
            <button
              type="button"
              onClick={() => setMode('join')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider transition-all ${
                mode === 'join'
                  ? 'bg-[#F5C542]/20 text-[#FCE38A] border border-[#F5C542]/45'
                  : 'text-[#C8B998]/65 hover:text-[#FBF7EE]'
              }`}
            >
              <DoorOpen className="h-3.5 w-3.5" />
              Intră
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={20}
              placeholder="Numele tău..."
              autoComplete="off"
              className="w-full rounded-2xl border border-[#F5C542]/25 bg-black/45 px-4 py-3.5 text-base font-semibold text-[#FBF7EE] placeholder:text-[#A99B7D]/45 focus:border-[#F5C542] focus:outline-none focus:ring-2 focus:ring-[#F5C542]/20"
            />

            {mode === 'join' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
              >
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) =>
                    setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  }
                  maxLength={6}
                  placeholder="COD CAMERĂ"
                  autoComplete="off"
                  autoCapitalize="characters"
                  className="font-royal w-full rounded-2xl border border-[#F5C542]/35 bg-black/50 px-4 py-3 text-center text-2xl font-bold tracking-[0.3em] text-[#FCE38A] placeholder:text-[#A99B7D]/35 focus:border-[#F5C542] focus:outline-none focus:ring-2 focus:ring-[#F5C542]/20"
                />
              </motion.div>
            )}

            {/* Clean Avatar Row */}
            <div className="grid grid-cols-6 gap-1.5">
              {ROYAL_AVATARS.map((em) => {
                const active = avatar === em;
                return (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setAvatar(em)}
                    className={`flex h-10 items-center justify-center rounded-xl text-lg transition-all active:scale-90 ${
                      active
                        ? 'border border-[#F5C542] bg-[#F5C542]/20 shadow-sm shadow-[#F5C542]/25'
                        : 'border border-white/8 bg-black/30 opacity-75 hover:opacity-100'
                    }`}
                  >
                    {em}
                  </button>
                );
              })}
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-center text-xs font-semibold text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !name.trim() || (mode === 'join' && roomCode.trim().length < 3)}
              className="btn-gold-24k flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold uppercase tracking-widest"
            >
              {loading ? (
                <span>Se conectează...</span>
              ) : mode === 'create' ? (
                <>
                  <Sparkles className="h-4 w-4" />
                  Creează Cameră
                </>
              ) : (
                <>
                  <Users className="h-4 w-4" />
                  Intră în Cameră
                </>
              )}
            </button>
          </form>
        </div>

        {totalCatalogSongs > 0 && (
          <p className="mt-5 text-center text-[11px] font-medium tracking-wider text-[#C8B998]/55">
            {totalCatalogSongs.toLocaleString('ro-RO')} manele pregătite
          </p>
        )}
      </motion.div>
    </div>
  );
}
