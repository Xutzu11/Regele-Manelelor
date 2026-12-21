import {
  ensurePlaybackAudioSession,
  getSharedAudio,
  getSharedAudioContext,
  isAppleWebKit,
  isIOSDevice,
} from './audioUnlock.js';

interface AudioPitchElement extends HTMLAudioElement {
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
}

class HangoverAudioController {
  private ctx: AudioContext | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private dryGain: GainNode | null = null;
  private fxInput: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private muteGain: GainNode | null = null;
  private filter1: BiquadFilterNode | null = null;
  private filter2: BiquadFilterNode | null = null;
  private panner: StereoPannerNode | null = null;

  // iOS / WebKit AudioBufferSourceNode handoff state (never uses createMediaElementSource!)
  private bufferSource: AudioBufferSourceNode | null = null;
  private bufferActive = false;
  private bufferPositionSec = 0;
  private lastTickMs = 0;
  private decodedCache: { url: string; buffer: AudioBuffer } | null = null;
  private pendingDecode: { url: string; promise: Promise<AudioBuffer | null> } | null = null;
  private activationGen = 0;

  // Dedicated smooth fade-out node for iOS (where HTMLAudioElement.volume is read-only)
  private fadeSource: AudioBufferSourceNode | null = null;
  private fadeEnvGain: GainNode | null = null;
  private fadeMuteGain: GainNode | null = null;
  private fadePlaying = false;
  private lastBufferStopPosSec = 0;
  private lastBufferStopAtMs = 0;

  private active = false;
  private muted = false;
  private wobbleTimer: ReturnType<typeof setInterval> | null = null;
  private startedAt = 0;
  private fallbackStepIdx = 0;

  private setPreservesPitch(audio: AudioPitchElement, preserve: boolean) {
    try {
      if ('preservesPitch' in audio) audio.preservesPitch = preserve;
      if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = preserve;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = preserve;
    } catch {}
  }

