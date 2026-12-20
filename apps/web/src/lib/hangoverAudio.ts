import { getSharedAudio } from './audioUnlock.js';

interface AudioPitchElement extends HTMLAudioElement {
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
}

/**
 * Real-time Web Audio distortion controller for the "Mahmureală" (15s) sabotage power-up.
 * Combines four layered drunk-audio effects on the victim's device (Mod Online only):
 *  1. Heavy Slurred Pitch-Wobble: disables preservesPitch and swings playbackRate between ~0.64x and ~1.22x.
 *  2. Deep Club-Bathroom Muffle: cascaded 24dB/oct resonant low-pass filters sweeping 280Hz <-> 760Hz
 *     with zero dry vocal bleed so lyrics turn muddy and muffled.
 *  3. Hallucinatory Dual-Tap Echo: overlapping 240ms + 410ms delayed echoes with darkened feedback smear
 *     that blurs words into each other.
 *  4. Dizzy Stereo Spin & Volume Sway: wide left-right panning + gentle sea-sick gain pulse,
 *     tamed by a DynamicsCompressor so it stays punchy without harsh clipping.
 */
class HangoverAudioController {
  private ctx: AudioContext | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private filter1: BiquadFilterNode | null = null;
  private filter2: BiquadFilterNode | null = null;
  private panner: StereoPannerNode | null = null;

  private active = false;
  private wobbleTimer: ReturnType<typeof setInterval> | null = null;
  private startedAt = 0;

  private setPreservesPitch(audio: AudioPitchElement, preserve: boolean) {
    try {
      if ('preservesPitch' in audio) audio.preservesPitch = preserve;
      if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = preserve;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = preserve;
    } catch {}
  }

