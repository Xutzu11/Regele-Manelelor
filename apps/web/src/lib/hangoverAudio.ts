import { getSharedAudio } from './audioUnlock.js';

interface AudioPitchElement extends HTMLAudioElement {
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
}

/**
 * iOS (all browsers use Apple WebKit) and desktop Safari have a notorious WebKit bug where
 * AudioContext.createMediaElementSource() on a live cross-origin <audio> stream outputs pure silence
 * and permanently hijacks the <audio> element.
 *
 * Strategy:
 *  - Android / Desktop Chrome / Firefox: real-time createMediaElementSource() -> 4-layer drunk graph.
 *  - Apple WebKit (iOS Safari / installed iOS PWA / macOS Safari): NEVER call createMediaElementSource()!
 *    Instead, decode the 30s preview into an AudioBuffer and seamlessly hand off playback to an
 *    AudioBufferSourceNode routed through the EXACT SAME 4-layer drunk FX bus (24dB lowpass muffle +
 *    dual-tap cavern echo + stereo spin + real AudioBufferSourceNode pitch/speed wobble!), then hand
 *    cleanly back to native <audio> when Mahmureală ends. Zero silence bug, full drunk distortion on iPhone!
 */
function isAppleWebKit(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Android/i.test(ua);
  return isIOS || isSafari;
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
    try {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {}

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
      if (this.ctx.state === 'suspended') {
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
    const isIOS =
      typeof navigator !== 'undefined' &&
      (/iPad|iPhone|iPod/i.test(navigator.userAgent || '') ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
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
        if (this.ctx && this.filter1 && this.filter2 && this.wetGain && (hasGraph || this.bufferActive)) {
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
