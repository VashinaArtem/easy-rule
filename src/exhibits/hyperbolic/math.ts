export interface Complex {
  x: number;
  y: number;
}

/** Isometry of the Poincaré disk: M(z) = e^{i*theta} * (z - a) / (1 - conj(a)*z), |a| < 1. */
export interface Mobius {
  ax: number;
  ay: number;
  theta: number;
}

export const IDENTITY_MOBIUS: Mobius = { ax: 0, ay: 0, theta: 0 };

export interface TilingGeometry {
  p: number;
  q: number;
  /** Center (c, 0) of the geodesic circle AB orthogonal to |z|=1 and y=0 */
  c: number;
  /** Radius R of the geodesic circle AB */
  R: number;
  /** Euclidean distance |OB| from origin to vertex of central p-gon */
  vertexRadius: number;
}

export interface HyperbolicPreset {
  id: string;
  p: number;
  q: number;
  name: { ru: string; en: string };
  note: { ru: string; en: string };
}

export const PRESETS: readonly HyperbolicPreset[] = [
  {
    id: '7-3',
    p: 7,
    q: 3,
    name: { ru: '{7, 3} · Семиугольники', en: '{7, 3} · Heptagons' },
    note: { ru: 'три в вершине', en: 'three per vertex' },
  },
  {
    id: '5-4',
    p: 5,
    q: 4,
    name: { ru: '{5, 4} · Пятиугольники', en: '{5, 4} · Pentagons' },
    note: { ru: 'четыре под прямым углом', en: 'four meeting at 90°' },
  },
  {
    id: '8-3',
    p: 8,
    q: 3,
    name: { ru: '{8, 3} · Восьмиугольники', en: '{8, 3} · Octagons' },
    note: { ru: 'три в вершине', en: 'three per vertex' },
  },
  {
    id: '4-5',
    p: 4,
    q: 5,
    name: { ru: '{4, 5} · Квадраты', en: '{4, 5} · Hyperbolic squares' },
    note: { ru: 'пять квадратов в узле', en: 'five squares per vertex' },
  },
];

export function isHyperbolic(p: number, q: number): boolean {
  return p >= 3 && q >= 3 && (p - 2) * (q - 2) > 4;
}

/**
 * Exact circle parameters for the fundamental triangle Δ(2, p, q) in the Poincaré disk:
 *   c = cos(π/q) / √(cos²(π/q) - sin²(π/p))
 *   R = sin(π/p) / √(cos²(π/q) - sin²(π/p))
 * satisfies c² - R² = 1 (orthogonal to unit boundary) and
 * vertexRadius = √(cos(π/p + π/q) / cos(π/p - π/q)).
 */
export function tilingGeometry(p: number, q: number): TilingGeometry {
  if (!isHyperbolic(p, q)) {
    throw new Error(`{${p},${q}} is not hyperbolic`);
  }
  const sp = Math.sin(Math.PI / p);
  const cq = Math.cos(Math.PI / q);
  const denom = Math.sqrt(cq * cq - sp * sp);
  const c = cq / denom;
  const R = sp / denom;
  const vertexRadius = Math.sqrt(
    Math.cos(Math.PI / p + Math.PI / q) / Math.cos(Math.PI / p - Math.PI / q),
  );
  return { p, q, c, R, vertexRadius };
}

/** Apply Möbius disk isometry M(z) = e^{i*theta} (z - a) / (1 - conj(a) z). */
export function applyMobius(m: Mobius, z: Complex): Complex {
  const nx = z.x - m.ax;
  const ny = z.y - m.ay;
  // 1 - conj(a) * z = (1 - (ax*zx + ay*zy)) + i (ay*zx - ax*zy)
  const dx = 1 - (m.ax * z.x + m.ay * z.y);
  const dy = m.ay * z.x - m.ax * z.y;
  const denom = dx * dx + dy * dy;
  const qx = (nx * dx + ny * dy) / denom;
  const qy = (ny * dx - nx * dy) / denom;
  const ct = Math.cos(m.theta);
  const st = Math.sin(m.theta);
  return { x: qx * ct - qy * st, y: qx * st + qy * ct };
}

/** Inverse of M(z) = e^{i*theta}(z - a)/(1 - conj(a) z) is M^{-1}(w) = (e^{-i*theta} w + a)/(1 + conj(a) e^{-i*theta} w). */
export function invertMobius(m: Mobius): Mobius {
  const ct = Math.cos(m.theta);
  const st = Math.sin(m.theta);
  // M^{-1}(w) = e^{-i*theta} (w - (-e^{i*theta} a)) / (1 - conj(-e^{i*theta} a) w)
  return {
    ax: -(m.ax * ct - m.ay * st),
    ay: -(m.ax * st + m.ay * ct),
    theta: -m.theta,
  };
}

