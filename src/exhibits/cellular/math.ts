/**
 * Pure simulation models for "Artificial life" (spec v2 §5.8):
 * 1. Conway's Game of Life (B3/S23 on a torus)
 * 2. Lenia (continuous cellular automaton with periodic ring-kernel FFT convolution)
 * 3. Particle Lenia (particle system, not a CA: p_dot = -grad[R - G(U)])
 */

export type LifeMode = 'lenia' | 'conway' | 'particle';

/** Deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// 1. CONWAY'S GAME OF LIFE (B3/S23, Moore neighborhood, torus)
// ============================================================================

export interface ConwayState {
  w: number;
  h: number;
  cells: Uint8Array;
  /** Afterglow heat in [0, 1] for freshly dead cells (glider trails). */
  heat: Float32Array;
  gen: number;
}

export function createConway(w: number, h: number): ConwayState {
  return {
    w,
    h,
    cells: new Uint8Array(w * h),
    heat: new Float32Array(w * h),
    gen: 0,
  };
}

export function stampPattern(st: ConwayState, ox: number, oy: number, rows: readonly string[]): void {
  const { w, h, cells } = st;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '#' || row[c] === 'O' || row[c] === '1') {
        const x = ((ox + c) % w + w) % w;
        const y = ((oy + r) % h + h) % h;
        cells[y * w + x] = 1;
      }
    }
  }
}

export const GLIDER_PATTERN = ['.#.', '..#', '###'] as const;
export const BLINKER_PATTERN = ['###'] as const;
export const PULSAR_PATTERN = [
  '..###...###..',
  '.............',
  '#....#.#....#',
  '#....#.#....#',
  '#....#.#....#',
  '..###...###..',
  '.............',
  '..###...###..',
  '#....#.#....#',
  '#....#.#....#',
  '#....#.#....#',
  '.............',
  '..###...###..',
] as const;

export const GOSPER_GUN_PATTERN = [
  '........................#...........',
  '......................#.#...........',
  '............##......##............##',
  '...........#...#....##............##',
  '##........#.....#...##..............',
  '##........#...#.##....#.#...........',
  '..........#.....#.......#...........',
  '...........#...#....................',
  '............##......................',
] as const;

export function seedConwayShowcase(st: ConwayState): void {
  st.cells.fill(0);
  st.heat.fill(0);
  st.gen = 0;
  const cx = Math.floor(st.w * 0.5);
  const cy = Math.floor(st.h * 0.5);
  stampPattern(st, cx - 18, cy - 8, GOSPER_GUN_PATTERN);
  stampPattern(st, cx + 22, cy - 16, PULSAR_PATTERN);
}

/** Synchronous B3/S23 step on a torus; drawing never triggers hidden steps. */
export function stepConway(st: ConwayState): void {
  const { w, h, cells, heat } = st;
  const next = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    const ym = y === 0 ? h - 1 : y - 1;
    const yp = y === h - 1 ? 0 : y + 1;
    const rowM = ym * w;
    const row0 = y * w;
    const rowP = yp * w;

    for (let x = 0; x < w; x++) {
      const xm = x === 0 ? w - 1 : x - 1;
      const xp = x === w - 1 ? 0 : x + 1;
      const n =
        cells[rowM + xm] + cells[rowM + x] + cells[rowM + xp] +
        cells[row0 + xm] +                   cells[row0 + xp] +
        cells[rowP + xm] + cells[rowP + x] + cells[rowP + xp];

      const idx = row0 + x;
      const alive = cells[idx] === 1;
      const bornOrSurvives = alive ? n === 2 || n === 3 : n === 3;
      next[idx] = bornOrSurvives ? 1 : 0;

      if (bornOrSurvives) {
        heat[idx] = 1;
      } else if (alive) {
        heat[idx] = 0.88;
      } else {
        heat[idx] *= 0.86;
        if (heat[idx] < 0.01) heat[idx] = 0;
      }
    }
  }
  st.cells = next;
  st.gen++;
}

