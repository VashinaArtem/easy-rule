export type Family = 'clifford' | 'dejong';

export interface AttractorParams {
  family: Family;
  a: number;
  b: number;
  c: number;
  d: number;
}

export interface AttractorPreset extends AttractorParams {
  id: string;
  name: { ru: string; en: string };
  note: { ru: string; en: string };
}

export const PRESETS: readonly AttractorPreset[] = [
  {
    id: 'clifford-silk',
    family: 'clifford',
    a: -1.4,
    b: 1.6,
    c: 1.0,
    d: 0.7,
    name: { ru: 'Клиффорд · Шёлк', en: 'Clifford · Silk' },
    note: { ru: 'a = −1,4, b = 1,6, c = 1, d = 0,7', en: 'a = −1.4, b = 1.6, c = 1, d = 0.7' },
  },
  {
    id: 'clifford-veil',
    family: 'clifford',
    a: -1.7,
    b: 1.8,
    c: -0.9,
    d: -0.4,
    name: { ru: 'Клиффорд · Вуаль', en: 'Clifford · Veil' },
    note: { ru: 'тонкие складки', en: 'fine folds' },
  },
  {
    id: 'clifford-shell',
    family: 'clifford',
    a: 1.7,
    b: 1.7,
    c: 0.6,
    d: 1.2,
    name: { ru: 'Клиффорд · Раковина', en: 'Clifford · Shell' },
    note: { ru: 'симметричный виток', en: 'symmetric curl' },
  },
  {
    id: 'dejong-wing',
    family: 'dejong',
    a: 1.4,
    b: -2.3,
    c: 2.4,
    d: -2.1,
    name: { ru: 'Де Йонг · Крыло', en: 'de Jong · Wing' },
    note: { ru: 'sin(ay) − cos(bx)', en: 'sin(ay) − cos(bx)' },
  },
  {
    id: 'dejong-weave',
    family: 'dejong',
    a: -2.0,
    b: -2.0,
    c: -1.2,
    d: 2.0,
    name: { ru: 'Де Йонг · Плетение', en: 'de Jong · Weave' },
    note: { ru: 'ажурная ткань', en: 'woven lattice' },
  },
];

/** Single simultaneous step of Clifford or Peter de Jong map. */
export function stepMap(x: number, y: number, p: AttractorParams): [number, number] {
  if (p.family === 'clifford') {
    return [
      Math.sin(p.a * y) + p.c * Math.cos(p.a * x),
      Math.sin(p.b * x) + p.d * Math.cos(p.b * y),
    ];
  }
  return [
    Math.sin(p.a * y) - Math.cos(p.b * x),
    Math.sin(p.c * x) - Math.cos(p.d * y),
  ];
}

/**
 * Analytic upper bound on |x|, |y| for frame scaling:
 * Clifford: |x| <= 1 + |c|, |y| <= 1 + |d|
 * De Jong:  |x| <= 2, |y| <= 2
 */
export function attractorBounds(p: AttractorParams): { maxX: number; maxY: number } {
  if (p.family === 'clifford') {
    return { maxX: 1 + Math.abs(p.c), maxY: 1 + Math.abs(p.d) };
  }
  return { maxX: 2, maxY: 2 };
}

/**
 * Estimate maximal Lyapunov exponent via tangent vector renormalization along the orbit.
 * Positive value indicates chaotic stretching rather than a fixed point / short cycle.
 */
export function estimateLyapunov(p: AttractorParams, burnIn = 300, steps = 6000): number {
  let x = 0.1;
  let y = 0.1;
  for (let i = 0; i < burnIn; i++) {
    [x, y] = stepMap(x, y, p);
  }
  let vx = 1;
  let vy = 0;
  let sumLog = 0;
  for (let i = 0; i < steps; i++) {
    let j00: number, j01: number, j10: number, j11: number;
    if (p.family === 'clifford') {
      j00 = -p.c * p.a * Math.sin(p.a * x);
      j01 = p.a * Math.cos(p.a * y);
      j10 = p.b * Math.cos(p.b * x);
      j11 = -p.d * p.b * Math.sin(p.b * y);
    } else {
      j00 = p.b * Math.sin(p.b * x);
      j01 = p.a * Math.cos(p.a * y);
      j10 = p.c * Math.cos(p.c * x);
      j11 = p.d * Math.sin(p.d * y);
    }
    const nvx = j00 * vx + j01 * vy;
    const nvy = j10 * vx + j11 * vy;
    const norm = Math.hypot(nvx, nvy);
    if (norm > 1e-12) {
      sumLog += Math.log(norm);
      vx = nvx / norm;
      vy = nvy / norm;
    } else {
      vx = 1;
      vy = 0;
    }
    [x, y] = stepMap(x, y, p);
  }
  return sumLog / steps;
}

/**
 * Measure coverage fraction on a coarse 64×64 grid to detect collapsed (periodic/point) orbits.
 */
export function measureCoverage(p: AttractorParams, samples = 25000): number {
  const N = 64;
  const seen = new Uint8Array(N * N);
  const { maxX, maxY } = attractorBounds(p);
  const invX = 0.5 / Math.max(0.5, maxX);
  const invY = 0.5 / Math.max(0.5, maxY);

  let x = 0.1;
  let y = 0.1;
  for (let i = 0; i < 200; i++) {
    [x, y] = stepMap(x, y, p);
  }
  let count = 0;
  for (let i = 0; i < samples; i++) {
    [x, y] = stepMap(x, y, p);
    const ix = Math.floor((x * invX + 0.5) * N);
    const iy = Math.floor((y * invY + 0.5) * N);
    if (ix >= 0 && ix < N && iy >= 0 && iy < N) {
      const idx = iy * N + ix;
      if (!seen[idx]) {
        seen[idx] = 1;
        count++;
      }
    }
  }
  return count / (N * N);
}

/**
 * Fixed-reference asinh tone compression: maps normalized density `rho` (visits per
 * expected uniform visit) into [0, 1] without frame-max normalization.
 */
export function asinhTone(rho: number, rhoRef = 0.9, cap = 28): number {
  if (rho <= 0) return 0;
  const v = Math.asinh(rho / rhoRef) / Math.asinh(cap / rhoRef);
  return v > 1 ? 1 : v;
}
