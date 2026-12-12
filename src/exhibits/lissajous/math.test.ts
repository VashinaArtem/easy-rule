import { describe, expect, it } from 'vitest';
import { gcd, integerPeriod, lissajousPoint, sampleArc } from './math';

describe('Lissajous figures', () => {
  it('computes gcd and exact periods for integer ratios', () => {
    expect(gcd(6, 9)).toBe(3);
    expect(integerPeriod(2, 3, 1)).toBe(1);
    expect(integerPeriod(4, 6, 1)).toBeCloseTo(0.5, 12);
  });

  it('closes exactly after one integer period', () => {
    for (const [kx, ky, phi] of [
      [1, 2, 0.4],
      [2, 3, 1.1],
      [3, 5, 0.7],
      [4, 6, 0.9],
    ]) {
      const T = integerPeriod(kx, ky, 1);
      const a = lissajousPoint(0, kx, ky, phi);
      const b = lissajousPoint(T, kx, ky, phi);
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1e-12);
    }
  });

  it('traces a unit circle when A = B = 1, fx = fy, and phi = pi/2', () => {
    for (let i = 0; i < 64; i++) {
      const [x, y] = lissajousPoint(i / 64, 3, 3, Math.PI / 2, 1, 1);
      expect(Math.hypot(x, y)).toBeCloseTo(1, 12);
    }
  });

  it('samples arcs with bounded chord length independent of step size', () => {
    const a = sampleArc(0, 0.2, 3, 5, 0.5, 1, 1, 0.03);
    expect(a.length).toBeGreaterThan(50);
    for (let i = 1; i < a.length; i++) {
      const d = Math.hypot(a[i].x - a[i - 1].x, a[i].y - a[i - 1].y);
      expect(d).toBeLessThanOrEqual(0.031);
    }
  });
});
