/**
 * Podium Sound & Full Romanian Taraf Lăutăresc Victory Engine (100% Web Audio API).
 * - playApplause(): punchy room applause for 3rd place (Boierul / Domnița)
 * - playApplauseWithCheers(): big applause + crowd roar + 3 celebratory whistles for 2nd place (Prințul / Prințesa)
 * - startVictoryBeat(): massive 1.8s crowd roar/applause/whistles explosion -> continuous 124 BPM
 *   Full Taraf Regal Victory Instrumental:
 *   • Heavy 6-piece percussion (Manea Kick + Party Clap/Snare + Virtuoso Darbuka/Tarabană rolls + Conga + Tamburină/Zills)
 *   • Driving Octave Bass + 808 Sub
 *   • Warm Oriental Strings Pad (fills the harmonic bed — zero hollow gaps)
 *   • Balkan Brass / Fanfară Stabs on accents
 *   • Off-beat Musette Accordion chords ("țup-țup") + Țambal/Cimbalom arpeggios
 *   • Rotating Soloists with live room delay: Expressive Violin (with harmony!), Oriental Clarinet/Sax,
 *     Korg PA Lead, and Musette Accordion
 */

const STEP_BPM = 124;
const SIXTEENTH_SEC = 60 / STEP_BPM / 4; // ~0.121s per 16th note

// D Hijaz / Lăutăresc scale (D - Eb - F# - G - A - Bb - C# - D)
const N = {
  D2: 73.42,
  Eb2: 77.78,
  Fs2: 92.5,
  G2: 98.0,
  A2: 110.0,
  Bb2: 116.54,
  D3: 146.83,
  Eb3: 155.56,
  Fs3: 185.0,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
  Cs4: 277.18,
  D4: 293.66,
  Eb4: 311.13,
  Fs4: 369.99,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  Cs5: 554.37,
  D5: 587.33,
  Eb5: 622.25,
  Fs5: 739.99,
  G5: 783.99,
  A5: 880.0,
};

interface MelodyNote {
  freq: number;
  harmonyFreq?: number; // optional second voice (thirds/sixths) for rich taraf climax!
  dur: number; // in 16th steps
  inst: 'violin' | 'clarinet' | 'korg' | 'accordion';
  slideFrom?: number;
  trillTo?: number;
}

