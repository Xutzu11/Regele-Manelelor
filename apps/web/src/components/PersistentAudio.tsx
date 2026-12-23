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
  const duelFadeOutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const duelSwitchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const duelRampTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lyricRafRef = useRef<number | null>(null);
  const phaseRef = useRef<string>('lobby');
  const isLyricRoundRef = useRef<boolean>(false);
  const isDuelRoundRef = useRef<boolean>(false);
  const clockOffsetRef = useRef<number>(0);
  const needsGestureResumeRef = useRef<boolean>(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const shouldPlay = Boolean(room?.round?.shouldPlayAudio && room?.round?.audioUrl);
  const audioUrl = room?.round?.audioUrl ?? null;
  const phase = room?.phase ?? 'lobby';
  const roundNumber = room?.round?.roundNumber ?? 0;
  const audioOffsetSec = room?.round?.audioOffsetSec ?? 0;
  const audioStopAt = room?.round?.audioStopAt ?? null;
  const duel = room?.round?.duel ?? null;
  const duelAudioBUrl = duel?.trackB.audioUrl ?? null;
  const duelAudioBOffset = duel?.trackB.audioOffsetSec ?? 0;
  const duelSwitchAtMs = duel?.switchAtMs ?? null;
  const duelStopAtMs = duel?.audioStopAtMs ?? null;
  const isLyricRound =
    room?.round?.roundType === 'lyric_complete' ||
    room?.reveal?.roundType === 'lyric_complete' ||
    room?.round?.roundType === 'bluff_lyric' ||
    room?.reveal?.roundType === 'bluff_lyric';
  const lyricSilent =
    (room?.round?.roundType === 'lyric_complete' || room?.round?.roundType === 'bluff_lyric') &&
    room?.round?.lyricListening === false;
  const lyricCutAtSec =
    room?.reveal?.lyricReveal?.cutAtSec ??
    room?.reveal?.bluffReveal?.cutAtSec ??
    room?.round?.lyricCutAtSec ??
    null;
  const lyricRevealEndSec =
    room?.reveal?.lyricReveal?.revealPlayUntilSec ??
    room?.reveal?.bluffReveal?.revealPlayUntilSec ??
    room?.round?.lyricRevealEndSec ??
    null;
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
  isDuelRoundRef.current = Boolean(duelAudioBUrl);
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

  const clearTimers = () => {
    if (fadeTimerRef.current) {
      clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (flashStopTimerRef.current) {
      clearTimeout(flashStopTimerRef.current);
      flashStopTimerRef.current = null;
    }
    if (duelFadeOutTimerRef.current) {
      clearTimeout(duelFadeOutTimerRef.current);
      duelFadeOutTimerRef.current = null;
    }
    if (duelSwitchTimerRef.current) {
      clearTimeout(duelSwitchTimerRef.current);
      duelSwitchTimerRef.current = null;
    }
    if (duelRampTimerRef.current) {
      clearInterval(duelRampTimerRef.current);
      duelRampTimerRef.current = null;
    }
    if (lyricRafRef.current !== null) {
      cancelAnimationFrame(lyricRafRef.current);
      lyricRafRef.current = null;
    }
  };

  const stopFade = () => {
    clearTimers();
    hangoverAudio.stopSmoothFadeOut();
    hangoverAudio.stopSmoothBufferTrack();
  };

  useEffect(() => {
    const audio = getSharedAudio();
    const onPlay = () => {
      setIsPlaying(true);
      setAudioFailed(false);
      needsGestureResumeRef.current = false;
    };
    const onPause = () => {
      if (
        !hangoverAudio.isBufferPlaying() &&
        !hangoverAudio.isFadeOutPlaying() &&
        !hangoverAudio.isBufferTrackPlaying()
      ) {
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
      // Skip for Continuă Versul & Duelul Manelelor — both manage their own surgical cuts/crossfades!
      if (phaseRef.current !== 'playing' || isLyricRoundRef.current || isDuelRoundRef.current) return;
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
    const hasHangoverMode =
      room?.settings.gameMode === 'chaotic' ||
      (room?.settings.gameMode === 'party' && room?.settings.partyDrinking === false);
    const shouldPreloadWebKit =
      shouldPlay &&
      Boolean(audioUrl) &&
      (phase === 'countdown' || phase === 'playing') &&
      (isIOSDevice() || (isRemoteAudio && hasHangoverMode));
    if (shouldPreloadWebKit) {
      hangoverAudio.preloadBufferForUrl(audioUrl);
      if (duelAudioBUrl) {
        hangoverAudio.preloadBufferForUrl(duelAudioBUrl);
      }
    }
  }, [isRemoteAudio, room?.settings.gameMode, room?.settings.partyDrinking, shouldPlay, audioUrl, duelAudioBUrl, phase]);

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

    const keepDuelTrackBOnReveal =
      phase === 'reveal' && Boolean(duelAudioBUrl && loadedUrlRef.current === duelAudioBUrl);
    if (loadedUrlRef.current !== audioUrl && !keepDuelTrackBOnReveal) {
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

      // Duelul Manelelor: Track A (0-10s smooth cosine fade-out) -> Track B (10-25s smooth cosine fade-in)
      if (duelAudioBUrl && duelSwitchAtMs && duelStopAtMs) {
        const syncedNow = Date.now() + clockOffsetRef.current;
        const msUntilStop = duelStopAtMs - syncedNow;
        if (msUntilStop <= 0) {
          if (!audio.paused) audio.pause();
          hangoverAudio.stopSmoothBufferTrack();
          return;
        }
        flashStopTimerRef.current = setTimeout(() => {
          flashStopTimerRef.current = null;
          if (!audio.paused) audio.pause();
          if (hangoverAudio.isBufferTrackPlaying()) {
            hangoverAudio.fadeOutActiveBufferTrack(1200);
          }
        }, msUntilStop);

        const playTrackB = (extraElapsedSec = 0, withFadeIn = true) => {
          if (phaseRef.current !== 'playing') return;
          if (duelRampTimerRef.current) {
            clearInterval(duelRampTimerRef.current);
            duelRampTimerRef.current = null;
          }
          loadedUrlRef.current = duelAudioBUrl;
          retryCountRef.current = 0;

          // On iOS 17+ Safari, launch Track B directly from its pre-decoded Web Audio buffer
          // with a true 1.2s cosine fade-in overlapping Track A's tail fade-out (zero gap, zero pop!)
          if (isIOSDevice()) {
            hangoverAudio.resumeIfNeeded();
            const startedWebAudioB = hangoverAudio.startSmoothBufferTrack(
              duelAudioBUrl,
              duelAudioBOffset + extraElapsedSec,
              withFadeIn ? 1200 : 80
            );
            if (startedWebAudioB) {
              setIsPlaying(true);
              needsGestureResumeRef.current = false;
              return;
            }
          }

          hangoverAudio.stopSmoothFadeOut();
          audio.crossOrigin = 'anonymous';
          audio.pause();
          audio.src = duelAudioBUrl;
          audio.load();
          const startB = () => {
            if (phaseRef.current !== 'playing') return;
            const dur = Number.isFinite(audio.duration) ? audio.duration : 30;
            const target = Math.min(Math.max(0, dur - 1), duelAudioBOffset + extraElapsedSec);
            try {
              if (target > 0) audio.currentTime = target;
            } catch {}
            const doRamp = withFadeIn && !isIOSDevice();
            safeSetVolume(audio, doRamp ? 0.02 : 1);
            hangoverAudio.resumeIfNeeded();
            audio
              .play()
              .then(() => {
                if (doRamp) {
                  const rampStart = Date.now();
                  duelRampTimerRef.current = setInterval(() => {
                    if (phaseRef.current !== 'playing') {
                      if (duelRampTimerRef.current) {
                        clearInterval(duelRampTimerRef.current);
                        duelRampTimerRef.current = null;
                      }
                      return;
                    }
                    const p = Math.min(1, (Date.now() - rampStart) / 1000);
                    safeSetVolume(audio, Math.max(0.02, Math.sin(p * Math.PI * 0.5)));
                    if (p >= 1 && duelRampTimerRef.current) {
                      clearInterval(duelRampTimerRef.current);
                      duelRampTimerRef.current = null;
                    }
                  }, 30);
                }
              })
              .catch(() => {
                needsGestureResumeRef.current = true;
              });
          };
          if (audio.readyState >= 2) {
            startB();
          } else {
            const onReadyB = () => {
              audio.removeEventListener('loadedmetadata', onReadyB);
              audio.removeEventListener('canplay', onReadyB);
              startB();
            };
            audio.addEventListener('loadedmetadata', onReadyB);
            audio.addEventListener('canplay', onReadyB);
          }
        };

        const msUntilSwitch = duelSwitchAtMs - syncedNow;
        if (msUntilSwitch <= 0) {
          if (startedRoundRef.current !== roundNumber) {
            startedRoundRef.current = roundNumber;
            playTrackB(Math.max(0, (syncedNow - duelSwitchAtMs) / 1000), false);
          }
          return;
        }

        // Schedule smooth cosine fade-out on the tail of Track A (1.2s on iOS for lush overlap, 1.0s on desktop/Android)
        const fadeOutLeadMs = isIOSDevice() ? 1200 : 1000;
        const fadeOutDelay = Math.max(0, msUntilSwitch - fadeOutLeadMs);
        duelFadeOutTimerRef.current = setTimeout(() => {
          duelFadeOutTimerRef.current = null;
          if (phaseRef.current !== 'playing') return;
          if (isIOSDevice()) {
            hangoverAudio.resumeIfNeeded();
            hangoverAudio.startSmoothFadeOut(audioUrl, audio.currentTime || 0, 1400);
          } else if (!audio.paused) {
            const fadeStart = Date.now();
            const startVol = audio.volume > 0 ? audio.volume : 1;
            duelRampTimerRef.current = setInterval(() => {
              if (phaseRef.current !== 'playing') {
                if (duelRampTimerRef.current) {
                  clearInterval(duelRampTimerRef.current);
                  duelRampTimerRef.current = null;
                }
                return;
              }
              const p = Math.min(1, (Date.now() - fadeStart) / 1000);
              safeSetVolume(audio, startVol * Math.cos(p * Math.PI * 0.5));
              if (p >= 1 && duelRampTimerRef.current) {
                clearInterval(duelRampTimerRef.current);
                duelRampTimerRef.current = null;
              }
            }, 30);
          }
        }, fadeOutDelay);

        // Start Track B slightly earlier on iOS (250ms soft overlap) when Web Audio crossfade is active
        const switchDelay = Math.max(0, isIOSDevice() ? msUntilSwitch - 250 : msUntilSwitch);
        duelSwitchTimerRef.current = setTimeout(() => {
          duelSwitchTimerRef.current = null;
          playTrackB(0, true);
        }, switchDelay);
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

      // If iOS already has a Web Audio Duel Track B playing, fade it out seamlessly from its live GainNode!
      if (hangoverAudio.isBufferTrackPlaying()) {
        clearTimers();
        hangoverAudio.fadeOutActiveBufferTrack(4500);
        return;
      }
      // If iOS already handed off into the clip-tail Web Audio fade-out, let it finish naturally!
      if (hangoverAudio.isFadeOutPlaying()) {
        clearTimers();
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
          const fadeUrl = loadedUrlRef.current || audioUrl;
          const startedWebAudioFade = hangoverAudio.startSmoothFadeOut(
            fadeUrl,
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
    duelAudioBUrl,
    duelAudioBOffset,
    duelSwitchAtMs,
    duelStopAtMs,
  ]);

  const resumeSyncedPlayback = useCallback(() => {
    if (!shouldPlay || phase !== 'playing' || !audioUrl || muted || flashSilent) return;
    if (
      hangoverAudio.isBufferPlaying() ||
      hangoverAudio.isFadeOutPlaying() ||
      hangoverAudio.isBufferTrackPlaying()
    ) {
      return;
    }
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
