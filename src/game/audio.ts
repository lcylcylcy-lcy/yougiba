import { SkillSfxKey } from '../core/skillTypes';

/**
 * Procedural Web Audio synthesizer for fighting game SFX and upbeat console BGM.
 * Zero external MP3 dependencies — unlocks gracefully on first user interaction.
 */

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicEnabled = true;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicPlaying = false;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  /** One shared 1s noise buffer; per-hit createBuffer+fill was GC churn. */
  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  unlock(): void {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.muted || !this.musicEnabled ? 0 : 0.11;
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.musicPlaying && this.musicEnabled && !this.muted && this.musicTimer === null) {
      this.scheduleMusicLoop();
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(m || !this.musicEnabled ? 0 : 0.11, this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.muted || !enabled ? 0 : 0.11, this.ctx.currentTime, 0.06);
    }
    if (enabled && this.musicPlaying && this.musicTimer === null && this.ctx) {
      this.scheduleMusicLoop();
    } else if (!enabled && this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  startMusic(): void {
    this.musicPlaying = true;
    if (!this.ctx || !this.musicEnabled) return;
    if (this.musicTimer === null) {
      this.scheduleMusicLoop();
    }
  }

  stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleMusicLoop(): void {
    if (this.musicTimer !== null) return;
    // Bright heroic console arena loop (D major / B minor upbeat 140 BPM 8th notes)
    const bassLine = [146.83, 146.83, 110.0, 110.0, 123.47, 123.47, 98.0, 110.0];
    const leadLine = [
      587.33, 0, 659.25, 739.99, 880.0, 0, 739.99, 659.25,
      587.33, 0, 554.37, 493.88, 554.37, 659.25, 587.33, 0,
      493.88, 0, 587.33, 659.25, 739.99, 0, 880.0, 987.77,
      880.0, 739.99, 659.25, 587.33, 659.25, 0, 739.99, 0,
    ];
    const arpChords = [
      [293.66, 369.99, 440.0],
      [220.0, 277.18, 329.63],
      [246.94, 293.66, 369.99],
      [196.0, 246.94, 293.66],
    ];

    const stepMs = 152; // crisp upbeat tempo
    this.musicTimer = window.setInterval(() => {
      if (!this.musicPlaying || !this.musicEnabled || this.muted || !this.ctx || !this.musicGain) return;
      if (this.ctx.state !== 'running') return;
      const ctx = this.ctx;
      const out = this.musicGain;
      const now = ctx.currentTime;
      const s = this.musicStep % 32;

      // Punchy bass on quarter-note pulses
      if (s % 4 === 0) {
        const bFreq = bassLine[Math.floor(s / 4) % bassLine.length];
        const bOsc = ctx.createOscillator();
        const bG = ctx.createGain();
        bOsc.type = 'sawtooth';
        const bFilt = ctx.createBiquadFilter();
        bFilt.type = 'lowpass';
        bFilt.frequency.setValueAtTime(520, now);
        bOsc.frequency.setValueAtTime(bFreq, now);
        bG.gain.setValueAtTime(0.45, now);
        bG.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        bOsc.connect(bFilt).connect(bG).connect(out);
        bOsc.start(now);
        bOsc.stop(now + 0.3);
      }

      // Soft pulsing kick drum
      if (s % 4 === 0 || s % 8 === 6) {
        const kOsc = ctx.createOscillator();
        const kG = ctx.createGain();
        kOsc.type = 'sine';
        kOsc.frequency.setValueAtTime(125, now);
        kOsc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
        kG.gain.setValueAtTime(0.55, now);
        kG.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        kOsc.connect(kG).connect(out);
        kOsc.start(now);
        kOsc.stop(now + 0.12);
      }

      // Crisp synth arpeggio sparkle
      const chord = arpChords[Math.floor(s / 8) % arpChords.length];
      const arpFreq = chord[s % 3] * (s % 2 === 0 ? 1 : 2);
      const aOsc = ctx.createOscillator();
      const aG = ctx.createGain();
      aOsc.type = 'triangle';
      aOsc.frequency.setValueAtTime(arpFreq, now);
      aG.gain.setValueAtTime(0.14, now);
      aG.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      aOsc.connect(aG).connect(out);
      aOsc.start(now);
      aOsc.stop(now + 0.14);

      // Heroic lead motif
      const lFreq = leadLine[s];
      if (lFreq > 0) {
        const lOsc = ctx.createOscillator();
        const lG = ctx.createGain();
        lOsc.type = 'square';
        const lFilt = ctx.createBiquadFilter();
        lFilt.type = 'lowpass';
        lFilt.frequency.setValueAtTime(1600, now);
        lOsc.frequency.setValueAtTime(lFreq, now);
        lG.gain.setValueAtTime(0.18, now);
        lG.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        lOsc.connect(lFilt).connect(lG).connect(out);
        lOsc.start(now);
        lOsc.stop(now + 0.21);
      }

      this.musicStep++;
    }, stepMs);
  }

  private getReady(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  playHit(impact: 'light' | 'medium' | 'heavy' | 'super', blocked: boolean): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (blocked) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.08);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
      return;
    }

    const strength = impact === 'super' ? 1.0 : impact === 'heavy' ? 0.78 : impact === 'medium' ? 0.52 : 0.34;
    const dur = impact === 'super' ? 0.32 : impact === 'heavy' ? 0.2 : 0.11;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = impact === 'super' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(impact === 'super' ? 180 : 150, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + dur);
    oscGain.gain.setValueAtTime(0.32 * strength, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(impact === 'light' ? 2200 : 1100, now);
    filter.Q.value = 0.9;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28 * strength, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now, Math.random() * 0.5);
    noise.stop(now + dur + 0.02);
  }

  playJump(doubleJump: boolean): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(doubleJump ? 290 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(doubleJump ? 620 : 410, now + 0.11);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playDash(): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.12;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(900, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now, Math.random() * 0.5);
    noise.stop(now + dur + 0.02);
  }

  playProjectile(): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playItem(pickup: boolean): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = pickup ? [587.33, 880] : [523.25, 659.25, 1046.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  playExplosion(): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.48;
    // Deep boom
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + dur);
    oGain.gain.setValueAtTime(0.36, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(oGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
    // Noise roar
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + dur);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now, Math.random() * 0.5);
    noise.stop(now + dur + 0.02);
  }

  playSuper(): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [293.66, 440, 587.33, 880];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(2400, now);
      const t = now + idx * 0.04;
      osc.frequency.setValueAtTime(f * 0.8, t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.14);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(filt).connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  playClash(): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const freq of [980, 1480]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + 0.14);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    }
  }

  playKO(): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.65);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + 0.65);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.7);
  }

  playBell(): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [f, v] of [[523.25, 0.12], [783.99, 0.08], [1046.5, 0.06]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.56);
    }
  }

  playClick(): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playSkillSfx(sfxKey: SkillSfxKey): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    const noiseBurst = (dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass', delay = 0) => {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const filt = ctx.createBiquadFilter();
      filt.type = type;
      filt.frequency.setValueAtTime(freq, now + delay);
      filt.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      src.connect(filt).connect(g).connect(ctx.destination);
      src.start(now + delay, Math.random() * 0.5);
      src.stop(now + delay + dur + 0.02);
    };

    const chirp = (fStart: number, fEnd: number, dur: number, vol: number, type: OscillatorType = 'sawtooth', delay = 0) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      const t = now + delay;
      osc.frequency.setValueAtTime(fStart, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, fEnd), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    };

    switch (sfxKey) {
      case 'electric_zap':
        chirp(1480, 320, 0.14, 0.16, 'sawtooth');
        chirp(2200, 620, 0.1, 0.08, 'square', 0.02);
        noiseBurst(0.11, 3200, 1.8, 0.14, 'highpass');
        break;
      case 'electric_dash':
        chirp(880, 2100, 0.14, 0.13, 'sawtooth');
        noiseBurst(0.18, 2800, 1.2, 0.16, 'bandpass');
        break;
      case 'electric_boom':
        chirp(280, 48, 0.34, 0.24, 'sawtooth');
        chirp(1800, 240, 0.22, 0.12, 'square');
        noiseBurst(0.32, 1600, 0.9, 0.24, 'bandpass');
        break;
      case 'electric_pillar':
        chirp(1600, 110, 0.4, 0.22, 'sawtooth');
        chirp(120, 40, 0.46, 0.25, 'sine');
        noiseBurst(0.42, 2400, 1.1, 0.22, 'bandpass');
        break;
      case 'electric_whip':
        chirp(920, 2400, 0.12, 0.14, 'square');
        chirp(2400, 480, 0.16, 0.14, 'sawtooth', 0.07);
        noiseBurst(0.2, 3400, 1.5, 0.14, 'highpass');
        break;
      case 'electric_upper':
        chirp(360, 2250, 0.28, 0.18, 'sawtooth');
        chirp(540, 1800, 0.24, 0.1, 'triangle', 0.04);
        noiseBurst(0.22, 2600, 1.4, 0.15, 'bandpass');
        break;
      case 'electric_tornado':
        for (let i = 0; i < 4; i++) {
          chirp(420 + i * 260, 1200 + i * 180, 0.14, 0.1, 'sawtooth', i * 0.07);
        }
        noiseBurst(0.42, 1800, 2.2, 0.2, 'bandpass');
        break;
      case 'electric_cross':
        chirp(1800, 520, 0.14, 0.18, 'square');
        chirp(2200, 380, 0.16, 0.18, 'sawtooth', 0.12);
        chirp(260, 42, 0.36, 0.25, 'sawtooth', 0.24);
        noiseBurst(0.38, 2200, 1.0, 0.2, 'bandpass');
        break;
      case 'electric_super':
        chirp(220, 880, 0.22, 0.16, 'sawtooth');
        chirp(880, 1760, 0.22, 0.16, 'square', 0.14);
        chirp(260, 34, 0.56, 0.3, 'sawtooth', 0.24);
        noiseBurst(0.55, 1900, 0.85, 0.28, 'bandpass');
        break;
      case 'electric_rain':
        for (let i = 0; i < 4; i++) {
          chirp(1950 - i * 140, 280, 0.16, 0.12, 'sawtooth', i * 0.085);
        }
        noiseBurst(0.4, 3000, 1.3, 0.16, 'highpass');
        break;
      case 'electric_static_hop':
        // Cheek-rub rapid tiny static crackles
        chirp(2200, 2850, 0.06, 0.06, 'square', 0.0);
        chirp(2550, 3200, 0.06, 0.07, 'square', 0.065);
        noiseBurst(0.14, 3800, 2.2, 0.11, 'highpass');
        // Playful elastic boing-flick launch right at release (~0.18s)
        chirp(360, 1180, 0.14, 0.16, 'sine', 0.16);
        chirp(1180, 620, 0.11, 0.1, 'triangle', 0.21);
        break;
      case 'electric_zigzag':
        // 3 sharp ascending Z-refraction blink snaps
        chirp(1200, 2600, 0.055, 0.13, 'square', 0.0);
        chirp(1650, 3200, 0.055, 0.14, 'square', 0.085);
        chirp(2100, 3900, 0.065, 0.15, 'sawtooth', 0.17);
        noiseBurst(0.22, 4200, 2.4, 0.12, 'highpass');
        break;
      case 'electric_repel':
        // Bristling hair-raise hum -> explosive hedgehog quill pop
        chirp(340, 1120, 0.18, 0.11, 'triangle', 0.0);
        chirp(2400, 190, 0.24, 0.2, 'sawtooth', 0.18);
        chirp(140, 46, 0.26, 0.22, 'sine', 0.18);
        noiseBurst(0.26, 2600, 1.5, 0.19, 'bandpass');
        break;
      case 'electric_merge':
        // Negative needle ping -> dipole magnetic zip -> snap merge discharge
        chirp(1980, 1460, 0.08, 0.11, 'sine', 0.0);
        chirp(260, 2400, 0.16, 0.14, 'triangle', 0.14);
        chirp(1800, 92, 0.22, 0.22, 'sawtooth', 0.28);
        noiseBurst(0.18, 3400, 1.9, 0.16, 'highpass');
        break;
      case 'electric_capacitor':
        // Twin springy metallic copper capacitor boings + induction arc snap
        chirp(480, 1240, 0.11, 0.15, 'triangle', 0.0);
        chirp(640, 1680, 0.12, 0.15, 'triangle', 0.14);
        chirp(2350, 940, 0.12, 0.1, 'square', 0.24);
        noiseBurst(0.16, 2900, 1.7, 0.12, 'bandpass');
        break;
      case 'electric_ironwhip':
        // Metallic steel ring clang + low floor scrape hiss
        chirp(860, 420, 0.14, 0.14, 'triangle', 0.0);
        chirp(2920, 1640, 0.26, 0.08, 'sine', 0.04);
        chirp(360, 140, 0.2, 0.18, 'sawtooth', 0.1);
        noiseBurst(0.32, 2200, 2.6, 0.18, 'bandpass');
        break;
      case 'electric_lorentz':
        // 3 sequential copper coil launch pings accelerating skyward
        chirp(380, 920, 0.1, 0.12, 'sine', 0.0);
        chirp(580, 1480, 0.11, 0.14, 'sine', 0.08);
        chirp(860, 2450, 0.18, 0.16, 'triangle', 0.16);
        noiseBurst(0.26, 2400, 1.8, 0.14, 'bandpass');
        break;
      case 'electric_ballslam':
        // Swirling sub-buzz hum -> heavy drop thud -> crackling skitter pops
        chirp(180, 120, 0.24, 0.15, 'sawtooth', 0.0);
        chirp(150, 38, 0.26, 0.28, 'sine', 0.24);
        chirp(1800, 620, 0.09, 0.09, 'square', 0.36);
        chirp(2100, 740, 0.08, 0.08, 'square', 0.48);
        noiseBurst(0.28, 1200, 0.9, 0.2, 'lowpass');
        break;
      case 'electric_faraday':
        // 4 metallic brass stake clinks -> rising cage hum -> crisp implosion pinch
        [0, 0.055, 0.11, 0.165].forEach((d, i) => chirp(1320 + i * 160, 660 + i * 90, 0.09, 0.09, 'triangle', d));
        chirp(160, 640, 0.34, 0.14, 'sawtooth', 0.2);
        chirp(1900, 56, 0.32, 0.26, 'sawtooth', 0.56);
        noiseBurst(0.32, 2600, 1.2, 0.2, 'bandpass');
        break;
      case 'electric_railgun':
        // Capacitor whine up -> deafening supersonic Mach crack!
        chirp(220, 1980, 0.26, 0.15, 'sine', 0.0);
        chirp(440, 3960, 0.26, 0.08, 'triangle', 0.0);
        chirp(1480, 48, 0.28, 0.3, 'sawtooth', 0.26);
        noiseBurst(0.36, 3600, 0.85, 0.28, 'highpass');
        break;
      case 'electric_aurora':
        // Ethereal shimmering plasma ribbon chord sweep + soft ionized sparkle
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => chirp(f, f * 1.12, 0.55, 0.08, 'sine', i * 0.05));
        chirp(1318.5, 987.77, 0.45, 0.06, 'triangle', 0.18);
        noiseBurst(0.55, 2100, 2.8, 0.1, 'bandpass');
        break;
      case 'electric_storm':
        // Deep cumulonimbus rumble + 3 staggered sharp thunder cracks
        chirp(96, 42, 0.65, 0.18, 'sawtooth', 0.0);
        [0.18, 0.36, 0.54].forEach((d, i) => {
          chirp(2150 - i * 180, 120, 0.16, 0.18, 'sawtooth', d);
        });
        noiseBurst(0.68, 950, 0.75, 0.22, 'lowpass');
        break;
      case 'electric_scope':
        // Twin detuned oscilloscope FM sweep locking into harmonic resonance burst
        chirp(320, 1680, 0.42, 0.12, 'sine', 0.0);
        chirp(960, 310, 0.42, 0.12, 'triangle', 0.0);
        chirp(2200, 62, 0.26, 0.26, 'square', 0.44);
        noiseBurst(0.24, 3100, 1.4, 0.2, 'bandpass');
        break;
      case 'electric_emp':
        // Dramatic vacuum blackout drop-down -> titanic bass EMP shock boom
        chirp(880, 58, 0.36, 0.2, 'sine', 0.0);
        chirp(180, 24, 0.62, 0.34, 'sawtooth', 0.38);
        chirp(2600, 140, 0.34, 0.14, 'square', 0.38);
        noiseBurst(0.54, 1400, 0.7, 0.28, 'lowpass');
        break;
      case 'cloud_puff':
        noiseBurst(0.24, 720, 0.8, 0.18, 'lowpass');
        chirp(480, 260, 0.14, 0.09, 'sine');
        break;
      case 'cloud_swirl':
        noiseBurst(0.32, 1100, 1.4, 0.18, 'bandpass');
        chirp(360, 740, 0.26, 0.1, 'triangle');
        break;
      case 'sweet_chime':
        [659.25, 880, 1174.66, 1567.98].forEach((f, idx) => chirp(f, f * 1.03, 0.22, 0.1, 'triangle', idx * 0.045));
        break;