// ============================================================================
// 2. LENIA (Continuous CA: A_next = clip(A + dt * G(K * A), 0, 1))
// ============================================================================

export interface LeniaParams {
  /** Grid size (power of 2, e.g. 128) */
  size: number;
  /** Kernel outer radius R in grid cells */
  R: number;
  /** Growth peak center μ */
  mu: number;
  /** Growth peak width σ */
  sigma: number;
  /** Time step dt */
  dt: number;
}

/**
 * Classic Orbium glider parameters (Bert Chan, "Lenia: Biology of Artificial Life", 2019).
 * Attribution: Bert Wang-Chak Chan (https://chakazul.github.io/lenia.html).
 */
export const ORBIUM_PARAMS: LeniaParams = {
  size: 128,
  R: 13,
  mu: 0.15,
  sigma: 0.017,
  dt: 0.1,
};

/** 20x20 Orbium seed matrix (standard published cell values, Bert Chan 2019). */
const ORBIUM_CELLS: readonly (readonly number[])[] = [
  [0,0,0,0,0,0,0.1,0.14,0.1,0,0,0.03,0.03,0,0,0.3,0,0,0,0],
  [0,0,0,0,0,0.08,0.24,0.3,0.3,0.18,0.14,0.15,0.16,0.15,0.09,0.2,0,0,0,0],
  [0,0,0,0,0,0.15,0.34,0.44,0.46,0.38,0.18,0.14,0.11,0.13,0.19,0.18,0.45,0,0,0],
  [0,0,0,0,0.06,0.13,0.39,0.5,0.5,0.37,0.06,0,0,0,0.02,0.16,0.68,0,0,0],
  [0,0,0,0.11,0.17,0.17,0.33,0.4,0.38,0.28,0.14,0,0,0,0,0,0.18,0.42,0,0],
  [0,0,0.09,0.18,0.13,0.06,0.08,0.26,0.32,0.32,0.27,0,0,0,0,0,0,0.82,0,0],
  [0.27,0,0.16,0.12,0,0,0,0.25,0.38,0.44,0.45,0.34,0,0,0,0,0,0.22,0.17,0],
  [0,0.07,0.2,0.02,0,0,0,0.31,0.48,0.57,0.6,0.57,0,0,0,0,0,0,0.49,0],
  [0,0.59,0.19,0,0,0,0,0.2,0.57,0.69,0.76,0.76,0.49,0,0,0,0,0,0.36,0],
  [0,0.58,0.19,0,0,0,0,0,0.67,0.83,0.9,0.92,0.87,0.12,0,0,0,0,0.22,0.07],
  [0,0,0.46,0,0,0,0,0,0.7,0.93,1,1,1,0.61,0,0,0,0,0.18,0.11],
  [0,0,0.82,0,0,0,0,0,0.47,1,1,0.98,1,0.96,0.27,0,0,0,0.19,0.1],
  [0,0,0.46,0,0,0,0,0,0.25,1,1,0.84,0.92,0.97,0.54,0.14,0.04,0.1,0.21,0.05],
  [0,0,0,0.4,0,0,0,0,0.09,0.8,1,0.82,0.8,0.85,0.63,0.31,0.18,0.19,0.2,0.01],
  [0,0,0,0.36,0.1,0,0,0,0.05,0.54,0.86,0.79,0.74,0.72,0.6,0.39,0.28,0.24,0.13,0],
  [0,0,0,0.01,0.3,0.07,0,0,0.08,0.36,0.64,0.7,0.64,0.6,0.51,0.39,0.29,0.19,0.04,0],
  [0,0,0,0,0.1,0.24,0.14,0.1,0.15,0.29,0.45,0.53,0.52,0.46,0.4,0.31,0.21,0.08,0,0],
  [0,0,0,0,0,0.08,0.21,0.21,0.22,0.29,0.36,0.39,0.37,0.33,0.26,0.18,0.09,0,0,0],
  [0,0,0,0,0,0,0.03,0.13,0.19,0.22,0.24,0.24,0.23,0.18,0.13,0.05,0,0,0,0],
  [0,0,0,0,0,0,0,0,0.02,0.06,0.08,0.09,0.07,0.05,0.01,0,0,0,0,0],
];

