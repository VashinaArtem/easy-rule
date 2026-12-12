import { describe, expect, it } from 'vitest';
import { countTypes, generate, initialWheel, matchingArcs, PHI, subdivide, totalArea, type Pt } from './math';

describe('Penrose P3 tiling', () => {
  it('conserves total area across subdivisions', () => {
    const t0 = initialWheel(1);
    const a0 = totalArea(t0);
    let tris = t0;
    for (let level = 1; level <= 5; level++) {
      tris = subdivide(tris);
      expect(totalArea(tris)).toBeCloseTo(a0, 10);
    }
  });

  it('follows the exact substitution matrix for triangle counts', () => {
    // Type 0 -> 1*type0 + 1*type1; Type 1 -> 1*type0 + 2*type1.
    let tris = initialWheel(1);
    let { thin, thick } = countTypes(tris);
    expect(thin).toBe(10);
    expect(thick).toBe(0);
    for (let level = 1; level <= 5; level++) {
      const nextThin = thin + thick;
      const nextThick = thin + 2 * thick;
      tris = subdivide(tris);
      const got = countTypes(tris);
      expect(got.thin).toBe(nextThin);
      expect(got.thick).toBe(nextThick);
      thin = nextThin;
      thick = nextThick;
    }
    // Ratio of thick to thin converges to φ.
    expect(thick / thin).toBeCloseTo(PHI, 2);
  });

  it('has matching Conway arc endpoints across every shared edge', () => {
    const tris = generate(4, 1);
    // Map each undirected edge (by quantized endpoints) to the arc intersection points on it.
    const keyPt = (p: Pt) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`;
    const edgeKey = (a: Pt, b: Pt) => {
      const ka = keyPt(a);
      const kb = keyPt(b);
      return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    };
    const onEdge = new Map<string, { family: number; pt: Pt }[][]>();
    const ptOnSeg = (p: Pt, a: Pt, b: Pt) => {
      const abx = b[0] - a[0];
      const aby = b[1] - a[1];
      const l2 = abx * abx + aby * aby;
      const t = ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / l2;
      if (t < 1e-4 || t > 1 - 1e-4) return false;
      const dx = a[0] + abx * t - p[0];
      const dy = a[1] + aby * t - p[1];
      return Math.hypot(dx, dy) < 1e-4;
    };

    for (const t of tris) {
      const arcs = matchingArcs(t);
      const endpoints: { family: number; pt: Pt }[] = [];
      for (const arc of arcs) {
        endpoints.push({ family: arc.family, pt: [arc.cx + arc.r * Math.cos(arc.a0), arc.cy + arc.r * Math.sin(arc.a0)] });
        endpoints.push({ family: arc.family, pt: [arc.cx + arc.r * Math.cos(arc.a1), arc.cy + arc.r * Math.sin(arc.a1)] });
      }
      const edges: [Pt, Pt][] = [
        [t.A, t.B],
        [t.A, t.C],
        [t.B, t.C],
      ];
      for (const [u, v] of edges) {
        const hits = endpoints.filter((e) => ptOnSeg(e.pt, u, v));
        const k = edgeKey(u, v);
        const list = onEdge.get(k) ?? [];
        list.push(hits);
        onEdge.set(k, list);
      }
    }

    let sharedChecked = 0;
    for (const list of onEdge.values()) {
      if (list.length !== 2) continue;
      sharedChecked++;
      const [h1, h2] = list;
      expect(h1.length).toBe(h2.length);
      for (const a of h1) {
        const match = h2.find((b) => b.family === a.family && Math.hypot(a.pt[0] - b.pt[0], a.pt[1] - b.pt[1]) < 1e-4);
        expect(match).toBeDefined();
      }
    }
    expect(sharedChecked).toBeGreaterThan(200);
  });
});
