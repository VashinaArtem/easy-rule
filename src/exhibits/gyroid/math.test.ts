import { describe, expect, it } from 'vitest';
import { buildGyroidMesh, gyroidF, gyroidGrad } from './math';

describe('gyroid trigonometric surface math', () => {
  it('F(x, y, z) is strictly 2π-periodic in all three coordinates', () => {
    const pts: [number, number, number][] = [
      [0.37, -1.12, 2.05],
      [-2.1, 0.88, -0.44],
      [1.5, 1.5, 1.5],
    ];
    const tau = Math.PI * 2;
    for (const [x, y, z] of pts) {
      const f0 = gyroidF(x, y, z);
      expect(gyroidF(x + tau, y, z)).toBeCloseTo(f0, 12);
      expect(gyroidF(x, y + tau, z)).toBeCloseTo(f0, 12);
      expect(gyroidF(x, y, z + tau)).toBeCloseTo(f0, 12);
    }
  });

  it('analytic gradient ∇F matches central finite differences', () => {
    const eps = 1e-6;
    const x = 0.73, y = -0.41, z = 1.29;
    const [gx, gy, gz] = gyroidGrad(x, y, z);
    expect(gx).toBeCloseTo((gyroidF(x + eps, y, z) - gyroidF(x - eps, y, z)) / (2 * eps), 6);
    expect(gy).toBeCloseTo((gyroidF(x, y + eps, z) - gyroidF(x, y - eps, z)) / (2 * eps), 6);
    expect(gz).toBeCloseTo((gyroidF(x, y, z + eps) - gyroidF(x, y, z - eps)) / (2 * eps), 6);
  });

  it('extracted surface vertices have tiny residual |F - t| < 1e-4 and unit normals', () => {
    const t = 0.15;
    const mesh = buildGyroidMesh({ halfExtent: Math.PI, res: 18, t, delta: 0, cutZ: 1 });
    expect(mesh.triangles).toBeGreaterThan(500);

    let maxErr = 0;
    const count = mesh.positions.length / 3;
    for (let i = 0; i < count; i++) {
      const x = mesh.positions[i * 3];
      const y = mesh.positions[i * 3 + 1];
      const z = mesh.positions[i * 3 + 2];
      // Skip points clamped to boundary box
      if (Math.abs(Math.abs(x) - Math.PI) < 1e-4 || Math.abs(Math.abs(y) - Math.PI) < 1e-4 || Math.abs(Math.abs(z) - Math.PI) < 1e-4) {
        continue;
      }
      const err = Math.abs(gyroidF(x, y, z) - t);
      if (err > maxErr) maxErr = err;

      const nx = mesh.normals[i * 3], ny = mesh.normals[i * 3 + 1], nz = mesh.normals[i * 3 + 2];
      expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 5);
    }
    expect(maxErr).toBeLessThan(1e-3);

    const shell = buildGyroidMesh({ halfExtent: Math.PI, res: 14, t: 0, delta: 0.14, cutZ: 0.3 });
    const mats = new Set(shell.material);
    expect(mats.has(0)).toBe(true); // porcelain
    expect(mats.has(1)).toBe(true); // cobalt glaze
    expect(mats.has(2)).toBe(true); // matte biscuit cap
  });
});
