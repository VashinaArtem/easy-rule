export interface Circle {
  /** Oriented curvature b = 1/r (negative for enclosing outer circle). */
  b: number;
  /** Center x in unit-disk coordinates. */
  x: number;
  /** Center y in unit-disk coordinates. */
  y: number;
  /** Radius = 1/|b|. */
  r: number;
  /** Generation depth (0 for initial quadruple). */
  gen: number;
  /** Integer label curvature if the preset is integral (b * labelScale). */
  label: number | null;
}

export interface PresetSpec {
  id: 'integer' | 'symmetric' | 'crescent' | 'asymmetric';
  name: { ru: string; en: string };
  note: { ru: string; en: string };
  /** Exact integer curvatures (b0, b1, b2, b3) if integral, else null. */
  integerQuad: readonly [number, number, number, number] | null;
  build: () => [Circle, Circle, Circle, Circle];
}

/**
 * Given three mutually tangent circles (c0, c1, c2) with oriented curvatures,
 * compute the two Descartes solutions for a fourth tangent circle.
 */
export function descartesSolutions(c0: Circle, c1: Circle, c2: Circle): [Circle, Circle] {
  const bSum = c0.b + c1.b + c2.b;
  const disc = Math.max(0, c0.b * c1.b + c1.b * c2.b + c2.b * c0.b);
  const rootB = 2 * Math.sqrt(disc);

  // Complex products bz_i = b_i * (x_i + i y_i)
  const w0x = c0.b * c0.x, w0y = c0.b * c0.y;
  const w1x = c1.b * c1.x, w1y = c1.b * c1.y;
  const w2x = c2.b * c2.x, w2y = c2.b * c2.y;

  const wSumX = w0x + w1x + w2x;
  const wSumY = w0y + w1y + w2y;

  // w0*w1 + w1*w2 + w2*w0
  const pX =
    (w0x * w1x - w0y * w1y) +
    (w1x * w2x - w1y * w2y) +
    (w2x * w0x - w2y * w0y);
  const pY =
    (w0x * w1y + w0y * w1x) +
    (w1x * w2y + w1y * w2x) +
    (w2x * w0y + w2y * w0x);

  // Principal complex square root of (pX + i pY)
  const mag = Math.hypot(pX, pY);
  const sr = Math.sqrt(Math.max(0, (mag + pX) * 0.5));
  const si = (pY >= 0 ? 1 : -1) * Math.sqrt(Math.max(0, (mag - pX) * 0.5));

  const make = (b: number, wx: number, wy: number): Circle => ({
    b,
    x: wx / b,
    y: wy / b,
    r: 1 / Math.abs(b),
    gen: 0,
    label: null,
  });

  // Match sign pairing between b± and w± by checking tangency to c0, c1, c2
  const bPlus = bSum + rootB;
  const bMinus = bSum - rootB;
  const candA = make(bPlus, wSumX + 2 * sr, wSumY + 2 * si);
  const candB = make(bPlus, wSumX - 2 * sr, wSumY - 2 * si);
  const errA = tangencyError(candA, c0) + tangencyError(candA, c1) + tangencyError(candA, c2);
  const errB = tangencyError(candB, c0) + tangencyError(candB, c1) + tangencyError(candB, c2);

  if (errA <= errB) {
    return [candA, make(bMinus, wSumX - 2 * sr, wSumY - 2 * si)];
  }
  return [candB, make(bMinus, wSumX + 2 * sr, wSumY + 2 * si)];
}

/** Distance error from exact tangency between two oriented circles. */
export function tangencyError(a: Circle, b: Circle): number {
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  const target = a.b < 0 || b.b < 0 ? Math.abs(a.r - b.r) : a.r + b.r;
  return Math.abs(d - target);
}

/** Build an integral quadruple scaled so the enclosing outer circle has radius 1. */
function buildIntegralQuad(b0: number, b1: number, b2: number, b3: number): [Circle, Circle, Circle, Circle] {
  const s = -b0; // outer curvature is -s, scale to -1
  const c0: Circle = { b: -1, x: 0, y: 0, r: 1, gen: 0, label: b0 };

  const r1 = s / b1;
  const c1: Circle = { b: b1 / s, x: -(1 - r1), y: 0, r: r1, gen: 0, label: b1 };

  const r2 = s / b2;
  // c2 is tangent internally to c0 (dist = 1 - r2) and externally to c1 (dist = r1 + r2)
  const d0 = 1 - r2;
  const d1 = r1 + r2;
  const cx1 = c1.x; // negative
  // (x2)^2 + y2^2 = d0^2 and (x2 - cx1)^2 + y2^2 = d1^2
  // -2*x2*cx1 + cx1^2 = d1^2 - d0^2  =>  x2 = (cx1^2 + d0^2 - d1^2) / (2 * cx1)
  const x2 = (cx1 * cx1 + d0 * d0 - d1 * d1) / (2 * cx1);
  const y2Sq = d0 * d0 - x2 * x2;
  const y2 = y2Sq > 1e-14 ? -Math.sqrt(y2Sq) : 0;
  const c2: Circle = { b: b2 / s, x: x2, y: y2, r: r2, gen: 0, label: b2 };

  const r3 = s / b3;
  const d03 = 1 - r3;
  const d13 = r1 + r3;
  const x3 = (cx1 * cx1 + d03 * d03 - d13 * d13) / (2 * cx1);
  const y3Sq = d03 * d03 - x3 * x3;
  const y3Mag = y3Sq > 1e-14 ? Math.sqrt(y3Sq) : 0;
  const errPlus = Math.abs(Math.hypot(x3 - x2, y3Mag - y2) - (r2 + r3));
  const errMinus = Math.abs(Math.hypot(x3 - x2, -y3Mag - y2) - (r2 + r3));
  const y3 = errPlus <= errMinus ? y3Mag : -y3Mag;
  const c3: Circle = { b: b3 / s, x: x3, y: y3, r: r3, gen: 0, label: b3 };

  if (b1 === b2) {
    return [c0, c1, { ...c2, y: 0 }, { ...c3, x: 0, y: Math.abs(y3) }];
  }
  return [c0, c1, c2, c3];
}

