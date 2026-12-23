import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Calendar,
  CircleHelp,
  Dices,
  DoorOpen,
  Flame,
  Headphones,
  Play,
  PlusCircle,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { encodeAvatar, parseAvatar, randomAvatar, type AvatarConfig } from '@regele/shared';
import { GoldCrownLogo } from './GoldCrownLogo.js';
import { PlayerAvatar } from './PlayerAvatar.js';
import { AvatarEditorModal } from './AvatarEditorModal.js';
import { HowToPlayModal } from './HowToPlayModal.js';
import {
  DailyCalendarModal,
  type DailyCalendarSelection,
} from './daily/DailyCalendarModal.js';
import { InstallAppButton } from './InstallAppButton.js';
import { unlockMobileAudio } from '../lib/audioUnlock.js';
import { sfx } from '../lib/sfx.js';
import { podiumAudio } from '../lib/podiumAudio.js';
import { formatStreakDays } from '../lib/dailyStreak.js';

interface HomeScreenProps {
  initialName: string;
  initialAvatar: string;
  initialRoomCode: string;
  dailyAlreadyPlayed?: boolean;
  dailyStreak?: number;
  loading: boolean;
  error: string | null;
  onCreateRoom: (name: string, avatar: string) => void;
  onJoinRoom: (code: string, name: string, avatar: string) => void;
  onOpenDaily: (name: string, avatar: string, selection?: DailyCalendarSelection) => void;
}

