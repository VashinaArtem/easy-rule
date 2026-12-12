import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  descartesResidual,
  generateGasket,
  reflectCircle,
  tangencyError,
  type Viewport,
} from './math';

const FULL_VP: Viewport = { cx: 0, cy: 0, halfW: 1.2, halfH: 1.2, minRadius: 0.004 };

describe('apollonian gasket math', () => {
  it('every preset satisfies Descartes theorem and pairwise tangency', () => {
    for (const p of PRESETS) {
      const q = p.build();
      expect(descartesResidual(q)).toBeLessThan(1e-9);
      for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
          expect(tangencyError(q[i], q[j])).toBeLessThan(1e-9);
        }
      }
    }
  });

  it('Descartes reflection preserves tangency and stays inside the outer disk', () => {
    for (const p of PRESETS) {
      const q = p.build();
      for (let i = 0; i < 4; i++) {
        const c1 = q[(i + 1) % 4];
        const c2 = q[(i + 2) % 4];
        const c3 = q[(i + 3) % 4];
        const n = reflectCircle(c1, c2, c3, q[i], 1);
        expect(n.b).toBeGreaterThan(0);
        expect(descartesResidual([c1, c2, c3, n])).toBeLessThan(1e-7);
        expect(tangencyError(n, c1)).toBeLessThan(1e-7);
        expect(tangencyError(n, c2)).toBeLessThan(1e-7);
        expect(tangencyError(n, c3)).toBeLessThan(1e-7);
        expect(Math.hypot(n.x, n.y) + n.r).toBeLessThanOrEqual(1 + 1e-6);
      }
    }
  });

  it('produces no duplicates and keeps all generated circles inside the outer circle', () => {
    const integerPreset = PRESETS.find((p) => p.id === 'integer')!;
    const circles = generateGasket(integerPreset, { maxGen: 5, viewport: FULL_VP });
    expect(circles.length).toBeGreaterThan(100);
    for (const c of circles) {
      if (c.b > 0) {
        expect(Math.hypot(c.x, c.y) + c.r).toBeLessThanOrEqual(1 + 1e-3);
      }
      expect(Number.isInteger(c.label)).toBe(true);
    }
    // Check no two circles overlap in center and radius
    for (let i = 0; i < Math.min(circles.length, 200); i++) {
      for (let j = i + 1; j < Math.min(circles.length, 200); j++) {
        const a = circles[i];
        const b = circles[j];
        const sameCenter = Math.hypot(a.x - b.x, a.y - b.y) < 1e-4;
        const sameRadius = Math.abs(a.r - b.r) < 1e-4;
        expect(sameCenter && sameRadius).toBe(false);
      }
    }
  });
});
