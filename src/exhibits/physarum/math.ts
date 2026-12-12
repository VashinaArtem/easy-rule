export interface PhysarumParams {
  /** Sensor distance s in domain units [0, 1] */
  sensorDist: number;
  /** Sensor half-angle α in degrees */
  sensorAngleDeg: number;
  /** Turn angle β in degrees */
  turnAngleDeg: number;
  /** Agent speed v in domain units / s */
  speed: number;
  /** Trail half-life / lifetime τ = 1/λ in seconds */
  trailLife: number;
  /** Deposit rate d */
  deposit: number;
  /** Diffusion coefficient D */
  diffusion: number;
}

export interface PhysarumPreset extends PhysarumParams {
  id: 'vessels' | 'maze' | 'islands';
  name: { ru: string; en: string };
  note: { ru: string; en: string };
}

export const PRESETS: readonly PhysarumPreset[] = [
  {
    id: 'vessels',
    name: { ru: 'Сосуды', en: 'Vessels' },
    note: { ru: 'магистрали и капилляры', en: 'trunks and fine capillaries' },
    sensorDist: 0.018,
    sensorAngleDeg: 30,
    turnAngleDeg: 26,
    speed: 0.13,
    trailLife: 1.1,
    deposit: 1.2,
    diffusion: 0.000038,
  },
  {
    id: 'maze',
    name: { ru: 'Лабиринт', en: 'Labyrinth' },
    note: { ru: 'широкий обзор и узлы', en: 'wide reach and junctions' },
    sensorDist: 0.032,
    sensorAngleDeg: 45,
    turnAngleDeg: 42,
    speed: 0.12,
    trailLife: 1.6,
    deposit: 1.1,
    diffusion: 0.00005,
  },
  {
    id: 'islands',
    name: { ru: 'Острова', en: 'Islands' },
    note: { ru: 'узлы и тонкие мосты', en: 'clusters and bridges' },
    sensorDist: 0.014,
    sensorAngleDeg: 60,
    turnAngleDeg: 48,
    speed: 0.14,
    trailLife: 0.85,
    deposit: 1.3,
    diffusion: 0.000032,
  },
];

export interface Agent {
  x: number;
  y: number;
  theta: number;
}

/** Wrap coordinate cleanly onto [0, 1) torus. */
export function wrap01(v: number): number {
  const r = v - Math.floor(v);
  return r >= 1 ? 0 : r;
}

/** Bilinear sample on periodic N×N trail grid. */
export function sampleTrailPeriodic(grid: Float32Array, N: number, x: number, y: number): number {
  const fx = wrap01(x) * N - 0.5;
  const fy = wrap01(y) * N - 0.5;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const ix0 = ((x0 % N) + N) % N;
  const iy0 = ((y0 % N) + N) % N;
  const ix1 = (ix0 + 1) % N;
  const iy1 = (iy0 + 1) % N;
  const a = grid[iy0 * N + ix0] * (1 - tx) + grid[iy0 * N + ix1] * tx;
  const b = grid[iy1 * N + ix0] * (1 - tx) + grid[iy1 * N + ix1] * tx;
  return a * (1 - ty) + b * ty;
}

/**
 * Deterministic CPU reference step for a single Physarum agent (spec v2 §5.10):
 * 3 sensors at distance s along θ, θ±α; turn ±β toward stronger lateral reading,
 * keep course if forward is strongest, seeded tie-break when L == R > F.
 */
export function stepAgentCPU(
  agent: Agent,
  trail: Float32Array,
  N: number,
  p: PhysarumParams,
  dt: number,
  randBit: () => number,
): Agent {
  const alpha = (p.sensorAngleDeg * Math.PI) / 180;
  const beta = (p.turnAngleDeg * Math.PI) / 180;
  const s = p.sensorDist;

  const f = sampleTrailPeriodic(trail, N, agent.x + s * Math.cos(agent.theta), agent.y + s * Math.sin(agent.theta));
  const l = sampleTrailPeriodic(trail, N, agent.x + s * Math.cos(agent.theta + alpha), agent.y + s * Math.sin(agent.theta + alpha));
  const r = sampleTrailPeriodic(trail, N, agent.x + s * Math.cos(agent.theta - alpha), agent.y + s * Math.sin(agent.theta - alpha));

  let theta = agent.theta;
  if (f >= l && f >= r) {
    // Keep course
  } else if (f < l && f < r) {
    theta += randBit() >= 0.5 ? beta : -beta;
  } else if (l > r) {
    theta += beta;
  } else if (r > l) {
    theta -= beta;
  }

  const x = wrap01(agent.x + p.speed * dt * Math.cos(theta));
  const y = wrap01(agent.y + p.speed * dt * Math.sin(theta));
  return { x, y, theta };
}

/**
 * Normalized 3×3 Gaussian blur kernel weights matching variance 2*D*dt on an N×N grid
 * (strictly sums to 1 so constant fields are preserved exactly).
 */
export function gaussian3x3Weights(N: number, D: number, dt: number): { center: number; axis: number; diag: number } {
  const sigma2Px = Math.max(1e-4, 2 * D * dt * N * N);
  const wA = Math.exp(-1 / (2 * sigma2Px));
  const wD = Math.exp(-2 / (2 * sigma2Px));
  const sum = 1 + 4 * wA + 4 * wD;
  return { center: 1 / sum, axis: wA / sum, diag: wD / sum };
}

/** CPU reference diffusion + exact exponential decay: T <- exp(-dt / trailLife) * Blur(T). */
export function diffuseDecayCPU(
  src: Float32Array,
  N: number,
  D: number,
  trailLife: number,
  dt: number,
): Float32Array {
  const { center, axis, diag } = gaussian3x3Weights(N, D, dt);
  const decay = Math.exp(-dt / Math.max(0.05, trailLife));
  const dst = new Float32Array(N * N);

  for (let y = 0; y < N; y++) {
    const ym = y === 0 ? N - 1 : y - 1;
    const yp = y === N - 1 ? 0 : y + 1;
    for (let x = 0; x < N; x++) {
      const xm = x === 0 ? N - 1 : x - 1;
      const xp = x === N - 1 ? 0 : x + 1;
      const blur =
        center * src[y * N + x] +
        axis * (src[y * N + xm] + src[y * N + xp] + src[ym * N + x] + src[yp * N + x]) +
        diag * (src[ym * N + xm] + src[ym * N + xp] + src[yp * N + xm] + src[yp * N + xp]);
      dst[y * N + x] = blur * decay;
    }
  }
  return dst;
}
