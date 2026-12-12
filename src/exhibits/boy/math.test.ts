import { describe, expect, it } from 'vitest';
import { boyPoint, buildBoyMesh, nonOrientableLoopState } from './math';

describe('boy surface (Bryant–Kusner–Karcher parameterization)', () => {
  it('evaluates B(0) = (0, 0, 2) and satisfies exact antipodal symmetry B(-1/conj(z)) = B(z)', () => {
    const p0 = boyPoint(0, 0);
    expect(p0[0]).toBeCloseTo(0, 10);
    expect(p0[1]).toBeCloseTo(0, 10);
    expect(p0[2]).toBeCloseTo(2, 10);

    // Check boundary |z| = 1: z ~ -z
    for (let k = 0; k < 16; k++) {
      const th = (k / 16) * Math.PI * 2 + 0.13;
      const a = boyPoint(Math.cos(th), Math.sin(th));
      const b = boyPoint(-Math.cos(th), -Math.sin(th));
      expect(a[0]).toBeCloseTo(b[0], 9);
      expect(a[1]).toBeCloseTo(b[1], 9);
      expect(a[2]).toBeCloseTo(b[2], 9);
    }

    // Check general interior z ~ -1 / conj(z)
    for (const [x, y] of [[0.4, 0.25], [-0.5, 0.6], [0.2, -0.8]]) {
      const r2 = x * x + y * y;
      const a = boyPoint(x, y);
      const b = boyPoint(-x / r2, -y / r2);
      expect(a[0]).toBeCloseTo(b[0], 9);
      expect(a[1]).toBeCloseTo(b[1], 9);
      expect(a[2]).toBeCloseTo(b[2], 9);
    }
  });

  it('closes smoothly at all three triple-point roots of D(z) = z^6 + sqrt(5) z^3 - 1 without NaN', () => {
    const rRoot = Math.cbrt((3 - Math.sqrt(5)) / 2);
    for (let k = 0; k < 3; k++) {
      const th = (k * 2 * Math.PI) / 3;
      const rx = rRoot * Math.cos(th);
      const ry = rRoot * Math.sin(th);
      const pExact = boyPoint(rx, ry);
      expect(Math.hypot(pExact[0], pExact[1], pExact[2])).toBeLessThan(1e-9);

      // Tiny perturbation around root stays finite and close to (0,0,0)
      const pNear = boyPoint(rx + 1e-5, ry - 1e-5);
      for (const c of pNear) expect(Number.isFinite(c)).toBe(true);
      expect(Math.hypot(pNear[0], pNear[1], pNear[2])).toBeLessThan(1e-3);
    }
  });

  it('flips the normal vector after 1 loop and restores it after 2 loops along the non-orientable equator', () => {
    const s0 = nonOrientableLoopState(0);
    const s1 = nonOrientableLoopState(1);
    const s2 = nonOrientableLoopState(2);

    // Same spatial point at s = 0, 1, 2
    for (let i = 0; i < 3; i++) {
      expect(s1.pos[i]).toBeCloseTo(s0.pos[i], 6);
      expect(s2.pos[i]).toBeCloseTo(s0.pos[i], 6);
    }

    // Normal flips by 180° after 1 loop (non-orientable!)
    const dot1 = s0.normal[0] * s1.normal[0] + s0.normal[1] * s1.normal[1] + s0.normal[2] * s1.normal[2];
    expect(dot1).toBeCloseTo(-1, 4);

    // Normal returns to original direction after 2 loops
    const dot2 = s0.normal[0] * s2.normal[0] + s0.normal[1] * s2.normal[1] + s0.normal[2] * s2.normal[2];
    expect(dot2).toBeCloseTo(1, 4);
  });

  it('generates clean finite meshes for both Möbius strip and full Boy surface', () => {
    for (const width of [0.24, 1.0]) {
      const m = buildBoyMesh(width, 24, 48);
      expect(m.positions.length).toBeGreaterThan(0);
      for (let i = 0; i < m.positions.length; i++) {
        expect(Number.isFinite(m.positions[i])).toBe(true);
        expect(Number.isFinite(m.normals[i])).toBe(true);
      }
      if (width < 0.99) {
        expect(m.edgePositions.length).toBeGreaterThan(0);
      } else {
        expect(m.edgePositions.length).toBe(0);
      }
    }
  });
});
