import { describe, expect, it } from 'vitest';
import { PRESETS, diffuseDecayCPU, gaussian3x3Weights, stepAgentCPU } from './math';

describe('physarum living network math', () => {
  it('Gaussian diffusion preserves constant fields and decays strictly exponentially as exp(-λ·dt)', () => {
    const N = 32;
    const w = gaussian3x3Weights(N, 0.0002, 1 / 60);
    expect(w.center + 4 * w.axis + 4 * w.diag).toBeCloseTo(1, 12);

    const constant = new Float32Array(N * N).fill(3.5);
    const tau = 1.6;
    const dt = 1 / 60;
    const next = diffuseDecayCPU(constant, N, 0.0002, tau, dt);
    const expected = 3.5 * Math.exp(-dt / tau);
    for (let i = 0; i < next.length; i++) {
      expect(next[i]).toBeCloseTo(expected, 5);
    }
  });

  it('sensors steer toward stronger lateral trail and keep course when forward is strongest', () => {
    const N = 64;
    const p = PRESETS[0];
    const dt = 1 / 60;
    const beta = (p.turnAngleDeg * Math.PI) / 180;

    // Trail brighter to the left (+y from (0.5, 0.5) facing +x)
    const trailLeft = new Float32Array(N * N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        trailLeft[y * N + x] = y / N;
      }
    }
    const turnedLeft = stepAgentCPU({ x: 0.5, y: 0.5, theta: 0 }, trailLeft, N, p, dt, () => 0.2);
    expect(turnedLeft.theta).toBeCloseTo(beta, 10);

    // Trail brighter straight ahead (+x)
    const trailFwd = new Float32Array(N * N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        trailFwd[y * N + x] = x / N;
      }
    }
    const straight = stepAgentCPU({ x: 0.5, y: 0.5, theta: 0 }, trailFwd, N, p, dt, () => 0.2);
    expect(straight.theta).toBeCloseTo(0, 10);

    // Equal lateral stronger than forward (symmetric around texel-center y = 0.5): uses seeded tie-breaker
    const trailTie = new Float32Array(N * N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        trailTie[y * N + x] = Math.abs((y + 0.5) / N - 0.5);
      }
    }
    const tiePos = stepAgentCPU({ x: 0.5, y: 0.5, theta: 0 }, trailTie, N, p, dt, () => 0.8);
    const tieNeg = stepAgentCPU({ x: 0.5, y: 0.5, theta: 0 }, trailTie, N, p, dt, () => 0.2);
    expect(tiePos.theta).toBeCloseTo(beta, 10);
    expect(tieNeg.theta).toBeCloseTo(-beta, 10);
  });
});