// ── 大耳狗 15 招專屬音效（第二批，不再共用 cloud_puff/cloud_swirl/sweet_chime）──
      case 'cinna_cloud_pop': // 雲噗三連
        [0, 0.07, 0.14].forEach((d, i) => { noiseBurst(0.16, 640 + i * 160, 0.8, 0.16, 'lowpass', d); chirp(520 + i * 90, 300, 0.12, 0.08, 'sine', d); });
        break;
      case 'cinna_ear_whirl': // 耳風螺旋上掃
        noiseBurst(0.42, 900, 2.2, 0.2, 'bandpass');
        chirp(300, 1250, 0.38, 0.11, 'triangle');
        chirp(450, 1600, 0.3, 0.07, 'sine', 0.1);
        break;
      case 'cinna_sweet_burst': // 糖霜星爆琶音
        [1046.5, 1318.5, 1568, 2093].forEach((f, i) => chirp(f, f * 1.02, 0.26, 0.1, 'triangle', i * 0.04));
        noiseBurst(0.3, 2600, 1.6, 0.12, 'highpass');
        break;
      case 'cinna_wing_glide': // 羽翼滑翔風切
        noiseBurst(0.5, 1500, 1.1, 0.16, 'bandpass');
        chirp(880, 1320, 0.34, 0.06, 'sine', 0.05);
        break;
      case 'cinna_rainbow_boing': // 雲墊彈跳
        chirp(240, 720, 0.2, 0.16, 'sine');
        chirp(720, 420, 0.16, 0.1, 'sine', 0.18);
        [659.25, 783.99, 1046.5].forEach((f, i) => chirp(f, f, 0.2, 0.07, 'triangle', 0.2 + i * 0.05));
        break;
      case 'cinna_cumulus_rise': // 積雨雲柱隆隆上升
        noiseBurst(0.6, 420, 0.7, 0.22, 'lowpass');
        chirp(140, 380, 0.55, 0.12, 'triangle');
        chirp(90, 55, 0.5, 0.14, 'sine', 0.08);
        break;
      case 'cinna_moon_chime': // 新月風鈴
        [1568, 1174.66, 1568, 2093].forEach((f, i) => chirp(f, f * 0.99, 0.34, 0.08, 'sine', i * 0.09));
        noiseBurst(0.4, 1800, 2.4, 0.08, 'bandpass');
        break;
      case 'cinna_feather_lift': // 羽毛上昇氣流
        noiseBurst(0.55, 1200, 1.8, 0.15, 'bandpass');
        [587.33, 880, 1174.66].forEach((f, i) => chirp(f, f * 1.25, 0.3, 0.06, 'sine', i * 0.1));
        break;
      case 'cinna_sugar_meteor': // 糖星隕落
        [0, 0.09, 0.18, 0.27].forEach((d, i) => chirp(1900 - i * 220, 620, 0.24, 0.1, 'triangle', d));
        noiseBurst(0.45, 2200, 1.3, 0.12, 'highpass', 0.05);
        break;
      case 'cinna_aurora_pillar': // 極光天柱和聲
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => chirp(f, f * 1.01, 0.85, 0.09, 'sine', i * 0.07));
        noiseBurst(0.9, 700, 0.8, 0.16, 'lowpass');
        chirp(130.81, 196, 0.8, 0.12, 'triangle');
        break;
      case 'cinna_ribbon_spin': // 絲帶旋風
        noiseBurst(0.6, 1350, 2.6, 0.18, 'bandpass');
        chirp(660, 1480, 0.5, 0.08, 'triangle');
        chirp(990, 520, 0.45, 0.06, 'sine', 0.12);
        break;
      case 'cinna_bubble_dome': // 泡泡穹頂
        [0, 0.08, 0.16, 0.26].forEach((d, i) => chirp(700 + i * 260, 1150 + i * 300, 0.14, 0.1, 'sine', d));
        noiseBurst(0.5, 900, 1.2, 0.1, 'bandpass');
        break;
      case 'cinna_heart_rain': // 愛心雲雨
        [880, 1046.5, 880, 1318.5, 1046.5].forEach((f, i) => chirp(f, f * 1.03, 0.24, 0.09, 'triangle', i * 0.11));
        noiseBurst(0.7, 600, 0.9, 0.1, 'lowpass');
        break;
      case 'cinna_gust_cross': // 銀風十字斬
        noiseBurst(0.22, 2800, 2.0, 0.2, 'highpass');
        noiseBurst(0.22, 2100, 2.0, 0.18, 'highpass', 0.09);
        chirp(1500, 480, 0.26, 0.12, 'sawtooth');
        break;
      case 'cinna_cloud_crown': // 雲冠終極輝煌
        [392, 523.25, 659.25, 783.99, 1046.5, 1568].forEach((f, i) => chirp(f, f, 0.9, 0.1, 'triangle', i * 0.08));
        noiseBurst(1.0, 800, 0.9, 0.18, 'lowpass');
        chirp(196, 392, 0.85, 0.14, 'sine');
        break;
      // ── 蜘蛛人 15 招專屬音效（第三批，不再共用 web_thwip/web_swing/web_net）──
      case 'spidey_web_thwip': // 單發蛛絲疾射
        noiseBurst(0.08, 3800, 2.8, 0.22, 'bandpass');
        chirp(1500, 380, 0.09, 0.12, 'triangle');
        break;
      case 'spidey_swing_whoosh': // 擺盪風切+踢擊
        noiseBurst(0.42, 1300, 1.6, 0.2, 'bandpass');
        chirp(420, 1150, 0.34, 0.09, 'sine');
        chirp(220, 70, 0.16, 0.18, 'sine', 0.3);
        break;
      case 'spidey_net_weave': // 蛛網編織展開
        [0, 0.05, 0.1, 0.16].forEach((d, i) => noiseBurst(0.12, 2400 + i * 420, 2.2, 0.13, 'highpass', d));
        chirp(980, 320, 0.28, 0.1, 'sawtooth', 0.05);
        break;
      case 'spidey_twin_thwip': // 雙腕錯拍連射
        [0, 0.11].forEach((d, i) => { noiseBurst(0.08, 3600 - i * 500, 2.6, 0.2, 'bandpass', d); chirp(1400 - i * 250, 400, 0.09, 0.11, 'triangle', d); });
        break;
      case 'spidey_lasso_whip': // 套索鞭抽
        noiseBurst(0.3, 1900, 2.4, 0.18, 'bandpass');
        chirp(760, 1900, 0.2, 0.1, 'sawtooth');
        noiseBurst(0.07, 4200, 3, 0.22, 'highpass', 0.2);
        break;
      case 'spidey_anchor_slam': // 垂錨急墜砸地
        chirp(900, 180, 0.3, 0.1, 'sine');
        chirp(160, 42, 0.42, 0.3, 'sine', 0.28);
        noiseBurst(0.34, 620, 0.9, 0.26, 'lowpass', 0.28);
        break;
      case 'spidey_shock_rings': // 三層震環擴散
        [0, 0.12, 0.24].forEach((d, i) => { chirp(300 - i * 70, 60, 0.3, 0.2 - i * 0.04, 'sine', d); noiseBurst(0.22, 900 - i * 200, 1.1, 0.16, 'bandpass', d); });
        break;
      case 'spidey_tornado_spin': // 絲流龍捲旋轉
        noiseBurst(0.65, 1500, 2.8, 0.2, 'bandpass');
        chirp(380, 1420, 0.55, 0.1, 'triangle');
        chirp(570, 1900, 0.45, 0.06, 'sine', 0.12);
        break;
      case 'spidey_sense_tingle': // 感應刺痛+閃現重拳
        [2093, 2637, 2093, 3136].forEach((f, i) => chirp(f, f * 0.92, 0.09, 0.09, 'square', i * 0.045));
        noiseBurst(0.16, 3000, 2, 0.14, 'highpass', 0.2);
        chirp(240, 55, 0.24, 0.26, 'sine', 0.32);
        break;
      case 'spidey_blades_cross': // 雙刃交叉雙斬
        noiseBurst(0.18, 3400, 2.2, 0.2, 'highpass');
        noiseBurst(0.18, 2600, 2.2, 0.2, 'highpass', 0.07);
        chirp(1800, 420, 0.34, 0.13, 'sawtooth', 0.3);
        noiseBurst(0.3, 1800, 1.6, 0.18, 'highpass', 0.3);
        break;
      case 'spidey_grapple_upper': // 鈎索拉近+昇龍
        noiseBurst(0.1, 3600, 2.6, 0.2, 'bandpass');
        chirp(600, 1600, 0.24, 0.1, 'sine', 0.08);
        chirp(300, 1250, 0.42, 0.16, 'sawtooth', 0.3);
        noiseBurst(0.45, 1400, 1.8, 0.18, 'bandpass', 0.3);
        break;
      case 'spidey_cocoon_weave': // 蛛繭編織+震裂
        [0, 0.09, 0.18, 0.27, 0.36].forEach((d, i) => chirp(720 + i * 180, 980 + i * 160, 0.13, 0.08, 'triangle', d));
        chirp(200, 48, 0.45, 0.28, 'sine', 0.58);
        noiseBurst(0.4, 1100, 1.2, 0.22, 'bandpass', 0.58);
        break;
      case 'spidey_dart_volley': // 四箭扇形齊射
        [0, 0.09, 0.18, 0.27].forEach((d, i) => { noiseBurst(0.09, 3900 - i * 350, 2.7, 0.17, 'bandpass', d); chirp(1650 - i * 180, 520, 0.1, 0.09, 'triangle', d); });
        break;
      case 'spidey_crater_smash': // 赤網裂地重擊
        chirp(1100, 240, 0.3, 0.1, 'sawtooth');
        chirp(150, 36, 0.55, 0.34, 'sine', 0.3);
        noiseBurst(0.5, 520, 0.8, 0.3, 'lowpass', 0.3);
        noiseBurst(0.3, 2400, 1.4, 0.14, 'highpass', 0.34);
        break;
      case 'spidey_nova_storm': // 蛛徽風暴終極
        [293.66, 440, 587.33, 880, 1174.66].forEach((f, i) => chirp(f, f * 1.02, 0.9, 0.11, 'sawtooth', i * 0.09));
        noiseBurst(1.05, 950, 1.0, 0.24, 'bandpass');
        chirp(98, 196, 0.95, 0.2, 'sine');
        chirp(220, 44, 0.6, 0.24, 'sine', 0.35);
        break;
      case 'web_thwip':
        noiseBurst(0.09, 3400, 2.5, 0.2, 'bandpass');
        chirp(1200, 420, 0.08, 0.11, 'triangle');
        break;
      case 'web_swing':
        noiseBurst(0.24, 1500, 1.4, 0.16, 'bandpass');
        chirp(520, 980, 0.2, 0.09, 'sine');
        break;
      case 'web_net':
        noiseBurst(0.18, 2200, 1.1, 0.18, 'highpass');
        chirp(840, 240, 0.16, 0.12, 'sawtooth');
        break;
      // ── 酪梨 15 招專屬音效（第四批，不再共用 pit_toss/avo_crash/avo_counter/electric_*）──
      case 'avo_pit_launch': // 蓄力+巨核拋射
        chirp(180, 520, 0.14, 0.12, 'triangle');
        chirp(340, 120, 0.24, 0.18, 'sine', 0.1);
        noiseBurst(0.18, 700, 1.1, 0.14, 'lowpass', 0.1);
        break;
      case 'avo_wheel_crash': // 滾輪碾壓隆隆
        noiseBurst(0.5, 380, 0.8, 0.26, 'lowpass');
        [0, 0.13, 0.26, 0.39].forEach((d) => chirp(150, 62, 0.14, 0.2, 'sine', d));
        break;
      case 'avo_shell_guard': // 果殼合攏+震開
        chirp(520, 240, 0.2, 0.14, 'triangle');
        chirp(190, 44, 0.42, 0.3, 'sine', 0.34);
        noiseBurst(0.34, 850, 1.0, 0.22, 'bandpass', 0.34);
        break;
      case 'avo_earth_stomp': // 大地重踏三段震環
        [0, 0.12, 0.24].forEach((d, i) => { chirp(170 - i * 32, 40, 0.34, 0.3 - i * 0.05, 'sine', d); noiseBurst(0.26, 560 - i * 110, 0.85, 0.24, 'lowpass', d); });
        break;
      case 'avo_orbit_guard': // 三核環繞嗡鳴
        noiseBurst(0.7, 1150, 2.6, 0.15, 'bandpass');
        [392, 587.33, 783.99].forEach((f, i) => chirp(f, f * 1.18, 0.5, 0.07, 'triangle', i * 0.09));
        break;
      case 'avo_vine_crack': // 藤鞭抽掃+梢爆
        noiseBurst(0.3, 1750, 2.4, 0.18, 'bandpass');
        chirp(680, 1750, 0.2, 0.1, 'sawtooth');
        noiseBurst(0.08, 3900, 3, 0.22, 'highpass', 0.19);
        chirp(300, 90, 0.16, 0.16, 'sine', 0.19);
        break;
      case 'avo_emerald_slam': // 翡翠晶簇碎裂重拳
        chirp(210, 48, 0.4, 0.3, 'sine', 0.2);
        [1568, 2093, 2637].forEach((f, i) => chirp(f, f * 0.72, 0.2, 0.09, 'triangle', 0.2 + i * 0.04));
        noiseBurst(0.38, 2400, 1.3, 0.18, 'highpass', 0.2);
        break;
      case 'avo_root_rise': // 盤根岩柱破土
        noiseBurst(0.62, 330, 0.75, 0.28, 'lowpass');
        chirp(95, 210, 0.55, 0.16, 'sawtooth');
        [0.08, 0.2, 0.34].forEach((d) => noiseBurst(0.16, 900, 1.2, 0.16, 'bandpass', d));
        break;
      case 'avo_meteor_crash': // 巨核隕星墜落
        chirp(1250, 190, 0.34, 0.12, 'sawtooth');
        noiseBurst(0.4, 1600, 1.1, 0.18, 'bandpass');
        chirp(145, 34, 0.58, 0.36, 'sine', 0.34);
        noiseBurst(0.52, 470, 0.8, 0.32, 'lowpass', 0.34);
        break;
      case 'avo_vortex_spin': // 森綠龍捲旋轉
        noiseBurst(0.85, 980, 2.7, 0.22, 'bandpass');
        chirp(320, 1280, 0.72, 0.11, 'triangle');
        chirp(480, 1720, 0.6, 0.07, 'sine', 0.14);
        break;
      case 'avo_seed_burst': // 金種壓縮爆裂
        chirp(760, 1560, 0.28, 0.1, 'square');
        chirp(230, 46, 0.46, 0.3, 'sine', 0.3);
        noiseBurst(0.42, 2700, 1.5, 0.22, 'highpass', 0.3);
        [0.3, 0.36, 0.43].forEach((d) => noiseBurst(0.1, 3400, 2.4, 0.15, 'bandpass', d));
        break;
      case 'avo_dome_bloom': // 草木穹頂綻放+震退
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => chirp(f, f * 1.02, 0.5, 0.09, 'triangle', i * 0.1));
        noiseBurst(0.65, 650, 0.9, 0.14, 'lowpass');
        chirp(185, 44, 0.44, 0.28, 'sine', 0.62);
        noiseBurst(0.38, 1050, 1.1, 0.2, 'bandpass', 0.62);
        break;
      case 'avo_triple_cannon': // 三連果核砲錯拍
        [0, 0.22, 0.44].forEach((d, i) => { chirp(260 - i * 35, 78, 0.22, 0.24 + i * 0.04, 'sine', d); noiseBurst(0.18, 620 - i * 90, 1.0, 0.2, 'lowpass', d); });
        break;
      case 'avo_fissure_cross': // 碧綠裂刃雙斬
        noiseBurst(0.2, 3000, 2.2, 0.2, 'highpass');
        noiseBurst(0.2, 2300, 2.2, 0.2, 'highpass', 0.08);
        chirp(1650, 380, 0.36, 0.13, 'sawtooth', 0.32);
        chirp(175, 40, 0.48, 0.3, 'sine', 0.32);
        noiseBurst(0.42, 760, 0.9, 0.24, 'lowpass', 0.32);
        break;
      case 'avo_titan_nova': // 翡翠泰坦終極
        [261.63, 392, 523.25, 783.99, 1046.5].forEach((f, i) => chirp(f, f * 1.02, 0.95, 0.11, 'triangle', i * 0.1));
        noiseBurst(1.1, 720, 0.95, 0.24, 'bandpass');
        chirp(87.31, 174.61, 1.0, 0.22, 'sine');
        chirp(205, 38, 0.64, 0.3, 'sine', 0.38);
        break;
      // ── aooni 15 招專屬音效（218FS 搬運）──
      case 'aooni_naidan_bounce': // 奶蛋彈射
        chirp(220, 462, 0.22, 0.12, 'sawtooth');
        noiseBurst(0.22, 1400, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'aooni_oni_dash': // 青鬼衝撞
        chirp(467, 156, 0.22, 0.13, 'sawtooth');
        chirp(154, 70, 0.34, 0.2, 'sine', 0.08);
        break;
      case 'aooni_sly_laugh_guard': // 奸笑震懾
        [220, 330].forEach((fr, j) => chirp(fr, fr * 1.04, 0.22, 0.1, 'sawtooth', j * 0.07));
        noiseBurst(0.32, 700, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'aooni_calf_kick': // 打小腿
        chirp(339, 711, 0.36, 0.12, 'sawtooth');
        noiseBurst(0.36, 1400, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'aooni_naidan_orbit': // 奶蛋環繞
        chirp(681, 227, 0.36, 0.13, 'sawtooth');
        chirp(154, 70, 0.48, 0.2, 'sine', 0.08);
        break;
      case 'aooni_oni_claw': // 鬼爪撕裂
        [220, 330].forEach((fr, j) => chirp(fr, fr * 1.04, 0.36, 0.1, 'sawtooth', j * 0.07));
        noiseBurst(0.46, 700, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'aooni_eerie_pounce': // 陰森撲擊
        chirp(260, 545, 0.36, 0.12, 'sawtooth');
        noiseBurst(0.36, 1400, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'aooni_thunder_thrust': // 雷鳴突刺
        chirp(539, 180, 0.36, 0.13, 'sawtooth');
        chirp(154, 70, 0.48, 0.2, 'sine', 0.08);
        break;
      case 'aooni_ceiling_drop': // 天花板墜落
        [220, 330].forEach((fr, j) => chirp(fr, fr * 1.04, 0.36, 0.1, 'sawtooth', j * 0.07));
        noiseBurst(0.46, 700, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'aooni_laugh_corridor': // 奸笑迴廊
        chirp(378, 795, 0.50, 0.12, 'sawtooth');
        noiseBurst(0.50, 1400, 1.6, 0.14, 'bandpass', 0.05);
        chirp(121, 48, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'aooni_naidan_burst': // 奶蛋爆裂
        chirp(396, 132, 0.50, 0.13, 'sawtooth');
        chirp(154, 70, 0.62, 0.2, 'sine', 0.08);
        chirp(121, 48, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'aooni_oni_barrier': // 青鬼結界
        [220, 275, 330, 440].forEach((fr, j) => chirp(fr, fr * 1.04, 0.50, 0.1, 'sawtooth', j * 0.07));
        noiseBurst(0.60, 700, 1.0, 0.16, 'lowpass', 0.1);
        chirp(121, 48, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'aooni_triple_naidan': // 三連奶蛋
        chirp(299, 628, 0.50, 0.12, 'sawtooth');
        noiseBurst(0.50, 1400, 1.6, 0.14, 'bandpass', 0.05);
        chirp(121, 48, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'aooni_ghost_cross': // 鬼影交叉
        chirp(610, 203, 0.50, 0.13, 'sawtooth');
        chirp(154, 70, 0.62, 0.2, 'sine', 0.08);
        chirp(121, 48, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'aooni_descent_ult': // 青鬼降臨・終
        [220, 275, 330, 440].forEach((fr, j) => chirp(fr, fr * 1.04, 0.50, 0.1, 'sawtooth', j * 0.07));
        noiseBurst(0.60, 700, 1.0, 0.16, 'lowpass', 0.1);
        chirp(121, 48, 0.55, 0.26, 'sine', 0.22);
        break;
      // ── steelgate 15 招專屬音效（218FS 搬運）──
      case 'gate_coin_scatter': // 大撒幣
        chirp(160, 336, 0.22, 0.12, 'square');
        noiseBurst(0.22, 700, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'gate_gate_clamp': // 夾緊鋼門
        chirp(340, 113, 0.22, 0.13, 'square');
        chirp(112, 51, 0.34, 0.2, 'sine', 0.08);
        break;
      case 'gate_money_shield': // 鈔能力護盾
        [160, 240].forEach((fr, j) => chirp(fr, fr * 1.04, 0.22, 0.1, 'square', j * 0.07));
        noiseBurst(0.32, 350, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'gate_gate_stomp': // 鋼門重踏
        chirp(246, 517, 0.36, 0.12, 'square');
        noiseBurst(0.36, 700, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'gate_coin_orbit': // 金幣環繞
        chirp(495, 165, 0.36, 0.13, 'square');
        chirp(112, 51, 0.48, 0.2, 'sine', 0.08);
        break;
      case 'gate_bill_whip': // 鈔票鞭
        [160, 240].forEach((fr, j) => chirp(fr, fr * 1.04, 0.36, 0.1, 'square', j * 0.07));
        noiseBurst(0.46, 350, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'gate_butt_flame': // 屁股噴火
        chirp(189, 396, 0.36, 0.12, 'square');
        noiseBurst(0.36, 700, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'gate_jet_liftoff': // 噴射升空
        chirp(392, 131, 0.36, 0.13, 'square');
        chirp(112, 51, 0.48, 0.2, 'sine', 0.08);
        break;
      case 'gate_gate_meteor': // 鋼門隕墜
        [160, 240].forEach((fr, j) => chirp(fr, fr * 1.04, 0.36, 0.1, 'square', j * 0.07));
        noiseBurst(0.46, 350, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'gate_coin_tornado': // 撒幣龍捲
        chirp(275, 578, 0.50, 0.12, 'square');
        noiseBurst(0.50, 700, 1.6, 0.14, 'bandpass', 0.05);
        chirp(88, 35, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'gate_vault_burst': // 金庫爆裂
        chirp(288, 96, 0.50, 0.13, 'square');
        chirp(112, 51, 0.62, 0.2, 'sine', 0.08);
        chirp(88, 35, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'gate_gate_fortress': // 鋼門要塞
        [160, 200, 240, 320].forEach((fr, j) => chirp(fr, fr * 1.04, 0.50, 0.1, 'square', j * 0.07));
        noiseBurst(0.60, 350, 1.0, 0.16, 'lowpass', 0.1);
        chirp(88, 35, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'gate_coin_cannon': // 三連金幣砲
        chirp(218, 457, 0.50, 0.12, 'square');
        noiseBurst(0.50, 700, 1.6, 0.14, 'bandpass', 0.05);
        chirp(88, 35, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'gate_double_gate_cross': // 雙門交叉
        chirp(444, 148, 0.50, 0.13, 'square');
        chirp(112, 51, 0.62, 0.2, 'sine', 0.08);
        chirp(88, 35, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'gate_trump_nuke': // 川普核彈・終
        [160, 200, 240, 320].forEach((fr, j) => chirp(fr, fr * 1.04, 0.50, 0.1, 'square', j * 0.07));
        noiseBurst(0.60, 350, 1.0, 0.16, 'lowpass', 0.1);
        chirp(88, 35, 0.55, 0.26, 'sine', 0.22);
        break;
      // ── donggua 15 招專屬音效（218FS 搬運）──
      case 'donggua_momo_family': // MOMO家族大出動
        chirp(520, 1092, 0.22, 0.12, 'triangle');
        noiseBurst(0.22, 1800, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'donggua_revolution67': // 「67革命」
        chirp(1104, 368, 0.22, 0.13, 'triangle');
        chirp(364, 166, 0.34, 0.2, 'sine', 0.08);
        break;
      case 'donggua_joy_shield': // 歡樂護罩
        [520, 780].forEach((fr, j) => chirp(fr, fr * 1.04, 0.22, 0.1, 'triangle', j * 0.07));
        noiseBurst(0.32, 900, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'donggua_garbage_truck': // 垃圾車碾壓
        chirp(801, 1682, 0.36, 0.12, 'triangle');
        noiseBurst(0.36, 1800, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'donggua_rainbow_orbit': // 彩虹環繞
        chirp(1610, 537, 0.36, 0.13, 'triangle');
        chirp(364, 166, 0.48, 0.2, 'sine', 0.08);
        break;
      case 'donggua_mic_whip': // 麥克風迴旋
        [520, 780].forEach((fr, j) => chirp(fr, fr * 1.04, 0.36, 0.1, 'triangle', j * 0.07));
        noiseBurst(0.46, 900, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'donggua_bedwetting_flood': // 尿床洪水
        chirp(614, 1289, 0.36, 0.12, 'triangle');
        noiseBurst(0.36, 1800, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'donggua_joy_bounce': // 歡樂彈跳
        chirp(1273, 424, 0.36, 0.13, 'triangle');
        chirp(364, 166, 0.48, 0.2, 'sine', 0.08);
        break;
      case 'donggua_donggua_drop': // 冬瓜重墜
        [520, 780].forEach((fr, j) => chirp(fr, fr * 1.04, 0.36, 0.1, 'triangle', j * 0.07));
        noiseBurst(0.46, 900, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'donggua_kids_tornado': // 兒童台龍捲
        chirp(894, 1878, 0.50, 0.12, 'triangle');
        noiseBurst(0.50, 1800, 1.6, 0.14, 'bandpass', 0.05);
        chirp(286, 114, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'donggua_fireworks67': // 「67煙火」
        chirp(936, 312, 0.50, 0.13, 'triangle');
        chirp(364, 166, 0.62, 0.2, 'sine', 0.08);
        chirp(286, 114, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'donggua_momo_dome': // MOMO結界
        [520, 650, 780, 1040].forEach((fr, j) => chirp(fr, fr * 1.04, 0.50, 0.1, 'triangle', j * 0.07));
        noiseBurst(0.60, 900, 1.0, 0.16, 'lowpass', 0.1);
        chirp(286, 114, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'donggua_joy_cannon': // 三連歡樂砲
        chirp(707, 1485, 0.50, 0.12, 'triangle');
        noiseBurst(0.50, 1800, 1.6, 0.14, 'bandpass', 0.05);
        chirp(286, 114, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'donggua_rainbow_cross': // 彩虹交叉
        chirp(1441, 480, 0.50, 0.13, 'triangle');
        chirp(364, 166, 0.62, 0.2, 'sine', 0.08);
        chirp(286, 114, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'donggua_donggua_ult': // 冬瓜哥哥全場大出動・終
        [520, 650, 780, 1040].forEach((fr, j) => chirp(fr, fr * 1.04, 0.50, 0.1, 'triangle', j * 0.07));
        noiseBurst(0.60, 900, 1.0, 0.16, 'lowpass', 0.1);
        chirp(286, 114, 0.55, 0.26, 'sine', 0.22);
        break;
      // ── xiyuxu 15 招專屬音效（218FS 搬運）──
      case 'xiyu_gatling': // 砰砰加特林
        chirp(330, 693, 0.22, 0.12, 'sawtooth');
        noiseBurst(0.22, 2600, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'xiyu_skate_dash': // 滑板突進
        chirp(701, 234, 0.22, 0.13, 'sawtooth');
        chirp(231, 106, 0.34, 0.2, 'sine', 0.08);
        break;
      case 'xiyu_sonic_guard': // 音波護盾
        [330, 495].forEach((fr, j) => chirp(fr, fr * 1.04, 0.22, 0.1, 'sawtooth', j * 0.07));
        noiseBurst(0.32, 1300, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'xiyu_bass_slam': // 重低音貝斯重擊
        chirp(508, 1067, 0.36, 0.12, 'sawtooth');
        noiseBurst(0.36, 2600, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'xiyu_graffiti_orbit': // 塗鴉環繞
        chirp(1022, 341, 0.36, 0.13, 'sawtooth');
        chirp(231, 106, 0.48, 0.2, 'sine', 0.08);
        break;
      case 'xiyu_bite_grenade': // 咬咬手雷
        [330, 495].forEach((fr, j) => chirp(fr, fr * 1.04, 0.36, 0.1, 'sawtooth', j * 0.07));
        noiseBurst(0.46, 1300, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'xiyu_bass_stomp': // 貝斯震地
        chirp(389, 818, 0.36, 0.12, 'sawtooth');
        noiseBurst(0.36, 2600, 1.6, 0.14, 'bandpass', 0.05);
        break;
      case 'xiyu_spray_upper': // 噴漆升空
        chirp(808, 269, 0.36, 0.13, 'sawtooth');
        chirp(231, 106, 0.48, 0.2, 'sine', 0.08);
        break;
      case 'xiyu_reaper_meteor': // 死神飛彈俯衝
        [330, 495].forEach((fr, j) => chirp(fr, fr * 1.04, 0.36, 0.1, 'sawtooth', j * 0.07));
        noiseBurst(0.46, 1300, 1.0, 0.16, 'lowpass', 0.1);
        break;
      case 'xiyu_bass_vortex': // 低音龍捲
        chirp(568, 1192, 0.50, 0.12, 'sawtooth');
        noiseBurst(0.50, 2600, 1.6, 0.14, 'bandpass', 0.05);
        chirp(182, 73, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'xiyu_graffiti_burst': // 塗鴉爆裂
        chirp(594, 198, 0.50, 0.13, 'sawtooth');
        chirp(231, 106, 0.62, 0.2, 'sine', 0.08);
        chirp(182, 73, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'xiyu_rock_dome': // 搖滾結界
        [330, 412, 495, 660].forEach((fr, j) => chirp(fr, fr * 1.04, 0.50, 0.1, 'sawtooth', j * 0.07));
        noiseBurst(0.60, 1300, 1.0, 0.16, 'lowpass', 0.1);
        chirp(182, 73, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'xiyu_triple_missile': // 三連飛彈
        chirp(449, 942, 0.50, 0.12, 'sawtooth');
        noiseBurst(0.50, 2600, 1.6, 0.14, 'bandpass', 0.05);
        chirp(182, 73, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'xiyu_sonic_cross': // 音波交叉
        chirp(915, 305, 0.50, 0.13, 'sawtooth');
        chirp(231, 106, 0.62, 0.2, 'sine', 0.08);
        chirp(182, 73, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'xiyu_reaper_bass_ult': // 超究極死神飛彈低音砲・終
        [330, 412, 495, 660].forEach((fr, j) => chirp(fr, fr * 1.04, 0.50, 0.1, 'sawtooth', j * 0.07));
        noiseBurst(0.60, 1300, 1.0, 0.16, 'lowpass', 0.1);
        chirp(182, 73, 0.55, 0.26, 'sine', 0.22);
        break;
      case 'pit_toss':
        chirp(240, 110, 0.18, 0.16, 'sine');
        noiseBurst(0.14, 620, 1.2, 0.14, 'lowpass');
        break;
      case 'avo_crash':
        chirp(180, 52, 0.3, 0.24, 'sawtooth');
        noiseBurst(0.28, 700, 0.9, 0.22, 'lowpass');
        break;
      case 'avo_counter':
        chirp(140, 380, 0.18, 0.18, 'triangle');
        chirp(320, 48, 0.34, 0.26, 'sawtooth', 0.16);
        break;
    }
  }

  /** Playful elastic electric boing-zap synchronized to each Static Hop ground bounce! */
  playStaticBounce(bounceIndex: number): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const lift = Math.pow(1.18, Math.min(4, bounceIndex));

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(270 * lift, now);
    osc.frequency.exponentialRampToValueAtTime(640 * lift, now + 0.09);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);

    const zOsc = ctx.createOscillator();
    const zG = ctx.createGain();
    zOsc.type = 'sawtooth';
    zOsc.frequency.setValueAtTime(1600 * lift, now);
    zOsc.frequency.exponentialRampToValueAtTime(720 * lift, now + 0.065);
    zG.gain.setValueAtTime(0.055, now);
    zG.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    zOsc.connect(zG).connect(ctx.destination);
    zOsc.start(now);
    zOsc.stop(now + 0.08);
  }

  dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
