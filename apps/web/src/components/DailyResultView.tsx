import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Disc3,
  Flame,
  Headphones,
  History,
  Loader2,
  Play,
  Share2,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import type { DailyResultPayload } from '@regele/shared';
import { PlayerAvatar } from './PlayerAvatar.js';
import { MuteToggleButton } from './MuteToggleButton.js';
import { DailyShareModal } from './daily/DailyShareModal.js';
import {
  DailyCalendarModal,
  type DailyCalendarSelection,
} from './daily/DailyCalendarModal.js';
import { isIOSDevice, setAppMuted } from '../lib/audioUnlock.js';
import {
  copyTextToClipboard,
  formatAvgSeconds,
  formatCountdown,
  formatRoDate,
  formatSeconds,
  formatShortRoDate,
} from '../lib/formatters.js';
import { useDailyLoopAudio } from '../hooks/useDailyLoopAudio.js';
import {
  formatStreakDays,
  getActiveDailyStreak,
  getRomaniaTodayKey,
  recordDailyOutcome,
  type DailyStreakState,
} from '../lib/dailyStreak.js';
import { saveLocalArchiveOutcome } from '../lib/dailyArchive.js';
import {
  buildDailyShareText,
  generateDailyShareCard,
  type GeneratedShareCard,
} from '../lib/dailyShareCard.js';

interface DailyResultViewProps {
  result: DailyResultPayload;
  initialMuted?: boolean;
  onMutedChange?: (muted: boolean) => void;
  onBack: () => void;
  onPlayToday?: () => void;
  onSelectArchiveDay?: (selection: DailyCalendarSelection) => void;
}

/**
 * Tilted, cracked antique-gold Royal Crown emblem for the "Nu ai ghicit-o azi" state —
 * sculpted silhouette with a jagged fracture splitting the right-center side and a loose shard.
 */
function FallenRoyalCrown() {
  return (
    <div className="mx-auto mb-2.5 flex items-center justify-center">
      <svg
        viewBox="0 0 128 66"
        className="h-12 w-26 -rotate-6 drop-shadow-[0_6px_18px_rgba(245,197,66,0.18)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="fallen-crown-metal" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#EFE0B8" stopOpacity="0.92" />
            <stop offset="48%" stopColor="#B6934A" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#5E461F" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="fallen-crown-right" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#D6C08A" stopOpacity="0.82" />
            <stop offset="55%" stopColor="#947436" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#4B3717" stopOpacity="0.88" />
          </linearGradient>
        </defs>

        {/* Left / main intact portion of the crown (split along a jagged lightning fracture) */}
        <path
          d="M16 44 L10 20 Q24 32 32 30 Q38 21 42 15 Q50 30 54 28 Q58 17 60 11 L64 23 L57 30 L64 38 L58 46 Q37 49 16 44 Z"
          fill="url(#fallen-crown-metal)"
          stroke="#F5E6BE"
          strokeOpacity="0.38"
          strokeWidth="1.1"
        />
        <path
          d="M18 47 Q38 51 57 50 L61 56 Q39 58 21 54 Z"
          fill="url(#fallen-crown-metal)"
        />

        {/* Right fractured piece — slightly shifted & tilted away to show the clean crack */}
        <g transform="translate(4.5, 1.5) rotate(4 82 34)">
          <path
            d="M64 22 L66 28 Q70 30 78 15 Q82 21 88 30 Q96 32 110 20 L104 44 Q83 48 62 46 L68 38 L61 30 Z"
            fill="url(#fallen-crown-right)"
            stroke="#E6D5A9"
            strokeOpacity="0.34"
            strokeWidth="1.1"
          />
          <path
            d="M62 50 Q82 51 102 47 L99 54 Q81 58 65 56 Z"
            fill="url(#fallen-crown-right)"
          />
          <circle cx="78" cy="13" r="2.3" fill="#E6D5A9" fillOpacity="0.5" />
        </g>

        {/* Subtle hairline fracture on left flank + tiny detached golden shard */}
        <path
          d="M36 45 L40 38 L37 33"
          fill="none"
          stroke="#0D0718"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polygon points="64,9 68,12 65,15 62,12" fill="#E6D5A9" fillOpacity="0.72" />
        <polygon points="69,48 72,50 70,53 67,51" fill="#C9A55A" fillOpacity="0.65" />
        <circle cx="42" cy="13" r="2.4" fill="#EFE0B8" fillOpacity="0.62" />
      </svg>
    </div>
  );
}

