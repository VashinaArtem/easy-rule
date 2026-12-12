export interface GrowthParams {
  /** Exponential growth rate g in l_i <- l_i * exp(g * dt) */
  growthRate: number;
  /** Spring stiffness k_s */
  ks: number;
  /** Bending / smoothing stiffness k_b */
  kb: number;
  /** Non-neighbor repulsion stiffness k_r */
  kr: number;
  /** Repulsion radius r (world units, disk radius ~ 1) */
  repelRadius: number;
  /** Target edge step before subdivision (splits when l_i > 1.5 * targetStep) */
  targetStep: number;
  /** Soft circular containment radius */
  boundRadius: number;
  /** Hard node cap */
  maxNodes: number;
}

export const DEFAULT_PARAMS: GrowthParams = {
  growthRate: 0.24,
  ks: 14.0,
  kb: 1.6,
  kr: 22.0,
  repelRadius: 0.088,
  targetStep: 0.028,
  boundRadius: 0.88,
  maxNodes: 4000,
};

export interface GrowthState {
  x: number[];
  y: number[];
  /** Rest length of edge (i -> (i+1)%n) */
  rest: number[];
  /** Node age in seconds (0 = newly subdivided, higher = older) */
  age: number[];
  time: number;
}

/** Deterministic PRNG (mulberry32) so initial perturbations are reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Create an initial closed loop (perturbed circle or custom preset shape). */
export function createLoop(
  shape: 'circle' | 'oval' | 'clover' = 'circle',
  count = 48,
  radius = 0.24,
  seed = 1337,
): GrowthState {
  const rand = mulberry32(seed);
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    let r = radius;
    let sx = 1, sy = 1;
    if (shape === 'oval') {
      sx = 1.45;
      sy = 0.72;
    } else if (shape === 'clover') {
      r = radius * (1 + 0.26 * Math.cos(3 * a));
    }
    const jitter = 1 + (rand() - 0.5) * 0.08;
    x.push(Math.cos(a) * r * sx * jitter);
    y.push(Math.sin(a) * r * sy * jitter);
  }
  const rest: number[] = [];
  const age: number[] = [];
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    rest.push(Math.hypot(x[j] - x[i], y[j] - y[i]));
    age.push(6);
  }
  return { x, y, rest, age, time: 0 };
}

/** Resample a user-drawn closed stroke into uniform segments of length `step`. */
export function createFromStroke(pts: readonly [number, number][], step = 0.03): GrowthState {
  if (pts.length < 3) return createLoop('circle');
  // Compute cumulative arc length including closing segment
  const cum: number[] = [0];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    total += Math.hypot(x1 - x0, y1 - y0);
    cum.push(total);
  }
  if (total < step * 6) return createLoop('circle');

  const count = Math.max(16, Math.min(240, Math.round(total / step)));
  const x: number[] = [];
  const y: number[] = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const s = (k / count) * total;
    while (seg < pts.length - 1 && cum[seg + 1] < s) seg++;
    const segLen = Math.max(1e-9, cum[seg + 1] - cum[seg]);
    const u = (s - cum[seg]) / segLen;
    const [x0, y0] = pts[seg];
    const [x1, y1] = pts[(seg + 1) % pts.length];
    x.push(x0 + (x1 - x0) * u);
    y.push(y0 + (y1 - y0) * u);
  }
  const rest: number[] = [];
  const age: number[] = [];
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    rest.push(Math.hypot(x[j] - x[i], y[j] - y[i]));
    age.push(4);
  }
  return { x, y, rest, age, time: 0 };
}

