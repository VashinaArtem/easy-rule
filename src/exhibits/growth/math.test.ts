import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PARAMS,
  computeEnergy,
  computeForces,
  countSelfIntersections,
  createLoop,
  stepGrowth,
  subdivideEdges,
} from './math';

describe('differential growth math', () => {
  it('negative gradient -∇E matches central finite differences for all energy terms', () => {
    const st = createLoop('clover', 20, 0.25, 42);
    // Bring a couple points close enough to trigger repulsion and stretch one out to test containment
    st.x[0] *= 1.15;
    st.y[3] += 0.05;
    const p = { ...DEFAULT_PARAMS, repelRadius: 0.16, boundRadius: 0.28 };

    const n = st.x.length;
    const fx = new Float64Array(n);
    const fy = new Float64Array(n);
    computeForces(st, p, fx, fy);

    const eps = 1e-6;
    for (let i = 0; i < n; i++) {
      const ox = st.x[i];
      st.x[i] = ox + eps;
      const exPlus = computeEnergy(st, p);
      st.x[i] = ox - eps;
      const exMinus = computeEnergy(st, p);
      st.x[i] = ox;
      const numFx = -(exPlus - exMinus) / (2 * eps);
      expect(fx[i]).toBeCloseTo(numFx, 4);

      const oy = st.y[i];
      st.y[i] = oy + eps;
      const eyPlus = computeEnergy(st, p);
      st.y[i] = oy - eps;
      const eyMinus = computeEnergy(st, p);
      st.y[i] = oy;
      const numFy = -(eyPlus - eyMinus) / (2 * eps);
      expect(fy[i]).toBeCloseTo(numFy, 4);
    }
  });

  it('subdivision preserves exact total rest length and polyline perimeter', () => {
    const st = createLoop('circle', 24, 0.3, 7);
    const sumRestBefore = st.rest.reduce((a, b) => a + b, 0);
    const perimBefore = st.x.reduce((acc, _, i) => {
      const j = (i + 1) % st.x.length;
      return acc + Math.hypot(st.x[j] - st.x[i], st.y[j] - st.y[i]);
    }, 0);

    const splits = subdivideEdges(st, { ...DEFAULT_PARAMS, targetStep: 0.025 });
    expect(splits).toBeGreaterThan(0);

    const sumRestAfter = st.rest.reduce((a, b) => a + b, 0);
    const perimAfter = st.x.reduce((acc, _, i) => {
      const j = (i + 1) % st.x.length;
      return acc + Math.hypot(st.x[j] - st.x[i], st.y[j] - st.y[i]);
    }, 0);

    expect(sumRestAfter).toBeCloseTo(sumRestBefore, 12);
    expect(perimAfter).toBeCloseTo(perimBefore, 12);
  });

  it('grows smoothly without self-intersections from a circle', () => {
    const st = createLoop('circle', 40, 0.22, 99);
    for (let k = 0; k < 180; k++) {
      stepGrowth(st, DEFAULT_PARAMS, 0.025);
    }
    expect(st.x.length).toBeGreaterThan(80);
    expect(countSelfIntersections(st)).toBe(0);
  });
});
