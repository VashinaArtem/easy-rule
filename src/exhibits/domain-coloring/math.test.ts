import { describe, expect, it } from 'vitest';
import { evalDomain, oklchDomainColor, windingNumber } from './math';

describe('domain coloring math', () => {
  it('z and 1/z have opposite winding numbers (+1 and -1)', () => {
    const wZ = windingNumber('rational', [{ x: 0, y: 0 }], []);
    const wInv = windingNumber('rational', [], [{ x: 0, y: 0 }]);
    expect(wZ).toBeCloseTo(1, 6);
    expect(wInv).toBeCloseTo(-1, 6);
  });

  it('|z| = 1 has uniform OKLCH lightness and stays strictly inside sRGB gamut for all hues', () => {
    const first = oklchDomainColor(0, 0);
    for (let i = 0; i < 360; i++) {
      const theta = (i / 360) * Math.PI * 2;
      const ev = evalDomain(Math.cos(theta), Math.sin(theta), 'rational', [{ x: 0, y: 0 }], []);
      expect(ev.logAbs).toBeCloseTo(0, 10);
      const col = oklchDomainColor(ev.logAbs, ev.arg);
      expect(col.L).toBeCloseTo(first.L, 10);
      expect(col.C).toBeCloseTo(first.C, 10);
      // Strictly inside linear sRGB [0, 1] without gamut clipping
      expect(col.r).toBeGreaterThanOrEqual(0);
      expect(col.r).toBeLessThanOrEqual(1);
      expect(col.g).toBeGreaterThanOrEqual(0);
      expect(col.g).toBeLessThanOrEqual(1);
      expect(col.b).toBeGreaterThanOrEqual(0);
      expect(col.b).toBeLessThanOrEqual(1);
    }
  });

  it('coincident zero and pole cancel identically everywhere', () => {
    const p = { x: 0.3, y: -0.4 };
    const w = windingNumber('rational', [p], [p], p.x, p.y, 0.5);
    expect(w).toBeCloseTo(0, 6);
    const ev = evalDomain(1.2, -0.7, 'rational', [p], [p]);
    expect(ev.logAbs).toBeCloseTo(0, 10);
    expect(ev.arg).toBeCloseTo(0, 10);
    // Point itself is removable, not a singularity after cancellation
    const atP = evalDomain(p.x, p.y, 'rational', [p], [p]);
    expect(atP.singular).toBe(false);
    expect(atP.logAbs).toBeCloseTo(0, 10);
  });

  it('sin(z) and exp(z) evaluate without overflow at large |z|', () => {
    const e = evalDomain(50, 3, 'exp', [], []);
    expect(Number.isFinite(e.logAbs)).toBe(true);
    expect(e.logAbs).toBeCloseTo(50, 8);
    const s = evalDomain(1.2, 40, 'sin', [], []);
    expect(Number.isFinite(s.logAbs)).toBe(true);
    expect(s.logAbs).toBeCloseTo(40 - Math.LN2, 6);
  });
});
