import { describe, expect, it } from 'vitest';
import {
  crossWeight,
  DEFAULT_FORCE,
  DEFAULT_SOURCE,
  DEFAULT_ZETA,
  dominantModes,
  effectiveAcceleration,
  F11,
  F_TOP,
  G,
  MODAL_MASS,
  mobility,
  modeFrequency,
  nearestNote,
  nearestResonance,
  phi,
  PlateResponse,
  resonances,
  rng,
  sandStep,
  steadyAcceleration,
} from './math';

describe('plate modes', () => {
  it('vanish on all four edges (simply supported)', () => {
    for (const [m, n] of [
      [1, 1],
      [3, 5],
      [12, 7],
    ]) {
      for (const t of [0, 0.13, 0.5, 0.91, 1]) {
        expect(Math.abs(phi(m, n, 0, t))).toBeLessThan(1e-12);
        expect(Math.abs(phi(m, n, 1, t))).toBeLessThan(1e-12);
        expect(Math.abs(phi(m, n, t, 0))).toBeLessThan(1e-12);
        expect(Math.abs(phi(m, n, t, 1))).toBeLessThan(1e-12);
      }
    }
  });

  it('satisfy the biharmonic eigen-relation D∇⁴φ = ρhω²φ', () => {
    // ∇⁴φ_mn = (π²(m²+n²)/L²)² φ_mn, so ω² = D/(ρh) · that factor.
    const m = 3;
    const n = 4;
    const k2 = (Math.PI ** 2 * (m * m + n * n)) / 0.3 ** 2;
    const D = (200e9 * 1e-9) / (12 * (1 - 0.09));
    const w = 2 * Math.PI * modeFrequency(m, n);
    expect(w * w).toBeCloseTo((D / (7850 * 0.001)) * k2 * k2, 0);
  });

  it('have the analytic frequencies of the specification', () => {
    expect(F11).toBeCloseTo(53.318, 2);
    expect(F_TOP).toBeCloseTo(7677.83, 1);
    expect(modeFrequency(2, 3) / F11).toBeCloseTo(13 / 2, 10);
  });

  it('list the accidental degeneracies below 2.6 kHz', () => {
    const rich = resonances(2600).filter((r) => new Set(r.modes.map(([m, n]) => `${Math.min(m, n)},${Math.max(m, n)}`)).size > 1);
    expect(rich.map((r) => r.s)).toEqual([50, 65, 85]);
    expect(rich[0].f).toBeCloseTo(1333, 0);
    expect(rich[1].modes).toHaveLength(4);
    expect(rich[2].f).toBeCloseTo(2266, 0);
  });

  it('finds the nearest resonance on a log scale', () => {
    const list = resonances();
    expect(nearestResonance(1320, list).s).toBe(50);
    expect(nearestResonance(54, list).s).toBe(2);
  });
});

describe('forced response', () => {
  const tone = { f: modeFrequency(1, 1), force: DEFAULT_FORCE };

  it('peaks at resonance with acceleration bA/(2ζ)', () => {
    const [re, im] = steadyAcceleration(1, 1, tone, DEFAULT_SOURCE, DEFAULT_ZETA);
    const b = phi(1, 1, ...DEFAULT_SOURCE) / MODAL_MASS;
    expect(Math.hypot(re, im)).toBeCloseTo((b * DEFAULT_FORCE) / (2 * DEFAULT_ZETA), 6);
  });

  it('scales linearly with the force', () => {
    const a1 = Math.hypot(...steadyAcceleration(2, 3, { f: 400, force: 0.2 }, DEFAULT_SOURCE, DEFAULT_ZETA));
    const a2 = Math.hypot(...steadyAcceleration(2, 3, { f: 400, force: 0.1 }, DEFAULT_SOURCE, DEFAULT_ZETA));
    expect(a1 / a2).toBeCloseTo(2, 10);
  });

  it('cannot excite a mode with a node at the source', () => {
    const [re, im] = steadyAcceleration(2, 1, { f: modeFrequency(2, 1), force: 1 }, [0.5, 0.3], DEFAULT_ZETA);
    expect(Math.hypot(re, im)).toBeLessThan(1e-9);
  });

  it('gives a bowed-plate level of acceleration at the antinode of the first resonance', () => {
    const r = new PlateResponse();
    r.settle([tone, null], DEFAULT_SOURCE, DEFAULT_ZETA);
    const g = effectiveAcceleration(r.amp, 0.5, 0.5, 0, 0);
    expect(g).toBeGreaterThan(2);
    expect(g).toBeLessThan(12);
    // Near the edge the (1,1) shape falls as sin(πx); off-resonant modes add a little.
    expect(effectiveAcceleration(r.amp, 0.02, 0.5, 0, 0) / g).toBeCloseTo(Math.sin(0.02 * Math.PI), 1);
  });

  it('two equal tones in antiphase cancel', () => {
    const r = new PlateResponse();
    const t = { f: 777, force: 0.4 };
    r.settle([t, t], DEFAULT_SOURCE, DEFAULT_ZETA);
    // Same frequency, phase difference π: U₂e^{iπ} = −U₁.
    for (const [x, y] of [
      [0.3, 0.6],
      [0.71, 0.2],
    ]) {
      expect(effectiveAcceleration(r.amp, x, y, Math.PI, 1)).toBeLessThan(1e-6);
      expect(effectiveAcceleration(r.amp, x, y, 0, 1)).toBeCloseTo(2 * effectiveAcceleration(r.amp, x, y, 0, 0) / Math.SQRT2, 6);
    }
  });

  it('a weaker drive gives a weaker field', () => {
    const a = new PlateResponse();
    const b = new PlateResponse();
    a.settle([{ f: 1333, force: 0.4 }, null], DEFAULT_SOURCE, DEFAULT_ZETA);
    b.settle([{ f: 1333, force: 0.2 }, null], DEFAULT_SOURCE, DEFAULT_ZETA);
    expect(effectiveAcceleration(b.amp, 0.4, 0.3, 0, 0)).toBeCloseTo(effectiveAcceleration(a.amp, 0.4, 0.3, 0, 0) / 2, 6);
  });

  it('relaxes toward the steady state at the free decay rate', () => {
    const r = new PlateResponse();
    const t = { f: modeFrequency(1, 1), force: DEFAULT_FORCE };
    const tau = 1 / (DEFAULT_ZETA * 2 * Math.PI * modeFrequency(1, 1));
    for (let i = 0; i < 100; i++) r.step(tau / 100, [t, null], DEFAULT_SOURCE, DEFAULT_ZETA);
    const target = Math.hypot(...steadyAcceleration(1, 1, t, DEFAULT_SOURCE, DEFAULT_ZETA));
    const got = Math.hypot(r.amp[0], r.amp[1]);
    expect(got / target).toBeCloseTo(1 - Math.exp(-1), 3);
  });

  it('the resonant degenerate modes carry most of the response at 1333 Hz', () => {
    const r = new PlateResponse();
    r.settle([{ f: modeFrequency(5, 5), force: DEFAULT_FORCE }, null], DEFAULT_SOURCE, DEFAULT_ZETA);
    const share = dominantModes(r.amp, 144)
      .filter(({ m, n }) => m * m + n * n === 50)
      .reduce((s, d) => s + d.share, 0);
    expect(share).toBeGreaterThan(0.75);
  });

  it('the source decides which of the coinciding modes sound', () => {
    // (5,5) has a near-node at the default source, so it barely takes part there.
    const r = new PlateResponse();
    r.settle([{ f: modeFrequency(5, 5), force: DEFAULT_FORCE }, null], DEFAULT_SOURCE, DEFAULT_ZETA);
    const at = (m: number, n: number) => dominantModes(r.amp, 144).find((d) => d.m === m && d.n === n)!.share;
    expect(at(5, 5)).toBeLessThan(0.02);
    r.settle([{ f: modeFrequency(5, 5), force: DEFAULT_FORCE }, null], [0.1, 0.1], DEFAULT_ZETA);
    expect(at(5, 5)).toBeGreaterThan(0.1);
  });

  it('cross term fades between 3 and 8 Hz apart', () => {
    expect(crossWeight(440, 441)).toBe(1);
    expect(crossWeight(440, 460)).toBe(0);
    expect(crossWeight(440, 445.5)).toBeCloseTo(0.5, 6);
  });
});