/** Total potential energy E = E_spring + E_bend + E_repel + E_bound (used for gradient verification). */
export function computeEnergy(state: GrowthState, p: GrowthParams): number {
  const { x, y, rest } = state;
  const n = x.length;
  let E = 0;

  // 1. Springs
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const d = Math.hypot(x[j] - x[i], y[j] - y[i]);
    const diff = d - rest[i];
    E += 0.5 * p.ks * diff * diff;
  }

  // 2. Bending / smoothing: k_b / 2 * Σ |p_{i-1} - 2p_i + p_{i+1}|^2
  for (let i = 0; i < n; i++) {
    const im = (i - 1 + n) % n;
    const ip = (i + 1) % n;
    const bx = x[im] - 2 * x[i] + x[ip];
    const by = y[im] - 2 * y[i] + y[ip];
    E += 0.5 * p.kb * (bx * bx + by * by);
  }

  // 3. Non-neighbor repulsion: k_r / 2 * Σ_{i<j, non-adj} max(0, r - dist)^2
  const r = p.repelRadius;
  const r2 = r * r;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // cyclic neighbors
      const dx = x[j] - x[i];
      const dy = y[j] - y[i];
      const d2 = dx * dx + dy * dy;
      if (d2 < r2) {
        const gap = r - Math.sqrt(d2);
        E += 0.5 * p.kr * gap * gap;
      }
    }
  }

  // 4. Soft circular containment
  if (p.boundRadius > 0) {
    const kw = 12;
    for (let i = 0; i < n; i++) {
      const dist = Math.hypot(x[i], y[i]);
      if (dist > p.boundRadius) {
        const ov = dist - p.boundRadius;
        E += 0.5 * kw * ov * ov;
      }
    }
  }

  return E;
}

/**
 * Exact negative gradient F = -∇E computed in O(N) via spatial hashing.
 */
export function computeForces(
  state: GrowthState,
  p: GrowthParams,
  fx: Float64Array,
  fy: Float64Array,
): void {
  const { x, y, rest } = state;
  const n = x.length;
  fx.fill(0, 0, n);
  fy.fill(0, 0, n);

  // 1. Spring forces
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const dx = x[j] - x[i];
    const dy = y[j] - y[i];
    const d = Math.hypot(dx, dy);
    if (d > 1e-12) {
      const coef = (p.ks * (d - rest[i])) / d;
      const sx = coef * dx;
      const sy = coef * dy;
      fx[i] += sx;
      fy[i] += sy;
      fx[j] -= sx;
      fy[j] -= sy;
    }
  }

  // 2. Biharmonic bending forces: F_b[i] = -k_b * (b_{i-1} - 2 b_i + b_{i+1})
  const bx = new Float64Array(n);
  const by = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const im = (i - 1 + n) % n;
    const ip = (i + 1) % n;
    bx[i] = x[im] - 2 * x[i] + x[ip];
    by[i] = y[im] - 2 * y[i] + y[ip];
  }
  for (let i = 0; i < n; i++) {
    const im = (i - 1 + n) % n;
    const ip = (i + 1) % n;
    fx[i] -= p.kb * (bx[im] - 2 * bx[i] + bx[ip]);
    fy[i] -= p.kb * (by[im] - 2 * by[i] + by[ip]);
  }

  // 3. Non-neighbor repulsion via spatial hash (cell size = repelRadius)
  const r = p.repelRadius;
  const r2 = r * r;
  const invCell = 1 / r;
  const buckets = new Map<number, number[]>();
  const hashKey = (cx: number, cy: number) => ((cx + 32768) << 16) ^ (cy + 32768);

  for (let i = 0; i < n; i++) {
    const cx = Math.floor(x[i] * invCell);
    const cy = Math.floor(y[i] * invCell);
    const k = hashKey(cx, cy);
    let list = buckets.get(k);
    if (!list) {
      list = [];
      buckets.set(k, list);
    }
    list.push(i);
  }

  for (let i = 0; i < n; i++) {
    const cx = Math.floor(x[i] * invCell);
    const cy = Math.floor(y[i] * invCell);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const list = buckets.get(hashKey(cx + ox, cy + oy));
        if (!list) continue;
        for (let m = 0; m < list.length; m++) {
          const j = list[m];
          if (j <= i + 1) continue;
          if (i === 0 && j === n - 1) continue;
          const dx = x[j] - x[i];
          const dy = y[j] - y[i];
          const d2 = dx * dx + dy * dy;
          if (d2 < r2 && d2 > 1e-16) {
            const d = Math.sqrt(d2);
            const coef = (p.kr * (r - d)) / d;
            const rx = coef * dx;
            const ry = coef * dy;
            fx[i] -= rx;
            fy[i] -= ry;
            fx[j] += rx;
            fy[j] += ry;
          }
        }
      }
    }
  }

  // 4. Soft circular containment
  if (p.boundRadius > 0) {
    const kw = 12;
    for (let i = 0; i < n; i++) {
      const dist = Math.hypot(x[i], y[i]);
      if (dist > p.boundRadius) {
        const coef = (kw * (dist - p.boundRadius)) / dist;
        fx[i] -= coef * x[i];
        fy[i] -= coef * y[i];
      }
    }
  }
}

