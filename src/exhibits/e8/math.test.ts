import { describe, expect, it } from 'vitest';
import {
  applyGivens8,
  applyMat8,
  buildCoxeterFrame,
  dot8,
  getE8System,
  identity8,
  mul8,
  reflectRaw,
} from './math';

describe('E8 root system and Coxeter plane math', () => {
  const sys = getE8System();

  it('has 240 roots with norm^2 = 2, degree 56, and 6720 edges', () => {
    expect(sys.roots.length).toBe(240);
    for (const r of sys.roots) {
      expect(dot8(r, r)).toBeCloseTo(2, 12);
    }
    expect(sys.edges.length).toBe(6720);
    for (const nbrs of sys.neighbors) {
      expect(nbrs.length).toBe(56);
    }
  });

  it('is strictly closed under Weyl reflections', () => {
    const keySet = new Set(sys.rawRoots.map((r) => r.join(',')));
    for (const alpha of sys.simpleRaw) {
      for (const v of sys.rawRoots) {
        const refl = reflectRaw(v, alpha);
        expect(keySet.has(refl.join(','))).toBe(true);
      }
    }
  });

  it('Coxeter element satisfies C^30 = I and projects roots onto 30-fold Coxeter plane', () => {
    let pow = identity8();
    for (let k = 0; k < 30; k++) pow = mul8(pow, sys.coxeterMatrix);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        expect(pow[r * 8 + c]).toBeCloseTo(r === c ? 1 : 0, 10);
      }
    }

    // Orthonormality of Coxeter basis [u, v]
    expect(dot8(sys.coxeterU, sys.coxeterU)).toBeCloseTo(1, 12);
    expect(dot8(sys.coxeterV, sys.coxeterV)).toBeCloseTo(1, 12);
    expect(dot8(sys.coxeterU, sys.coxeterV)).toBeCloseTo(0, 12);

    // C acts on the Coxeter plane as an exact rotation by 2π/30 (12°)
    const Cu = applyMat8(sys.coxeterMatrix, sys.coxeterU);
    expect(dot8(Cu, sys.coxeterU)).toBeCloseTo(Math.cos((2 * Math.PI) / 30), 10);
    expect(Math.abs(dot8(Cu, sys.coxeterV))).toBeCloseTo(Math.sin((2 * Math.PI) / 30), 10);
  });

  it('8D Givens rotations and Coxeter frame remain strictly orthogonal (R^T R = I)', () => {
    let R = buildCoxeterFrame(sys);
    R = applyGivens8(R, 0, 2, 0.73);
    R = applyGivens8(R, 1, 5, -1.18);
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        let dot = 0;
        for (let k = 0; k < 8; k++) dot += R[i * 8 + k] * R[j * 8 + k];
        expect(dot).toBeCloseTo(i === j ? 1 : 0, 12);
      }
    }
  });
});
