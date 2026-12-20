export const STEP_BPM = 124;
export const SIXTEENTH_SEC = 60 / STEP_BPM / 4; // ~0.121s per 16th note

// D Hijaz / Lăutăresc scale (D - Eb - F# - G - A - Bb - C# - D)
export const N = {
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
} as const;

export interface MelodyNote {
  freq: number;
  harmonyFreq?: number;
  dur: number;
  inst: 'violin' | 'clarinet' | 'korg' | 'accordion';
  slideFrom?: number;
  trillTo?: number;
}

// 128-step (8-bar) Full Taraf Lăutăresc Victory Anthem
export const TARAF_MELODY: Array<MelodyNote | null> = [
  // BAR 1: Violin solo opening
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

  // BAR 2: Violin Hijaz ornament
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

  // BAR 3: Clarinet / Sax Lăutăresc run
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

  // BAR 4: Korg PA Oriental resolution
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

  // BAR 5: Dual-Harmony Accordion + Violin Climax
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

  // BAR 6: Dual-Harmony Violin + Accordion peak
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

  // BAR 7: Clarinet & Korg descending cascade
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

  // BAR 8: Final resolve + Tarabană/Darbuka break
  { freq: N.Eb4, dur: 1.5, inst: 'violin' }, null,
  { freq: N.Fs4, dur: 1, inst: 'violin' },
  { freq: N.Eb4, dur: 1, inst: 'violin' },
  { freq: N.D4, harmonyFreq: N.A4, dur: 4, inst: 'accordion', trillTo: N.Eb4 }, null, null, null,
  null, null, null, null, null, null, null, null,
];

export const BAR_CHORDS: Array<{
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

export const DARBUKA_A     = ['D', 'k', 'T', 'k', 'S', 'k', 'D', 'T', 'D', 'k', 'R', 'k', 'S', 'T', 'D', 'k'];
export const DARBUKA_FILL2 = ['D', 'k', 'T', 'k', 'S', 'k', 'D', 'T', 'D', 'T', 'k', 'T', 'S', 'R', 'D', 'S'];
export const DARBUKA_BREAK = ['D', 'T', 'k', 'T', 'S', 'k', 'D', 'T', 'R', 'T', 'R', 'S', 'D', 'R', 'D', 'S'];

export const KICK_STEPS = new Set([0, 4, 6, 8, 12, 14]);
export const CLAP_STEPS = new Set([4, 12]);
