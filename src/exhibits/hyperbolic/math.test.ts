import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  applyMobius,
  composeMobius,
  foldToFundamental,
  hyperbolicDistance,
  invertMobius,
  tilingGeometry,
} from './math';

describe('hyperbolic Poincaré disk math', () => {
  it('geodesic circle is strictly orthogonal to the unit disk and matches spec vertex radius', () => {
    for (const pr of PRESETS) {
      const g = tilingGeometry(pr.p, pr.q);
      // Orthogonality to |z|=1: c² - R² = 1
      expect(g.c * g.c - g.R * g.R).toBeCloseTo(1, 12);
      // Vertex B = (r cos(π/p), r sin(π/p)) lies on circle (c, R)
      const bx = g.vertexRadius * Math.cos(Math.PI / pr.p);
      const by = g.vertexRadius * Math.sin(Math.PI / pr.p);
      expect(Math.hypot(bx - g.c, by)).toBeCloseTo(g.R, 12);
    }
  });

  it('Möbius transformations preserve hyperbolic distance and compose cleanly', () => {
    const m1 = { ax: 0.42, ay: -0.31, theta: 0.7 };
    const m2 = { ax: -0.25, ay: 0.53, theta: -1.1 };
    const u = { x: 0.2, y: -0.4 };
    const v = { x: -0.5, y: 0.35 };

    const dBefore = hyperbolicDistance(u, v);
    const u1 = applyMobius(m1, u);
    const v1 = applyMobius(m1, v);
    expect(hyperbolicDistance(u1, v1)).toBeCloseTo(dBefore, 10);

    const comp = composeMobius(m2, m1);
    const viaSeq = applyMobius(m2, applyMobius(m1, u));
    const viaComp = applyMobius(comp, u);
    expect(viaComp.x).toBeCloseTo(viaSeq.x, 10);
    expect(viaComp.y).toBeCloseTo(viaSeq.y, 10);

    const inv = invertMobius(m1);
    const back = applyMobius(inv, u1);
    expect(back.x).toBeCloseTo(u.x, 10);
    expect(back.y).toBeCloseTo(u.y, 10);
  });

  it('folding recovers exact p-gon center inside the disk without holes', () => {
    const g = tilingGeometry(7, 3);
    const pt = { x: 0.62, y: 0.28 };
    const { folded, tileCenter } = foldToFundamental(pt, g);
    // Folded point lies inside fundamental triangle
    expect(folded.y).toBeGreaterThanOrEqual(-1e-9);
    expect(Math.hypot(folded.x - g.c, folded.y)).toBeGreaterThanOrEqual(g.R - 1e-9);
    // Distance from pt to its tileCenter is strictly less than vertexRadius (in hyperbolic metric)
    const dToCenter = hyperbolicDistance(pt, tileCenter);
    const rHyp = hyperbolicDistance({ x: 0, y: 0 }, { x: g.vertexRadius, y: 0 });
    expect(dToCenter).toBeLessThanOrEqual(rHyp + 1e-9);
  });
});
