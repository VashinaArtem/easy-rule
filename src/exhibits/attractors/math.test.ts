import { describe, expect, it } from 'vitest';
import { PRESETS, asinhTone, estimateLyapunov, measureCoverage, stepMap } from './math';

describe('Clifford and de Jong attractors math', () => {
  it('simultaneous map matches reference sequences', () => {
    const [x1, y1] = stepMap(0.5, -0.3, { family: 'clifford', a: -1.4, b: 1.6, c: 1.0, d: 0.7 });
    expect(x1).toBeCloseTo(Math.sin(-1.4 * -0.3) + 1.0 * Math.cos(-1.4 * 0.5), 12);
    expect(y1).toBeCloseTo(Math.sin(1.6 * 0.5) + 0.7 * Math.cos(1.6 * -0.3), 12);

    const [dx1, dy1] = stepMap(0.5, -0.3, { family: 'dejong', a: 1.4, b: -2.3, c: 2.4, d: -2.1 });
    expect(dx1).toBeCloseTo(Math.sin(1.4 * -0.3) - Math.cos(-2.3 * 0.5), 12);
    expect(dy1).toBeCloseTo(Math.sin(2.4 * 0.5) - Math.cos(-2.1 * -0.3), 12);
  });

  it('all curated presets are chaotic (Lyapunov > 0) and fill > 8% of the canvas', () => {
    for (const p of PRESETS) {
      expect(estimateLyapunov(p)).toBeGreaterThan(0);
      expect(measureCoverage(p)).toBeGreaterThan(0.08);
    }
  });

  it('asinhTone is monotone, fixed-reference, and preserves delicate low-density structure', () => {
    const low = asinhTone(0.3);
    const mid = asinhTone(3.0);
    const high = asinhTone(20.0);
    expect(low).toBeGreaterThan(0.05);
    expect(mid).toBeGreaterThan(low);
    expect(high).toBeGreaterThan(mid);
    expect(high).toBeLessThanOrEqual(1);
  });
});
