import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Headphones,
  History,
  RotateCcw,
  Send,
} from 'lucide-react';
import type {
  DailyGuessResponse,
  DailyResultPayload,
  DailyStartResponse,
  DailyStartSession,
  DailyStatusResponse,
  GuessEvaluation,
} from '@regele/shared';
import { DailyResultView } from './DailyResultView.js';
import type { DailyCalendarSelection } from './daily/DailyCalendarModal.js';
import { MuteToggleButton } from './MuteToggleButton.js';
import {
  getLocalArchiveEntry,
  saveLocalArchiveOutcome,
} from '../lib/dailyArchive.js';
import {
  getSharedAudio,
  isAppMuted,
  isIOSDevice,
  safeSetVolume,
  setAppMuted,
  unlockMobileAudio,
  updateMediaSessionMetadata,
} from '../lib/audioUnlock.js';
import { hangoverAudio } from '../lib/hangoverAudio.js';
import { sfx } from '../lib/sfx.js';
import { useLockVisualViewport } from '../hooks/useVisualViewport.js';

interface DailyChallengeScreenProps {
  playerName: string;
  avatar: string;
  initialSelection?: DailyCalendarSelection | null;
  onBack: () => void;
  onHideReportChange?: (hide: boolean) => void;
  onActiveSongChange?: (song: { title: string; artist: string } | null) => void;
}

/**
 * Instant-start Maneaua Zilei screen:
 * - Preloads today's 30s audio preview during a snappy 3-2-1 countdown so mobile 4G never loses seconds
 * - Resumes Web Audio context cleanly so prior Haotic Mahmureală never leaves Daily muted
 * - Supports Archive Calendar browsing & past-day replays (which never enter official leaderboards or streak)
 */
