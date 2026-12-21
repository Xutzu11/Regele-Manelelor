/**
 * Shared singleton HTMLAudioElement + shared AudioContext so mobile Safari/Chrome retains
 * autoplay permission once unlocked on the first user tap, avoids hitting WebKit's hardware
 * AudioContext limit, and cleanly recovers from iOS 'interrupted' state after calls/app-switches.
 */
let sharedAudio: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let visibilityBound = false;
let unlocked = false;
let appMuted = false;

export function isAppMuted(): boolean {
  return appMuted;
}

export function setAppMuted(muted: boolean) {
  appMuted = muted;
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isAppleWebKit(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Android/i.test(ua);
  return isIOSDevice() || isSafari;
}

export function ensurePlaybackAudioSession() {
  // iOS 17+ Safari: opt into 'playback' audio session so Web Audio plays even if silent switch is ON
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {}
}

export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (!visibilityBound && typeof document !== 'undefined') {
    visibilityBound = true;
    const resumeOnReturn = () => {
      if (document.visibilityState === 'visible' && sharedAudioCtx && sharedAudioCtx.state !== 'running') {
        void sharedAudioCtx.resume().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', resumeOnReturn);
    window.addEventListener('pageshow', resumeOnReturn);
  }
  return sharedAudioCtx;
}

export function resumeSharedAudioContext(): AudioContext | null {
  ensurePlaybackAudioSession();
  const ctx = getSharedAudioContext();
  if (!ctx) return null;
  // Handles both 'suspended' and iOS-specific 'interrupted' states!
  if (ctx.state !== 'running') {
    void ctx.resume().catch(() => {});
  }
  return ctx;
}

export function updateMediaSessionMetadata(subtitle = 'Ghicește piesa...') {
  try {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') {
      return;
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: 'Regele Manelelor',
      artist: subtitle,
      artwork: [
        { src: '/icon-192.png?v=2', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png?v=2', sizes: '512x512', type: 'image/png' },
      ],
    });
  } catch {}
}

export function safeSetVolume(audio: HTMLAudioElement, value: number) {
  try {
    audio.volume = Math.max(0, Math.min(1, value));
  } catch {}
}

export function getSharedAudio(): HTMLAudioElement {
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
    // Both Deezer and iTunes previews send Access-Control-Allow-Origin: *,
    // enabling zero-proxy Web Audio API distortion effects (e.g. Mahmureală)
    sharedAudio.crossOrigin = 'anonymous';
    (sharedAudio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
  }
  return sharedAudio;
}

export function unlockMobileAudio() {
  ensurePlaybackAudioSession();

  const ctx = resumeSharedAudioContext();
  if (ctx && ctx.state !== 'running') {
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {}
  }

  if (unlocked) return;
  const el = getSharedAudio();
  // Tiny valid silent WAV data URI to bless the audio element inside a user gesture
  const silentWav =
    'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
  const prevSrc = el.src;
  if (!prevSrc) {
    el.src = silentWav;
    el.volume = 0.01;
    el.play()
      .then(() => {
        el.pause();
        el.currentTime = 0;
        el.volume = 1;
        unlocked = true;
      })
      .catch(() => {
        // Will retry on next user interaction
      });
  } else {
    unlocked = true;
  }
}
