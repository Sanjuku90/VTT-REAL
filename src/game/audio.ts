import type { WeatherMode } from './types';

export class AlpineAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private gravelSource: AudioBufferSourceNode | null = null;
  private gravelFilter: BiquadFilterNode | null = null;
  private gravelGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private riverSource: AudioBufferSourceNode | null = null;
  private riverFilter: BiquadFilterNode | null = null;
  private riverGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;
  private freehubAccum = 0;
  private birdTimer = 4.5;
  private squealCooldown = 0;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);

      // Continuous gravel / surface tire hiss
      this.gravelSource = this.ctx.createBufferSource();
      this.gravelSource.buffer = this.noiseBuffer;
      this.gravelSource.loop = true;
      this.gravelFilter = this.ctx.createBiquadFilter();
      this.gravelFilter.type = 'bandpass';
      this.gravelFilter.frequency.value = 600;
      this.gravelFilter.Q.value = 1.4;
      this.gravelGain = this.ctx.createGain();
      this.gravelGain.gain.value = 0;
      this.gravelSource.connect(this.gravelFilter);
      this.gravelFilter.connect(this.gravelGain);
      this.gravelGain.connect(this.ctx.destination);
      this.gravelSource.start();

      // Continuous alpine wind rush
      this.windSource = this.ctx.createBufferSource();
      this.windSource.buffer = this.noiseBuffer;
      this.windSource.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'lowpass';
      this.windFilter.frequency.value = 380;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      this.windSource.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.ctx.destination);
      this.windSource.start();

      // Continuous light rain hiss
      this.rainSource = this.ctx.createBufferSource();
      this.rainSource.buffer = this.noiseBuffer;
      this.rainSource.loop = true;
      this.rainFilter = this.ctx.createBiquadFilter();
      this.rainFilter.type = 'highpass';
      this.rainFilter.frequency.value = 1800;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      this.rainSource.connect(this.rainFilter);
      this.rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.ctx.destination);
      this.rainSource.start();

      // Continuous alpine rushing river ambience modulated by proximity
      this.riverSource = this.ctx.createBufferSource();
      this.riverSource.buffer = this.noiseBuffer;
      this.riverSource.loop = true;
      this.riverFilter = this.ctx.createBiquadFilter();
      this.riverFilter.type = 'bandpass';
      this.riverFilter.frequency.value = 520;
      this.riverFilter.Q.value = 0.7;
      this.riverGain = this.ctx.createGain();
      this.riverGain.gain.value = 0;
      this.riverSource.connect(this.riverFilter);
      this.riverFilter.connect(this.riverGain);
      this.riverGain.connect(this.ctx.destination);
      this.riverSource.start();

      this.unlocked = true;
    } catch {
      // Ignore restricted audio init errors
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.muted && this.ctx) {
      const now = this.ctx.currentTime;
      this.gravelGain?.gain.setTargetAtTime(0, now, 0.04);
      this.windGain?.gain.setTargetAtTime(0, now, 0.04);
      this.rainGain?.gain.setTargetAtTime(0, now, 0.04);
      this.riverGain?.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateContinuous(
    active: boolean,
    speed: number,
    grounded: boolean,
    drifting: boolean,
    surface: string,
    pedaling = false,
    weather: WeatherMode = 'clear',
    dt = 0.016,
    brakingWet = false,
    riverProximity = 0,
  ): void {
    if (
      !this.ctx ||
      !this.gravelGain ||
      !this.gravelFilter ||
      !this.windGain ||
      !this.windFilter ||
      !this.rainGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.gravelGain.gain.setTargetAtTime(0, now, 0.06);
      this.windGain.gain.setTargetAtTime(0, now, 0.06);
      this.rainGain.gain.setTargetAtTime(0, now, 0.08);
      this.riverGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const normSpeed = Math.min(1, speed / 34);
    const windMult = weather === 'rain' ? 1.3 : weather === 'mist' ? 0.9 : 1.0;
    const windLevel = (0.015 + normSpeed * 0.1) * windMult;
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.08);
    this.windFilter.frequency.setTargetAtTime(220 + normSpeed * 840, now, 0.08);

    // Rain loop
    this.rainGain.gain.setTargetAtTime(weather === 'rain' ? 0.042 : 0, now, 0.2);

    // Rushing alpine river / waterfall ambience modulated by distance
    if (this.riverGain && this.riverFilter) {
      const rp = Math.max(0, Math.min(1, riverProximity));
      this.riverGain.gain.setTargetAtTime(rp * rp * 0.095, now, 0.12);
      this.riverFilter.frequency.setTargetAtTime(340 + rp * 640, now, 0.14);
    }

    // Occasional distant alpine bird chirp in clear / dusk weather
    if (weather === 'clear' || weather === 'dusk') {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 5.5 + Math.random() * 6.5;
        this.playBirdChirp();
      }
    }

    // Wet disc brake squeal when braking on damp trails/puddles
    this.squealCooldown = Math.max(0, this.squealCooldown - dt);
    if (brakingWet && grounded && speed > 7 && this.squealCooldown <= 0) {
      this.squealCooldown = 0.28 + Math.random() * 0.18;
      this.playBrakeSqueal(normSpeed);
    }

    // Crisp MTB freehub buzzing clicks while coasting fast!
    if (!pedaling && speed > 9.0) {
      const rateHz = Math.min(34, 10 + speed * 0.85);
      this.freehubAccum += dt * rateHz;
      if (this.freehubAccum >= 1) {
        this.freehubAccum = this.freehubAccum % 1;
        this.playFreehubClick(normSpeed);
      }
    }

    if (!grounded) {
      this.gravelGain.gain.setTargetAtTime(0, now, 0.04);
      return;
    }

    const baseGravel =
      surface === 'bridge'
        ? 0.036
        : surface === 'water'
          ? 0.075
          : surface === 'mud'
            ? 0.052
            : surface === 'roots'
              ? 0.068
              : surface === 'grass'
                ? 0.045
                : 0.058;
    const targetGravel = drifting ? baseGravel * 2.2 : normSpeed * baseGravel;
    const targetFreq = drifting
      ? surface === 'mud'
        ? 850
        : surface === 'water'
          ? 1750
          : 1420
      : surface === 'bridge'
        ? 340 + normSpeed * 320
        : surface === 'water'
          ? 1050 + normSpeed * 680
          : surface === 'mud'
            ? 380 + normSpeed * 360
            : surface === 'roots'
              ? 720 + normSpeed * 580
              : 520 + normSpeed * 680;
    this.gravelGain.gain.setTargetAtTime(targetGravel, now, 0.05);
    this.gravelFilter.frequency.setTargetAtTime(targetFreq, now, 0.05);
  }

  private playFreehubClick(normSpeed: number): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2400 + normSpeed * 700, now);
    osc.frequency.exponentialRampToValueAtTime(1400, now + 0.008);
    gain.gain.setValueAtTime(0.01 * (0.55 + normSpeed * 0.45), now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.009);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.01);
  }

  private playBrakeSqueal(normSpeed: number): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    const base = 1850 + Math.random() * 420;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 0.94, now + 0.16);
    filter.type = 'bandpass';
    filter.frequency.value = base;
    filter.Q.value = 12;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.014 * (0.5 + normSpeed * 0.5), now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.17);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  private playBirdChirp(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 2100 + Math.random() * 900;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + i * 0.11;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.28, t + 0.06);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.01, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.08);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.09);
    }
  }

  public playJump(intensity = 0.7): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const jitter = 0.92 + Math.random() * 0.16;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(320 * jitter, now + 0.12);
    gain.gain.setValueAtTime(0.09 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playRamp(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.2);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playLand(intensity = 0.6): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Deep tire/suspension compression thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const jitter = 0.92 + Math.random() * 0.16;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
    gain.gain.setValueAtTime(0.16 * Math.min(1, intensity), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);

    // Subtle hydraulic shock rebound puff
    if (this.noiseBuffer && intensity > 0.35) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(420, now);
      f.frequency.exponentialRampToValueAtTime(1100, now + 0.1);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.045 * intensity, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      n.connect(f);
      f.connect(ng);
      ng.connect(this.ctx.destination);
      n.start(now);
      n.stop(now + 0.12);
    }
  }

  public playTrick(combo = 1): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 440 * Math.pow(1.09, Math.min(6, combo - 1));
    [base, base * 1.25].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playPump(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.09);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playGate(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.05;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playSplash(intensity = 0.7): void {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.28);
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11 * Math.min(1, intensity), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.32);
  }

  public playCowbell(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [540, 800].forEach((freq) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'bandpass';
      filter.frequency.value = 720;
      filter.Q.value = 3.2;
      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.42);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    });
  }

  public playRecoverySave(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [330, 494, 659].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.04;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playCrash(): void {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    oGain.gain.setValueAtTime(0.16, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(oGain);
    oGain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.32);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.18, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.36);
  }

  public playCheckpoint(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playVictory(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.72);
    });
  }

  public playGameOver(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [293.66, 261.63, 220.0].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.14;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public dispose(): void {
    try {
      this.gravelSource?.stop();
      this.windSource?.stop();
      this.rainSource?.stop();
      this.riverSource?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
  }
}
