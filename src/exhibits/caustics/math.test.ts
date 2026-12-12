import { describe, expect, it } from 'vitest';
import {
  WATER_IOR,
  WATER_IOR_RGB,
  beerLambert,
  computeCausticEnergySum,
  createWaveField,
  floorHit,
  refractSnell,
  stepWaveField,
} from './math';

describe('water wave & Snell caustics math', () => {
  it('flat water produces uniform caustic intensity = 1.0 everywhere', () => {
    const n = 20;
    const flat = new Float64Array(n * n);
    const sun: [number, number, number] = [0.22, -0.15, -0.963];
    const stats = computeCausticEnergySum(flat, n, sun, 0.9);
    expect(stats.min).toBeCloseTo(1.0, 6);
    expect(stats.max).toBeCloseTo(1.0, 6);
    expect(stats.totalFlux).toBeCloseTo(stats.flatFlux, 6);
  });

  it('Snell refraction satisfies n1 sin(theta1) = n2 sin(theta2) and dispersion separates R/G/B rays', () => {
    const theta1 = 0.55;
    const I: [number, number, number] = [Math.sin(theta1), 0, -Math.cos(theta1)];
    const N: [number, number, number] = [0, 0, 1];
    const T = refractSnell(I, N, WATER_IOR);
    const sinTheta2 = Math.hypot(T[0], T[1]);
    expect(sinTheta2 * WATER_IOR).toBeCloseTo(Math.sin(theta1), 10);

    // Higher refractive index (blue) bends closer to the normal than red
    const hitR = floorHit(0.5, 0.5, 0, 0, 0, I, 1.0, WATER_IOR_RGB[0]);
    const hitB = floorHit(0.5, 0.5, 0, 0, 0, I, 1.0, WATER_IOR_RGB[2]);
    expect(hitR[0]).toBeGreaterThan(hitB[0]);
  });

  it('wave equation remains bounded under CFL condition and depth modulates caustic focusing', () => {
    const field = createWaveField(32);
    // Drop a smooth Gaussian ripple in the center
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const rx = (x - 16) / 3.2;
        const ry = (y - 16) / 3.2;
        const g = 0.008 * Math.exp(-(rx * rx + ry * ry));
        field.h[y * 32 + x] = g;
        field.prev[y * 32 + x] = g;
      }
    }

    for (let s = 0; s < 30; s++) {
      stepWaveField(field, 0.5, 0.03, 1 / 31, 0.4);
    }
    let maxAbs = 0;
    for (let i = 0; i < field.h.length; i++) {
      expect(Number.isFinite(field.h[i])).toBe(true);
      maxAbs = Math.max(maxAbs, Math.abs(field.h[i]));
    }
    expect(maxAbs).toBeLessThan(0.05);

    const sun: [number, number, number] = [0, 0, -1];
    const shallow = computeCausticEnergySum(field.h, 32, sun, 0.35);
    const deep = computeCausticEnergySum(field.h, 32, sun, 1.4);
    // Deeper water produces stronger caustic focusing peaks than shallow water for gentle waves
    expect(deep.max).toBeGreaterThan(shallow.max);
    // Energy is conserved on the refracted floor
    expect(deep.totalFlux).toBeCloseTo(deep.flatFlux, 4);

    // Beer–Lambert absorbs red faster than green/blue
    const [tR, tG, tB] = beerLambert(1.2);
    expect(tR).toBeLessThan(tG);
    expect(tG).toBeLessThan(tB);
  });
});
