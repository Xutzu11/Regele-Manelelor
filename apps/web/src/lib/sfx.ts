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

  /**
   * Mechanical Wheel-of-Fortune wooden peg / rubber flapper click.
   * `speedRatio` (1 = fast start, 0 = final slow pegs) subtly deepens the click as the wheel slows down.
   */
  public playWheelPeg(speedRatio = 0.5) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, speedRatio));

    // 1. Crisp short bandpass-filtered noise snap (rubber flapper hitting peg)
    const sampleCount = Math.floor(ctx.sampleRate * 0.016);
    const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.24));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450 + clamped * 950, now);
    filter.Q.setValueAtTime(2.6, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22 + (1 - clamped) * 0.08, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    // 2. Subtle woody resonant thump
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290 + clamped * 110, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.022);
    oGain.gain.setValueAtTime(0.11, now);
    oGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.024);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.026);
  }

  public playWheelStop(isDrinker = false) {
    if (isDrinker) {
      // Dramatic low casino gong/chord for the 4-sip victim
      this.playTone(392, 0.22, 'triangle', 0.16, 0);
      this.playTone(311.13, 0.26, 'triangle', 0.16, 0.08);
      this.playTone(261.63, 0.45, 'sawtooth', 0.09, 0.16);
      this.playTone(196, 0.48, 'triangle', 0.16, 0.16);
    } else {
      // Bright golden prize bell for the sip giver
      this.playTone(783.99, 0.16, 'triangle', 0.16, 0);
      this.playTone(1046.5, 0.24, 'sine', 0.16, 0.07);
      this.playTone(1567.98, 0.36, 'sine', 0.13, 0.14);
    }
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

  public playGlassClink() {
    // Crisp high-harmonic crystal glass clink for bottles arriving on the table
    this.playTone(2349.32, 0.14, 'sine', 0.11, 0);
    this.playTone(3520.0, 0.18, 'sine', 0.08, 0.015);
    this.playTone(2793.83, 0.16, 'sine', 0.09, 0.09);
  }

  public playCupPlace() {
    // Soft resonant thud + shimmering golden chalice chime for Paharul Regelui
    this.playTone(196.0, 0.14, 'triangle', 0.15, 0);
    this.playTone(587.33, 0.24, 'triangle', 0.13, 0.03);
    this.playTone(1174.66, 0.34, 'sine', 0.12, 0.06);
    this.playTone(1760.0, 0.42, 'sine', 0.09, 0.1);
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