export function DailyChallengeScreen({
  playerName,
  avatar,
  initialSelection = null,
  onBack,
  onHideReportChange,
  onActiveSongChange,
}: DailyChallengeScreenProps) {
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<DailyResultPayload | null>(null);
  const [session, setSession] = useState<DailyStartSession | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [submitting, setSubmitting] = useState(false);
  const [guessText, setGuessText] = useState('');
  const [feedback, setFeedback] = useState<GuessEvaluation | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [audioLoadError, setAudioLoadError] = useState(false);

  const [muted, setMuted] = useState(isAppMuted);

  const inputRef = useRef<HTMLInputElement>(null);
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const avatarRef = useRef(avatar);
  avatarRef.current = avatar;
  const activeSelectionRef = useRef<DailyCalendarSelection | null>(initialSelection);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const onHideReportChangeRef = useRef(onHideReportChange);
  onHideReportChangeRef.current = onHideReportChange;
  const onActiveSongChangeRef = useRef(onActiveSongChange);
  onActiveSongChangeRef.current = onActiveSongChange;
  const finishingRef = useRef(false);
  const submittingRef = useRef(false);
  const finishRetryCountRef = useRef(0);
  const nextFinishRetryAtRef = useRef(0);
  const lastTickSecRef = useRef(-1);
  const lastCountdownBeepRef = useRef(-1);
  const bootAttemptRef = useRef(0);
  const mountedRef = useRef(true);
  const needsGestureResumeRef = useRef(false);
  const audioRetryCountRef = useRef(0);
  const startedPlaybackTokenRef = useRef<string | null>(null);

  // Stop daily audio cleanly when leaving Maneaua Zilei completely
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      bootAttemptRef.current += 1;
      hangoverAudio.stopSmoothFadeOut();
      const audio = getSharedAudio();
      audio.pause();
      safeSetVolume(audio, 1);
    };
  }, []);

  const bootDaily = useCallback(async (selection?: DailyCalendarSelection | null) => {
      const normalizedSelection = selection ?? null;
      activeSelectionRef.current = normalizedSelection;
      const attemptId = ++bootAttemptRef.current;
      hangoverAudio.stopSmoothFadeOut();
      const audio = getSharedAudio();
      audio.pause();
      safeSetVolume(audio, 1);

      setLoading(true);
      setMuted(isAppMuted());
      setResult(null);
      setSession(null);
      setFeedback(null);
      setGuessText('');
      setError(null);
      setAudioLoadError(false);

      try {
        const trimmed = playerNameRef.current.trim();
        const currentAvatar = avatarRef.current;

        // 1. Opening a day already played LIVE -> fetch real live result directly (no name needed!)
        if (
          normalizedSelection &&
          (normalizedSelection.kind === 'live_win' || normalizedSelection.kind === 'live_loss')
        ) {
          const resp = await fetch(
            `/api/daily/status?date=${encodeURIComponent(normalizedSelection.dateKey)}`
          );
          const data = (await resp.json()) as DailyStatusResponse & { error?: string };
          if (attemptId !== bootAttemptRef.current) return;
          if (!resp.ok) throw new Error(data.error || 'Nu s-a putut încărca ziua selectată.');
          if (data.alreadyPlayed && data.result) {
            setResult(data.result);
            return;
          }
        }

        // 2. Opening a past day already REPLAYED locally -> fetch song + official leaderboard + virtual rank!
        if (
          normalizedSelection &&
          (normalizedSelection.kind === 'archive_win' ||
            normalizedSelection.kind === 'archive_loss')
        ) {
          const local = getLocalArchiveEntry(normalizedSelection.dateKey);
          if (local) {
            const resp = await fetch('/api/daily/archive-result', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                dateKey: normalizedSelection.dateKey,
                playerName: local.playerName || trimmed || 'Jucător',
                avatar: local.avatar || currentAvatar,
                guessed: local.guessed,
                timeMs: local.timeMs,
              }),
            });
            const data = (await resp.json()) as { result?: DailyResultPayload; error?: string };
            if (attemptId !== bootAttemptRef.current) return;
            if (!resp.ok || !data.result) {
              throw new Error(data.error || 'Nu s-a putut încărca rezultatul din arhivă.');
            }
            setResult(data.result);
            return;
          }
        }

        const isPastReplay = Boolean(normalizedSelection && !normalizedSelection.isToday);

        // 3. Today without player name -> check status (show result if played today, else bounce back to enter name)
        if (!isPastReplay && !trimmed) {
          const resp = await fetch('/api/daily/status');
          const data = (await resp.json()) as DailyStatusResponse & { error?: string };
          if (attemptId !== bootAttemptRef.current) return;
          if (!resp.ok) throw new Error(data.error || 'Nu s-a putut încărca Maneaua Zilei.');
          if (data.alreadyPlayed && data.result) {
            setResult(data.result);
          } else {
            onBackRef.current();
          }
          return;
        }

        // 4. Start live (today) or archive replay (past unplayed day)
        const resp = await fetch('/api/daily/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerName: trimmed || 'Jucător',
            avatar: currentAvatar,
            dateKey: isPastReplay ? normalizedSelection?.dateKey : undefined,
          }),
        });
        const data = (await resp.json()) as DailyStartResponse & { error?: string };
        if (attemptId !== bootAttemptRef.current) return;
        if (!resp.ok) throw new Error(data.error || 'Nu s-a putut porni Maneaua Zilei.');

        if (data.alreadyPlayed && data.result) {
          setResult(data.result);
        } else if (data.session) {
          const offset = data.session.serverNow - Date.now();
          setClockOffsetMs(offset);
          setNowMs(Date.now() + offset);
          startedPlaybackTokenRef.current = null;
          audioRetryCountRef.current = 0;
          finishRetryCountRef.current = 0;
          nextFinishRetryAtRef.current = 0;
          setSession(data.session);
        }
      } catch (err) {
        if (attemptId !== bootAttemptRef.current) return;
        setError(err instanceof Error ? err.message : 'Eroare de conexiune.');
      } finally {
        if (attemptId === bootAttemptRef.current) setLoading(false);
      }
  }, []);

  useEffect(() => {
    void bootDaily(initialSelection);
  }, [bootDaily, initialSelection]);

  // Mute sync
  useEffect(() => {
    setAppMuted(muted);
    getSharedAudio().muted = muted;
    hangoverAudio.setMuted(muted);
  }, [muted]);

  const countdownRemainingMs = session?.countdownEndsAt
    ? Math.max(0, session.countdownEndsAt - nowMs)
    : 0;
  const inCountdown = Boolean(session && countdownRemainingMs > 0);
  const countdownSec = Math.max(1, Math.ceil(countdownRemainingMs / 1000));

  useLockVisualViewport(Boolean(session && !inCountdown));

  // Hide floating report button during loading spinner & 3-2-1 countdown (matching multiplayer)
  useEffect(() => {
    onHideReportChangeRef.current?.(loading || inCountdown);
  }, [loading, inCountdown]);

  useEffect(() => {
    onActiveSongChangeRef.current?.(
      result ? { title: result.song.title, artist: result.song.artistDisplay } : null
    );
  }, [result]);

  useEffect(() => {
    return () => {
      onHideReportChangeRef.current?.(false);
      onActiveSongChangeRef.current?.(null);
    };
  }, []);

  // Countdown tick sound (3, 2, 1)
  useEffect(() => {
    if (!inCountdown) {
      lastCountdownBeepRef.current = -1;
      return;
    }
    if (countdownSec !== lastCountdownBeepRef.current) {
      lastCountdownBeepRef.current = countdownSec;
      sfx.playTick(false);
    }
  }, [inCountdown, countdownSec]);

  // Preload audio immediately during 3-2-1 countdown & attach resilient error retry
  useEffect(() => {
    if (!session) return;
    const audio = getSharedAudio();
    hangoverAudio.setEnabled(false);
    hangoverAudio.stopSmoothFadeOut();
    if (isIOSDevice()) {
      hangoverAudio.preloadBufferForUrl(session.audioUrl);
    }
    audio.pause();
    audio.crossOrigin = 'anonymous';
    safeSetVolume(audio, 1);
    audio.preload = 'auto';
    audio.src = session.audioUrl;
    audio.load();
    setAudioLoadError(false);
    audioRetryCountRef.current = 0;

    const onError = () => {
      if (!mountedRef.current) return;
      if (audioRetryCountRef.current < 2) {
        audioRetryCountRef.current += 1;
        // On retry #2, try dropping crossOrigin in case a CDN edge lacks CORS headers
        if (audioRetryCountRef.current === 2 && !hangoverAudio.isGraphAttached()) {
          try {
            audio.removeAttribute('crossorigin');
          } catch {}
        }
        const sep = session.audioUrl.includes('?') ? '&' : '?';
        audio.src = `${session.audioUrl}${sep}r=${audioRetryCountRef.current}`;
        audio.load();
      } else {
        setAudioLoadError(true);
      }
    };

    audio.addEventListener('error', onError);
    return () => {
      audio.removeEventListener('error', onError);
    };
  }, [session]);

  // Start playback right when 3-2-1 countdown finishes
  useEffect(() => {
    if (!session || inCountdown) return;
    if (startedPlaybackTokenRef.current === session.token) return;
    startedPlaybackTokenRef.current = session.token;

    const audio = getSharedAudio();

    const tryPlaySynced = (initialOffsetSec?: number) => {
      if (!mountedRef.current || audio.muted) return;
      hangoverAudio.resumeIfNeeded();
      const syncedNow = Date.now() + clockOffsetMs;
      const elapsedSec =
        initialOffsetSec !== undefined
          ? initialOffsetSec
          : Math.max(0, (syncedNow - session.startedAt) / 1000);
      try {
        if (elapsedSec > 0 && Number.isFinite(audio.duration) && audio.duration > 1) {
          audio.currentTime = Math.min(elapsedSec, Math.max(0, audio.duration - 1));
        }
      } catch {}
      safeSetVolume(audio, 1);
      updateMediaSessionMetadata('Maneaua Zilei');
      audio
        .play()
        .then(() => {
          needsGestureResumeRef.current = false;
          setAudioLoadError(false);
        })
        .catch(() => {
          needsGestureResumeRef.current = true;
        });
    };

    const seekAndPlay = () => tryPlaySynced(session.audioOffsetSec);

    const onVisibility = () => {
      if (document.visibilityState !== 'visible' || !mountedRef.current) return;
      if (!audio.paused || audio.ended || audio.muted) return;
      tryPlaySynced();
    };
    const onFirstGesture = () => {
      hangoverAudio.resumeIfNeeded();
      if (needsGestureResumeRef.current && audio.paused && !audio.ended) {
        tryPlaySynced();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchend', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });

    const onReady = () => {
      audio.removeEventListener('loadedmetadata', onReady);
      audio.removeEventListener('canplay', onReady);
      seekAndPlay();
    };

    const onTimeUpdate = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 6) {
        const rem = audio.duration - audio.currentTime;
        if (rem <= 5) {
          if (isIOSDevice()) {
            if (!hangoverAudio.isFadeOutPlaying()) {
              hangoverAudio.startSmoothFadeOut(session.audioUrl, audio.currentTime, rem * 1000);
            }
          } else {
            safeSetVolume(audio, Math.max(0, rem / 5));
          }
        }
      }
    };

    if (audio.readyState >= 2) {
      seekAndPlay();
    } else {
      audio.addEventListener('loadedmetadata', onReady);
      audio.addEventListener('canplay', onReady);
    }
    audio.addEventListener('timeupdate', onTimeUpdate);

    setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 100);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('touchend', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
      audio.removeEventListener('loadedmetadata', onReady);
      audio.removeEventListener('canplay', onReady);
      audio.removeEventListener('timeupdate', onTimeUpdate);
    };
  }, [session, inCountdown, clockOffsetMs]);

  const handleFinishMissed = useCallback(async (activeToken: string, expectedDateKey: string) => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    const reqAttempt = bootAttemptRef.current;
    finishRetryCountRef.current += 1;
    try {
      const resp = await fetch('/api/daily/finish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: activeToken }),
      });
      const data = (await resp.json()) as { result?: DailyResultPayload; error?: string };
      if (!mountedRef.current || reqAttempt !== bootAttemptRef.current) return;
      if (data.result && data.result.dateKey === expectedDateKey) {
        if (data.result.isArchive) {
          saveLocalArchiveOutcome(data.result.dateKey, {
            guessed: data.result.attempt.guessed,
            timeMs: data.result.attempt.timeMs,
            playerName: data.result.attempt.playerName,
            avatar: data.result.attempt.avatar,
          });
        }
        hangoverAudio.stopSmoothFadeOut();
        setSession(null);
        setResult(data.result);
      } else {
        // Back off 2.5s before retrying so flaky mobile networks never spam /api/daily/finish
        nextFinishRetryAtRef.current = Date.now() + 2500;
        if (data.error) setError(data.error);
      }
    } catch {
      if (mountedRef.current && reqAttempt === bootAttemptRef.current) {
        nextFinishRetryAtRef.current = Date.now() + 2500;
        setError('Eroare de conexiune la finalizare.');
      }
    } finally {
      finishingRef.current = false;
    }
  }, []);

  // Synced countdown + active timer
  useEffect(() => {
    if (!session) return;
    const id = setInterval(() => {
      const syncedNow = Date.now() + clockOffsetMs;
      setNowMs(syncedNow);
      // Allow a brief 350ms settle beat + never cut off an in-flight buzzer-beater guess
      if (
        syncedNow >= session.endsAt + 350 &&
        !submittingRef.current &&
        !finishingRef.current &&
        finishRetryCountRef.current < 4 &&
        Date.now() >= nextFinishRetryAtRef.current
      ) {
        void handleFinishMissed(session.token, session.dateKey);
      }
    }, 60);
    return () => clearInterval(id);
  }, [session, clockOffsetMs, handleFinishMissed]);

  const remainingMs = session
    ? inCountdown
      ? session.durationMs
      : Math.max(0, session.endsAt - nowMs)
    : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressRatio = useMemo(() => {
    if (!session?.durationMs) return 1;
    return Math.max(0, Math.min(1, remainingMs / session.durationMs));
  }, [remainingMs, session?.durationMs]);

  useEffect(() => {
    if (!session || inCountdown) {
      lastTickSecRef.current = -1;
      return;
    }
    if (remainingSec <= 5 && remainingSec >= 1 && remainingSec !== lastTickSecRef.current) {
      lastTickSecRef.current = remainingSec;
      sfx.playTick(true);
    }
  }, [session, inCountdown, remainingSec]);

  const handleGuessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || inCountdown || submitting) return;
    const cleaned = guessText.trim();
    if (!cleaned) return;

    setSubmitting(true);
    submittingRef.current = true;
    const reqAttempt = bootAttemptRef.current;
    const expectedDateKey = session.dateKey;
    try {
      const resp = await fetch('/api/daily/guess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: session.token, guess: cleaned }),
      });
      const data = (await resp.json()) as DailyGuessResponse & { error?: string };
      if (!mountedRef.current || reqAttempt !== bootAttemptRef.current) return;
      if (!resp.ok) {
        if (resp.status === 429) {
          setFeedback({ status: 'wrong', score: 0, message: data.error || 'Prea repede!' });
          setShakeKey((k) => k + 1);
          return;
        }
        throw new Error(data.error || 'Eroare la trimiterea răspunsului.');
      }

      setFeedback(data.evaluation);

      if (data.finished && data.result && data.result.dateKey === expectedDateKey) {
        if (data.result.isArchive) {
          saveLocalArchiveOutcome(data.result.dateKey, {
            guessed: data.result.attempt.guessed,
            timeMs: data.result.attempt.timeMs,
            playerName: data.result.attempt.playerName,
            avatar: data.result.attempt.avatar,
          });
        }
        hangoverAudio.stopSmoothFadeOut();
        if (data.evaluation.status === 'correct') {
          sfx.playCorrect();
          confetti({
            particleCount: 70,
            spread: 80,
            origin: { x: 0.5, y: 0.45 },
            colors: ['#FCE38A', '#F5C542', '#D49B1A', '#FFF4C2'],
          });
        }
        setSession(null);
        setResult(data.result);
        return;
      }

      if (data.evaluation.status === 'close' || data.evaluation.status === 'artist') {
        sfx.playClose();
        setShakeKey((k) => k + 1);
        inputRef.current?.focus({ preventScroll: true });
      } else {
        sfx.playWrong();
        setGuessText('');
        setShakeKey((k) => k + 1);
        inputRef.current?.focus({ preventScroll: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Eroare de conexiune.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // 1. Brief loading spinner while fetching preview URL / checking status
  if (loading) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center px-4 text-center">
        <div className="h-12 w-12 animate-spin rounded-full border-2 border-[#F5C542]/25 border-t-[#F5C542]" />
        <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-[#FCE38A]/80">
          Se încarcă Maneaua Zilei...
        </p>
      </div>
    );
  }

  // 2. Results + Stats + Top 5 View (takes over audio cleanly with smooth looping 30s playback)
  if (result) {
    return (
      <DailyResultView
        result={result}
        initialMuted={muted}
        onMutedChange={setMuted}
        onBack={onBack}
        onPlayToday={() => {
          unlockMobileAudio();
          sfx.unlock();
          void bootDaily(null);
        }}
        onSelectArchiveDay={(sel) => {
          unlockMobileAudio();
          sfx.unlock();
          void bootDaily(sel);
        }}
      />
    );
  }

  // 3. Pre-round 3-2-1 Countdown while audio preloads cleanly
  if (session && inCountdown) {
    return (
      <div className="mx-auto flex min-h-vvh max-w-xl flex-col items-center justify-center px-4 text-center">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#F5C542]/40 bg-[#F5C542]/12 px-4 py-1.5">
          {session.isArchive ? (
            <History className="h-3.5 w-3.5 text-slate-300" />
          ) : (
            <Headphones className="h-3.5 w-3.5 text-[#F5C542]" />
          )}
          <span className="font-royal text-xs font-extrabold tracking-[0.14em] text-[#FCE38A]">
            {session.isArchive
              ? `ARHIVĂ · #${session.dayNumber}`
              : `MANEAUA ZILEI #${session.dayNumber}`}
          </span>
        </div>

        <motion.div
          key={countdownSec}
          initial={{ scale: 0.72, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.22 }}
          className="font-royal text-8xl sm:text-9xl font-black leading-none text-gold-24k drop-shadow-[0_0_32px_rgba(245,197,66,0.4)] tabular-nums"
        >
          {countdownSec}
        </motion.div>

        <p className="mt-5 pl-[0.22em] text-xs font-bold uppercase tracking-[0.22em] text-[#E6D5A9]/70">
          Ghicește piesa
        </p>
      </div>
    );
  }

  // 4. Active 30s Playing View (no "Nu știu" button — full 30 seconds!)
  if (session) {
    const urgent = remainingSec <= 5;
    const ringRadius = 56;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const dashOffset = ringCircumference * (1 - progressRatio);

    return (
      <div className="kb-lock-scroll relative h-full w-full overflow-y-auto overflow-x-hidden">
        <MuteToggleButton muted={muted} onToggle={() => setMuted((m) => !m)} />

        <div className="mx-auto flex min-h-full max-w-xl flex-col justify-between px-3.5 pb-safe-4 pt-safe-3">
        {/* Top Bar (Mute + Report sit absolute top-right) */}
        <div className="flex shrink-0 items-center justify-between gap-2 pr-24">
          <div className="flex items-center gap-2 rounded-xl border border-[#F5C542]/40 bg-[#1B1030]/90 px-3 py-2">
            {session.isArchive ? (
              <History className="h-3.5 w-3.5 text-slate-300" />
            ) : (
              <Headphones className="h-3.5 w-3.5 text-[#F5C542]" />
            )}
            <span className="font-royal text-xs font-extrabold tracking-wider text-[#FCE38A]">
              {session.isArchive
                ? `ARHIVĂ · #${session.dayNumber}`
                : `MANEAUA ZILEI #${session.dayNumber}`}
            </span>
          </div>
        </div>

        {/* Center Stage: Spinning 24K Gold Vinyl Disc + Countdown Ring */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-1">
          <div className="vinyl-stage relative flex items-center justify-center">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 128 128">
              <circle
                cx="64"
                cy="64"
                r={ringRadius}
                fill="none"
                stroke="rgba(245,197,66,0.14)"
                strokeWidth="5"
              />
              <circle
                cx="64"
                cy="64"
                r={ringRadius}
                fill="none"
                stroke={urgent ? '#F43F5E' : '#F5C542'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-75"
              />
            </svg>

            <div
              style={{
                backgroundImage: urgent
                  ? 'conic-gradient(from 0deg, #1b0b18 0deg, #4b152a 48deg, #160916 95deg, #2e111f 180deg, #5c1934 228deg, #120714 275deg, #1b0b18 360deg)'
                  : 'conic-gradient(from 0deg, #120a1f 0deg, #45310f 45deg, #1a1026 92deg, #0d0718 175deg, #523b12 225deg, #150c22 272deg, #120a1f 360deg)',
              }}
              className={`absolute inset-[10.5%] flex items-center justify-center rounded-full border-2 ${
                urgent
                  ? 'border-rose-400/80 shadow-[0_0_44px_rgba(244,63,94,0.48)]'
                  : 'border-[#F5C542]/75 shadow-[0_0_46px_rgba(245,197,66,0.34)]'
              } animate-vinyl`}
            >
              <div className="absolute inset-[8%] rounded-full border border-[#F5C542]/24" />
              <div className="absolute inset-[16%] rounded-full border border-[#F5C542]/18" />
              <div className="absolute inset-[24%] rounded-full border border-[#F5C542]/15" />
              <div className="absolute inset-[31%] rounded-full border border-[#F5C542]/12" />
              <span className="absolute top-[11%] left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-[#FCE38A] shadow-[0_0_10px_#F5C542]" />
              <span className="absolute bottom-[11%] left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#F5C542]/65" />
            </div>

            <div className="vinyl-hub pointer-events-none absolute flex flex-col items-center justify-center rounded-full border border-[#FFF4C2]/65 bg-gradient-to-br from-[#FCE38A] via-[#F5C542] to-[#B47812] text-[#140B02] shadow-[0_0_24px_rgba(245,197,66,0.45),inset_0_1px_2px_rgba(255,255,255,0.65)]">
              <span className="kb-timer-num font-black leading-none tabular-nums">
                {remainingSec}
              </span>
              <span className="kb-timer-unit mt-0.5 font-extrabold uppercase leading-none tracking-widest opacity-80">
                sec
              </span>
            </div>
          </div>

          <div className="kb-hide mt-3 flex h-5 items-end gap-1.5">
            {[0, 0.14, 0.28, 0.08, 0.36, 0.18, 0.32, 0.12, 0.24].map((delay, i) => (
              <span
                key={i}
                style={{ animationDelay: `${delay}s` }}
                className={`eq-bar h-full w-1.5 rounded-full ${
                  urgent ? 'bg-rose-400' : 'bg-gradient-to-t from-[#C98A12] to-[#FCE38A]'
                }`}
              />
            ))}
          </div>

          {audioLoadError && (
            <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-1 text-[11px] font-semibold text-rose-200">
              Sunetul nu s-a putut încărca — verifică conexiunea.
            </div>
          )}
        </div>

        {/* Bottom Guess Input Area */}
        <div className="shrink-0 space-y-2.5">
          {error && (
            <div className="rounded-xl border border-rose-500/45 bg-rose-950/75 px-3 py-1.5 text-center text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}

          <AnimatePresence mode="wait">
            {feedback && (
              <motion.div
                key={`fb-${shakeKey}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`rounded-xl border px-3 py-1.5 text-center text-xs font-bold ${
                  feedback.status === 'close' || feedback.status === 'artist'
                    ? 'border-[#F5C542]/45 bg-[#F5C542]/14 text-[#FCE38A]'
                    : 'border-rose-500/40 bg-rose-950/55 text-rose-200'
                }`}
              >
                {feedback.message}
              </motion.div>
            )}
          </AnimatePresence>

          <motion.form
            key={shakeKey}
            animate={shakeKey > 0 ? { x: [0, -7, 7, -4, 4, 0] } : undefined}
            transition={{ duration: 0.32 }}
            onSubmit={handleGuessSubmit}
            className="flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={guessText}
              onChange={(e) => {
                if (error) setError(null);
                setGuessText(e.target.value);
              }}
              placeholder="Numele piesei..."
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="send"
              className="flex-1 rounded-2xl border border-[#F5C542]/35 bg-[#140B24]/90 px-4 py-3.5 text-base font-semibold text-[#FBF7EE] placeholder:text-[#A99B7D]/50 focus:border-[#F5C542] focus:outline-none focus:ring-2 focus:ring-[#F5C542]/25"
            />
            <button
              type="submit"
              disabled={!guessText.trim() || submitting}
              aria-label="Trimite răspunsul"
              className="btn-gold-24k flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-2xl"
            >
              <Send className="h-5 w-5" />
            </button>
          </motion.form>
        </div>
        </div>
      </div>
    );
  }

  // 5. Compact fallback error state
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-4">
      <div className="card-royal-glow w-full max-w-sm rounded-3xl p-6 text-center">
        <p className="text-sm font-semibold text-rose-200">
          {error || 'Nu s-a putut porni Maneaua Zilei.'}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              unlockMobileAudio();
              sfx.unlock();
              void bootDaily(activeSelectionRef.current);
            }}
            className="btn-gold-24k flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-extrabold uppercase tracking-wider"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reîncearcă
          </button>
          <button
            type="button"
            onClick={onBack}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-black/40 py-3 text-xs font-bold text-[#E6D5A9]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Înapoi
          </button>
        </div>
      </div>
    </div>
  );
}
