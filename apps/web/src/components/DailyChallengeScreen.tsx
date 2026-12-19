import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Crown,
  Flag,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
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
import { getSharedAudio, unlockMobileAudio } from '../lib/audioUnlock.js';
import { sfx } from '../lib/sfx.js';

interface DailyChallengeScreenProps {
  playerName: string;
  avatar: string;
  onBack: () => void;
}

function safeSetVolume(audio: HTMLAudioElement, v: number) {
  try {
    audio.volume = Math.max(0, Math.min(1, v));
  } catch {}
}

/**
 * Instant-start Maneaua Zilei screen:
 * - Immediately starts today's 30s challenge on mount (zero extra briefing click)
 * - If this IP already played today, immediately opens DailyResultView (Top 5 + stats)
 */
export function DailyChallengeScreen({
  playerName,
  avatar,
  onBack,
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

  const [muted, setMuted] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const finishingRef = useRef(false);
  const lastTickSecRef = useRef(-1);
  const fadeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const bootAttemptRef = useRef(0);
  const mountedRef = useRef(true);
  const needsGestureResumeRef = useRef(false);

  const stopFade = useCallback(() => {
    if (fadeTimerRef.current) {
      clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  const fadeOutAndStopAudio = useCallback(
    (fadeMs = 2600) => {
      stopFade();
      const audio = getSharedAudio();
      if (audio.paused) {
        safeSetVolume(audio, 1);
        return;
      }
      const startVol = audio.volume > 0 ? audio.volume : 1;
      const startTs = Date.now();
      fadeTimerRef.current = setInterval(() => {
        const progress = Math.min(1, (Date.now() - startTs) / fadeMs);
        safeSetVolume(audio, startVol * Math.pow(1 - progress, 1.5));
        if (progress >= 1) {
          stopFade();
          audio.pause();
          safeSetVolume(audio, 1);
        }
      }, 50);
    },
    [stopFade]
  );

  // Stop daily audio cleanly when leaving screen
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      bootAttemptRef.current += 1;
      stopFade();
      const audio = getSharedAudio();
      audio.pause();
      safeSetVolume(audio, 1);
    };
  }, [stopFade]);

  const bootDaily = useCallback(async () => {
    const attemptId = ++bootAttemptRef.current;
    setLoading(true);
    setError(null);

    try {
      const trimmed = playerName.trim();
      if (!trimmed) {
        // Only possible when already played today and opening results directly
        const resp = await fetch('/api/daily/status');
        const data = (await resp.json()) as DailyStatusResponse & { error?: string };
        if (attemptId !== bootAttemptRef.current) return;
        if (!resp.ok) throw new Error(data.error || 'Nu s-a putut încărca Maneaua Zilei.');
        if (data.alreadyPlayed && data.result) {
          setResult(data.result);
        } else {
          onBack();
        }
        return;
      }

      const resp = await fetch('/api/daily/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerName: trimmed, avatar }),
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
        setSession(data.session);
      }
    } catch (err) {
      if (attemptId !== bootAttemptRef.current) return;
      setError(err instanceof Error ? err.message : 'Eroare de conexiune.');
    } finally {
      if (attemptId === bootAttemptRef.current) setLoading(false);
    }
  }, [playerName, avatar, onBack]);

  useEffect(() => {
    void bootDaily();
  }, [bootDaily]);

  // Mute sync
  useEffect(() => {
    getSharedAudio().muted = muted;
  }, [muted]);

  // Start / manage audio immediately when session arrives
  useEffect(() => {
    if (!session) return;
    const audio = getSharedAudio();
    stopFade();
    audio.pause();
    safeSetVolume(audio, 1);
    audio.preload = 'auto';
    audio.src = session.audioUrl;
    audio.load();

    const tryPlaySynced = (initialOffsetSec?: number) => {
      if (!mountedRef.current || audio.muted) return;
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
      audio
        .play()
        .then(() => {
          needsGestureResumeRef.current = false;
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
      if (needsGestureResumeRef.current && audio.paused && !audio.ended) {
        tryPlaySynced();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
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
          safeSetVolume(audio, Math.max(0, rem / 5));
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

    setTimeout(() => inputRef.current?.focus(), 120);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
      audio.removeEventListener('loadedmetadata', onReady);
      audio.removeEventListener('canplay', onReady);
      audio.removeEventListener('timeupdate', onTimeUpdate);
    };
  }, [session, clockOffsetMs, stopFade]);

  const handleFinishMissed = useCallback(
    async (activeToken: string) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      fadeOutAndStopAudio(2200);
      try {
        const resp = await fetch('/api/daily/finish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: activeToken }),
        });
        const data = (await resp.json()) as { result?: DailyResultPayload; error?: string };
        if (data.result) {
          setSession(null);
          setResult(data.result);
        } else if (data.error) {
          setError(data.error);
        }
      } catch {
        setError('Eroare de conexiune la finalizare.');
      } finally {
        finishingRef.current = false;
      }
    },
    [fadeOutAndStopAudio]
  );

  // Synced countdown timer while playing
  useEffect(() => {
    if (!session) return;
    const id = setInterval(() => {
      const syncedNow = Date.now() + clockOffsetMs;
      setNowMs(syncedNow);
      if (syncedNow >= session.endsAt && !finishingRef.current) {
        void handleFinishMissed(session.token);
      }
    }, 60);
    return () => clearInterval(id);
  }, [session, clockOffsetMs, handleFinishMissed]);

  const remainingMs = session ? Math.max(0, session.endsAt - nowMs) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressRatio = useMemo(() => {
    if (!session?.durationMs) return 1;
    return Math.max(0, Math.min(1, remainingMs / session.durationMs));
  }, [remainingMs, session?.durationMs]);

  useEffect(() => {
    if (!session) {
      lastTickSecRef.current = -1;
      return;
    }
    if (remainingSec <= 5 && remainingSec >= 1 && remainingSec !== lastTickSecRef.current) {
      lastTickSecRef.current = remainingSec;
      sfx.playTick(true);
    }
  }, [session, remainingSec]);

  const handleGuessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || submitting) return;
    const cleaned = guessText.trim();
    if (!cleaned) return;

    setSubmitting(true);
    try {
      const resp = await fetch('/api/daily/guess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: session.token, guess: cleaned }),
      });
      const data = (await resp.json()) as DailyGuessResponse & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Eroare la trimiterea răspunsului.');

      setFeedback(data.evaluation);

      if (data.finished && data.result) {
        if (data.evaluation.status === 'correct') {
          sfx.playCorrect();
          confetti({
            particleCount: 70,
            spread: 80,
            origin: { x: 0.5, y: 0.45 },
            colors: ['#FCE38A', '#F5C542', '#D49B1A', '#FFF4C2'],
          });
        }
        fadeOutAndStopAudio(3200);
        setSession(null);
        setResult(data.result);
        return;
      }

      if (data.evaluation.status === 'close' || data.evaluation.status === 'artist') {
        sfx.playClose();
        setShakeKey((k) => k + 1);
        inputRef.current?.focus();
      } else {
        sfx.playWrong();
        setGuessText('');
        setShakeKey((k) => k + 1);
        inputRef.current?.focus();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Eroare de conexiune.');
    } finally {
      setSubmitting(false);
    }
  };

  // 1. Brief loading spinner while fetching preview URL / checking IP status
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

  // 2. Results + Stats + Top 5 View
  if (result) {
    return <DailyResultView result={result} onBack={onBack} />;
  }

  // 3. Active Playing View
  if (session) {
    const urgent = remainingSec <= 5;
    const ringRadius = 56;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const dashOffset = ringCircumference * (1 - progressRatio);

    return (
      <div className="mx-auto flex h-[100dvh] max-w-xl flex-col justify-between overflow-hidden px-3.5 pb-3 pt-3">
        {/* Top Bar (Report button sits fixed top-right) */}
        <div className="flex shrink-0 items-center justify-between gap-2 pr-12">
          <div className="flex items-center gap-2 rounded-xl border border-[#F5C542]/40 bg-[#1B1030]/90 px-3 py-2">
            <Crown className="h-3.5 w-3.5 text-[#F5C542]" />
            <span className="font-royal text-xs font-extrabold tracking-wider text-[#FCE38A]">
              MANEAUA ZILEI #{session.dayNumber}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Pornește sunetul' : 'Oprește sunetul'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F5C542]/35 bg-[#160D28]/90 text-[#FCE38A] shadow-lg active:scale-95"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#F5C542]" />
            )}
          </button>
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

            <div className="pointer-events-none absolute flex h-[36%] w-[36%] flex-col items-center justify-center rounded-full border border-[#FFF4C2]/65 bg-gradient-to-br from-[#FCE38A] via-[#F5C542] to-[#B47812] text-[#140B02] shadow-[0_0_24px_rgba(245,197,66,0.45),inset_0_1px_2px_rgba(255,255,255,0.65)]">
              <span className="text-3xl sm:text-4xl font-black leading-none tabular-nums">
                {remainingSec}
              </span>
              <span className="mt-0.5 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-widest opacity-80">
                sec
              </span>
            </div>
          </div>

          <div className="mt-3 flex h-5 items-end gap-1.5">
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
        </div>

        {/* Bottom Guess Input Area */}
        <div className="shrink-0 space-y-2.5">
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
              onChange={(e) => setGuessText(e.target.value)}
              placeholder="Scrie titlul piesei..."
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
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

          <button
            type="button"
            onClick={() => void handleFinishMissed(session.token)}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-black/35 py-2.5 text-xs font-bold text-[#C8B998]/80 transition-colors hover:border-rose-400/40 hover:text-rose-200 active:scale-98"
          >
            <Flag className="h-3.5 w-3.5" />
            Nu știu
          </button>
        </div>
      </div>
    );
  }

  // 4. Compact fallback error state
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
              void bootDaily();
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
