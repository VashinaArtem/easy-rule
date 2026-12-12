import { describe, expect, it } from 'vitest';
import {
  advectScalar,
  combToothOffsets,
  createFluidGrid,
  divergenceL2,
  projectVelocity,
} from './math';

describe('2D incompressible Navier–Stokes solver math', () => {
  it('Hodge projection reduces velocity L2 divergence by at least 10×', () => {
    const n = 32;
    const grid = createFluidGrid(n);

    // Seed a strongly divergent velocity impulse inside the closed domain
    for (let y = 2; y < n - 2; y++) {
      for (let x = 2; x < n - 2; x++) {
        const rx = (x - n * 0.45) / 5;
        const ry = (y - n * 0.5) / 5;
        const g = Math.exp(-(rx * rx + ry * ry));
        grid.u[y * n + x] = rx * g * 2.5;
        grid.v[y * n + x] = ry * g * 2.5;
      }
    }

    const before = divergenceL2(grid.u, grid.v, n);
    expect(before).toBeGreaterThan(0.5);

    projectVelocity(grid, 160);
    const after = divergenceL2(grid.u, grid.v, n);

    expect(after).toBeLessThan(before / 10);
  });

  it('preserves a uniform dye field exactly under advection (no spurious decay)', () => {
    const n = 24;
    const grid = createFluidGrid(n);
    grid.dye.fill(0.75);

    // Divergent-free vortex velocity field
    for (let y = 1; y < n - 1; y++) {
      for (let x = 1; x < n - 1; x++) {
        const cx = x / n - 0.5;
        const cy = y / n - 0.5;
        const r2 = cx * cx + cy * cy;
        const env = Math.exp(-r2 * 18);
        grid.u[y * n + x] = -cy * env * 2;
        grid.v[y * n + x] = cx * env * 2;
      }
    }

    advectScalar(grid.dye, grid.dyeTmp, grid.u, grid.v, n, 0.02);
    for (let i = 0; i < grid.dyeTmp.length; i++) {
      expect(grid.dyeTmp[i]).toBeCloseTo(0.75, 10);
    }
  });

  it('generates symmetric perpendicular tooth offsets for the Ebru comb', () => {
    const teeth = combToothOffsets(1, 0, 7, 0.05);
    expect(teeth.length).toBe(7);
    expect(teeth[3][0]).toBeCloseTo(0, 10);
    expect(teeth[3][1]).toBeCloseTo(0, 10);
    expect(teeth[0][1]).toBeCloseTo(-teeth[6][1], 10);
  });
});
