/**
 * Two sine oscillators driven by the same parameters as the plate model.
 * Frequency and gain follow `setTargetAtTime` with the time constants below; the model
 * smooths its own copy with the same law (see `smooth`), so what you hear is what the plate does.
 * OscillatorNode keeps phase continuous across frequency changes.
 */
export const FREQ_TAU = 0.025;
export const GAIN_TAU = 0.03;

/** Exponential approach used by both the model and the audio graph. */
export function smooth(current: number, target: number, dt: number, tau: number): number {
  return target + (current - target) * Math.exp(-dt / tau);
}

export const dbToGain = (db: number) => 10 ** (db / 20);

export interface Voice {
  f: number;
  /** Relative level 0…1 (shared with the drive force of that tone). */
  level: number;
}

export class ToneEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private osc: OscillatorNode[] = [];
  private gains: GainNode[] = [];

  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Must be called from a user gesture. */
  async start(voices: Voice[], volume: number) {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const master = ctx.createGain();
      master.gain.value = 0;
      // A gentle limiter keeps two tones in phase from clipping.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 6;
      comp.ratio.value = 8;
      master.connect(comp).connect(ctx.destination);
      for (let i = 0; i < 2; i++) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = voices[i]?.f ?? 440;
        const g = ctx.createGain();
        g.gain.value = 0;
        o.connect(g).connect(master);
        o.start();
        this.osc.push(o);
        this.gains.push(g);
      }
      this.ctx = ctx;
      this.master = master;
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.update(voices, volume);
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 44100;
  }

  update(voices: Voice[], volume: number) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const v = voices[i];
      this.osc[i].frequency.setTargetAtTime(v ? Math.min(v.f, ctx.sampleRate * 0.45) : 440, now, FREQ_TAU);
      this.gains[i].gain.setTargetAtTime(v ? v.level : 0, now, GAIN_TAU);
    }
    this.master.gain.setTargetAtTime(volume, now, GAIN_TAU);
  }

  /** Fades out without stopping the oscillators (mute, pause, hidden tab). */
  silence() {
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, GAIN_TAU);
  }

  async suspend() {
    this.silence();
    if (this.ctx?.state === 'running') {
      await new Promise((r) => setTimeout(r, 150));
      await this.ctx?.suspend();
    }
  }

  dispose() {
    this.osc.forEach((o) => o.stop());
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
    this.osc = [];
    this.gains = [];
  }
}