  private getOrCreateContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Pre-create & resume AudioContext during a user gesture (without hijacking HTMLAudioElement yet). */
  public unlockContext() {
    const ctx = this.getOrCreateContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  private engageWetMix() {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    const now = this.ctx.currentTime;
    this.dryGain.gain.cancelScheduledValues(now);
    this.wetGain.gain.cancelScheduledValues(now);
    // Zero dry vocal bleed — 100% muffled & echoing drunk mix!
    this.dryGain.gain.setTargetAtTime(0, now, 0.06);
    this.wetGain.gain.setTargetAtTime(1.15, now, 0.06);
  }

  private attachGraphIfRunning(): boolean {
    if (this.ctx && this.source && this.dryGain && this.wetGain && this.filter1 && this.filter2) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return true;
    }

    const ctx = this.getOrCreateContext();
    if (!ctx) return false;

    // Never call createMediaElementSource while AudioContext is suspended —
    // otherwise browsers mute the HTMLAudioElement until the next user tap!
    if (ctx.state !== 'running') {
      void ctx
        .resume()
        .then(() => {
          if (this.active && ctx.state === 'running' && !this.source) {
            if (this.attachGraphIfRunning()) {
              this.engageWetMix();
            }
          }
        })
        .catch(() => {});
      return false;
    }

    try {
      const audio = getSharedAudio();
      const source = ctx.createMediaElementSource(audio);

      // Dry clean path (1.0 when sober, 0.0 when hungover)
      const dryGain = ctx.createGain();
      dryGain.gain.value = 1;
      source.connect(dryGain);
      dryGain.connect(ctx.destination);

      // Cascaded 24dB/oct club-bathroom low-pass filters (steep rolloff muffles vocals heavily!)
      const filter1 = ctx.createBiquadFilter();
      filter1.type = 'lowpass';
      filter1.frequency.value = 520;
      filter1.Q.value = 3.2;

      const filter2 = ctx.createBiquadFilter();
      filter2.type = 'lowpass';
      filter2.frequency.value = 620;
      filter2.Q.value = 1.8;

      const wetGain = ctx.createGain();
      wetGain.gain.value = 0;

      // Soft compressor prevents clipping when bass resonance + dual echo stack up
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.14;

      // Hallucinatory dual-tap cavern echo (smears lyrics & melody together)
      const delayA = ctx.createDelay(1.0);
      delayA.delayTime.value = 0.24;
      const fbA = ctx.createGain();
      fbA.gain.value = 0.54;
      const mixA = ctx.createGain();
      mixA.gain.value = 0.68;

      const delayB = ctx.createDelay(1.0);
      delayB.delayTime.value = 0.41;
      const fbB = ctx.createGain();
      fbB.gain.value = 0.44;
      const mixB = ctx.createGain();
      mixB.gain.value = 0.56;

      const echoTone = ctx.createBiquadFilter();
      echoTone.type = 'lowpass';
      echoTone.frequency.value = 640;

      source.connect(filter1);
      filter1.connect(filter2);
      filter2.connect(wetGain);

      // Dual echo feedback loops fed from muffled signal
      filter2.connect(delayA);
      delayA.connect(echoTone);
      echoTone.connect(fbA);
      fbA.connect(delayA);
      delayA.connect(mixA);
      mixA.connect(wetGain);

      filter2.connect(delayB);
      delayB.connect(fbB);
      fbB.connect(delayB);
      delayB.connect(mixB);
      mixB.connect(wetGain);

      wetGain.connect(compressor);

      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = 0;
        compressor.connect(panner);
        panner.connect(ctx.destination);
        this.panner = panner;
      } else {
        compressor.connect(ctx.destination);
      }

      this.source = source;
      this.dryGain = dryGain;
      this.wetGain = wetGain;
      this.filter1 = filter1;
      this.filter2 = filter2;
      return true;
    } catch {
      // Fallback gracefully: pitch-wobble on HTMLAudioElement still works even if Web Audio fails
      return false;
    }
  }

  public setEnabled(enabled: boolean) {
    if (enabled === this.active) return;
    this.active = enabled;

    const audio = getSharedAudio() as AudioPitchElement;

    if (enabled) {
      const hasGraph = this.attachGraphIfRunning();
      this.startedAt = performance.now();
      this.setPreservesPitch(audio, false);

      if (hasGraph) {
        this.engageWetMix();
      }

      if (this.wobbleTimer) clearInterval(this.wobbleTimer);
      this.wobbleTimer = setInterval(() => {
        if (!this.active) return;
        const t = (performance.now() - this.startedAt) / 1000;

        // Heavy slurred drunk tape/vinyl speed + pitch swing (~0.64x .. 1.22x)
        const rate =
          0.9 +
          0.22 * Math.sin(t * 1.85) +
          0.085 * Math.sin(t * 4.7 + 0.9) +
          0.035 * Math.cos(t * 8.1);
        try {
          audio.playbackRate = Math.max(0.62, Math.min(1.24, rate));
        } catch {}

        // Deep pulsating club-bathroom low-pass sweep + dizzy stereo spin & subtle sea-sick swell
        if (this.ctx && this.filter1 && this.filter2 && this.wetGain) {
          const now = this.ctx.currentTime;
          const cutoff1 = 500 + 240 * Math.sin(t * 1.55);
          const cutoff2 = 640 + 260 * Math.cos(t * 1.15 + 0.4);
          this.filter1.frequency.setTargetAtTime(cutoff1, now, 0.05);
          this.filter2.frequency.setTargetAtTime(cutoff2, now, 0.05);

          const swell = 1.08 + 0.2 * Math.sin(t * 2.3);
          this.wetGain.gain.setTargetAtTime(swell, now, 0.06);

          if (this.panner) {
            this.panner.pan.setTargetAtTime(0.76 * Math.sin(t * 1.35), now, 0.06);
          }
        }
      }, 45);
    } else {
      if (this.wobbleTimer) {
        clearInterval(this.wobbleTimer);
        this.wobbleTimer = null;
      }

      try {
        audio.playbackRate = 1;
      } catch {}
      this.setPreservesPitch(audio, true);

      if (this.ctx && this.dryGain && this.wetGain) {
        const now = this.ctx.currentTime;
        this.dryGain.gain.cancelScheduledValues(now);
        this.wetGain.gain.cancelScheduledValues(now);
        this.dryGain.gain.setTargetAtTime(1, now, 0.05);
        this.wetGain.gain.setTargetAtTime(0, now, 0.05);
        if (this.panner) {
          this.panner.pan.setTargetAtTime(0, now, 0.05);
        }
      }
    }
  }

  public isGraphAttached(): boolean {
    return this.source !== null;
  }

  public resumeIfNeeded() {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }
}

export const hangoverAudio = new HangoverAudioController();