  private getOrCreateContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    this.ctx = getSharedAudioContext();
    return this.ctx;
  }

  /**
   * Build the shared 4-layer drunk FX bus once per AudioContext:
   * fxInput -> 24dB/oct dual lowpass + dual-tap 240ms/410ms cavern echo -> compressor -> stereo pan -> muteGain -> destination
   */
  private ensureFxBus(ctx: AudioContext): boolean {
    if (this.fxInput && this.wetGain && this.muteGain && this.filter1 && this.filter2) {
      return true;
    }
    try {
      const fxInput = ctx.createGain();
      fxInput.gain.value = 1;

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

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.14;

      // Hallucinatory dual-tap cavern echo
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

      fxInput.connect(filter1);
      filter1.connect(filter2);
      filter2.connect(wetGain);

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

      const muteGain = ctx.createGain();
      muteGain.gain.value = this.muted ? 0 : 1;

      wetGain.connect(compressor);
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = 0;
        compressor.connect(panner);
        panner.connect(muteGain);
        this.panner = panner;
      } else {
        compressor.connect(muteGain);
      }
      muteGain.connect(ctx.destination);

      this.fxInput = fxInput;
      this.wetGain = wetGain;
      this.muteGain = muteGain;
      this.filter1 = filter1;
      this.filter2 = filter2;
      return true;
    } catch {
      return false;
    }
  }

  /** Pre-create & unlock AudioContext during a user gesture (including 1-sample silent buffer for iOS Safari). */
  public unlockContext() {
    ensurePlaybackAudioSession();

    const ctx = this.getOrCreateContext();
    if (!ctx) return;
    if (ctx.state === 'running') return;
    void ctx.resume().catch(() => {});
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {}
  }

  /**
   * Silently pre-decode the round's 30s audio preview on Apple WebKit (Chaotic Online)
   * so if Mahmureală hits mid-round, the full drunk filter + echo engages in 0ms!
   */
  public preloadBufferForUrl(url: string | null | undefined) {
    if (!url || !isAppleWebKit()) return;
    if (this.decodedCache?.url === url || this.pendingDecode?.url === url) return;
    void this.decodeUrl(url);
  }

  private decodeUrl(url: string): Promise<AudioBuffer | null> {
    if (this.decodedCache?.url === url) {
      return Promise.resolve(this.decodedCache.buffer);
    }
    if (this.pendingDecode?.url === url) {
      return this.pendingDecode.promise;
    }

    const ctx = this.getOrCreateContext();
    if (!ctx) return Promise.resolve(null);

    const promise = (async () => {
      try {
        const resp = await fetch(url, { mode: 'cors' });
        if (!resp.ok) return null;
        const arr = await resp.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr.slice(0));
        this.decodedCache = { url, buffer: decoded };
        return decoded;
      } catch {
        return null;
      } finally {
        if (this.pendingDecode?.url === url) {
          this.pendingDecode = null;
        }
      }
    })();

    this.pendingDecode = { url, promise };
    return promise;
  }

  private engageWetMix() {
    if (!this.ctx || !this.wetGain) return;
    const now = this.ctx.currentTime;
    if (this.dryGain) {
      this.dryGain.gain.cancelScheduledValues(now);
      // Zero dry vocal bleed — 100% muffled & echoing drunk mix!
      this.dryGain.gain.setTargetAtTime(0, now, 0.06);
    }
    this.wetGain.gain.cancelScheduledValues(now);
    this.wetGain.gain.setTargetAtTime(1.15, now, 0.06);
  }

  private attachMediaElementGraphIfRunning(): boolean {
    if (isAppleWebKit()) return false;
    if (this.ctx && this.source && this.dryGain && this.wetGain && this.filter1 && this.filter2) {
      if (this.ctx.state !== 'running') {
        void this.ctx.resume().catch(() => {});
      }
      return true;
    }

    const ctx = this.getOrCreateContext();
    if (!ctx) return false;

    if (ctx.state !== 'running') {
      void ctx
        .resume()
        .then(() => {
          if (this.active && ctx.state === 'running' && !this.source) {
            if (this.attachMediaElementGraphIfRunning()) {
              this.engageWetMix();
            }
          }
        })
        .catch(() => {});
      return false;
    }

    if (!this.ensureFxBus(ctx) || !this.fxInput) return false;

    try {
      const audio = getSharedAudio();
      const source = ctx.createMediaElementSource(audio);

      const dryGain = ctx.createGain();
      dryGain.gain.value = 1;
      source.connect(dryGain);
      dryGain.connect(ctx.destination);

      source.connect(this.fxInput);

      this.source = source;
      this.dryGain = dryGain;
      return true;
    } catch {
      return false;
    }
  }

  private stopWebKitBuffer(resumeNativeAudio: boolean) {
    if (this.bufferSource) {
      try {
        this.bufferSource.onended = null;
        this.bufferSource.stop();
      } catch {}
      try {
        this.bufferSource.disconnect();
      } catch {}
      this.bufferSource = null;
    }

    const wasBufferActive = this.bufferActive;
    this.bufferActive = false;
    if (wasBufferActive) {
      this.lastBufferStopPosSec = this.bufferPositionSec;
      this.lastBufferStopAtMs = Date.now();
    }

    if (wasBufferActive && resumeNativeAudio) {
      const audio = getSharedAudio() as AudioPitchElement;
      try {
        audio.playbackRate = 1;
      } catch {}
      this.setPreservesPitch(audio, true);
      if (Number.isFinite(audio.duration) && audio.duration > 1) {
        const clamped = Math.max(0, Math.min(this.bufferPositionSec, audio.duration - 0.4));
        try {
          audio.currentTime = clamped;
        } catch {}
      }
      if (!audio.muted && !this.muted && audio.src && audio.paused) {
        void audio.play().catch(() => {});
      }
    }
  }

  private async startWebKitBufferHandoff(gen: number, audioUrl: string) {
    const ctx = this.getOrCreateContext();
    if (!ctx) return;

    // Require iOS 17+ audioSession support OR macOS Safari so Silent Switch won't mute Web Audio
    const isIOS = isIOSDevice();
    const hasAudioSession = typeof navigator !== 'undefined' && 'audioSession' in navigator;
    if (isIOS && !hasAudioSession) return;

    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {}
    }
    if (!this.active || gen !== this.activationGen || ctx.state !== 'running') return;

    const buffer = await this.decodeUrl(audioUrl);
    if (!buffer || !this.active || gen !== this.activationGen || ctx.state !== 'running') return;
    if (!this.ensureFxBus(ctx) || !this.fxInput) return;

    const audio = getSharedAudio();
    const startOffset = Math.max(
      0,
      Math.min(audio.currentTime || 0, Math.max(0, buffer.duration - 0.5))
    );

    try {
      const bSrc = ctx.createBufferSource();
      bSrc.buffer = buffer;
      bSrc.connect(this.fxInput);

      this.engageWetMix();
      // Pause native <audio> ONLY once AudioBufferSourceNode is ready to start!
      if (!audio.paused) {
        audio.pause();
      }

      this.bufferSource = bSrc;
      this.bufferActive = true;
      this.bufferPositionSec = startOffset;
      this.lastTickMs = performance.now();

      bSrc.onended = () => {
        if (this.bufferSource === bSrc) {
          this.bufferSource = null;
          this.bufferActive = false;
        }
      };

      bSrc.start(0, startOffset);
    } catch {
      this.bufferActive = false;
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx && this.muteGain) {
      this.muteGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.02);
    }
    if (this.ctx && this.fadeMuteGain) {
      this.fadeMuteGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.02);
    }
  }

  /**
   * Stops any active iOS smooth fade-out buffer cleanly (with a brief 45ms de-click ramp).
   */
  public stopSmoothFadeOut() {
    const src = this.fadeSource;
    const env = this.fadeEnvGain;
    const mute = this.fadeMuteGain;
    this.fadeSource = null;
    this.fadeEnvGain = null;
    this.fadeMuteGain = null;
    this.fadePlaying = false;

    if (!src) return;
    src.onended = null;

    const ctx = this.ctx;
    if (ctx && env && ctx.state === 'running') {
      try {
        const now = ctx.currentTime;
        env.gain.cancelScheduledValues(now);
        env.gain.setTargetAtTime(0.0001, now, 0.015);
        src.stop(now + 0.06);
        setTimeout(() => {
          try { src.disconnect(); } catch {}
          try { env.disconnect(); } catch {}
          try { mute?.disconnect(); } catch {}
        }, 90);
        return;
      } catch {}
    }

    try { src.stop(); } catch {}
    try { src.disconnect(); } catch {}
    try { env?.disconnect(); } catch {}
    try { mute?.disconnect(); } catch {}
  }

  /**
   * Seamless 0ms handoff from native <audio> to an AudioBufferSourceNode + GainNode fade-out.
   * Used on iOS Safari / installed iOS PWA where HTMLAudioElement.volume is read-only.
   * Returns true if the Web Audio fade-out started cleanly; false if caller should use fallback.
   */
  public startSmoothFadeOut(audioUrl: string, startOffsetSec: number, fadeDurationMs = 4500): boolean {
    if (!audioUrl || this.decodedCache?.url !== audioUrl) return false;

    const isIOS = isIOSDevice();
    const hasAudioSession = typeof navigator !== 'undefined' && 'audioSession' in navigator;
    if (isIOS && !hasAudioSession) return false;

    ensurePlaybackAudioSession();
    const ctx = this.getOrCreateContext();
    if (!ctx || ctx.state !== 'running') return false;

    const buffer = this.decodedCache.buffer;
    const clampedOffset = Math.max(0, startOffsetSec);
    const remainingSec = buffer.duration - clampedOffset;
    if (remainingSec < 0.25) return false;

    this.stopSmoothFadeOut();

    try {
      const effectiveFadeSec = Math.min(fadeDurationMs / 1000, remainingSec);
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const envGain = ctx.createGain();
      const muteGain = ctx.createGain();
      muteGain.gain.value = this.muted ? 0 : 1;

      const now = ctx.currentTime;
      // Natural perceived loudness curve (smooth exponential decay to silence)
      envGain.gain.setValueAtTime(1.0, now);
      envGain.gain.exponentialRampToValueAtTime(0.0008, now + effectiveFadeSec);

      src.connect(envGain);
      envGain.connect(muteGain);
      muteGain.connect(ctx.destination);

      const audio = getSharedAudio();
      if (!audio.paused) {
        audio.pause();
      }

      this.fadeSource = src;
      this.fadeEnvGain = envGain;
      this.fadeMuteGain = muteGain;
      this.fadePlaying = true;

      src.onended = () => {
        if (this.fadeSource === src) {
          this.fadeSource = null;
          this.fadeEnvGain = null;
          this.fadeMuteGain = null;
          this.fadePlaying = false;
        }
        try { src.disconnect(); } catch {}
        try { envGain.disconnect(); } catch {}
        try { muteGain.disconnect(); } catch {}
      };

      src.start(now, clampedOffset, effectiveFadeSec + 0.04);
      return true;
    } catch {
      this.stopSmoothFadeOut();
      return false;
    }
  }

  public isFadeOutPlaying(): boolean {
    return this.fadePlaying;
  }

  /** Returns the recent Web Audio buffer position if Mahmureală just stopped (<400ms ago). */
  public getRecentBufferStopPosSec(): number | null {
    if (Date.now() - this.lastBufferStopAtMs <= 400) {
      return this.lastBufferStopPosSec;
    }
    return null;
  }

  public setEnabled(enabled: boolean, resumeNativeOnStop = false) {
    if (enabled === this.active) return;
    this.active = enabled;
    const gen = ++this.activationGen;

    const audio = getSharedAudio() as AudioPitchElement;

    if (enabled) {
      const appleWebKit = isAppleWebKit();
      const hasGraph = !appleWebKit && this.attachMediaElementGraphIfRunning();
      this.startedAt = performance.now();
      this.lastTickMs = this.startedAt;
      this.fallbackStepIdx = 0;

      if (hasGraph) {
        this.setPreservesPitch(audio, false);
        this.engageWetMix();
      } else if (appleWebKit) {
        // Launch full Web Audio AudioBufferSourceNode drunk distortion on iOS Safari / PWA!
        const currentUrl = audio.currentSrc || audio.src;
        if (currentUrl && currentUrl.startsWith('http')) {
          void this.startWebKitBufferHandoff(gen, currentUrl);
        }
        this.setPreservesPitch(audio, false);
      } else {
        this.setPreservesPitch(audio, false);
      }

      if (this.wobbleTimer) clearInterval(this.wobbleTimer);
      this.wobbleTimer = setInterval(() => {
        if (!this.active) return;
        const nowPerf = performance.now();
        const t = (nowPerf - this.startedAt) / 1000;
        const dtSec = Math.max(0, Math.min(0.2, (nowPerf - this.lastTickMs) / 1000));
        this.lastTickMs = nowPerf;

        const rate = Math.max(
          0.62,
          Math.min(
            1.24,
            0.9 +
              0.22 * Math.sin(t * 1.85) +
              0.085 * Math.sin(t * 4.7 + 0.9) +
              0.035 * Math.cos(t * 8.1)
          )
        );

        if (this.bufferActive && this.bufferSource && this.ctx) {
          // Real smooth AudioBufferSourceNode pitch+speed bend on iOS Safari / PWA!
          this.bufferSource.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.04);
          this.bufferPositionSec += dtSec * rate;
        } else if (appleWebKit) {
          // Gentle stepped fallback on older iOS while waiting for buffer or if Web Audio unavailable
          this.fallbackStepIdx++;
          if (this.fallbackStepIdx % 7 === 0) {
            const steps = [0.7, 1.24, 0.78, 1.18];
            const stepped = steps[Math.floor(this.fallbackStepIdx / 7) % steps.length];
            try {
              audio.playbackRate = stepped;
            } catch {}
          }
        } else {
          try {
            audio.playbackRate = rate;
          } catch {}
        }

        // Sweep club-bathroom dual lowpass + dizzy stereo spin & swell
        // Check live `this.source !== null` (not stale local `hasGraph`) so async AudioContext unlock still modulates!
        if (
          this.ctx &&
          this.filter1 &&
          this.filter2 &&
          this.wetGain &&
          (this.source !== null || this.bufferActive)
        ) {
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

      this.stopWebKitBuffer(resumeNativeOnStop);

      try {
        audio.playbackRate = 1;
      } catch {}
      this.setPreservesPitch(audio, true);

      if (this.ctx && this.wetGain) {
        const now = this.ctx.currentTime;
        if (this.dryGain) {
          this.dryGain.gain.cancelScheduledValues(now);
          this.dryGain.gain.setTargetAtTime(1, now, 0.05);
        }
        this.wetGain.gain.cancelScheduledValues(now);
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

  public isBufferPlaying(): boolean {
    return this.bufferActive;
  }

  public resumeIfNeeded() {
    if (this.ctx && this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }
  }
}

export const hangoverAudio = new HangoverAudioController();
