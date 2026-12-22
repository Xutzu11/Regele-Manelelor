import { getSharedAudioContext, isAppMuted, resumeSharedAudioContext } from './audioUnlock.js';

/**
 * Lightweight Web Audio synthesizer for crisp royal party SFX (zero external audio files needed).
 * Shares the app-wide AudioContext so iOS 'interrupted' recovery & hardware limits stay rock-solid.
 */
class SoundEffects {
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || isAppMuted() || typeof window === 'undefined') return null;
    const ctx = getSharedAudioContext();
    if (!ctx) return null;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  public unlock() {
    if (!this.enabled) return;
    resumeSharedAudioContext();
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.14,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCorrect() {
    // Shimmering royal golden chord arpeggio
    this.playTone(523.25, 0.18, 'triangle', 0.16, 0);
    this.playTone(659.25, 0.18, 'triangle', 0.16, 0.07);
    this.playTone(783.99, 0.24, 'triangle', 0.18, 0.14);
    this.playTone(1046.5, 0.42, 'sine', 0.18, 0.21);
  }

  public playClose() {
    this.playTone(440, 0.12, 'sine', 0.11, 0);
    this.playTone(493.88, 0.14, 'sine', 0.11, 0.08);
  }

  public playWrong() {
    this.playTone(210, 0.15, 'sawtooth', 0.08, 0);
    this.playTone(165, 0.18, 'sawtooth', 0.08, 0.09);
  }

  public playFreeze() {
    // Crystalline downward ice chime
    this.playTone(1320, 0.16, 'sine', 0.14, 0);
    this.playTone(987, 0.18, 'triangle', 0.14, 0.06);
    this.playTone(659, 0.28, 'sine', 0.16, 0.14);
    this.playTone(440, 0.35, 'triangle', 0.12, 0.22);
  }

  public playTick(urgent = false) {
    this.playTone(urgent ? 920 : 620, 0.06, 'sine', urgent ? 0.1 : 0.06, 0);
  }

  public playVinylStop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(235, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playFanfare() {
    // Royal crown victory fanfare!
    this.playTone(523.25, 0.18, 'triangle', 0.18, 0);
    this.playTone(523.25, 0.14, 'triangle', 0.16, 0.16);
    this.playTone(523.25, 0.14, 'triangle', 0.16, 0.29);
    this.playTone(659.25, 0.35, 'triangle', 0.2, 0.42);
    this.playTone(783.99, 0.22, 'triangle', 0.18, 0.72);
    this.playTone(1046.5, 0.7, 'triangle', 0.22, 0.92);
    this.playTone(523.25, 0.7, 'sine', 0.14, 0.92);
  }
}

export const sfx = new SoundEffects();