/** In-place 1D radix-2 Cooley-Tukey FFT on strided Float32Arrays. */
function fft1d(re: Float32Array, im: Float32Array, offset: number, stride: number, n: number, inverse: boolean) {
  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const pi = offset + i * stride;
      const pj = offset + j * stride;
      const tr = re[pi]; re[pi] = re[pj]; re[pj] = tr;
      const ti = im[pi]; im[pi] = im[pj]; im[pj] = ti;
    }
  }
  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (sign * 2 * Math.PI) / len;
    const wLenR = Math.cos(ang);
    const wLenI = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let wR = 1;
      let wI = 0;
      for (let j = 0; j < half; j++) {
        const u = offset + (i + j) * stride;
        const v = offset + (i + j + half) * stride;
        const vr = re[v] * wR - im[v] * wI;
        const vi = re[v] * wI + im[v] * wR;
        re[v] = re[u] - vr;
        im[v] = im[u] - vi;
        re[u] += vr;
        im[u] += vi;
        const nwR = wR * wLenR - wI * wLenI;
        wI = wR * wLenI + wI * wLenR;
        wR = nwR;
      }
    }
  }
  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      const p = offset + i * stride;
      re[p] *= invN;
      im[p] *= invN;
    }
  }
}

function fft2d(re: Float32Array, im: Float32Array, n: number, inverse: boolean) {
  for (let y = 0; y < n; y++) fft1d(re, im, y * n, 1, n, inverse);
  for (let x = 0; x < n; x++) fft1d(re, im, x, n, n, inverse);
}

/**
 * Build ring kernel K with explicit radius R, Gaussian shell profile centered at 0.5*R,
 * width 0.15*R, strictly normalized so ΣK = 1, and its 2D FFT for exact periodic convolution.
 */
export function buildLeniaKernel(size: number, R: number): {
  spatial: Float32Array;
  fftRe: Float32Array;
  fftIm: Float32Array;
  sum: number;
} {
  const spatial = new Float32Array(size * size);
  let sum = 0;
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const r = Math.hypot(dx, dy) / R;
      if (r >= 1) continue;
      // Standard Lenia exponential shell kernel: exp(4 - 1 / (r * (1 - r)))
      const denom = r * (1 - r);
      const val = denom > 1e-6 ? Math.exp(4 - 1 / denom) : 0;
      const x = ((dx % size) + size) % size;
      const y = ((dy % size) + size) % size;
      spatial[y * size + x] = val;
      sum += val;
    }
  }
  if (sum > 0) {
    for (let i = 0; i < spatial.length; i++) spatial[i] /= sum;
  }
  let checkSum = 0;
  for (let i = 0; i < spatial.length; i++) checkSum += spatial[i];

  const fftRe = new Float32Array(spatial);
  const fftIm = new Float32Array(size * size);
  fft2d(fftRe, fftIm, size, false);
  return { spatial, fftRe, fftIm, sum: checkSum };
}

export interface LeniaState {
  size: number;
  R: number;
  grid: Float32Array;
  kRe: Float32Array;
  kIm: Float32Array;
  tmpRe: Float32Array;
  tmpIm: Float32Array;
  stepCount: number;
}

export function createLenia(params: LeniaParams = ORBIUM_PARAMS): LeniaState {
  const { size, R } = params;
  const k = buildLeniaKernel(size, R);
  const st: LeniaState = {
    size,
    R,
    grid: new Float32Array(size * size),
    kRe: k.fftRe,
    kIm: k.fftIm,
    tmpRe: new Float32Array(size * size),
    tmpIm: new Float32Array(size * size),
    stepCount: 0,
  };
  seedOrbium(st);
  return st;
}