function buildSymmetric(): [Circle, Circle, Circle, Circle] {
  const b = 1 + 2 / Math.sqrt(3);
  const r = 1 / b;
  const d = 1 - r;
  const c0: Circle = { b: -1, x: 0, y: 0, r: 1, gen: 0, label: null };
  const make = (deg: number): Circle => {
    const a = (deg * Math.PI) / 180;
    return { b, x: d * Math.cos(a), y: d * Math.sin(a), r, gen: 0, label: null };
  };
  return [c0, make(-90), make(30), make(150)];
}

export const PRESETS: readonly PresetSpec[] = [
  {
    id: 'symmetric',
    name: { ru: 'Три равных', en: 'Three equal' },
    note: { ru: 'симметрия 120°', en: '120° symmetry' },
    integerQuad: null,
    build: buildSymmetric,
  },
  {
    id: 'integer',
    name: { ru: 'Целые (−1, 2, 2, 3)', en: 'Integer (−1, 2, 2, 3)' },
    note: { ru: 'все кривизны — целые', en: 'every curvature an integer' },
    integerQuad: [-1, 2, 2, 3],
    build: () => buildIntegralQuad(-1, 2, 2, 3),
  },
  {
    id: 'crescent',
    name: { ru: 'Серп (−2, 3, 6, 7)', en: 'Crescent (−2, 3, 6, 7)' },
    note: { ru: 'целые числа в лунке', en: 'integers in a crescent' },
    integerQuad: [-2, 3, 6, 7],
    build: () => buildIntegralQuad(-2, 3, 6, 7),
  },
  {
    id: 'asymmetric',
    name: { ru: 'Целые (−6, 11, 14, 15)', en: 'Integer (−6, 11, 14, 15)' },
    note: { ru: 'без осей симметрии', en: 'no reflection symmetry' },
    integerQuad: [-6, 11, 14, 15],
    build: () => buildIntegralQuad(-6, 11, 14, 15),
  },
];

export interface Viewport {
  /** World center x */
  cx: number;
  /** World center y */
  cy: number;
  /** Half-width in world units */
  halfW: number;
  /** Half-height in world units */
  halfH: number;
  /** World units corresponding to 0.75 CSS px */
  minRadius: number;
}

/**
 * Replace circle `old` in mutually tangent quadruple (a, b, c, old)
 * using the linear Descartes reflection formula.
 */
export function reflectCircle(a: Circle, b: Circle, c: Circle, old: Circle, gen: number): Circle {
  const bNew = 2 * (a.b + b.b + c.b) - old.b;
  const wx = 2 * (a.b * a.x + b.b * b.x + c.b * c.x) - old.b * old.x;
  const wy = 2 * (a.b * a.y + b.b * b.y + c.b * c.y) - old.b * old.y;
  const label =
    a.label !== null && b.label !== null && c.label !== null && old.label !== null
      ? 2 * (a.label + b.label + c.label) - old.label
      : null;
  return {
    b: bNew,
    x: wx / bNew,
    y: wy / bNew,
    r: 1 / Math.abs(bNew),
    gen,
    label,
  };
}

interface QuadNode {
  a: Circle;
  b: Circle;
  c: Circle;
  d: Circle;
  /** Which index (0..3) was just created, so we don't reflect it back; -1 for root. */
  fresh: number;
  gen: number;
}

function circleKey(c: Circle): string {
  // Quantize relative to radius so deep zooms still deduplicate cleanly
  const q = Math.max(1e-7, c.r * 1e-3);
  return `${Math.round(c.x / q)},${Math.round(c.y / q)},${Math.round(c.b * 1000)}`;
}

function intersectsViewport(c: Circle, vp: Viewport): boolean {
  if (c.b < 0) return true;
  return (
    c.x + c.r >= vp.cx - vp.halfW &&
    c.x - c.r <= vp.cx + vp.halfW &&
    c.y + c.r >= vp.cy - vp.halfH &&
    c.y - c.r <= vp.cy + vp.halfH
  );
}

