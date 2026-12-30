const AUDIO_SESSION_KEY = "parallax.game_audio_muted.v1";

export const GAME_OVER_AUDIO_DURATION_MS = 1690;

// Warm Lydian/Pentatonic pitches that stay pleasant at fast tempos
const GLYPH_FREQS = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0, // G4
  440.0, // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
];

class GameAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.unlocked = false;
    this.muted = this.readMuted();
  }

  readMuted() {
    try {
      return localStorage.getItem(AUDIO_SESSION_KEY) === "1";
    } catch {
      return false;
    }
  }

  isMuted() {
    return this.muted;
  }

  setMuted(nextMuted) {
    this.muted = Boolean(nextMuted);
    try {
      localStorage.setItem(AUDIO_SESSION_KEY, this.muted ? "1" : "0");
    } catch {
      // Ignore storage errors
    }
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0.0001 : 0.9, now, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
      this.playUiTap();
    }
    return this.muted;
  }

  ensureContext() {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (!this.master && this.ctx) {
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 24;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.006;
      compressor.release.value = 0.18;

      const lowShelf = this.ctx.createBiquadFilter();
      lowShelf.type = "lowshelf";
      lowShelf.frequency.value = 180;
      lowShelf.gain.value = 2.5;

      const gain = this.ctx.createGain();
      gain.gain.value = this.muted ? 0.0001 : 0.9;

      compressor.connect(lowShelf);
      lowShelf.connect(gain);
      gain.connect(this.ctx.destination);

      this.compressor = compressor;
      this.master = gain;
    }

    if (!this.noiseBuffer && this.ctx) {
      const sr = this.ctx.sampleRate || 44100;
      const len = Math.floor(sr * 0.15);
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    try {
      if (navigator.audioSession && "type" in navigator.audioSession) {
        navigator.audioSession.type = "playback";
      }
    } catch {
      // Optional API
    }

    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    if (!this.unlocked) {
      try {
        const buffer = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start(0);
        this.unlocked = true;
      } catch {
        // Retry on next gesture
      }
    }

    return ctx.state === "running" || this.unlocked;
  }

  vibrate(pattern, allowGesture = false) {
    if (this.muted) return;
    if (
      typeof navigator === "undefined" ||
      typeof navigator.vibrate !== "function"
    ) {
      return;
    }
    if (
      !allowGesture &&
      navigator.userActivation &&
      !navigator.userActivation.isActive
    ) {
      return;
    }
    try {
      navigator.vibrate(pattern);
    } catch {
      // Unsupported or blocked
    }
  }

  clickTransient({
    freq = 1400,
    q = 2.2,
    duration = 0.025,
    peak = 0.08,
    delay = 0,
  }) {
    if (this.muted || !this.noiseBuffer) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;

    const start = ctx.currentTime + Math.max(0, delay);
    const stop = start + duration;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.value = q;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, stop);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.compressor);

    src.start(start);
    src.stop(stop + 0.01);
  }

  pluck({
    freq = 440,
    ratio = 2,
    fmDepth = 160,
    duration = 0.34,
    peak = 0.24,
    delay = 0,
    clickPeak = 0.045,
  }) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const start = ctx.currentTime + Math.max(0, delay);
    const stop = start + Math.max(0.08, duration);

    // Subtle FM chime modulator that decays fast for a mallet/glass attack
    const mod = ctx.createOscillator();
    mod.type = "sine";
    mod.frequency.setValueAtTime(freq * ratio, start);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(fmDepth, start);
    modGain.gain.exponentialRampToValueAtTime(
      0.001,
      start + Math.min(0.09, duration * 0.35),
    );

    const carrier = ctx.createOscillator();
    carrier.type = "sine";
    carrier.frequency.setValueAtTime(freq, start);

    const sub = ctx.createOscillator();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(freq * 0.5, start);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.16, start);
    subGain.gain.exponentialRampToValueAtTime(0.001, start + duration * 0.55);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(freq * 4.5, start);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(380, freq * 1.2),
      stop,
    );

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, stop);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    carrier.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);

    filter.connect(env);
    env.connect(this.compressor);

    mod.start(start);
    carrier.start(start);
    sub.start(start);

    mod.stop(stop + 0.02);
    carrier.stop(stop + 0.02);
    sub.stop(stop + 0.02);

    if (clickPeak > 0) {
      this.clickTransient({
        freq: Math.min(3400, freq * 3.2),
        q: 1.8,
        duration: 0.02,
        peak: clickPeak,
        delay,
      });
    }
  }

  brassWah({
    startFreq,
    endFreq,
    duration,
    delay,
    peak = 0.16,
    wahDepth = 950,
  }) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const start = ctx.currentTime + Math.max(0, delay);
    const stop = start + duration;

    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(startFreq, start);
    if (endFreq !== startFreq) {
      osc.frequency.linearRampToValueAtTime(
        startFreq * 0.985,
        start + duration * 0.45,
      );
      osc.frequency.exponentialRampToValueAtTime(Math.max(45, endFreq), stop);
    }

    const sub = ctx.createOscillator();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(startFreq * 0.5, start);
    if (endFreq !== startFreq) {
      sub.frequency.exponentialRampToValueAtTime(
        Math.max(32, endFreq * 0.5),
        stop,
      );
    }

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 3.6;
    const baseCutoff = Math.max(240, startFreq * 1.35);
    filter.frequency.setValueAtTime(baseCutoff, start);
    filter.frequency.exponentialRampToValueAtTime(
      Math.min(2800, baseCutoff + wahDepth),
      start + duration * 0.24,
    );
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(150, baseCutoff * 0.55),
      stop,
    );

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.035);
    env.gain.setValueAtTime(peak * 0.92, stop - 0.11);
    env.gain.exponentialRampToValueAtTime(0.0001, stop);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.35, start);

    osc.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(env);
    env.connect(this.compressor);

    osc.start(start);
    sub.start(start);
    osc.stop(stop + 0.03);
    sub.stop(stop + 0.03);
  }

  playUiTap() {
    this.pluck({
      freq: 659.25,
      ratio: 2.5,
      fmDepth: 90,
      duration: 0.12,
      peak: 0.11,
      clickPeak: 0.02,
    });
  }

  playSequenceCue(padIdx, durationMs = 280) {
    const freq = GLYPH_FREQS[padIdx % GLYPH_FREQS.length];
    const dur = Math.max(0.24, Math.min(0.5, durationMs / 1000 + 0.14));
    this.pluck({
      freq,
      ratio: 2,
      fmDepth: 140,
      duration: dur,
      peak: 0.22,
      clickPeak: 0.035,
    });
  }

  playDecoyPulse(padIdx) {
    const freq = GLYPH_FREQS[padIdx % GLYPH_FREQS.length] * 0.5;
    this.clickTransient({
      freq: 680,
      q: 3.2,
      duration: 0.06,
      peak: 0.14,
    });
    this.pluck({
      freq,
      ratio: 1.5,
      fmDepth: 40,
      duration: 0.14,
      peak: 0.12,
      clickPeak: 0,
    });
  }

  playHit(padIdx, comboStep = 0) {
    const detune = 1 + Math.min(comboStep, 6) * 0.008;
    const freq = GLYPH_FREQS[padIdx % GLYPH_FREQS.length] * detune;
    this.pluck({
      freq,
      ratio: 3,
      fmDepth: 180,
      duration: 0.26,
      peak: 0.23,
      clickPeak: 0.04,
    });
    this.vibrate(12, true);
  }

  playWaveClear(wave = 1) {
    const shift = 1 + Math.min(wave - 1, 5) * 0.04;
    const chord = [523.25, 659.25, 783.99, 987.77, 1174.66];
    chord.forEach((base, i) => {
      this.pluck({
        freq: base * shift,
        ratio: 2,
        fmDepth: 110,
        duration: 0.46,
        peak: 0.14,
        delay: i * 0.055,
        clickPeak: 0.012,
      });
    });
    this.vibrate([16, 36, 20], false);
  }

  playStrike() {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.compressor) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const start = ctx.currentTime;
    const stop = start + 0.32;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(165, start);
    osc.frequency.exponentialRampToValueAtTime(68, stop);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(420, start);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.28, start + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, stop);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.compressor);

    osc.start(start);
    osc.stop(stop + 0.02);

    this.clickTransient({
      freq: 420,
      q: 1.5,
      duration: 0.05,
      peak: 0.09,
    });
    this.vibrate([40, 30, 50], true);
  }

  playGameOver() {
    // Classic "wah-wah-wah-waaaah" trombone cadence (0.84 + 0.85 = 1.69s)
    const steps = [
      {
        startFreq: 392.0,
        endFreq: 382.0,
        duration: 0.25,
        delay: 0.0,
        peak: 0.15,
      },
      {
        startFreq: 369.99,
        endFreq: 360.0,
        duration: 0.25,
        delay: 0.28,
        peak: 0.15,
      },
      {
        startFreq: 349.23,
        endFreq: 340.0,
        duration: 0.25,
        delay: 0.56,
        peak: 0.15,
      },
      {
        startFreq: 329.63,
        endFreq: 215.0,
        duration: 0.85,
        delay: 0.84,
        peak: 0.17,
      },
    ];
    steps.forEach((s) => {
      this.brassWah({
        startFreq: s.startFreq,
        endFreq: s.endFreq,
        duration: s.duration,
        delay: s.delay,
        peak: s.peak,
        wahDepth: 820,
      });
    });
    this.vibrate([70, 50, 110], false);
  }
}

export const gameAudio = new GameAudioEngine();