export function DailyResultView({
  result,
  initialMuted = false,
  onMutedChange,
  onBack,
  onPlayToday,
  onSelectArchiveDay,
}: DailyResultViewProps) {
  const isArchive = Boolean(result.isArchive);
  const isToday = result.dateKey === getRomaniaTodayKey();

  const [streak, setStreak] = useState<DailyStreakState>(() =>
    !isArchive && isToday
      ? recordDailyOutcome(result.dateKey, result.attempt.guessed)
      : getActiveDailyStreak()
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [muted, setMuted] = useState(initialMuted);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [showSongOnCard, setShowSongOnCard] = useState(false);
  const [generatingCard, setGeneratingCard] = useState(false);
  const [shareCards, setShareCards] = useState<{
    hidden: GeneratedShareCard | null;
    revealed: GeneratedShareCard | null;
  }>({ hidden: null, revealed: null });
  const [downloaded, setDownloaded] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  const shareCardsRef = useRef(shareCards);
  shareCardsRef.current = shareCards;

  useEffect(() => {
    if (!isArchive && isToday) {
      setStreak(recordDailyOutcome(result.dateKey, result.attempt.guessed));
    } else {
      setStreak(getActiveDailyStreak());
      if (isArchive) {
        saveLocalArchiveOutcome(result.dateKey, {
          guessed: result.attempt.guessed,
          timeMs: result.attempt.timeMs,
          playerName: result.attempt.playerName,
          avatar: result.attempt.avatar,
        });
      }
    }
  }, [
    isArchive,
    isToday,
    result.dateKey,
    result.attempt.guessed,
    result.attempt.timeMs,
    result.attempt.playerName,
    result.attempt.avatar,
  ]);

  // Clear cached share cards whenever switching to a different day
  useEffect(() => {
    if (shareCardsRef.current.hidden?.objectUrl) {
      URL.revokeObjectURL(shareCardsRef.current.hidden.objectUrl);
    }
    if (shareCardsRef.current.revealed?.objectUrl) {
      URL.revokeObjectURL(shareCardsRef.current.revealed.objectUrl);
    }
    setShareCards({ hidden: null, revealed: null });
    setShareOpen(false);
  }, [result.dateKey]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (shareCardsRef.current.hidden?.objectUrl) {
        URL.revokeObjectURL(shareCardsRef.current.hidden.objectUrl);
      }
      if (shareCardsRef.current.revealed?.objectUrl) {
        URL.revokeObjectURL(shareCardsRef.current.revealed.objectUrl);
      }
    };
  }, []);

  useEffect(() => {
    setAppMuted(muted);
    onMutedChange?.(muted);
  }, [muted, onMutedChange]);

  useDailyLoopAudio(result.song.audioUrl, muted);

  const { attempt, song, stats, top5, dayNumber, dateKey, nextResetAt } = result;
  const remainingUntilNext = Math.max(0, nextResetAt - nowMs);
  const isNewDayAvailable = isToday && remainingUntilNext === 0;
  const isIos = isIOSDevice();
  const isOutsideTop5 = Boolean(!isArchive && attempt.guessed && attempt.rank && attempt.rank > 5);
  const activeShareCard = showSongOnCard ? shareCards.revealed : shareCards.hidden;

  const canNativeShareFile = (() => {
    if (!activeShareCard || typeof navigator === 'undefined') return false;
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
      return false;
    }
    try {
      const testFile = new File([activeShareCard.blob], activeShareCard.filename, {
        type: 'image/png',
      });
      return navigator.canShare({ files: [testFile] });
    } catch {
      return false;
    }
  })();

  const ensureShareCard = useCallback(
    async (withSong: boolean): Promise<GeneratedShareCard> => {
      const cached = withSong ? shareCardsRef.current.revealed : shareCardsRef.current.hidden;
      if (cached) return cached;
      const generated = await generateDailyShareCard(result, streak.currentStreak, {
        showSong: withSong,
      });
      setShareCards((prev) =>
        withSong ? { ...prev, revealed: generated } : { ...prev, hidden: generated }
      );
      return generated;
    },
    [result, streak.currentStreak]
  );

  const handleOpenShare = async () => {
    setGeneratingCard(true);
    try {
      // Pre-generate both variants in parallel so toggling Fără spoiler <-> Arată piesa is 0ms instant!
      await Promise.all([ensureShareCard(false), ensureShareCard(true)]);
      setShareOpen(true);
    } catch {
      // Fallback: try generating at least the active variant, else copy text
      try {
        await ensureShareCard(showSongOnCard);
        setShareOpen(true);
      } catch {
        if (await copyTextToClipboard(buildDailyShareText(result, streak.currentStreak))) {
          setCopiedText(true);
          setTimeout(() => setCopiedText(false), 2000);
        }
      }
    } finally {
      setGeneratingCard(false);
    }
  };

  const handleToggleSpoilerMode = async (withSong: boolean) => {
    if (withSong === showSongOnCard) return;
    setShowSongOnCard(withSong);
    const cached = withSong ? shareCardsRef.current.revealed : shareCardsRef.current.hidden;
    if (cached) return;
    setGeneratingCard(true);
    try {
      await ensureShareCard(withSong);
    } finally {
      setGeneratingCard(false);
    }
  };

  const handleDownloadCard = () => {
    if (!activeShareCard) return;
    const link = document.createElement('a');
    link.href = activeShareCard.objectUrl;
    link.download = activeShareCard.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2000);
  };

  const handleNativeShareCard = async () => {
    if (!activeShareCard) return;
    try {
      const file = new File([activeShareCard.blob], activeShareCard.filename, {
        type: 'image/png',
      });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          text: activeShareCard.text,
        });
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
    }
    handleDownloadCard();
  };

  const handleCopyText = async () => {
    const text = activeShareCard?.text ?? buildDailyShareText(result, streak.currentStreak);
    if (await copyTextToClipboard(text)) {
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full">
      {song.audioUrl && (
        <MuteToggleButton muted={muted} onToggle={() => setMuted((m) => !m)} />
      )}

      <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col px-4 pb-safe-6 pt-safe-3">
      {/* Top Bar (Mute + Report sit absolute top-right) */}
      <div className={`mb-4 flex items-center justify-between gap-2 ${song.audioUrl ? 'pr-[84px]' : 'pr-12'}`}>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            title="Înapoi"
            aria-label="Înapoi"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-black/35 text-[#E6D5A9] transition-colors hover:border-[#F5C542]/45 hover:text-[#FCE38A] active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          {onSelectArchiveDay && (
            <button
              type="button"
              onClick={() => setCalendarOpen(true)}
              title="Arhivă zile anterioare"
              aria-label="Arhivă zile anterioare"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/38 bg-[#F5C542]/12 text-[#FCE38A] transition-colors hover:border-[#F5C542] hover:bg-[#F5C542]/22 active:scale-95"
            >
              <Calendar className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 rounded-full border border-[#F5C542]/40 bg-[#F5C542]/12 px-2.5 sm:px-3 py-1.5 whitespace-nowrap">
          {isArchive ? (
            <History className="h-3.5 w-3.5 shrink-0 text-slate-300" />
          ) : (
            <Headphones className="h-3.5 w-3.5 shrink-0 text-[#F5C542]" />
          )}
          <span className="font-royal text-[10px] sm:text-[11px] font-extrabold tracking-[0.1em] sm:tracking-[0.12em] text-[#FCE38A]">
            MANEAUA ZILEI #{dayNumber}
          </span>
        </div>
      </div>

      {/* Hero Outcome + Song Reveal Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="card-royal-glow relative mb-4 overflow-hidden rounded-3xl"
      >
        {/* Subtle top radial ambient glow */}
        <div
          className={`pointer-events-none absolute -top-12 left-1/2 h-36 w-64 -translate-x-1/2 rounded-full blur-3xl ${
            attempt.guessed ? 'bg-[#F5C542]/20' : 'bg-[#C98A12]/12'
          }`}
        />

        <div className="relative px-5 pb-5 pt-5 text-center">
          <div className="flex items-center justify-center gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#E6D5A9]/60">
              {formatRoDate(dateKey)}
            </p>
            {isArchive && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-400/40 bg-slate-400/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-slate-200">
                <History className="h-2.5 w-2.5" />
                Reluare
              </span>
            )}
          </div>

          {attempt.guessed && attempt.timeMs !== null ? (
            <>
              <div className="font-royal mt-2.5 text-5xl sm:text-6xl font-black leading-none tracking-tight text-gold-24k tabular-nums">
                {formatSeconds(attempt.timeMs)}
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/35 py-1 pl-1.5 pr-3">
                  <PlayerAvatar
                    avatar={attempt.avatar}
                    size={24}
                    crown={!isArchive && attempt.rank === 1}
                    ringClassName="border border-[#F5C542]/60"
                  />
                  <span className="text-xs font-bold text-[#FBF7EE]">{attempt.playerName}</span>
                </div>

                {!isArchive && isToday && streak.currentStreak >= 1 && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/14 px-3 py-1.5 text-xs font-extrabold text-[#FCE38A]">
                    <Flame className="h-3.5 w-3.5 fill-amber-400 text-amber-300" />
                    <span>{formatStreakDays(streak.currentStreak)} la rând</span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="pt-3 pb-1">
              <FallenRoyalCrown />
              <h2 className="font-royal text-xl sm:text-2xl font-black tracking-[0.1em] text-[#E6D5A9]">
                {isToday ? 'NU AI GHICIT-O AZI' : 'NU AI GHICIT-O'}
              </h2>
              <div className="mx-auto my-2 flex items-center justify-center gap-2">
                <span className="h-px w-8 bg-gradient-to-r from-transparent to-[#F5C542]/45" />
                <span className="h-1 w-1 rotate-45 bg-[#F5C542]/60" />
                <span className="h-px w-8 bg-gradient-to-l from-transparent to-[#F5C542]/45" />
              </div>
              <p className="text-xs font-medium text-[#C8B998]/80">
                {isToday ? 'Revino mâine pentru o nouă piesă' : 'Încearcă o altă zi din arhivă'}
              </p>
            </div>
          )}
        </div>

        {/* Song Reveal Strip */}
        <div className="flex items-center gap-3.5 border-t border-[#F5C542]/18 bg-black/35 px-4 py-3.5">
          {song.coverUrl ? (
            <img
              src={song.coverUrl}
              alt={song.title}
              crossOrigin="anonymous"
              className="h-16 w-16 shrink-0 rounded-2xl border border-[#F5C542]/45 object-cover shadow-md shadow-black/60"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#F5C542]/35 bg-[#160D28]">
              <Disc3 className="h-8 w-8 text-[#F5C542]" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E6D5A9]/55">
              {isToday ? 'Piesa de azi' : `Piesa zilei #${dayNumber}`}
            </div>
            <h3 className="truncate text-base sm:text-lg font-extrabold leading-snug text-[#FBF7EE]">
              {song.title}
            </h3>
            <div className="mt-0.5 flex items-center gap-2">
              <span className="truncate text-xs sm:text-sm font-semibold text-[#FCE38A]/90">
                {song.artistDisplay}
              </span>
              {song.releaseYear && (
                <span className="shrink-0 rounded-full border border-white/10 bg-black/45 px-2 py-0.5 text-[10px] font-bold text-[#C8B998]">
                  {song.releaseYear}
                </span>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Clean Minimalist Global Daily Statistics Strip */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
        className="mb-4 grid grid-cols-3 gap-2"
      >
        <div className="card-royal flex flex-col items-center justify-center rounded-2xl px-2 py-3 text-center">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#E6D5A9]/65">
            <Users className="h-3 w-3 text-[#F5C542]" />
            Au ghicit
          </div>
          <div className="mt-1 text-base sm:text-lg font-black text-[#FBF7EE] tabular-nums">
            {stats.guessedCount}
            <span className="text-xs font-bold text-[#C8B998]/65">/{stats.totalPlayers}</span>
          </div>
        </div>

        <div className="card-royal flex flex-col items-center justify-center rounded-2xl px-2 py-3 text-center">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#E6D5A9]/65">
            <Zap className="h-3 w-3 text-[#F5C542]" />
            Timp mediu
          </div>
          <div className="mt-1 text-base sm:text-lg font-black text-[#FCE38A] tabular-nums">
            {formatAvgSeconds(stats.avgTimeMs)}
          </div>
        </div>

        {isToday ? (
          <div className="card-royal flex flex-col items-center justify-center rounded-2xl px-2 py-3 text-center">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#E6D5A9]/65">
              <Clock className="h-3 w-3 text-[#F5C542]" />
              Următoarea
            </div>
            {isNewDayAvailable ? (
              <button
                type="button"
                onClick={() => (onPlayToday ? onPlayToday() : onBack())}
                className="mt-1 rounded-lg bg-[#F5C542]/22 px-2.5 py-0.5 text-xs font-extrabold text-[#FCE38A] transition-colors hover:bg-[#F5C542]/35 active:scale-95"
              >
                Joacă azi!
              </button>
            ) : (
              <div className="mt-1 text-sm sm:text-base font-black text-[#FBF7EE] tabular-nums">
                {formatCountdown(remainingUntilNext)}
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setCalendarOpen(true)}
            className="card-royal flex flex-col items-center justify-center rounded-2xl px-2 py-3 text-center transition-colors hover:border-[#F5C542]/50 active:scale-95"
          >
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#E6D5A9]/65">
              <Calendar className="h-3 w-3 text-[#F5C542]" />
              Data
            </div>
            <div className="mt-1 text-sm sm:text-base font-black text-[#FBF7EE] tabular-nums">
              {formatShortRoDate(dateKey)}
            </div>
          </button>
        )}
      </motion.div>

      {/* Midnight rollover banner when a fresh Maneaua Zilei is ready */}
      {isNewDayAvailable && (
        <button
          type="button"
          onClick={() => (onPlayToday ? onPlayToday() : onBack())}
          className="btn-gold-24k mb-4 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider"
        >
          <Play className="h-4 w-4 fill-current" />
          A apărut Maneaua Zilei de azi! Joacă acum
        </button>
      )}

      {/* Top 5 Global Daily Leaderboard */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.14 }}
        className="card-royal mb-5 rounded-3xl p-4"
      >
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-[#F5C542]/45 bg-[#F5C542]/16 text-[#FCE38A]">
            <Trophy className="h-3.5 w-3.5" />
          </span>
          <h3 className="font-royal text-sm font-black tracking-[0.12em] text-[#FCE38A]">
            {isToday ? 'TOP 5 ASTĂZI' : `TOP 5 · ZIUA #${dayNumber}`}
          </h3>
        </div>

        {top5.length === 0 ? (
          <div className="rounded-2xl border border-white/8 bg-black/30 px-4 py-6 text-center text-xs font-semibold text-[#C8B998]/75">
            {isToday ? 'Nimeni nu a ghicit încă piesa de azi.' : 'Nimeni nu a ghicit piesa în acea zi.'}
          </div>
        ) : (
          <div className="space-y-1.5">
            {top5.map((entry, idx) => {
              const isFirst = entry.rank === 1;
              const isSecond = entry.rank === 2;
              const isThird = entry.rank === 3;

              const rowStyle = isFirst
                ? 'border-[#F5C542]/65 bg-gradient-to-r from-[#F5C542]/24 via-[#C98A12]/12 to-black/40 shadow-[0_0_22px_rgba(245,197,66,0.16)]'
                : isSecond
                  ? 'border-slate-300/35 bg-gradient-to-r from-slate-300/14 to-black/35'
                  : isThird
                    ? 'border-amber-500/35 bg-gradient-to-r from-amber-600/16 to-black/35'
                    : 'border-white/7 bg-black/30';

              const rankBadgeStyle = isFirst
                ? 'bg-gradient-to-br from-[#FFF4C2] via-[#F5C542] to-[#B47812] text-[#140B02] shadow-[0_0_12px_rgba(245,197,66,0.45)]'
                : isSecond
                  ? 'bg-gradient-to-br from-slate-100 to-slate-400 text-[#120A1E]'
                  : isThird
                    ? 'bg-gradient-to-br from-amber-300 to-amber-700 text-[#140B02]'
                    : 'border border-white/10 bg-black/45 text-[#C8B998]/85';

              return (
                <motion.div
                  key={`${entry.rank}-${entry.playerName}`}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.16 + idx * 0.03 }}
                  className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2 ${rowStyle} ${
                    entry.isCurrentUser ? 'ring-1 ring-[#FCE38A]/85' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-black tabular-nums ${rankBadgeStyle}`}
                    >
                      {entry.rank}
                    </span>

                    <PlayerAvatar
                      avatar={entry.avatar}
                      size={isFirst ? 34 : 30}
                      crown={isFirst}
                      ringClassName={
                        isFirst
                          ? 'border-[1.5px] border-[#FCE38A]'
                          : entry.isCurrentUser
                            ? 'border border-[#F5C542]/75'
                            : 'border border-white/15'
                      }
                    />

                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`truncate text-xs sm:text-sm font-bold ${
                          isFirst ? 'text-[#FFF4C2]' : 'text-[#FBF7EE]'
                        }`}
                      >
                        {entry.playerName}
                      </span>
                      {entry.isCurrentUser && (
                        <span className="shrink-0 rounded-md bg-[#F5C542]/25 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#FCE38A]">
                          TU
                        </span>
                      )}
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-xl px-2.5 py-1 text-xs font-extrabold tabular-nums ${
                      isFirst
                        ? 'bg-[#F5C542]/25 text-[#FFF4C2]'
                        : isSecond
                          ? 'bg-slate-300/15 text-slate-100'
                          : isThird
                            ? 'bg-amber-500/18 text-amber-200'
                            : 'bg-black/45 text-[#E6D5A9]'
                    }`}
                  >
                    {formatSeconds(entry.timeMs)}
                  </span>
                </motion.div>
              );
            })}

            {/* Dedicated highlighted row if current user guessed outside Top 5 */}
            {isOutsideTop5 && attempt.timeMs !== null && attempt.rank && (
              <>
                <div className="flex justify-center py-0.5 pl-[0.4em] text-[10px] tracking-[0.4em] text-[#C8B998]/40">
                  •••
                </div>
                <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#F5C542]/60 bg-[#F5C542]/14 px-3 py-2 ring-1 ring-[#FCE38A]/50">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-lg bg-[#F5C542]/25 px-1.5 text-[11px] font-black text-[#FCE38A] tabular-nums">
                      {attempt.rank}
                    </span>
                    <PlayerAvatar
                      avatar={attempt.avatar}
                      size={30}
                      ringClassName="border border-[#F5C542]/75"
                    />
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-xs sm:text-sm font-bold text-[#FCE38A]">
                        {attempt.playerName}
                      </span>
                      <span className="shrink-0 rounded-md bg-[#F5C542]/25 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#FCE38A]">
                        TU
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-xl bg-[#F5C542]/22 px-2.5 py-1 text-xs font-extrabold text-[#FFF4C2] tabular-nums">
                    {formatSeconds(attempt.timeMs)}
                  </span>
                </div>
              </>
            )}
          </div>
        )}
      </motion.div>

      {/* Bottom Primary CTA */}
      <div className="mt-auto">
        {isToday ? (
          <button
            type="button"
            disabled={generatingCard}
            onClick={() => void handleOpenShare()}
            className="btn-gold-24k flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-xs sm:text-sm font-extrabold uppercase tracking-widest"
          >
            {generatingCard ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : copiedText && !shareOpen ? (
              <Check className="h-4 w-4" />
            ) : (
              <Share2 className="h-4 w-4" />
            )}
            {generatingCard ? 'Se creează...' : copiedText && !shareOpen ? 'Copiat!' : 'Distribuie'}
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setCalendarOpen(true)}
              className="flex items-center justify-center gap-2 rounded-2xl border border-[#F5C542]/40 bg-black/40 py-3.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#FCE38A] transition-colors hover:border-[#F5C542] hover:bg-[#F5C542]/12 active:scale-95"
            >
              <Calendar className="h-4 w-4" />
              Calendar
            </button>
            <button
              type="button"
              onClick={() => (onPlayToday ? onPlayToday() : onBack())}
              className="btn-gold-24k flex items-center justify-center gap-2 rounded-2xl py-3.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider"
            >
              <Play className="h-4 w-4 fill-current" />
              Ziua de azi
            </button>
          </div>
        )}
      </div>

      <DailyCalendarModal
        open={calendarOpen}
        activeDateKey={dateKey}
        onClose={() => setCalendarOpen(false)}
        onSelectDay={(selection) => {
          setCalendarOpen(false);
          if (selection.dateKey === dateKey) return;
          onSelectArchiveDay?.(selection);
        }}
      />

      <DailyShareModal
        open={shareOpen}
        dayNumber={dayNumber}
        showSongOnCard={showSongOnCard}
        generatingCard={generatingCard}
        shareCards={shareCards}
        activeShareCard={activeShareCard}
        canNativeShareFile={canNativeShareFile}
        isIos={isIos}
        downloaded={downloaded}
        copiedText={copiedText}
        onClose={() => setShareOpen(false)}
        onToggleSpoilerMode={(withSong) => void handleToggleSpoilerMode(withSong)}
        onNativeShare={() => void handleNativeShareCard()}
        onDownload={handleDownloadCard}
        onCopyText={() => void handleCopyText()}
      />
      </div>
    </div>
  );
}