/**
 * Bounding circle of the gap bounded by three mutually tangent circles (a, b, c)
 * is conservatively contained in the union of circles or bounded by the enclosing circle
 * of their pairwise tangency points. If none of the three positive circles (or their
 * mutual tangency triangle) is near the viewport, the entire branch can be culled.
 */
function branchMayHitViewport(a: Circle, b: Circle, c: Circle, vp: Viewport): boolean {
  // Compute the 3 tangency points between pairs (a,b), (b,c), (c,a).
  // Any circle nestled in the curvilinear triangle between (a,b,c) lies inside
  // the convex hull of these three tangency points? Actually for one outer circle
  // and two inner circles, the arc bows outward slightly beyond the triangle,
  // bounded tightly by the disk centered at the triangle's circumcenter with radius
  // <= max distance to any tangency point * 1.4, OR simply the smallest circle
  // covering the gap. Even simpler and 100% conservative: the gap circle is
  // strictly inside the smallest of the three circles if one is outer, or inside
  // the disk of radius `min(r_pos)` around the smallest positive circle's center
  // plus `2 * r_min`? Let's use the exact 3 tangency points + max curvature bound!
  const pts: [number, number][] = [];
  const pairs: [Circle, Circle][] = [
    [a, b],
    [b, c],
    [c, a],
  ];
  for (const [u, v] of pairs) {
    const dx = v.x - u.x;
    const dy = v.y - u.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-12) continue;
    if (u.b < 0) {
      // u is outer, v is inner: tangency point is past v away from u
      const t = (dist + v.r) / dist;
      pts.push([u.x + dx * t, u.y + dy * t]);
    } else if (v.b < 0) {
      const t = (dist + u.r) / dist;
      pts.push([v.x - dx * t, v.y - dy * t]);
    } else {
      const t = u.r / dist;
      pts.push([u.x + dx * t, u.y + dy * t]);
    }
  }
  if (pts.length === 0) return true;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [px, py] of pts) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  // Margin equal to the span of the 3 tangency points covers outward curvature of the outer arc
  const pad = Math.hypot(maxX - minX, maxY - minY) * 0.55;
  return (
    maxX + pad >= vp.cx - vp.halfW &&
    minX - pad <= vp.cx + vp.halfW &&
    maxY + pad >= vp.cy - vp.halfH &&
    minY - pad <= vp.cy + vp.halfH
  );
}

export interface GenerateOptions {
  maxGen: number;
  viewport: Viewport;
  maxCircles?: number;
}

/**
 * Generate Apollonian gasket circles up to `maxGen`, culling invisible branches
 * and circles smaller than `viewport.minRadius` (0.75 CSS px).
 */
export function generateGasket(preset: PresetSpec, opts: GenerateOptions): Circle[] {
  const { maxGen, viewport, maxCircles = 14000 } = opts;
  const seed = preset.build();
  const out: Circle[] = [];
  const seen = new Set<string>();

  for (const c of seed) {
    seen.add(circleKey(c));
    if (intersectsViewport(c, viewport)) out.push(c);
  }

  if (maxGen <= 0) return out;

  const queue: QuadNode[] = [
    { a: seed[0], b: seed[1], c: seed[2], d: seed[3], fresh: -1, gen: 0 },
  ];
  let head = 0;

  while (head < queue.length && out.length < maxCircles) {
    const node = queue[head++];
    if (node.gen >= maxGen) continue;

    const list: [Circle, Circle, Circle, Circle] = [node.a, node.b, node.c, node.d];
    const nextGen = node.gen + 1;

    for (let i = 0; i < 4; i++) {
      if (i === node.fresh) continue;
      const c1 = list[(i + 1) % 4];
      const c2 = list[(i + 2) % 4];
      const c3 = list[(i + 3) % 4];
      const old = list[i];

      const next = reflectCircle(c1, c2, c3, old, nextGen);
      if (!Number.isFinite(next.b) || next.b <= 0) continue;
      if (next.r < viewport.minRadius) continue;
      // Must stay strictly inside the enclosing unit circle
      if (Math.hypot(next.x, next.y) + next.r > 1 + 1e-3) continue;

      const key = circleKey(next);
      if (seen.has(key)) continue;
      seen.add(key);

      if (intersectsViewport(next, viewport)) {
        out.push(next);
        if (out.length >= maxCircles) break;
      }

      if (nextGen < maxGen && branchMayHitViewport(c1, c2, c3, viewport)) {
        queue.push({ a: c1, b: c2, c: c3, d: next, fresh: 3, gen: nextGen });
      }
    }
  }

  return out;
}

/** Verify Descartes identity: (Σb)² === 2 Σb². */
export function descartesResidual(q: readonly [Circle, Circle, Circle, Circle]): number {
  const sum = q[0].b + q[1].b + q[2].b + q[3].b;
  const sq = q[0].b * q[0].b + q[1].b * q[1].b + q[2].b * q[2].b + q[3].b * q[3].b;
  return Math.abs(sum * sum - 2 * sq);
}
