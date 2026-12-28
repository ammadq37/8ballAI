/**
 * Procedural sound effects via Web Audio API — no audio assets required.
 * The AudioContext is created/resumed on the first user gesture.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  muted = false;

  ensureContext(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!muted) this.ensureContext();
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    when = 0,
    endFreq?: number,
  ): void {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  private click(duration: number, volume: number, filterFreq: number, when = 0): void {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;
    if (!this.noise) {
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    const t0 = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t0);
    src.stop(t0 + duration + 0.05);
  }

  /** Cue strike: sharp click + low thump, louder with power */
  playShoot(power: number): void {
    this.click(0.08, 0.25 + power * 0.35, 1200 + power * 1500);
    this.tone(160, 0.09, 'sine', 0.2 + power * 0.3, 0, 70);
  }

  /** Ball-ball collision: bright click, pitch/volume scale with impact speed */
  playBallHit(intensity: number): void {
    const v = Math.min(1, Math.max(0.05, intensity));
    this.click(0.04, 0.12 + v * 0.3, 3000 + v * 3000);
    this.tone(900 + v * 700, 0.05, 'triangle', 0.06 + v * 0.15);
  }

  /** Rail collision: duller, lower thud */
  playRailHit(intensity: number): void {
    const v = Math.min(1, Math.max(0.05, intensity));
    this.click(0.07, 0.1 + v * 0.25, 700 + v * 500);
    this.tone(220, 0.08, 'sine', 0.08 + v * 0.15, 0, 120);
  }

  /** Ball dropping into a pocket */
  playPocket(): void {
    this.tone(240, 0.25, 'sine', 0.3, 0, 60);
    this.click(0.15, 0.2, 500);
  }

  playWin(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f, 0.18, 'triangle', 0.25, i * 0.12),
    );
  }

  playLose(): void {
    [392, 329.63, 261.63].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.25, i * 0.18));
  }
}