/** Subdivide any edge whose rest length exceeds 1.5 * targetStep without jumping total rest length. */
export function subdivideEdges(state: GrowthState, p: GrowthParams): number {
  const { x, y, rest, age } = state;
  const n = x.length;
  if (n >= p.maxNodes) return 0;

  const threshold = 1.5 * p.targetStep;
  let splitCount = 0;
  const nx: number[] = [];
  const ny: number[] = [];
  const nrest: number[] = [];
  const nage: number[] = [];

  for (let i = 0; i < n; i++) {
    nx.push(x[i]);
    ny.push(y[i]);
    nage.push(age[i]);

    if (rest[i] > threshold && nx.length + (n - i) < p.maxNodes) {
      const j = (i + 1) % n;
      const halfRest = rest[i] * 0.5;
      nrest.push(halfRest);
      nx.push(0.5 * (x[i] + x[j]));
      ny.push(0.5 * (y[i] + y[j]));
      nrest.push(halfRest);
      nage.push(0);
      splitCount++;
    } else {
      nrest.push(rest[i]);
    }
  }

  if (splitCount > 0) {
    state.x = nx;
    state.y = ny;
    state.rest = nrest;
    state.age = nage;
  }
  return splitCount;
}

/** Advance overdamped differential growth by `dt` seconds. */
export function stepGrowth(state: GrowthState, p: GrowthParams, dt: number): void {
  const n = state.x.length;
  // Grow rest lengths exponentially while under node budget
  if (n < p.maxNodes && p.growthRate > 0) {
    const mult = Math.exp(p.growthRate * dt);
    for (let i = 0; i < n; i++) {
      state.rest[i] *= mult;
    }
  }

  subdivideEdges(state, p);

  const m = state.x.length;
  const fx = new Float64Array(m);
  const fy = new Float64Array(m);
  computeForces(state, p, fx, fy);

  // Clamp maximum displacement per step for unconditional stability
  const maxDisp = p.targetStep * 0.35;
  for (let i = 0; i < m; i++) {
    let dx = fx[i] * dt;
    let dy = fy[i] * dt;
    const stepLen = Math.hypot(dx, dy);
    if (stepLen > maxDisp) {
      const s = maxDisp / stepLen;
      dx *= s;
      dy *= s;
    }
    state.x[i] += dx;
    state.y[i] += dy;
    state.age[i] += dt;
  }
  state.time += dt;
}

/** Count proper self-intersections between non-adjacent segments of the closed polyline. */
export function countSelfIntersections(state: GrowthState): number {
  const { x, y } = state;
  const n = x.length;
  let hits = 0;
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const j2 = (j + 1) % n;
      if (segmentsIntersect(x[i], y[i], x[i2], y[i2], x[j], y[j], x[j2], y[j2])) hits++;
    }
  }
  return hits;
}

function orient(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function segmentsIntersect(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);
  return ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0));
}