/** Place two gently spaced Orbium gliders on the torus so life fills the viewport naturally. */
export function seedOrbium(st: LeniaState, count = 2): void {
  st.grid.fill(0);
  st.stepCount = 0;
  const place = (ox: number, oy: number, rot90: number) => {
    const h = ORBIUM_CELLS.length;
    const w = ORBIUM_CELLS[0].length;
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        let rr = r, cc = c;
        if (rot90 === 1) { rr = c; cc = h - 1 - r; }
        else if (rot90 === 2) { rr = h - 1 - r; cc = w - 1 - c; }
        else if (rot90 === 3) { rr = w - 1 - c; cc = r; }
        const x = ((ox + cc) % st.size + st.size) % st.size;
        const y = ((oy + rr) % st.size + st.size) % st.size;
        st.grid[y * st.size + x] = Math.max(st.grid[y * st.size + x], ORBIUM_CELLS[r][c]);
      }
    }
  };
  const mid = Math.floor(st.size * 0.5) - 10;
  place(mid - 22, mid - 18, 0);
  if (count >= 2) place(mid + 24, mid + 20, 0);
}

/** Growth mapping G(u) = 2 * exp(-(u - μ)^2 / (2σ^2)) - 1. */
export function leniaGrowth(u: number, mu: number, sigma: number): number {
  const z = (u - mu) / sigma;
  return 2 * Math.exp(-0.5 * z * z) - 1;
}

/** Advance Lenia by one periodic FFT convolution step; output strictly clipped to [0, 1]. */
export function stepLenia(st: LeniaState, params: LeniaParams): number {
  const { size, grid, kRe, kIm, tmpRe, tmpIm } = st;
  const total = size * size;
  tmpRe.set(grid);
  tmpIm.fill(0);
  fft2d(tmpRe, tmpIm, size, false);

  // Pointwise complex multiplication: FFT(A) * FFT(K)
  for (let i = 0; i < total; i++) {
    const ar = tmpRe[i], ai = tmpIm[i];
    const kr = kRe[i], ki = kIm[i];
    tmpRe[i] = ar * kr - ai * ki;
    tmpIm[i] = ar * ki + ai * kr;
  }
  fft2d(tmpRe, tmpIm, size, true);

  let mass = 0;
  const { mu, sigma, dt } = params;
  for (let i = 0; i < total; i++) {
    const u = tmpRe[i];
    const g = leniaGrowth(u, mu, sigma);
    let v = grid[i] + dt * g;
    if (v < 0) v = 0;
    else if (v > 1) v = 1;
    grid[i] = v;
    mass += v;
  }
  st.stepCount++;
  return mass;
}

// ============================================================================
// 3. PARTICLE LENIA (Particle system: p_dot = -grad_x[R - G(U)])
// ============================================================================

export interface ParticleLeniaParams {
  muK: number;
  sigmaK: number;
  wK: number;
  muG: number;
  sigmaG: number;
  cRep: number;
  dt: number;
}

/** Exact starting parameters from spec v2 §5.8 (Mordvintsev, Niklasson, Chan). */
export const DEFAULT_PARTICLE_PARAMS: ParticleLeniaParams = {
  muK: 4.0,
  sigmaK: 1.0,
  wK: 0.022,
  muG: 0.6,
  sigmaG: 0.15,
  cRep: 1.0,
  dt: 0.1,
};

export interface ParticleLeniaState {
  n: number;
  x: Float64Array;
  y: Float64Array;
  /** Local potential U(p_i) cached for rendering halo & status */
  U: Float64Array;
}

/** Initialize 200 particles uniformly inside a 12x12 square centered at origin (seeded). */
export function createParticleLenia(n = 200, seed = 2026): ParticleLeniaState {
  const rand = mulberry32(seed);
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const U = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = (rand() - 0.5) * 12;
    y[i] = (rand() - 0.5) * 12;
  }
  return { n, x, y, U };
}

