/**
 * Shared singleton HTMLAudioElement so mobile Safari/Chrome retains autoplay permission
 * once unlocked on the first user tap (e.g. clicking "Creează Cameră", "Intră", or "Start Joc").
 */
let sharedAudio: HTMLAudioElement | null = null;
let unlocked = false;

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
  // iOS 17+ Safari: opt into 'playback' audio session so Web Audio SFX & Podium music play even if silent switch is ON
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) {
      nav.audioSession.type = 'playback';
    }
  } catch {}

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
