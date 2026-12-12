import { describe, expect, it } from 'vitest';
import {
  hypercubeMaxW,
  hypersphereSliceRadius,
  rotationMatrix4D,
  sliceHypercube,
} from './math';

describe('4D slices math', () => {
  it('4D Givens rotation matrix is strictly orthogonal (R^T R = I)', () => {
    const R = rotationMatrix4D({ xw: 0.73, yw: -1.12, zw: 0.41 });
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        let dot = 0;
        for (let k = 0; k < 4; k++) dot += R[k * 4 + i] * R[k * 4 + j];
        expect(dot).toBeCloseTo(i === j ? 1 : 0, 12);
      }
    }
  });

  it('hypersphere slice matches analytic radius sqrt(1 - s^2) and vanishes outside |s| > 1', () => {
    expect(hypersphereSliceRadius(0)).toBeCloseTo(1, 12);
    expect(hypersphereSliceRadius(0.6)).toBeCloseTo(0.8, 12);
    expect(hypersphereSliceRadius(-0.8)).toBeCloseTo(0.6, 12);
    expect(hypersphereSliceRadius(1)).toBe(0);
    expect(hypersphereSliceRadius(1.2)).toBe(0);
  });

  it('unrotated hypercube slice at |s| < 1 is an exact unit 3D cube and vanishes for |s| > 1', () => {
    const cube = sliceHypercube({ xw: 0, yw: 0, zw: 0 }, 0.35);
    expect(cube.verts.length).toBe(8);
    expect(cube.faces.length).toBe(6);
    expect(cube.edges.length).toBe(12);
    for (const f of cube.faces) expect(f.verts.length).toBe(4);

    const empty = sliceHypercube({ xw: 0, yw: 0, zw: 0 }, 1.05);
    expect(empty.verts.length).toBe(0);
    expect(empty.faces.length).toBe(0);
  });

  it('rotated hypercube produces hexagonal prism / octahedral cross-sections and vanishes past maxW', () => {
    // Rotating in xw + yw produces hexagonal prism faces at s = 0
    const rot = { xw: Math.PI / 4, yw: Math.PI / 4, zw: 0 };
    const sl = sliceHypercube(rot, 0);
    expect(sl.faces.some((f) => f.verts.length === 6)).toBe(true);

    const maxW = hypercubeMaxW(rot);
    const outside = sliceHypercube(rot, maxW + 0.05);
    expect(outside.verts.length).toBe(0);
  });
});
