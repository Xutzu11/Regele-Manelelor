import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicRoomSnapshot } from '@regele/shared';
import {
  getSharedAudio,
  isAppMuted,
  isIOSDevice,
  safeSetVolume,
  setAppMuted,
  updateMediaSessionMetadata,
} from '../lib/audioUnlock.js';
import { hangoverAudio } from '../lib/hangoverAudio.js';
import { podiumAudio } from '../lib/podiumAudio.js';
import { MuteToggleButton } from './MuteToggleButton.js';

interface PersistentAudioProps {
  room: PublicRoomSnapshot | null;
}

const FADE_OUT_MS = 5000;

/**
 * Always-mounted audio controller.
 * - Preloads the audio snippet during countdown
 * - Plays cleanly during 'playing' and NEVER stops when Host guesses
 * - Smooth 5-second fade-out when round finishes (time up or everyone guessed -> 'reveal')
 *   AND during the final 5 seconds of the 30s preview clip itself
 * - Cleanly stops on 'lobby' / 'podium'
 */
export function PersistentAudio({ room }: PersistentAudioProps) {
  const [muted, setMuted] = useState(isAppMuted);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);

  const loadedUrlRef = useRef<string | null>(null);
  const retryCountRef = useRef<number>(0);
  const startedRoundRef = useRef<number>(0);
  const lyricRevealRoundRef = useRef<number>(0);
  const fadeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const flashStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lyricRafRef = useRef<number | null>(null);
  const phaseRef = useRef<string>('lobby');
  const isLyricRoundRef = useRef<boolean>(false);
  const clockOffsetRef = useRef<number>(0);
  const needsGestureResumeRef = useRef<boolean>(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const shouldPlay = Boolean(room?.round?.shouldPlayAudio && room?.round?.audioUrl);
  const audioUrl = room?.round?.audioUrl ?? null;
  const phase = room?.phase ?? 'lobby';
  const roundNumber = room?.round?.roundNumber ?? 0;
  const audioOffsetSec = room?.round?.audioOffsetSec ?? 0;
  const audioStopAt = room?.round?.audioStopAt ?? null;
  const isLyricRound =
    room?.round?.roundType === 'lyric_complete' || room?.reveal?.roundType === 'lyric_complete';
  const lyricSilent =
    room?.round?.roundType === 'lyric_complete' && room?.round?.lyricListening === false;
  const lyricCutAtSec =
    room?.reveal?.lyricReveal?.cutAtSec ?? room?.round?.lyricCutAtSec ?? null;
  const lyricRevealEndSec =
    room?.reveal?.lyricReveal?.revealPlayUntilSec ?? room?.round?.lyricRevealEndSec ?? null;
  const flashSilent =
    (room?.round?.roundType === 'flash_options' && room?.round?.flashListening === false) ||
    lyricSilent;
  const selfPlayer = room?.players.find((p) => p.id === room.selfPlayerId);
  const selfHangoverUntil = selfPlayer?.hangoverUntil ?? null;
  const isRemoteAudio = room?.settings.audioMode === 'remote';
  const selfActiveInRound = Boolean(
    selfPlayer && !selfPlayer.hasGuessedCurrent && !selfPlayer.lockedOutCurrent
  );

  phaseRef.current = phase;
  isLyricRoundRef.current = isLyricRound;
  if (room?.serverNow) {
    clockOffsetRef.current = room.serverNow - Date.now();
  }

  // Keep screen awake on the audio-playing device (crucial for Bluetooth speaker / Mod Boxă!)
  const keepAwake = shouldPlay && (phase === 'countdown' || phase === 'playing' || phase === 'reveal');
  useEffect(() => {
    let active = true;
    const requestLock = async () => {
      try {
        if (!active || !keepAwake || !('wakeLock' in navigator)) return;
        if (wakeLockRef.current && !wakeLockRef.current.released) return;
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      } catch {
        // Silently ignore if browser/OS denies wake lock
      }
    };
    const releaseLock = async () => {
      try {
        if (wakeLockRef.current) {
          await wakeLockRef.current.release();
          wakeLockRef.current = null;
        }
      } catch {}
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && keepAwake) {
        void requestLock();
      }
    };

    if (keepAwake) {
      void requestLock();
      document.addEventListener('visibilitychange', onVisibility);
    } else {
      void releaseLock();
    }

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      void releaseLock();
    };
  }, [keepAwake]);

  const stopFade = () => {
    if (fadeTimerRef.current) {
      clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (flashStopTimerRef.current) {
      clearTimeout(flashStopTimerRef.current);
      flashStopTimerRef.current = null;
    }
    if (lyricRafRef.current !== null) {
      cancelAnimationFrame(lyricRafRef.current);
      lyricRafRef.current = null;
    }
    hangoverAudio.stopSmoothFadeOut();
  };

  useEffect(() => {
    const audio = getSharedAudio();
    const onPlay = () => {
      setIsPlaying(true);
      setAudioFailed(false);
      needsGestureResumeRef.current = false;
    };
    const onPause = () => {
      if (!hangoverAudio.isBufferPlaying() && !hangoverAudio.isFadeOutPlaying()) {
        setIsPlaying(false);
      }
    };
    const onEnded = () => {
      stopFade();
      setIsPlaying(false);
    };
    const onError = () => {
      const baseUrl = loadedUrlRef.current;
      if (!baseUrl) return;
      if (retryCountRef.current < 2) {
        retryCountRef.current += 1;
        // On retry #2, try without crossOrigin if Web Audio graph is not attached
        if (retryCountRef.current === 2 && !hangoverAudio.isGraphAttached()) {
          try {
            audio.removeAttribute('crossorigin');
          } catch {}
        }
        const sep = baseUrl.includes('?') ? '&' : '?';
        audio.src = `${baseUrl}${sep}r=${retryCountRef.current}`;
        audio.load();
        if (phaseRef.current === 'playing') {
          audio.play().catch(() => {
            needsGestureResumeRef.current = true;
          });
        }
      } else {
        setAudioFailed(true);
      }
    };
    const onTimeUpdate = () => {
      // Smoothly fade out during the final tail of the clip (5s on full 30s clips, capped at 20% on shorter clips)
      // Skip for Continuă Versul — it performs its own surgical cut & reveal continuation fade-out!
      if (phaseRef.current !== 'playing' || isLyricRoundRef.current) return;
      if (Number.isFinite(audio.duration) && audio.duration > 4) {
        const fadeTail = Math.min(5, audio.duration * 0.2);
        const remainingSec = audio.duration - audio.currentTime;
        if (remainingSec <= fadeTail) {
          if (isIOSDevice()) {
            const url = loadedUrlRef.current;
            if (url && !hangoverAudio.isBufferPlaying() && !hangoverAudio.isFadeOutPlaying()) {
              hangoverAudio.startSmoothFadeOut(url, audio.currentTime, remainingSec * 1000);
            }
          } else {
            safeSetVolume(audio, Math.max(0, remainingSec / fadeTail));
          }
        }
      }
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    audio.addEventListener('timeupdate', onTimeUpdate);
    return () => {
      stopFade();
      hangoverAudio.setEnabled(false);
      audio.pause();
      safeSetVolume(audio, 1);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('timeupdate', onTimeUpdate);
    };
  }, []);

  // Pre-unlock dormant Web Audio context on the very first user gesture anywhere in the app
  // (even before Host switches Boxă -> Online!) so Mahmureală filter & echo engage instantly
  useEffect(() => {
    const unlock = () => hangoverAudio.unlockContext();
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('touchend', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchend', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
  }, []);

  // Toggle real-time Web Audio distortion during Mahmureală (strictly on Mod Online for the victim!)
  // Note: `muted` is intentionally NOT in deps (handled by its own effect) so muting never restarts Mahmureală.
  useEffect(() => {
    const keepPlayingIfCleared =
      shouldPlay && (phase === 'playing' || phase === 'reveal') && !flashSilent;
    if (!isRemoteAudio || phase !== 'playing' || !selfActiveInRound || !selfHangoverUntil) {
      hangoverAudio.setEnabled(false, keepPlayingIfCleared);
      return;
    }
    const syncedNow = Date.now() + clockOffsetRef.current;
    const msLeft = selfHangoverUntil - syncedNow;
    if (msLeft <= 0) {
      hangoverAudio.setEnabled(false, keepPlayingIfCleared);
      return;
    }

    hangoverAudio.setEnabled(true);
    const timer = setTimeout(() => {
      hangoverAudio.setEnabled(false, phaseRef.current === 'playing' || phaseRef.current === 'reveal');
    }, msLeft);

    return () => {
      clearTimeout(timer);
      hangoverAudio.setEnabled(
        false,
        phaseRef.current === 'playing' || phaseRef.current === 'reveal'
      );
    };
  }, [isRemoteAudio, phase, selfActiveInRound, selfHangoverUntil, shouldPlay, flashSilent]);

  // Pre-decode round audio on Apple WebKit (all modes on iOS for smooth Web Audio fade-out,
  // plus macOS Safari Chaotic Online for instant 0ms Mahmureală handoff!)
  useEffect(() => {
    const shouldPreloadWebKit =
      shouldPlay &&
      Boolean(audioUrl) &&
      (phase === 'countdown' || phase === 'playing') &&
      (isIOSDevice() || (isRemoteAudio && room?.settings.gameMode === 'chaotic'));
    if (shouldPreloadWebKit) {
      hangoverAudio.preloadBufferForUrl(audioUrl);
    }
  }, [isRemoteAudio, room?.settings.gameMode, shouldPlay, audioUrl, phase]);

  useEffect(() => {
    const audio = getSharedAudio();
    setAppMuted(muted);
    audio.muted = muted;
    hangoverAudio.setMuted(muted);
    podiumAudio.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const audio = getSharedAudio();

    if (!shouldPlay || !audioUrl || phase === 'lobby' || phase === 'podium') {
      stopFade();
      if (!audio.paused) audio.pause();
      safeSetVolume(audio, 1);
      loadedUrlRef.current = null;
      startedRoundRef.current = 0;
      lyricRevealRoundRef.current = 0;
      needsGestureResumeRef.current = false;
      return;
    }

    if (loadedUrlRef.current !== audioUrl) {
      stopFade();
      loadedUrlRef.current = audioUrl;
      retryCountRef.current = 0;
      lyricRevealRoundRef.current = 0;
      setAudioFailed(false);
      // Always restore CORS on fresh tracks so a prior retry stripping crossorigin never sticks
      audio.crossOrigin = 'anonymous';
      audio.pause();
      safeSetVolume(audio, 1);
      audio.src = audioUrl;
      audio.load();
    }

    if (phase === 'countdown') {
      stopFade();
      audio.pause();
      safeSetVolume(audio, 1);
      startedRoundRef.current = 0;
      lyricRevealRoundRef.current = 0;
      return;
    }

    if (phase === 'playing') {
      stopFade();

      // Rundă Fulger / Continuă Versul: keep audio dead silent during the post-cut answer window!
      if (flashSilent) {
        if (!audio.paused) audio.pause();
        safeSetVolume(audio, 1);
        needsGestureResumeRef.current = false;
        return;
      }

      // Continuă Versul: monitor playback at 60fps so audio cuts right on the exact silence valley
      if (isLyricRound && lyricCutAtSec !== null) {
        const monitorCut = () => {
          if (phaseRef.current !== 'playing') return;
          if (!audio.paused && audio.currentTime >= lyricCutAtSec) {
            audio.pause();
            lyricRafRef.current = null;
            return;
          }
          lyricRafRef.current = requestAnimationFrame(monitorCut);
        };
        lyricRafRef.current = requestAnimationFrame(monitorCut);
      }

      // Schedule exact cutoff locally on Rundă Fulger so audio stops cleanly with zero network jitter
      if (audioStopAt) {
        const syncedNow = Date.now() + clockOffsetRef.current;
        const msLeft = audioStopAt - syncedNow;
        if (msLeft <= 0) {
          if (!audio.paused) audio.pause();
          return;
        }
        flashStopTimerRef.current = setTimeout(() => {
          flashStopTimerRef.current = null;
          if (!audio.paused) audio.pause();
        }, msLeft);
      }

      safeSetVolume(audio, 1);
      if (startedRoundRef.current !== roundNumber) {
        startedRoundRef.current = roundNumber;
        let cancelled = false;
        let onReady: (() => void) | null = null;

        const seekAndPlay = () => {
          if (cancelled || phaseRef.current !== 'playing') return;
          const dur = Number.isFinite(audio.duration) ? audio.duration : 30;
          // Never seek into the middle of an unexpectedly short clip (<20s)
          let targetSec = dur >= 20 ? audioOffsetSec : 0;
          if (room?.round?.startedAt) {
            const syncedNow = Date.now() + clockOffsetRef.current;
            const elapsedSec = Math.max(0, (syncedNow - room.round.startedAt) / 1000);
            if (elapsedSec > 1.2) {
              targetSec = Math.min(Math.max(0, dur - 2), targetSec + elapsedSec);
            }
          }
          try {
            if (targetSec > 0 && Number.isFinite(audio.duration) && audio.duration > 1) {
              audio.currentTime = Math.min(targetSec, Math.max(0, audio.duration - 1));
            }
          } catch {}
          safeSetVolume(audio, 1);
          hangoverAudio.resumeIfNeeded();
          updateMediaSessionMetadata(`Runda ${roundNumber}`);
          audio
            .play()
            .then(() => {
              needsGestureResumeRef.current = false;
            })
            .catch(() => {
              // Browser autoplay policy blocked before first gesture on fresh reload —
              // will resume silently on the very first touch/tap/key anywhere on screen
              needsGestureResumeRef.current = true;
            });
        };

        if (audio.readyState >= 2) {
          seekAndPlay();
        } else {
          onReady = () => {
            if (onReady) {
              audio.removeEventListener('loadedmetadata', onReady);
              audio.removeEventListener('canplay', onReady);
            }
            seekAndPlay();
          };
          audio.addEventListener('loadedmetadata', onReady);
          audio.addEventListener('canplay', onReady);
        }

        return () => {
          cancelled = true;
          if (onReady) {
            audio.removeEventListener('loadedmetadata', onReady);
            audio.removeEventListener('canplay', onReady);
          }
        };
      }
      return;
    }

    if (phase === 'reveal') {
      // Continuă Versul Reveal: resume audio right at the cut, play the missing verse + ~2.8s extra, then smooth fade-out!
      if (isLyricRound && lyricCutAtSec !== null) {
        if (lyricRevealRoundRef.current === roundNumber) return;
        lyricRevealRoundRef.current = roundNumber;
        stopFade();

        const targetEndSec = Math.min(
          Number.isFinite(audio.duration) && audio.duration > 1 ? audio.duration - 0.1 : 29.8,
          lyricRevealEndSec ?? lyricCutAtSec + 6
        );
        const totalPlaySec = Math.max(2, targetEndSec - lyricCutAtSec);
        const fadeDurSec = Math.min(2.4, Math.max(1.2, totalPlaySec * 0.35));
        const fadeStartSec = Math.max(lyricCutAtSec + 0.8, targetEndSec - fadeDurSec);
        let iosFadeTriggered = false;

        const startLyricRevealPlay = () => {
          if (phaseRef.current !== 'reveal') return;
          try {
            audio.currentTime = Math.max(0, lyricCutAtSec);
          } catch {}
          safeSetVolume(audio, 1);
          hangoverAudio.resumeIfNeeded();
          audio.play().catch(() => {});

          const tickRevealFade = () => {
            if (phaseRef.current !== 'reveal') return;
            const cur = audio.currentTime;
            if (audio.ended || cur >= targetEndSec) {
              if (!iosFadeTriggered) {
                audio.pause();
                safeSetVolume(audio, 1);
              }
              lyricRafRef.current = null;
              return;
            }
            if (cur >= fadeStartSec) {
              if (isIOSDevice()) {
                if (!iosFadeTriggered) {
                  iosFadeTriggered = true;
                  const remMs = Math.max(400, (targetEndSec - cur) * 1000);
                  const ok = hangoverAudio.startSmoothFadeOut(audioUrl, cur, remMs);
                  if (!ok) {
                    flashStopTimerRef.current = setTimeout(() => {
                      flashStopTimerRef.current = null;
                      audio.pause();
                    }, remMs);
                  }
                  lyricRafRef.current = null;
                  return;
                }
              } else {
                const progress = Math.min(1, (cur - fadeStartSec) / fadeDurSec);
                safeSetVolume(audio, Math.pow(Math.max(0, 1 - progress), 1.5));
              }
            }
            lyricRafRef.current = requestAnimationFrame(tickRevealFade);
          };

          lyricRafRef.current = requestAnimationFrame(tickRevealFade);
        };

        if (audio.readyState >= 2) {
          startLyricRevealPlay();
        } else {
          const onReady = () => {
            audio.removeEventListener('canplay', onReady);
            startLyricRevealPlay();
          };
          audio.addEventListener('canplay', onReady);
        }
        return;
      }

      // If iOS already handed off into the clip-tail Web Audio fade-out, let it finish naturally!
      if (hangoverAudio.isFadeOutPlaying()) {
        return;
      }
      // Trigger smooth 5-second fade-out once round finishes (timer up or everyone guessed)
      stopFade();
      const recentBufPos = hangoverAudio.getRecentBufferStopPosSec();
      const wasActivePlayback = !audio.paused || recentBufPos !== null;
      if (wasActivePlayback) {
        if (isIOSDevice()) {
          // On iOS, HTMLAudioElement.volume is read-only (1.0), so hand off seamlessly
          // to a pre-decoded AudioBufferSourceNode + GainNode for a genuine smooth 4.5s fade-out!
          const startPos = recentBufPos ?? (audio.currentTime || 0);
          const startedWebAudioFade = hangoverAudio.startSmoothFadeOut(
            audioUrl,
            startPos,
            4500
          );
          if (!startedWebAudioFade && !audio.paused) {
            // Safe fallback (e.g. iOS < 17 or buffer still decoding on an instant <1s guess)
            flashStopTimerRef.current = setTimeout(() => {
              flashStopTimerRef.current = null;
              audio.pause();
            }, 1800);
          }
        } else if (!audio.paused) {
          const startVol = audio.volume > 0 ? audio.volume : 1;
          const fadeStart = Date.now();
          fadeTimerRef.current = setInterval(() => {
            const elapsed = Date.now() - fadeStart;
            const progress = Math.min(1, elapsed / FADE_OUT_MS);
            // Smooth ease-out curve so the fade sounds natural to human ears
            const nextVol = startVol * Math.pow(1 - progress, 1.5);
            safeSetVolume(audio, nextVol);
            if (progress >= 1) {
              stopFade();
              audio.pause();
              safeSetVolume(audio, 1);
            }
          }, 50);
        }
      }
    }
  }, [
    shouldPlay,
    audioUrl,
    phase,
    roundNumber,
    audioOffsetSec,
    room?.round?.startedAt,
    audioStopAt,
    flashSilent,
    isLyricRound,
    lyricCutAtSec,
    lyricRevealEndSec,
  ]);

  const resumeSyncedPlayback = useCallback(() => {
    if (!shouldPlay || phase !== 'playing' || !audioUrl || muted || flashSilent) return;
    if (hangoverAudio.isBufferPlaying() || hangoverAudio.isFadeOutPlaying()) return;
    const audio = getSharedAudio();
    if (!audio.paused || audio.ended) {
      needsGestureResumeRef.current = false;
      return;
    }
    if (room?.round?.startedAt) {
      const syncedNow = Date.now() + clockOffsetRef.current;
      const elapsedSec = Math.max(0, (syncedNow - room.round.startedAt) / 1000);
      const targetSec = Math.min(27, audioOffsetSec + elapsedSec);
      try {
        if (Number.isFinite(audio.duration) && audio.duration > 1) {
          audio.currentTime = Math.min(targetSec, Math.max(0, audio.duration - 1));
        }
      } catch {}
    }
    safeSetVolume(audio, 1);
    hangoverAudio.resumeIfNeeded();
    audio
      .play()
      .then(() => {
        needsGestureResumeRef.current = false;
      })
      .catch(() => {
        needsGestureResumeRef.current = true;
      });
  }, [shouldPlay, phase, audioUrl, audioOffsetSec, muted, flashSilent, room?.round?.startedAt]);

  // Automatically resync & resume when returning to the tab OR on the very first touch/key if browser held autoplay
  useEffect(() => {
    if (!shouldPlay || phase !== 'playing' || !audioUrl) return;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        resumeSyncedPlayback();
      }
    };
    const onFirstGesture = () => {
      if (isRemoteAudio) {
        hangoverAudio.unlockContext();
      }
      if (needsGestureResumeRef.current) {
        resumeSyncedPlayback();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchend', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('touchend', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
    };
  }, [shouldPlay, phase, audioUrl, isRemoteAudio, resumeSyncedPlayback]);

  if (!shouldPlay || (phase !== 'playing' && phase !== 'reveal' && phase !== 'countdown')) {
    return null;
  }

  return (
    <MuteToggleButton
      muted={muted}
      onToggle={() => setMuted((m) => !m)}
      active={isPlaying}
      rightClassName={phase === 'countdown' ? 'right-3.5' : 'right-14'}
      leading={
        audioFailed && phase === 'playing' ? (
          <span className="rounded-full border border-rose-500/45 bg-rose-950/90 px-2.5 py-1 text-[10px] font-bold text-rose-200 shadow-lg backdrop-blur-md">
            Audio indisponibil
          </span>
        ) : null
      }
    />
  );
}
