import { useEffect, useRef } from 'react';
import {
  ensurePlaybackAudioSession,
  getSharedAudio,
  getSharedAudioContext,
  isIOSDevice,
  safeSetVolume,
} from '../lib/audioUnlock.js';
import { hangoverAudio } from '../lib/hangoverAudio.js';

const FADE_IN_SEC = 1.4;
const FADE_OUT_SEC = 2.6;

/**
 * Plays a 30s audio preview on infinite loop with gentle fade-in (1.4s) & fade-out (2.6s).
 * On iOS 17+ (where HTMLAudioElement.volume is read-only), routes playback through an
 * AudioBufferSourceNode + GainNode so fades are genuinely smooth on iPhone too.
 */
export function useDailyLoopAudio(audioUrl: string | null | undefined, muted: boolean) {
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const iosMuteGainRef = useRef<GainNode | null>(null);

  useEffect(() => {
    getSharedAudio().muted = muted;
    const gain = iosMuteGainRef.current;
    const ctx = getSharedAudioContext();
    if (gain && ctx) {
      gain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
    }
  }, [muted]);

  useEffect(() => {
    if (!audioUrl) return;

    const audio = getSharedAudio();
    hangoverAudio.setEnabled(false);

    let cancelled = false;
    let retries = 0;
    let needsGesture = false;

    const useIosWebAudioLoop =
      isIOSDevice() && typeof navigator !== 'undefined' && 'audioSession' in navigator;

    let iosBufferSource: AudioBufferSourceNode | null = null;
    let iosEnvelopeGain: GainNode | null = null;
    let iosMuteGain: GainNode | null = null;
    let iosDecodedBuffer: AudioBuffer | null = null;
    let iosModeActive = false;
    let envTimer: ReturnType<typeof setInterval> | null = null;

    const stopIosLoop = () => {
      if (iosBufferSource) {
        try {
          iosBufferSource.onended = null;
          iosBufferSource.stop();
        } catch {}
        try {
          iosBufferSource.disconnect();
        } catch {}
        iosBufferSource = null;
      }
      if (iosEnvelopeGain) {
        try {
          iosEnvelopeGain.disconnect();
        } catch {}
        iosEnvelopeGain = null;
      }
      if (iosMuteGain) {
        try {
          iosMuteGain.disconnect();
        } catch {}
        iosMuteGain = null;
      }
      iosMuteGainRef.current = null;
    };

    const startIosBufferCycle = () => {
      if (cancelled || !iosDecodedBuffer) return;
      const ctx = getSharedAudioContext();
      if (!ctx) return;
      ensurePlaybackAudioSession();
      if (ctx.state !== 'running') {
        needsGesture = true;
        void ctx
          .resume()
          .then(() => {
            if (!cancelled && ctx.state === 'running' && !iosBufferSource) {
              needsGesture = false;
              startIosBufferCycle();
            }
          })
          .catch(() => {});
        return;
      }

      stopIosLoop();
      if (!audio.paused) audio.pause();

      try {
        const dur = iosDecodedBuffer.duration;
        const src = ctx.createBufferSource();
        src.buffer = iosDecodedBuffer;

        const envGain = ctx.createGain();
        const mGain = ctx.createGain();
        mGain.gain.value = mutedRef.current ? 0 : 1;

        const now = ctx.currentTime;
        const fadeIn = Math.min(FADE_IN_SEC, dur * 0.25);
        const fadeOut = Math.min(FADE_OUT_SEC, dur * 0.3);
        envGain.gain.setValueAtTime(0.001, now);
        envGain.gain.linearRampToValueAtTime(1.0, now + fadeIn);
        if (dur > fadeIn + fadeOut + 0.3) {
          envGain.gain.setValueAtTime(1.0, now + dur - fadeOut);
        }
        envGain.gain.linearRampToValueAtTime(0.001, now + dur);

        src.connect(envGain);
        envGain.connect(mGain);
        mGain.connect(ctx.destination);

        iosBufferSource = src;
        iosEnvelopeGain = envGain;
        iosMuteGain = mGain;
        iosMuteGainRef.current = mGain;
        iosModeActive = true;
        needsGesture = false;

        src.onended = () => {
          if (iosBufferSource === src) iosBufferSource = null;
          if (!cancelled && iosModeActive) startIosBufferCycle();
        };

        src.start(now, 0);
      } catch {
        iosModeActive = false;
        stopIosLoop();
      }
    };

    const applyEnvelope = () => {
      if (!Number.isFinite(audio.duration) || audio.duration <= 4) {
        safeSetVolume(audio, 1);
        return;
      }
      const t = audio.currentTime;
      const rem = Math.max(0, audio.duration - t);
      if (t < FADE_IN_SEC) {
        const p = Math.max(0, Math.min(1, t / FADE_IN_SEC));
        safeSetVolume(audio, p * p);
      } else if (rem < FADE_OUT_SEC) {
        const p = Math.max(0, Math.min(1, rem / FADE_OUT_SEC));
        safeSetVolume(audio, Math.pow(p, 1.5));
      } else {
        safeSetVolume(audio, 1);
      }
    };

    const startCycle = (fromBeginning: boolean) => {
      if (cancelled || iosModeActive || audio.muted) return;
      hangoverAudio.resumeIfNeeded();
      if (fromBeginning) {
        try {
          audio.currentTime = 0;
        } catch {}
        safeSetVolume(audio, 0.02);
      } else {
        applyEnvelope();
      }
      audio
        .play()
        .then(() => {
          needsGesture = false;
        })
        .catch(() => {
          needsGesture = true;
        });
    };

    const startNativeLoop = () => {
      if (cancelled) return;
      audio.pause();
      audio.preload = 'auto';
      audio.muted = mutedRef.current;
      audio.src = audioUrl;
      audio.load();
      safeSetVolume(audio, 0.02);

      envTimer = setInterval(() => {
        if (!cancelled && !iosModeActive && !audio.paused) applyEnvelope();
      }, 50);

      if (audio.readyState >= 2) {
        startCycle(true);
      }
    };

    const onCanPlay = () => {
      audio.removeEventListener('canplay', onCanPlay);
      if (!iosModeActive) startCycle(true);
    };

    const onEnded = () => {
      if (cancelled || iosModeActive) return;
      startCycle(true);
    };

    const onError = () => {
      if (cancelled || iosModeActive) return;
      if (retries < 2) {
        retries += 1;
        if (retries === 2 && !hangoverAudio.isGraphAttached()) {
          try {
            audio.removeAttribute('crossorigin');
          } catch {}
        }
        const sep = audioUrl.includes('?') ? '&' : '?';
        audio.src = `${audioUrl}${sep}rl=${retries}`;
        audio.load();
        audio.addEventListener('canplay', onCanPlay);
      }
    };

    const onFirstGesture = () => {
      hangoverAudio.resumeIfNeeded();
      if (iosModeActive && iosDecodedBuffer && !iosBufferSource) {
        startIosBufferCycle();
        return;
      }
      if (!iosModeActive && needsGesture && audio.paused) {
        startCycle(false);
      }
    };

    const onVisibility = () => {
      if (cancelled) return;
      if (document.visibilityState === 'hidden') {
        if (iosModeActive) {
          const ctx = getSharedAudioContext();
          if (iosMuteGain && ctx) {
            iosMuteGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
          }
        } else if (!audio.paused) {
          audio.pause();
        }
        return;
      }
      if (iosModeActive) {
        const ctx = getSharedAudioContext();
        if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
        if (iosMuteGain && ctx) {
          iosMuteGain.gain.setTargetAtTime(mutedRef.current ? 0 : 1, ctx.currentTime, 0.03);
        }
        if (iosDecodedBuffer && !iosBufferSource) startIosBufferCycle();
        return;
      }
      if (audio.paused && !audio.muted) {
        startCycle(false);
      }
    };

    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchend', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });

    if (useIosWebAudioLoop) {
      audio.pause();
      void (async () => {
        try {
          const ctx = getSharedAudioContext();
          if (!ctx) throw new Error('no-ctx');
          const resp = await fetch(audioUrl, { mode: 'cors' });
          if (!resp.ok) throw new Error('fetch-failed');
          const arr = await resp.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr.slice(0));
          if (cancelled) return;
          iosDecodedBuffer = decoded;
          iosModeActive = true;
          startIosBufferCycle();
        } catch {
          if (!cancelled) {
            iosModeActive = false;
            startNativeLoop();
          }
        }
      })();
    } else {
      startNativeLoop();
    }

    return () => {
      cancelled = true;
      iosModeActive = false;
      stopIosLoop();
      if (envTimer) clearInterval(envTimer);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('touchend', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
      audio.pause();
      safeSetVolume(audio, 1);
    };
  }, [audioUrl]);
}