export function HomeScreen({
  initialName,
  initialAvatar,
  initialRoomCode,
  dailyAlreadyPlayed = false,
  dailyStreak = 0,
  loading,
  error,
  onCreateRoom,
  onJoinRoom,
  onOpenDaily,
}: HomeScreenProps) {
  const [mode, setMode] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [name, setName] = useState(initialName);
  const [avatarConfig, setAvatarConfig] = useState<AvatarConfig>(() =>
    parseAvatar(initialAvatar)
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [roomCode, setRoomCode] = useState(initialRoomCode.toUpperCase());
  const [nameHint, setNameHint] = useState(false);
  const [nameShakeKey, setNameShakeKey] = useState(0);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const promptForName = () => {
    setNameHint(true);
    setNameShakeKey((k) => k + 1);
    nameInputRef.current?.focus();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockMobileAudio();
    sfx.unlock();
    podiumAudio.unlock();
    const trimmedName = name.trim();
    if (!trimmedName) {
      promptForName();
      return;
    }

    const encoded = encodeAvatar(avatarConfig);
    if (mode === 'create') {
      onCreateRoom(trimmedName, encoded);
    } else {
      const code = roomCode.trim().toUpperCase();
      if (!code) return;
      onJoinRoom(code, trimmedName, encoded);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center px-4 pt-safe-6 pb-safe-6">
      {/* Top-right ? Guide Button (aligned cleanly beside the floating report flag) */}
      <button
        type="button"
        onClick={() => setHowToPlayOpen(true)}
        title="Cum se joacă?"
        aria-label="Cum se joacă?"
        className="absolute top-safe-3 right-[3.625rem] z-40 flex h-9 w-9 items-center justify-center rounded-full border border-[#F5C542]/45 bg-[#190D2C]/80 text-[#FCE38A] shadow-lg shadow-black/50 backdrop-blur-md transition-all hover:border-[#F5C542] hover:bg-[#24133D]/90 hover:text-[#FFF4C2] active:scale-90"
      >
        <CircleHelp className="h-4.5 w-4.5" />
      </button>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md"
      >
        <div className="mb-5">
          <GoldCrownLogo />
        </div>

        <div className="card-royal-glow rounded-3xl p-5">
          {/* Minimalist Mode Tabs */}
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-black/45 p-1 border border-[#F5C542]/15">
            <button
              type="button"
              onClick={() => setMode('create')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider transition-all ${
                mode === 'create'
                  ? 'bg-[#F5C542]/20 text-[#FCE38A] border border-[#F5C542]/45'
                  : 'text-[#C8B998]/65 hover:text-[#FBF7EE]'
              }`}
            >
              <PlusCircle className="h-3.5 w-3.5" />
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
            {/* Compact Avatar Preview + Quick Actions */}
            <div className="flex items-center gap-3.5 rounded-2xl border border-[#F5C542]/18 bg-black/30 p-3">
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                className="shrink-0 transition-transform active:scale-95"
                title="Personalizează avatarul"
              >
                <PlayerAvatar
                  avatar={avatarConfig}
                  size={68}
                  ringClassName="border-2 border-[#F5C542]/75"
                />
              </button>

              <div className="min-w-0 flex-1 space-y-2">
                <motion.div
                  key={nameShakeKey}
                  animate={nameShakeKey > 0 ? { x: [0, -6, 6, -4, 4, 0] } : undefined}
                  transition={{ duration: 0.3 }}
                >
                  <input
                    ref={nameInputRef}
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (nameHint && e.target.value.trim()) setNameHint(false);
                    }}
                    maxLength={20}
                    placeholder="Numele tău..."
                    autoComplete="off"
                    className={`w-full rounded-xl border bg-black/45 px-3.5 py-2.5 text-base font-semibold text-[#FBF7EE] placeholder:text-[#A99B7D]/45 focus:outline-none focus:ring-2 transition-colors ${
                      nameHint
                        ? 'border-amber-400 ring-2 ring-amber-400/35 focus:border-amber-300 focus:ring-amber-400/35'
                        : 'border-[#F5C542]/25 focus:border-[#F5C542] focus:ring-[#F5C542]/20'
                    }`}
                  />
                  {nameHint && (
                    <p className="mt-1 px-1 text-[11px] font-semibold text-[#FCE38A]">
                      Introdu numele tău ca să joci
                    </p>
                  )}
                </motion.div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(true)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/12 px-2.5 py-1.5 text-xs font-bold text-[#FCE38A] transition-colors hover:bg-[#F5C542]/20 active:scale-95"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Avatar
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvatarConfig(randomAvatar())}
                    title="Avatar aleatoriu"
                    className="flex items-center justify-center rounded-xl border border-white/12 bg-black/40 px-3 py-1.5 text-[#E6D5A9] transition-colors hover:border-[#F5C542]/40 hover:text-[#FCE38A] active:scale-95"
                  >
                    <Dices className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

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
                  className={`font-royal w-full rounded-2xl border border-[#F5C542]/35 bg-black/50 px-4 py-3 text-center font-bold text-[#FCE38A] placeholder:text-[#A99B7D]/35 focus:border-[#F5C542] focus:outline-none focus:ring-2 focus:ring-[#F5C542]/20 ${
                    roomCode
                      ? 'indent-[0.28em] text-2xl tracking-[0.28em]'
                      : 'indent-[0.18em] text-xl tracking-[0.18em]'
                  }`}
                />
              </motion.div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-center text-xs font-semibold text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || (mode === 'join' && Boolean(name.trim()) && roomCode.trim().length < 3)}
              className="btn-gold-24k flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-sm font-extrabold uppercase tracking-widest"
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

        {/* Maneaua Zilei — Instant-Start Daily Challenge Banner + Archive Calendar Trigger */}
        <div className="mt-3.5 flex w-full items-center gap-2 rounded-3xl border border-[#F5C542]/45 bg-gradient-to-r from-[#23123A]/92 via-[#190D2C]/94 to-[#26170B]/88 p-2 shadow-lg shadow-black/45 transition-all hover:border-[#F5C542]/80 hover:shadow-[0_0_24px_rgba(245,197,66,0.18)]">
          <button
            type="button"
            onClick={() => {
              unlockMobileAudio();
              sfx.unlock();
              const trimmed = name.trim();
              if (!dailyAlreadyPlayed && !trimmed) {
                promptForName();
                return;
              }
              onOpenDaily(trimmed, encodeAvatar(avatarConfig));
            }}
            className="group flex min-w-0 flex-1 items-center justify-between gap-2.5 rounded-2xl px-2 py-1.5 text-left active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#F5C542]/50 bg-gradient-to-br from-[#F5C542]/24 via-[#C98A12]/14 to-[#140A24] text-[#FCE38A]">
                <Headphones className="h-5 w-5" />
              </span>

              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-royal text-sm sm:text-base font-black tracking-[0.12em] text-gold-24k">
                  MANEAUA ZILEI
                </span>
                {dailyStreak > 0 && (
                  <span
                    title={`Serie activă: ${formatStreakDays(dailyStreak)} la rând`}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[#FCE38A]"
                  >
                    <Flame className="h-3 w-3 fill-amber-400 text-amber-300" />
                    {formatStreakDays(dailyStreak)}
                  </span>
                )}
                {dailyAlreadyPlayed && (
                  <span className="rounded-full border border-emerald-400/40 bg-emerald-950/60 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-emerald-300">
                    Jucată
                  </span>
                )}
              </div>
            </div>

            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform group-hover:scale-105 ${
                dailyAlreadyPlayed
                  ? 'border border-[#F5C542]/45 bg-[#F5C542]/16 text-[#FCE38A]'
                  : 'btn-gold-24k'
              }`}
            >
              {dailyAlreadyPlayed ? (
                <Trophy className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4 translate-x-[1px] fill-current" />
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCalendarOpen(true)}
            title="Arhivă Maneaua Zilei"
            aria-label="Arhivă Maneaua Zilei"
            className="mr-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#F5C542]/38 bg-black/40 text-[#FCE38A] transition-all hover:border-[#F5C542] hover:bg-[#F5C542]/18 active:scale-90"
          >
            <Calendar className="h-4 w-4" />
          </button>
        </div>

        {/* Discreet PWA Install App Button (auto-hidden when already installed) */}
        <InstallAppButton />
      </motion.div>

      <AvatarEditorModal
        open={editorOpen}
        config={avatarConfig}
        onChange={setAvatarConfig}
        onClose={() => setEditorOpen(false)}
      />

      <HowToPlayModal open={howToPlayOpen} onClose={() => setHowToPlayOpen(false)} />

      <DailyCalendarModal
        open={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        onSelectDay={(selection) => {
          setCalendarOpen(false);
          unlockMobileAudio();
          sfx.unlock();
          const trimmed = name.trim();
          if (selection.isToday && selection.kind === 'unplayed' && !trimmed) {
            promptForName();
            return;
          }
          onOpenDaily(trimmed, encodeAvatar(avatarConfig), selection);
        }}
      />
    </div>
  );
}