// 128-step (8-bar) Full Taraf Lăutăresc Victory Anthem:
// Bars 1-2: Expressive Violin solo with Romanian Hijaz trills
// Bars 3-4: Reedy Oriental Clarinet/Sax + Korg PA fast virtuoso licks
// Bars 5-6: Big Dual-Harmony Accordion + Violin Royal Climax!
// Bars 7-8: Fiery Korg/Clarinet cascade + serious Tarabană/Darbuka solo break!
const TARAF_MELODY: Array<MelodyNote | null> = [
  // ---- BAR 1 (steps 0..15): Violin solo opening ----
  { freq: N.A4, dur: 2, inst: 'violin', slideFrom: N.G4 }, null,
  { freq: N.D5, dur: 2, inst: 'violin', slideFrom: N.Cs5 }, null,
  { freq: N.Eb5, dur: 1, inst: 'violin' },
  { freq: N.D5, dur: 1, inst: 'violin' },
  { freq: N.Bb4, dur: 2, inst: 'violin', trillTo: N.D5 }, null,
  { freq: N.A4, dur: 2, inst: 'violin', slideFrom: N.Bb4 }, null,
  { freq: N.G4, dur: 1, inst: 'violin' },
  { freq: N.Fs4, dur: 1, inst: 'violin' },
  { freq: N.G4, dur: 2, inst: 'violin' }, null,
  { freq: N.A4, dur: 2, inst: 'violin', trillTo: N.Bb4 }, null,

  // ---- BAR 2 (steps 16..31): Violin expressive Hijaz ornament ----
  { freq: N.Bb4, dur: 1.5, inst: 'violin', slideFrom: N.A4 }, null,
  { freq: N.A4, dur: 1, inst: 'violin' },
  { freq: N.G4, dur: 1, inst: 'violin' },
  { freq: N.Fs4, dur: 2, inst: 'violin', slideFrom: N.G4 }, null,
  { freq: N.Eb4, dur: 1.5, inst: 'violin' }, null,
  { freq: N.D4, dur: 3, inst: 'violin' }, null, null,
  { freq: N.Fs4, dur: 1, inst: 'violin' },
  { freq: N.G4, dur: 1, inst: 'violin' },
  { freq: N.A4, dur: 1.5, inst: 'violin' }, null,
  { freq: N.Fs4, dur: 1, inst: 'violin' },

  // ---- BAR 3 (steps 32..47): Clarinet / Sax Lăutăresc fiery run ----
  { freq: N.D5, dur: 1, inst: 'clarinet', slideFrom: N.Cs5 },
  { freq: N.Eb5, dur: 1, inst: 'clarinet' },
  { freq: N.Fs5, dur: 2, inst: 'clarinet', slideFrom: N.Eb5 }, null,
  { freq: N.G5, dur: 1, inst: 'clarinet' },
  { freq: N.Fs5, dur: 1, inst: 'clarinet' },
  { freq: N.Eb5, dur: 1, inst: 'clarinet' },
  { freq: N.D5, dur: 1, inst: 'clarinet' },
  { freq: N.Bb4, dur: 2, inst: 'clarinet', trillTo: N.D5 }, null,
  { freq: N.A4, dur: 1, inst: 'clarinet' },
  { freq: N.Bb4, dur: 1, inst: 'clarinet' },
  { freq: N.D5, dur: 2, inst: 'clarinet' }, null,
  { freq: N.A4, dur: 2, inst: 'clarinet', slideFrom: N.Bb4 }, null,

  // ---- BAR 4 (steps 48..63): Korg PA Oriental resolution ----
  { freq: N.G4, dur: 1, inst: 'korg' },
  { freq: N.A4, dur: 1, inst: 'korg' },
  { freq: N.Bb4, dur: 1, inst: 'korg' },
  { freq: N.A4, dur: 1, inst: 'korg' },
  { freq: N.G4, dur: 1, inst: 'korg' },
  { freq: N.Fs4, dur: 1, inst: 'korg' },
  { freq: N.Eb4, dur: 2, inst: 'korg', slideFrom: N.Fs4 }, null,
  { freq: N.D4, dur: 4, inst: 'korg', trillTo: N.Eb4 }, null, null, null,
  { freq: N.A4, dur: 1, inst: 'accordion' },
  { freq: N.Bb4, dur: 1, inst: 'accordion' },
  { freq: N.Cs5, dur: 2, inst: 'accordion' }, null,

  // ---- BAR 5 (steps 64..79): FULL TARAF CLIMAX — Dual-Harmony Accordion + Violin! ----
  { freq: N.D5, harmonyFreq: N.A4, dur: 2, inst: 'accordion', slideFrom: N.Cs5 }, null,
  { freq: N.D5, harmonyFreq: N.A4, dur: 1, inst: 'accordion' },
  { freq: N.Eb5, harmonyFreq: N.Bb4, dur: 1, inst: 'accordion' },
  { freq: N.D5, harmonyFreq: N.A4, dur: 1.5, inst: 'accordion' }, null,
  { freq: N.Bb4, harmonyFreq: N.G4, dur: 1, inst: 'accordion' },
  { freq: N.A4, harmonyFreq: N.Fs4, dur: 1, inst: 'accordion' },
  { freq: N.G4, harmonyFreq: N.Eb4, dur: 2, inst: 'accordion', trillTo: N.A4 }, null,
  { freq: N.Fs4, harmonyFreq: N.D4, dur: 1, inst: 'accordion' },
  { freq: N.G4, harmonyFreq: N.Eb4, dur: 1, inst: 'accordion' },
  { freq: N.A4, harmonyFreq: N.Fs4, dur: 2, inst: 'accordion' }, null,
  { freq: N.Bb4, harmonyFreq: N.G4, dur: 2, inst: 'accordion' }, null,

  // ---- BAR 6 (steps 80..95): Dual-Harmony Violin + Accordion peak ----
  { freq: N.D5, harmonyFreq: N.A4, dur: 1, inst: 'violin' },
  { freq: N.Eb5, harmonyFreq: N.Bb4, dur: 1, inst: 'violin' },
  { freq: N.D5, harmonyFreq: N.A4, dur: 1, inst: 'violin' },
  { freq: N.Bb4, harmonyFreq: N.G4, dur: 1, inst: 'violin' },
  { freq: N.A4, harmonyFreq: N.Fs4, dur: 2, inst: 'violin', slideFrom: N.Bb4 }, null,
  { freq: N.Fs4, harmonyFreq: N.D4, dur: 2, inst: 'violin', slideFrom: N.Eb4 }, null,
  { freq: N.G4, harmonyFreq: N.Eb4, dur: 1, inst: 'violin' },
  { freq: N.A4, harmonyFreq: N.Fs4, dur: 1, inst: 'violin' },
  { freq: N.Bb4, harmonyFreq: N.G4, dur: 2, inst: 'violin', trillTo: N.D5 }, null,
  { freq: N.A4, harmonyFreq: N.Fs4, dur: 2, inst: 'violin' }, null,
  { freq: N.G4, harmonyFreq: N.Eb4, dur: 2, inst: 'violin' }, null,

  // ---- BAR 7 (steps 96..111): Fast Clarinet & Korg descending virtuoso cascade ----
  { freq: N.Fs5, dur: 1, inst: 'clarinet', slideFrom: N.Eb5 },
  { freq: N.Eb5, dur: 1, inst: 'clarinet' },
  { freq: N.D5, dur: 1, inst: 'clarinet' },
  { freq: N.Bb4, dur: 1, inst: 'clarinet' },
  { freq: N.A4, dur: 1, inst: 'clarinet' },
  { freq: N.G4, dur: 1, inst: 'clarinet' },
  { freq: N.Fs4, dur: 2, inst: 'clarinet', slideFrom: N.Eb4 }, null,
  { freq: N.G4, dur: 1, inst: 'korg' },
  { freq: N.Fs4, dur: 1, inst: 'korg' },
  { freq: N.Eb4, dur: 1, inst: 'korg' },
  { freq: N.Fs4, dur: 1, inst: 'korg' },
  { freq: N.A4, harmonyFreq: N.Fs4, dur: 2, inst: 'korg' }, null,
  { freq: N.G4, dur: 1, inst: 'korg' },
  { freq: N.Fs4, dur: 1, inst: 'korg' },

  // ---- BAR 8 (steps 112..127): Final D Hijaz resolve + fiery Tarabană/Darbuka solo break! ----
  { freq: N.Eb4, dur: 1.5, inst: 'violin' }, null,
  { freq: N.Fs4, dur: 1, inst: 'violin' },
  { freq: N.Eb4, dur: 1, inst: 'violin' },
  { freq: N.D4, harmonyFreq: N.A4, dur: 4, inst: 'accordion', trillTo: N.Eb4 }, null, null, null,
  // 8 steps of pure high-energy darbuka + brass break before Bar 1 explodes back!
  null, null, null, null, null, null, null, null,
];