/** Compose two disk isometries: (m2 ∘ m1)(z) = m2(m1(z)). */
export function composeMobius(m2: Mobius, m1: Mobius): Mobius {
  // M_comp(z) = e^{i*phi} (z - A) / (1 - conj(A) z)
  // Find A = (m2 ∘ m1)^{-1}(0) = m1^{-1}(m2^{-1}(0)) = m1^{-1}(m2.a)
  const inv1 = invertMobius(m1);
  const A = applyMobius(inv1, { x: m2.ax, y: m2.ay });
  // Clamp |A| safely below 1 to guard floating-point precision near |z| = 1
  const rA = Math.hypot(A.x, A.y);
  const maxR = 0.9994;
  const ax = rA > maxR ? (A.x / rA) * maxR : A.x;
  const ay = rA > maxR ? (A.y / rA) * maxR : A.y;

  // Determine rotation theta by evaluating m2(m1(1)) vs (1 - A)/(1 - conj(A))
  const w1 = applyMobius(m2, applyMobius(m1, { x: 1, y: 0 }));
  const base1 = applyMobius({ ax, ay, theta: 0 }, { x: 1, y: 0 });
  // e^{i*theta} = w1 / base1
  const c = w1.x * base1.x + w1.y * base1.y;
  const s = w1.y * base1.x - w1.x * base1.y;
  return { ax, ay, theta: Math.atan2(s, c) };
}

/** Exact Poincaré disk hyperbolic distance d_H(u, v) = 2 atanh(|(u - v)/(1 - conj(u) v)|). */
export function hyperbolicDistance(u: Complex, v: Complex): number {
  const nx = u.x - v.x;
  const ny = u.y - v.y;
  const dx = 1 - (u.x * v.x + u.y * v.y);
  const dy = u.y * v.x - u.x * v.y;
  const ratio = Math.min(0.999999999, Math.hypot(nx, ny) / Math.hypot(dx, dy));
  return 2 * Math.atanh(ratio);
}

/**
 * Given a point `z` in the tiling's canonical coordinates (|z| < 1),
 * fold it into the fundamental triangle Δ(2, p, q) and return:
 * - parity of reflections (0 or 1)
 * - `tileCenter`: the canonical center of the p-gon containing `z` (for tap-to-center!).
 */
export function foldToFundamental(
  z: Complex,
  geom: TilingGeometry,
  maxIter = 80,
): { folded: Complex; flips: number; tileCenter: Complex } {
  const { p, c, R } = geom;
  const R2 = R * R;
  const angle = Math.PI / p;
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);

  // Record sequence of reflections so we can replay them in reverse on O=(0,0)
  // to recover the exact center of the p-gon containing z!
  // 0 = reflect y, 1 = reflect across ray π/p, 2 = invert across circle (c, R)
  const ops: number[] = [];
  let zx = z.x;
  let zy = z.y;
  let flips = 0;

  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;

    if (zy < 0) {
      zy = -zy;
      ops.push(0);
      flips++;
      changed = true;
    }

    const dot = zx * nx + zy * ny;
    if (dot > 0) {
      zx -= 2 * dot * nx;
      zy -= 2 * dot * ny;
      ops.push(1);
      flips++;
      changed = true;
    }

    const dx = zx - c;
    const d2 = dx * dx + zy * zy;
    if (d2 < R2) {
      const k = R2 / d2;
      zx = c + dx * k;
      zy = zy * k;
      ops.push(2);
      flips++;
      changed = true;
    }

    if (!changed) break;
  }

  // Replay reflections in reverse starting from the p-gon center (0, 0)
  let cx = 0;
  let cy = 0;
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i];
    if (op === 0) {
      cy = -cy;
    } else if (op === 1) {
      const dot = cx * nx + cy * ny;
      cx -= 2 * dot * nx;
      cy -= 2 * dot * ny;
    } else {
      const dx = cx - c;
      const d2 = dx * dx + cy * cy;
      const k = R2 / d2;
      cx = c + dx * k;
      cy = cy * k;
    }
  }

  return { folded: { x: zx, y: zy }, flips, tileCenter: { x: cx, y: cy } };
}