/** Evaluate scalar field E_i(x, y) = R(x, y) - G(U(x, y)) excluding particle `excludeIdx` (no self-interaction). */
export function evalParticleEnergyAt(
  st: ParticleLeniaState,
  p: ParticleLeniaParams,
  px: number,
  py: number,
  excludeIdx: number,
): { U: number; G: number; R: number; E: number } {
  const { n, x, y } = st;
  let U = 0;
  let R = 0;
  const invSigK2 = 1 / (p.sigmaK * p.sigmaK);

  for (let j = 0; j < n; j++) {
    if (j === excludeIdx) continue;
    const dx = px - x[j];
    const dy = py - y[j];
    const d = Math.hypot(dx, dy);
    const dr = d - p.muK;
    U += p.wK * Math.exp(-(dr * dr) * invSigK2);
    if (d < 1) {
      const gap = 1 - d;
      R += 0.5 * p.cRep * gap * gap;
    }
  }
  const du = U - p.muG;
  const G = Math.exp(-(du * du) / (p.sigmaG * p.sigmaG));
  return { U, G, R, E: R - G };
}

/**
 * Exact velocity v_i = -grad_x[R(x) - G(U(x))]|_{x = p_i} without self-interaction.
 */
export function computeParticleVelocities(
  st: ParticleLeniaState,
  p: ParticleLeniaParams,
  vx: Float64Array,
  vy: Float64Array,
): void {
  const { n, x, y, U } = st;
  const invSigK2 = 1 / (p.sigmaK * p.sigmaK);
  const invSigG2 = 1 / (p.sigmaG * p.sigmaG);

  for (let i = 0; i < n; i++) {
    const xi = x[i], yi = y[i];
    let uSum = 0;
    let dUx = 0, dUy = 0;
    let negGradRx = 0, negGradRy = 0;

    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const dx = xi - x[j];
      const dy = yi - y[j];
      const d = Math.hypot(dx, dy);
      if (d < 1e-12) continue;

      // Kernel K(d) = wK * exp(-(d - muK)^2 / sigmaK^2)
      const dr = d - p.muK;
      const kVal = p.wK * Math.exp(-(dr * dr) * invSigK2);
      uSum += kVal;
      // dK/dd = K(d) * (-2 * (d - muK) / sigmaK^2)
      const dK = kVal * (-2 * dr * invSigK2) / d;
      dUx += dK * dx;
      dUy += dK * dy;

      // Repulsion R = (cRep / 2) * max(1 - d, 0)^2 => -grad R = cRep * (1 - d) * (p_i - p_j) / d
      if (d < 1) {
        const rep = (p.cRep * (1 - d)) / d;
        negGradRx += rep * dx;
        negGradRy += rep * dy;
      }
    }

    U[i] = uSum;
    const du = uSum - p.muG;
    const gVal = Math.exp(-(du * du) * invSigG2);
    // dG/du = G(u) * (-2 * (u - muG) / sigmaG^2)
    const dG = gVal * (-2 * du * invSigG2);

    // -grad[R - G(U)] = -grad R + G'(U) * grad U
    vx[i] = negGradRx + dG * dUx;
    vy[i] = negGradRy + dG * dUy;
  }
}

export function stepParticleLenia(
  st: ParticleLeniaState,
  p: ParticleLeniaParams,
  vx: Float64Array,
  vy: Float64Array,
  pull?: { x: number; y: number; strength: number } | null,
): void {
  computeParticleVelocities(st, p, vx, vy);
  const { n, x, y } = st;
  const dt = p.dt;
  for (let i = 0; i < n; i++) {
    let dx = vx[i];
    let dy = vy[i];
    if (pull) {
      const px = pull.x - x[i];
      const py = pull.y - y[i];
      const d = Math.hypot(px, py);
      if (d > 0.2 && d < 8) {
        const f = pull.strength * Math.exp(-d * 0.25) / d;
        dx += px * f;
        dy += py * f;
      }
    }
    x[i] += dx * dt;
    y[i] += dy * dt;
  }
}
