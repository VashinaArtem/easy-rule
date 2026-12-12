import { describe, expect, it } from 'vitest';
import {
  BLINKER_PATTERN,
  DEFAULT_PARTICLE_PARAMS,
  GLIDER_PATTERN,
  ORBIUM_PARAMS,
  buildLeniaKernel,
  computeParticleVelocities,
  createConway,
  createLenia,
  createParticleLenia,
  evalParticleEnergyAt,
  stampPattern,
  stepConway,
  stepLenia,
  stepParticleLenia,
} from './math';

describe('artificial life (Conway, Lenia, Particle Lenia) math', () => {
  it('Conway blinker oscillates with period 2 and glider translates (+1, +1) every 4 steps', () => {
    const b = createConway(16, 16);
    stampPattern(b, 6, 8, BLINKER_PATTERN);
    const snap0 = Array.from(b.cells);
    stepConway(b);
    expect(Array.from(b.cells)).not.toEqual(snap0);
    stepConway(b);
    expect(Array.from(b.cells)).toEqual(snap0);

    const g = createConway(16, 16);
    stampPattern(g, 2, 2, GLIDER_PATTERN);
    for (let i = 0; i < 4; i++) stepConway(g);
    const expected = createConway(16, 16);
    stampPattern(expected, 3, 3, GLIDER_PATTERN);
    expect(Array.from(g.cells)).toEqual(Array.from(expected.cells));
  });

  it('Lenia kernel normalizes to 1, bounds stay in [0, 1], and Orbium lives >= 600 steps', () => {
    const k = buildLeniaKernel(ORBIUM_PARAMS.size, ORBIUM_PARAMS.R);
    expect(k.sum).toBeCloseTo(1, 5);

    const st = createLenia(ORBIUM_PARAMS);
    let mass = 0;
    for (let i = 0; i < 600; i++) {
      mass = stepLenia(st, ORBIUM_PARAMS);
    }
    // Orbium remains alive (non-zero bounded mass) after 600 steps (~60s at 10 steps/s)
    expect(mass).toBeGreaterThan(20);
    expect(mass).toBeLessThan(st.size * st.size * 0.4);
    for (let i = 0; i < st.grid.length; i++) {
      expect(st.grid[i]).toBeGreaterThanOrEqual(0);
      expect(st.grid[i]).toBeLessThanOrEqual(1);
    }
  });

  it('Particle Lenia analytic velocity -grad[R - G(U)] matches central finite differences and preserves particle count', () => {
    const st = createParticleLenia(40, 77);
    const vx = new Float64Array(st.n);
    const vy = new Float64Array(st.n);
    computeParticleVelocities(st, DEFAULT_PARTICLE_PARAMS, vx, vy);

    const eps = 1e-6;
    for (let i = 0; i < 15; i++) {
      const exPlus = evalParticleEnergyAt(st, DEFAULT_PARTICLE_PARAMS, st.x[i] + eps, st.y[i], i).E;
      const exMinus = evalParticleEnergyAt(st, DEFAULT_PARTICLE_PARAMS, st.x[i] - eps, st.y[i], i).E;
      const numVx = -(exPlus - exMinus) / (2 * eps);
      expect(vx[i]).toBeCloseTo(numVx, 5);

      const eyPlus = evalParticleEnergyAt(st, DEFAULT_PARTICLE_PARAMS, st.x[i], st.y[i] + eps, i).E;
      const eyMinus = evalParticleEnergyAt(st, DEFAULT_PARTICLE_PARAMS, st.x[i], st.y[i] - eps, i).E;
      const numVy = -(eyPlus - eyMinus) / (2 * eps);
      expect(vy[i]).toBeCloseTo(numVy, 5);
    }

    // 200-particle stability over 120 steps (preserves count & finite coordinates)
    const full = createParticleLenia(200, 2026);
    const fvx = new Float64Array(full.n);
    const fvy = new Float64Array(full.n);
    for (let s = 0; s < 120; s++) stepParticleLenia(full, DEFAULT_PARTICLE_PARAMS, fvx, fvy);
    expect(full.x.length).toBe(200);
    for (let i = 0; i < full.n; i++) {
      expect(Number.isFinite(full.x[i])).toBe(true);
      expect(Number.isFinite(full.y[i])).toBe(true);
    }
  });
});
