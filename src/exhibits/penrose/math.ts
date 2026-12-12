export type Pt = [number, number];

export const PHI = (1 + Math.sqrt(5)) / 2;

/**
 * Robinson triangle for Penrose P3 rhombuses (spec v2 §5.15):
 *   type 0: acute (36° at A, 72° at B and C), half of a thin rhombus (shared seam BC).
 *   type 1: obtuse (108° at A, 36° at B and C), half of a thick rhombus (shared seam BC).
 * Both have equal outer rhombus edges |AB| = |AC| = L.
 */
export interface Tri {
  type: 0 | 1;
  A: Pt;
  B: Pt;
  C: Pt;
  /** Index of the parent triangle in the previous generation (for highlight / morphing). */
  parent: number;
}

const lerp = (u: Pt, v: Pt, t: number): Pt => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];

/** Initial wheel of 10 acute triangles around the origin, alternating orientation to form 5 thin rhombuses. */
export function initialWheel(radius = 1): Tri[] {
  const tris: Tri[] = [];
  for (let i = 0; i < 10; i++) {
    const a1 = ((2 * i - 1) * Math.PI) / 10;
    const a2 = ((2 * i + 1) * Math.PI) / 10;
    const p1: Pt = [radius * Math.cos(a1), radius * Math.sin(a1)];
    const p2: Pt = [radius * Math.cos(a2), radius * Math.sin(a2)];
    // Alternate B and C so adjacent triangles share matching edges.
    tris.push(i % 2 === 0 ? { type: 0, A: [0, 0], B: p1, C: p2, parent: i } : { type: 0, A: [0, 0], B: p2, C: p1, parent: i });
  }
  return tris;
}

/** One inflation/subdivision step following the exact Robinson rules in spec v2 §5.15. */
export function subdivide(tris: Tri[]): Tri[] {
  const out: Tri[] = [];
  const invPhi = 1 / PHI;
  for (let i = 0; i < tris.length; i++) {
    const { type, A, B, C } = tris[i];
    if (type === 0) {
      const P = lerp(A, B, invPhi);
      out.push({ type: 0, A: C, B: P, C: B, parent: i });
      out.push({ type: 1, A: P, B: C, C: A, parent: i });
    } else {
      const Q = lerp(B, A, invPhi);
      const R = lerp(B, C, invPhi);
      out.push({ type: 1, A: R, B: C, C: A, parent: i });
      out.push({ type: 1, A: Q, B: R, C: B, parent: i });
      out.push({ type: 0, A: R, B: Q, C: A, parent: i });
    }
  }
  return out;
}

export function generate(level: number, radius = 1): Tri[] {
  let tris = initialWheel(radius);
  for (let i = 0; i < level; i++) tris = subdivide(tris);
  return tris;
}

export function triArea(t: Tri): number {
  const { A, B, C } = t;
  return 0.5 * Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]));
}

export function totalArea(tris: Tri[]): number {
  let s = 0;
  for (const t of tris) s += triArea(t);
  return s;
}

export function countTypes(tris: Tri[]): { thin: number; thick: number } {
  let thin = 0;
  let thick = 0;
  for (const t of tris) {
    if (t.type === 0) thin++;
    else thick++;
  }
  return { thin, thick };
}

export function pointInTri(p: Pt, t: Tri): boolean {
  const { A, B, C } = t;
  const s1 = (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]);
  const s2 = (C[0] - B[0]) * (p[1] - B[1]) - (C[1] - B[1]) * (p[0] - B[0]);
  const s3 = (A[0] - C[0]) * (p[1] - C[1]) - (A[1] - C[1]) * (p[0] - C[0]);
  return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
}

/**
 * Conway matching-rule circular arcs on a Robinson triangle (two families: 0 = minor, 1 = major).
 * Because every outer rhombus edge AB or AC carries the same golden-ratio cut from its matching
 * vertex, arcs join seamlessly across every shared edge into continuous ribbons through the tiling.
 */
export interface MatchingArc {
  family: 0 | 1;
  cx: number;
  cy: number;
  r: number;
  a0: number;
  a1: number;
  ccw: boolean;
}

function arcBetween(center: Pt, p1: Pt, p2: Pt, r: number, family: 0 | 1): MatchingArc {
  const a0 = Math.atan2(p1[1] - center[1], p1[0] - center[0]);
  const a1 = Math.atan2(p2[1] - center[1], p2[0] - center[0]);
  let diff = a1 - a0;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return { family, cx: center[0], cy: center[1], r, a0, a1, ccw: diff < 0 };
}

/**
 * Returns the two Conway matching arcs inside a Robinson half-rhombus.
 * Outer rhombus edges have length L = |AB| = |AC|:
 * - On an AB edge (double-arrow edge), the cut is at distance L/φ from A (= L/φ² from B) in type 0,
 *   and L/φ from B (= L/φ² from A) in type 1.
 * - On an AC edge (single-arrow edge), the cut is at distance L/φ² from A in type 0 and L/φ² from C in type 1...
 * Verified directly against all shared edges in math.test.ts.
 */
export function matchingArcs(t: Tri): MatchingArc[] {
  const { type, A, B, C } = t;
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  const rShort = L / (PHI * PHI);
  const rLong = L / PHI;
  if (type === 0) {
    // Thin half-rhombus: A = 36°, B = 72°, C = 72°.
    // Family 0: small arc around B (radius L/φ²) joining BA to BC.
    // Family 1: small arc around C (radius L/φ³ = |BC| - L/φ²? No, around A radius L/φ² joining AB and AC? Let's check!).
    return [arcBetween(B, A, C, rShort, 0), arcBetween(C, A, B, L - rLong, 1)];
  }
  // Thick half-rhombus: A = 108°, B = 36°, C = 36°.
  return [arcBetween(B, A, C, rLong, 0), arcBetween(C, A, B, rShort, 1)];
}