// 8-bar Hijaz harmony bed (Bass, Octave Bass, Accordion Triad, Brass Stab Triad)
const BAR_CHORDS: Array<{
  bass: number;
  altBass: number;
  octBass: number;
  triad: [number, number, number];
  brass: [number, number, number];
}> = [
  { bass: N.D2, altBass: N.A2, octBass: N.D3, triad: [N.D3, N.Fs3, N.A3], brass: [N.D4, N.Fs4, N.A4] },
  { bass: N.Eb2, altBass: N.Bb2, octBass: N.Eb3, triad: [N.Eb3, N.G3, N.Bb3], brass: [N.Eb4, N.G4, N.Bb4] },
  { bass: N.D2, altBass: N.A2, octBass: N.D3, triad: [N.D3, N.Fs3, N.A3], brass: [N.D4, N.Fs4, N.A4] },
  { bass: N.G2, altBass: N.D2, octBass: N.G3, triad: [N.G3, N.Bb3, N.D4], brass: [N.G4, N.Bb4, N.D5] },
  { bass: N.D2, altBass: N.A2, octBass: N.D3, triad: [N.D3, N.Fs3, N.A3], brass: [N.D4, N.Fs4, N.A4] },
  { bass: N.G2, altBass: N.D2, octBass: N.G3, triad: [N.G3, N.Bb3, N.D4], brass: [N.G4, N.Bb4, N.D5] },
  { bass: N.Eb2, altBass: N.Bb2, octBass: N.Eb3, triad: [N.Eb3, N.G3, N.Bb3], brass: [N.Eb4, N.G4, N.Bb4] },
  { bass: N.D2, altBass: N.A2, octBass: N.D3, triad: [N.D3, N.Fs3, N.A3], brass: [N.D4, N.Fs4, N.A4] },
];

// Serious Manea / Tarabană 16-step percussion grooves:
// 'D'=DUM, 'T'=TEK, 'k'=ghost ka, 'S'=cracking slap, 'R'=rapid 32nd-note double-roll!
const DARBUKA_A     = ['D', 'k', 'T', 'k', 'S', 'k', 'D', 'T', 'D', 'k', 'R', 'k', 'S', 'T', 'D', 'k'];
const DARBUKA_FILL2 = ['D', 'k', 'T', 'k', 'S', 'k', 'D', 'T', 'D', 'T', 'k', 'T', 'S', 'R', 'D', 'S'];
const DARBUKA_BREAK = ['D', 'T', 'k', 'T', 'S', 'k', 'D', 'T', 'R', 'T', 'R', 'S', 'D', 'R', 'D', 'S'];

// Heavy rhythmic club-manea kick pattern (syncopated punch!)
const KICK_STEPS = new Set([0, 4, 6, 8, 12, 14]);
const CLAP_STEPS = new Set([4, 12]);

class PodiumAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private leadBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private nextNoteTime = 0;
  private currentStep = 0;
  private isBeating = false;
  private pendingVictoryBeat = false;
  private resumeHandler: (() => void) | null = null;

  private clearResumeListener() {
    if (this.resumeHandler && typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.resumeHandler, true);
      window.removeEventListener('keydown', this.resumeHandler, true);
      this.resumeHandler = null;
    }
  }

  private armResumeOnGesture() {
    if (this.resumeHandler || typeof window === 'undefined') return;
    this.resumeHandler = () => {
      const ctx = this.ensureContext(true);
      if (!ctx) return;
      void ctx
        .resume()
        .then(() => {
          if (this.pendingVictoryBeat && ctx.state === 'running') {
            this.pendingVictoryBeat = false;
            this.clearResumeListener();
            this.startVictoryBeat();
          }
        })
        .catch(() => {});
    };
    window.addEventListener('pointerdown', this.resumeHandler, { capture: true, passive: true });
    window.addEventListener('keydown', this.resumeHandler, { capture: true, passive: true });
  }

  private ensureContext(allowCreateIfUnlocked = true): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx && allowCreateIfUnlocked) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Master dynamics compressor for loud, punchy, warm taraf mix
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -13;
      compressor.knee.value = 14;
      compressor.ratio.value = 6.5;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.09;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.96;
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);

      // Live-room stereo slapback echo bus for solo instruments & brass (makes them sound huge & live!)
      this.leadBus = this.ctx.createGain();
      this.leadBus.gain.value = 1.0;
      this.leadBus.connect(this.masterGain);

      const delay = this.ctx.createDelay(0.5);
      delay.delayTime.value = SIXTEENTH_SEC * 1.5; // rhythmic dotted-16th hall bounce
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2400;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.24;
      const delayWet = this.ctx.createGain();
      delayWet.gain.value = 0.22;

      this.leadBus.connect(delay);
      delay.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delay);
      delayFilter.connect(delayWet);
      delayWet.connect(this.masterGain);
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private getRunningContext(): AudioContext | null {
    const ctx = this.ensureContext(true);
    if (!ctx) return null;
    if (ctx.state !== 'running') {
      void ctx.resume();
      return null;
    }
    return ctx;
  }

  /** Call during a user gesture (Home/Lobby tap or Preview button) so browsers unlock audio immediately */
  public unlock(): boolean {
    const ctx = this.ensureContext(true);
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {}
    return true;
  }

  public isUnlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.96, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** Punchy layered room applause */
  public playApplause(intensity: 'medium' | 'big' | 'massive' = 'medium') {
    const ctx = this.getRunningContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime + 0.015;
    const count = intensity === 'massive' ? 78 : intensity === 'big' ? 58 : 44;
    const totalDur = intensity === 'massive' ? 1.85 : intensity === 'big' ? 1.85 : 1.55;
    const baseGain = intensity === 'massive' ? 0.3 : intensity === 'big' ? 0.25 : 0.21;
    const noise = this.getNoiseBuffer(ctx);

    const wash = ctx.createBufferSource();
    wash.buffer = noise;
    wash.loop = true;
    const washBp = ctx.createBiquadFilter();
    washBp.type = 'bandpass';
    washBp.frequency.value = 1450;
    washBp.Q.value = 0.85;
    const washGain = ctx.createGain();
    washGain.gain.setValueAtTime(0.0001, now);
    washGain.gain.linearRampToValueAtTime(baseGain * 0.48, now + 0.16);
    washGain.gain.setValueAtTime(baseGain * 0.44, now + totalDur * 0.65);
    washGain.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);
    wash.connect(washBp);
    washBp.connect(washGain);
    washGain.connect(this.masterGain);
    wash.start(now);
    wash.stop(now + totalDur + 0.05);

    for (let i = 0; i < count; i++) {
      const progress = i / count;
      const t = now + progress * totalDur + Math.random() * 0.07;
      const env = Math.sin(Math.min(1, progress) * Math.PI);

      const src = ctx.createBufferSource();
      src.buffer = noise;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1000 + Math.random() * 1700;
      filter.Q.value = 1.2 + Math.random() * 1.0;

      const gain = ctx.createGain();
      const peak = baseGain * (0.45 + 0.55 * env) * (0.75 + Math.random() * 0.5);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042 + Math.random() * 0.035);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(t, Math.random() * 1.4, 0.1);
    }
  }

  private playCrowdRoarAndWhistles(
    ctx: AudioContext,
    durationSec: number,
    roarVol: number,
    whistles: Array<{ delay: number; f0: number; f1: number; f2: number; dur: number; vol: number }>
  ) {
    if (!this.masterGain) return;
    const now = ctx.currentTime + 0.03;
    const noise = this.getNoiseBuffer(ctx);

    for (const formantHz of [620, 1280, 2100]) {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(formantHz * 0.82, now);
      bp.frequency.linearRampToValueAtTime(formantHz * 1.24, now + durationSec * 0.35);
      bp.frequency.linearRampToValueAtTime(formantHz * 0.94, now + durationSec);
      bp.Q.value = 2.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(roarVol, now + 0.22);
      gain.gain.setValueAtTime(roarVol, now + durationSec * 0.58);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + durationSec + 0.05);
    }

    for (const w of whistles) {
      const t = now + w.delay;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(w.f0, t);
      osc.frequency.exponentialRampToValueAtTime(w.f1, t + w.dur * 0.52);
      osc.frequency.exponentialRampToValueAtTime(w.f2, t + w.dur);

      lfo.frequency.value = 14;
      lfoGain.gain.value = 28;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(w.vol, t + 0.04);
      gain.gain.setValueAtTime(w.vol * 0.85, t + w.dur * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + w.dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + w.dur + 0.03);
      lfo.stop(t + w.dur + 0.03);
    }
  }

  /** 2nd place (Prințul / Prințesa): big applause + cheering crowd + 3 energetic whistles */
  public playApplauseWithCheers() {
    const ctx = this.getRunningContext();
    if (!ctx) return;

    this.playApplause('big');
    this.playCrowdRoarAndWhistles(ctx, 1.9, 0.16, [
      { delay: 0.15, f0: 1120, f1: 1980, f2: 1620, dur: 0.4, vol: 0.1 },
      { delay: 0.62, f0: 1300, f1: 2240, f2: 1850, dur: 0.36, vol: 0.105 },
      { delay: 1.08, f0: 1180, f1: 2120, f2: 1700, dur: 0.42, vol: 0.095 },
    ]);
  }

  /**
   * 1st place (Regele / Regina):
   * Massive 1.85s crowd explosion (applause + cheers + 4 whistles + crash),
   * while the full 124 BPM Romanian Taraf Lăutăresc instrumental plays in a seamless infinite loop!
   */
  public startVictoryBeat() {
    this.stopVictoryBeat();
    const ctx = this.getRunningContext();
    if (!ctx || !this.masterGain) {
      // Mobile browser held AudioContext suspended without a recent tap — start on very first tap!
      this.pendingVictoryBeat = true;
      this.armResumeOnGesture();
      return;
    }

    this.pendingVictoryBeat = false;
    this.clearResumeListener();
    this.isBeating = true;
    this.currentStep = 0;
    this.nextNoteTime = ctx.currentTime + 0.04;

    this.triggerCrash(this.nextNoteTime, 0.22);
    this.playApplause('massive');
    this.playCrowdRoarAndWhistles(ctx, 1.85, 0.21, [
      { delay: 0.08, f0: 1150, f1: 2100, f2: 1750, dur: 0.42, vol: 0.12 },
      { delay: 0.42, f0: 1420, f1: 2450, f2: 1980, dur: 0.38, vol: 0.12 },
      { delay: 0.85, f0: 1200, f1: 2200, f2: 1800, dur: 0.42, vol: 0.11 },
      { delay: 1.25, f0: 1350, f1: 2380, f2: 1920, dur: 0.35, vol: 0.1 },
    ]);

    const scheduleAheadSec = 0.14;
    this.loopTimer = setInterval(() => {
      if (!this.isBeating || !this.ctx) return;
      while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadSec) {
        this.scheduleStep(this.currentStep, this.nextNoteTime);
        this.nextNoteTime += SIXTEENTH_SEC;
        this.currentStep = (this.currentStep + 1) % 128;
      }
    }, 30);
  }

  public stopVictoryBeat() {
    this.isBeating = false;
    this.pendingVictoryBeat = false;
    this.clearResumeListener();
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  public stopAll() {
    this.stopVictoryBeat();
  }

  private scheduleStep(step: number, time: number) {
    const barIdx = Math.floor(step / 16);
    const stepInBar = step % 16;
    const isBreak = barIdx === 7 && stepInBar >= 8;
    const chord = BAR_CHORDS[barIdx];

    // ---- 1. SERIOUS 6-PIECE PERCUSSION SECTION ----
    // 1a. Heavy Club-Manea Kick
    if (KICK_STEPS.has(stepInBar) && !(isBreak && stepInBar === 8)) {
      this.triggerKick(time, stepInBar === 0 || stepInBar === 8 ? 1.0 : 0.82);
    }

    // 1b. Party Clap / Snare on beats 2 & 4 (huge rhythmic drive!)
    if (CLAP_STEPS.has(stepInBar) && !isBreak) {
      this.triggerPartyClap(time);
    }

    // 1c. Virtuoso Darbuka / Tarabană with rapid 32nd-note rolls ('R')
    const darbukaPattern =
      barIdx === 7 ? DARBUKA_BREAK : barIdx % 2 === 1 ? DARBUKA_FILL2 : DARBUKA_A;
    const dChar = darbukaPattern[stepInBar];
    if (dChar === 'D') {
      this.triggerDarbukaDum(time);
    } else if (dChar === 'T') {
      this.triggerDarbukaTek(time, 1.05);
    } else if (dChar === 'k') {
      this.triggerDarbukaTek(time, 0.48);
    } else if (dChar === 'S') {
      this.triggerDarbukaSlap(time);
    } else if (dChar === 'R') {
      // Crisp 32nd-note tarabană flam/roll!
      this.triggerDarbukaTek(time, 0.88);
      this.triggerDarbukaTek(time + SIXTEENTH_SEC * 0.5, 1.12);
    }

    // 1d. Warm Wooden Conga / Bongo bounce on syncopations
    if (!isBreak && (stepInBar === 3 || stepInBar === 11)) {
      this.triggerConga(time, stepInBar === 3 ? 215 : 265);
    }

    // 1e. Continuous Tamburină / Zills shaker groove
    this.triggerZill(
      time,
      stepInBar % 4 === 2 ? 0.068 : stepInBar % 2 === 1 ? 0.04 : 0.022
    );

    // ---- 2. DRIVING OCTAVE BASS (Contrabas + 808 Sub) ----
    if (!isBreak) {
      if (stepInBar === 0 || stepInBar === 6) {
        this.triggerBass(time, chord.bass, SIXTEENTH_SEC * 2.2, 0.3);
      } else if (stepInBar === 2 || stepInBar === 10) {
        this.triggerBass(time, chord.octBass, SIXTEENTH_SEC * 1.5, 0.16);
      } else if (stepInBar === 8 || stepInBar === 14) {
        this.triggerBass(time, chord.altBass, SIXTEENTH_SEC * 2.1, 0.26);
      }
    } else if (stepInBar === 12 || stepInBar === 14) {
      this.triggerBass(time, chord.bass, SIXTEENTH_SEC * 1.4, 0.32);
    }

    // ---- 3. WARM ORIENTAL STRINGS PAD (Lush full-room harmony bed on each bar!) ----
    if (stepInBar === 0) {
      this.triggerStringPad(time, chord.triad, SIXTEENTH_SEC * (barIdx === 7 ? 8.5 : 15.6));
    }

    // ---- 4. BALKAN BRASS / FANFARĂ STABS (Punchy regal hits!) ----
    if (!isBreak && (stepInBar === 0 || (barIdx >= 4 && stepInBar === 6) || stepInBar === 10)) {
      const brassVol = stepInBar === 0 ? 0.075 : 0.052;
      this.triggerBrassStab(time, chord.brass, SIXTEENTH_SEC * 1.6, brassVol);
    } else if (isBreak && (stepInBar === 12 || stepInBar === 14)) {
      // Big brass hits synced to final tarabană break!
      this.triggerBrassStab(time, chord.brass, SIXTEENTH_SEC * 1.3, 0.09);
    }

    // ---- 5. OFF-BEAT MUSETTE ACCORDION CHORDS ("țup-țup") ----
    if (!isBreak && (stepInBar === 2 || stepInBar === 6 || stepInBar === 10 || stepInBar === 14)) {
      this.triggerAccordionChord(time, chord.triad, SIXTEENTH_SEC * 1.35);
    }

    // ---- 6. SHIMMERING ȚAMBAL / CIMBALOM ARPEGGIOS ----
    if (!isBreak && stepInBar % 2 === 0) {
      const noteFreq = chord.triad[(stepInBar / 2) % 3] * 2;
      this.triggerCimbalom(time, noteFreq);
    }

    // ---- 7. VIRTUOSO SOLOISTS (+ Dual-Voice Harmonies on Climax!) ----
    const note = TARAF_MELODY[step];
    if (note) {
      const durSec = note.dur * SIXTEENTH_SEC;
      this.playSoloVoice(note.inst, time, note.freq, durSec, 1.0, note.slideFrom, note.trillTo);
      if (note.harmonyFreq) {
        this.playSoloVoice(note.inst, time, note.harmonyFreq, durSec, 0.62);
      }
    }

    // ---- 8. CRASH CYMBAL ACCENTS ----
    if (step === 0 || step === 64) {
      this.triggerCrash(time, 0.13);
    }
  }

  private playSoloVoice(
    inst: MelodyNote['inst'],
    time: number,
    freq: number,
    durSec: number,
    volScale: number,
    slideFrom?: number,
    trillTo?: number
  ) {
    if (inst === 'violin') {
      this.triggerViolin(time, freq, durSec, volScale, slideFrom, trillTo);
    } else if (inst === 'clarinet') {
      this.triggerClarinet(time, freq, durSec, volScale, slideFrom, trillTo);
    } else if (inst === 'korg') {
      this.triggerKorgLead(time, freq, durSec, volScale, slideFrom, trillTo);
    } else {
      this.triggerAccordionLead(time, freq, durSec, volScale, slideFrom, trillTo);
    }
  }

  private triggerKick(time: number, vel = 1.0) {
    if (!this.ctx || !this.masterGain) return;
    // Deep sub punch
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.095);
    gain.gain.setValueAtTime(0.52 * vel, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.2);

    // Beater click transient so kick cuts clearly on phone speakers
    const click = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(320, time);
    click.frequency.exponentialRampToValueAtTime(90, time + 0.022);
    cGain.gain.setValueAtTime(0.22 * vel, time);
    cGain.gain.exponentialRampToValueAtTime(0.001, time + 0.026);
    click.connect(cGain);
    cGain.connect(this.masterGain);
    click.start(time);
    click.stop(time + 0.03);
  }

  /** Layered club-manea handclap + snappy snare crack */
  private triggerPartyClap(time: number) {
    if (!this.ctx || !this.masterGain) return;
    const noise = this.getNoiseBuffer(this.ctx);
    // 3 micro-staggered bursts = authentic layered party clap!
    for (const offset of [0, 0.011, 0.023]) {
      const src = this.ctx.createBufferSource();
      src.buffer = noise;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1550;
      bp.Q.value = 1.25;
      const gain = this.ctx.createGain();
      const t = time + offset;
      const isLast = offset > 0.02;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(isLast ? 0.24 : 0.15, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (isLast ? 0.11 : 0.024));
      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);
      src.start(t, Math.random() * 1.2, 0.13);
    }
  }

  private triggerConga(time: number, freq: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.22, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.045);
    gain.gain.setValueAtTime(0.2, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.13);
  }

  private triggerDarbukaDum(time: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, time);
    osc.frequency.exponentialRampToValueAtTime(76, time + 0.085);
    gain.gain.setValueAtTime(0.36, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.17);
  }

  private triggerDarbukaTek(time: number, vel: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1080, time);
    osc.frequency.exponentialRampToValueAtTime(560, time + 0.028);
    oscGain.gain.setValueAtTime(0.22 * vel, time);
    oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.042);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.048);

    const src = this.ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(this.ctx);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3700;
    bp.Q.value = 2.0;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.26 * vel, time);
    nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.038);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(time, Math.random(), 0.048);
  }

  private triggerDarbukaSlap(time: number) {
    if (!this.ctx || !this.masterGain) return;
    this.triggerDarbukaTek(time, 1.35);
    const src = this.ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(this.ctx);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2000;
    bp.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.075);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(time, Math.random(), 0.09);
  }

  private triggerZill(time: number, vol: number) {
    if (!this.ctx || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(this.ctx);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7800;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + 0.038);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    src.start(time, Math.random(), 0.048);
  }

  private triggerCrash(time: number, vol = 0.14) {
    if (!this.ctx || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(this.ctx);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4500;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + 0.95);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    src.start(time, 0, 1.0);
  }

  private triggerBass(time: number, freq: number, dur: number, vol = 0.28) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    sub.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    sub.frequency.setValueAtTime(freq, time);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(380, time);
    lp.frequency.exponentialRampToValueAtTime(140, time + dur);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(lp);
    sub.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    sub.start(time);
    osc.stop(time + dur + 0.02);
    sub.stop(time + dur + 0.02);
  }

  /** Lush warm Oriental Strings Pad filling the harmonic bed */
  private triggerStringPad(time: number, triad: [number, number, number], dur: number) {
    if (!this.ctx || !this.masterGain) return;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1450;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.036, time + 0.14);
    gain.gain.setValueAtTime(0.032, time + Math.max(0.2, dur - 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    lp.connect(gain);
    gain.connect(this.masterGain);

    for (const f of triad) {
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(f * 2, time);
      o2.frequency.setValueAtTime(f * 2, time);
      o2.detune.value = 7;
      o1.connect(lp);
      o2.connect(lp);
      o1.start(time);
      o2.start(time);
      o1.stop(time + dur + 0.03);
      o2.stop(time + dur + 0.03);
    }
  }

  /** Punchy Balkan Fanfară / Brass Section Stabs */
  private triggerBrassStab(
    time: number,
    triad: [number, number, number],
    dur: number,
    vol = 0.075
  ) {
    if (!this.ctx || !this.leadBus) return;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(650, time);
    lp.frequency.exponentialRampToValueAtTime(3400, time + 0.035); // brass "blat" bloom!
    lp.frequency.exponentialRampToValueAtTime(1400, time + dur);
    lp.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.022);
    gain.gain.setValueAtTime(vol * 0.85, time + dur * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    lp.connect(gain);
    gain.connect(this.leadBus);

    for (const f of triad) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, time);
      osc.detune.value = (Math.random() - 0.5) * 10;
      osc.connect(lp);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }

  /** Classic Romanian musette accordion off-beat chords ("țup-țup") */
  private triggerAccordionChord(time: number, triad: [number, number, number], dur: number) {
    if (!this.ctx || !this.masterGain) return;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200;
    bp.Q.value = 0.85;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.058, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    bp.connect(gain);
    gain.connect(this.masterGain);

    for (const f of triad) {
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(f, time);
      o2.frequency.setValueAtTime(f, time);
      o2.detune.value = 13;
      o1.connect(bp);
      o2.connect(bp);
      o1.start(time);
      o2.start(time);
      o1.stop(time + dur + 0.02);
      o2.stop(time + dur + 0.02);
    }
  }

  /** Struck metallic Țambal / Cimbalom arpeggio */
  private triggerCimbalom(time: number, freq: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const hp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 2.006, time);

    hp.type = 'highpass';
    hp.frequency.value = 650;

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.044, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    osc.connect(hp);
    osc2.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc2.start(time);
    osc.stop(time + 0.18);
    osc2.stop(time + 0.18);
  }

  /** Expressive Lăutăresc Violin (routed to live-room leadBus) */
  private triggerViolin(
    time: number,
    freq: number,
    dur: number,
    volScale = 1.0,
    slideFrom?: number,
    trillTo?: number
  ) {
    if (!this.ctx || !this.leadBus) return;
    const osc = this.ctx.createOscillator();
    const oscSub = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const bodyFilter = this.ctx.createBiquadFilter();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    oscSub.type = 'triangle';

    const applyPitch = (o: OscillatorNode) => {
      if (slideFrom) {
        o.frequency.setValueAtTime(slideFrom, time);
        o.frequency.exponentialRampToValueAtTime(freq, time + 0.036);
      } else {
        o.frequency.setValueAtTime(freq, time);
      }
      if (trillTo && dur >= 0.17) {
        o.frequency.setValueAtTime(trillTo, time + 0.05);
        o.frequency.setValueAtTime(freq, time + 0.095);
        o.frequency.setValueAtTime(trillTo, time + 0.14);
        o.frequency.setValueAtTime(freq, time + 0.18);
      }
    };
    applyPitch(osc);
    applyPitch(oscSub);

    lfo.frequency.value = 6.2;
    lfoGain.gain.value = freq * 0.011;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfoGain.connect(oscSub.frequency);

    bodyFilter.type = 'peaking';
    bodyFilter.frequency.value = 2350;
    bodyFilter.Q.value = 2.4;
    bodyFilter.gain.value = 7;

    lp.type = 'lowpass';
    lp.frequency.value = 3900;

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.115 * volScale, time + 0.025);
    gain.gain.setValueAtTime(0.1 * volScale, time + Math.max(0.04, dur * 0.72));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(bodyFilter);
    oscSub.connect(bodyFilter);
    bodyFilter.connect(lp);
    lp.connect(gain);
    gain.connect(this.leadBus);

    osc.start(time);
    oscSub.start(time);
    lfo.start(time);
    osc.stop(time + dur + 0.025);
    oscSub.stop(time + dur + 0.025);
    lfo.stop(time + dur + 0.025);
  }

  /** Reedy Oriental Clarinet / Saxophone Lăutăresc with soulful pitch bends & vibrato */
  private triggerClarinet(
    time: number,
    freq: number,
    dur: number,
    volScale = 1.0,
    slideFrom?: number,
    trillTo?: number
  ) {
    if (!this.ctx || !this.leadBus) return;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const formant = this.ctx.createBiquadFilter();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'square'; // odd harmonics = authentic hollow woodwind/clarinet timbre!
    if (slideFrom) {
      osc.frequency.setValueAtTime(slideFrom, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.035);
    } else {
      osc.frequency.setValueAtTime(freq, time);
    }
    if (trillTo && dur >= 0.16) {
      osc.frequency.setValueAtTime(trillTo, time + 0.048);
      osc.frequency.setValueAtTime(freq, time + 0.092);
      osc.frequency.setValueAtTime(trillTo, time + 0.136);
      osc.frequency.setValueAtTime(freq, time + 0.175);
    }

    lfo.frequency.value = 5.6;
    lfoGain.gain.value = freq * 0.012;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    formant.type = 'peaking';
    formant.frequency.value = 1550;
    formant.Q.value = 2.8;
    formant.gain.value = 8;

    lp.type = 'lowpass';
    lp.frequency.value = 2850;

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.092 * volScale, time + 0.018);
    gain.gain.setValueAtTime(0.082 * volScale, time + Math.max(0.03, dur * 0.72));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(formant);
    formant.connect(lp);
    lp.connect(gain);
    gain.connect(this.leadBus);

    osc.start(time);
    lfo.start(time);
    osc.stop(time + dur + 0.025);
    lfo.stop(time + dur + 0.025);
  }

  /** Bright Oriental Korg PA Synth Lead */
  private triggerKorgLead(
    time: number,
    freq: number,
    dur: number,
    volScale = 1.0,
    slideFrom?: number,
    trillTo?: number
  ) {
    if (!this.ctx || !this.leadBus) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'square';
    osc2.type = 'sawtooth';
    osc2.detune.value = 8;

    const setPitch = (o: OscillatorNode) => {
      if (slideFrom) {
        o.frequency.setValueAtTime(slideFrom, time);
        o.frequency.exponentialRampToValueAtTime(freq, time + 0.03);
      } else {
        o.frequency.setValueAtTime(freq, time);
      }
      if (trillTo && dur >= 0.16) {
        o.frequency.setValueAtTime(trillTo, time + 0.045);
        o.frequency.setValueAtTime(freq, time + 0.09);
      }
    };
    setPitch(osc1);
    setPitch(osc2);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3500, time);
    lp.frequency.exponentialRampToValueAtTime(1650, time + dur);
    lp.Q.value = 2.5;

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.09 * volScale, time + 0.01);
    gain.gain.setValueAtTime(0.075 * volScale, time + Math.max(0.02, dur * 0.7));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(gain);
    gain.connect(this.leadBus);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.02);
    osc2.stop(time + dur + 0.02);
  }

  /** Rich 3-reed Musette Accordion Lead */
  private triggerAccordionLead(
    time: number,
    freq: number,
    dur: number,
    volScale = 1.0,
    slideFrom?: number,
    trillTo?: number
  ) {
    if (!this.ctx || !this.leadBus) return;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 0.72;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.088 * volScale, time + 0.015);
    gain.gain.setValueAtTime(0.08 * volScale, time + Math.max(0.03, dur * 0.75));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    bp.connect(gain);
    gain.connect(this.leadBus);

    for (const detune of [-12, 0, 12]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.detune.value = detune;
      if (slideFrom) {
        osc.frequency.setValueAtTime(slideFrom, time);
        osc.frequency.exponentialRampToValueAtTime(freq, time + 0.03);
      } else {
        osc.frequency.setValueAtTime(freq, time);
      }
      if (trillTo && dur >= 0.16) {
        osc.frequency.setValueAtTime(trillTo, time + 0.048);
        osc.frequency.setValueAtTime(freq, time + 0.092);
        osc.frequency.setValueAtTime(trillTo, time + 0.136);
        osc.frequency.setValueAtTime(freq, time + 0.175);
      }
      osc.connect(bp);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }
}

export const podiumAudio = new PodiumAudioEngine();