describe('sand', () => {
  it('rests where the plate accelerates less than gravity', () => {
    expect(mobility(0.5)).toBe(0);
    expect(mobility(2)).toBe(1);
    expect(mobility(1)).toBeCloseTo(0.5, 6);
  });

  it('gathers where the vibration is weak (median Γ drops)', () => {
    const r = new PlateResponse();
    // A strong drive, so that most of the plate starts above 1 g.
    r.settle([{ f: modeFrequency(2, 3), force: 1 }, null], DEFAULT_SOURCE, DEFAULT_ZETA);
    // Sampled on a grid with bilinear lookup, as the GPU does with its field texture.
    const S = 129;
    const grid = new Float32Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) grid[j * S + i] = effectiveAcceleration(r.amp, i / (S - 1), j / (S - 1), 0, 0);
    const field = (x: number, y: number) => {
      const fx = Math.min(S - 1.001, Math.max(0, x * (S - 1)));
      const fy = Math.min(S - 1.001, Math.max(0, y * (S - 1)));
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      const tx = fx - i;
      const ty = fy - j;
      const a = grid[j * S + i] * (1 - tx) + grid[j * S + i + 1] * tx;
      const b = grid[(j + 1) * S + i] * (1 - tx) + grid[(j + 1) * S + i + 1] * tx;
      return a * (1 - ty) + b * ty;
    };
    const random = rng(7);
    const N = 600;
    const p = new Float32Array(2 * N);
    const v = new Float32Array(2 * N);
    for (let i = 0; i < 2 * N; i++) p[i] = random();
    const median = () => {
      const g: number[] = [];
      for (let i = 0; i < p.length; i += 2) g.push(field(p[i], p[i + 1]));
      g.sort((a, b) => a - b);
      return g[g.length >> 1];
    };
    const before = median();
    for (let s = 0; s < 120 * 8; s++) sandStep(p, v, field, random);
    const after = median();
    expect(after).toBeLessThan(before * 0.5);
    for (let i = 0; i < p.length; i++) expect(p[i] >= 0 && p[i] <= 1).toBe(true);
  });

  it('is reproducible from a seed', () => {
    const run = () => {
      const random = rng(42);
      const p = new Float32Array([0.3, 0.3, 0.6, 0.2]);
      const v = new Float32Array(4);
      for (let s = 0; s < 50; s++) sandStep(p, v, () => 2, random);
      return Array.from(p);
    };
    expect(run()).toEqual(run());
  });
});

describe('notes', () => {
  it('names A4 and the 1333 Hz resonance', () => {
    expect(nearestNote(440, 'en')).toEqual({ name: 'A₄', cents: 0 });
    const n = nearestNote(1333, 'ru');
    expect(n.name).toBe('ми₆');
    expect(n.cents).toBe(19);
  });

  it('uses g as the reference for the field', () => {
    expect(G).toBeCloseTo(9.80665, 5);
  });
});
