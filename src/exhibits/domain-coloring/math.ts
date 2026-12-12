export interface ComplexPoint {
  x: number;
  y: number;
}

export type FormulaMode = 'rational' | 'sin' | 'exp';

export interface DomainPreset {
  id: 'rational' | 'z' | 'inv' | 'sin' | 'exp';
  name: { ru: string; en: string };
  note: { ru: string; en: string };
  mode: FormulaMode;
  zeros: readonly ComplexPoint[];
  poles: readonly ComplexPoint[];
  scale: number;
}

export const PRESETS: readonly DomainPreset[] = [
  {
    id: 'rational',
    name: { ru: 'Нуль и два полюса', en: 'One zero, two poles' },
    note: { ru: 'подведите нуль к полюсу', en: 'drag the zero onto a pole' },
    mode: 'rational',
    zeros: [{ x: 0, y: 0.45 }],
    poles: [
      { x: -0.9, y: -0.25 },
      { x: 0.9, y: -0.25 },
    ],
    scale: 1,
  },
  {
    id: 'z',
    name: { ru: 'f(z) = z', en: 'f(z) = z' },
    note: { ru: 'один нуль, обход +1', en: 'single zero, winding +1' },
    mode: 'rational',
    zeros: [{ x: 0, y: 0 }],
    poles: [],
    scale: 1,
  },
  {
    id: 'inv',
    name: { ru: 'f(z) = 1 / z', en: 'f(z) = 1 / z' },
    note: { ru: 'один полюс, обход −1', en: 'single pole, winding −1' },
    mode: 'rational',
    zeros: [],
    poles: [{ x: 0, y: 0 }],
    scale: 1,
  },
  {
    id: 'sin',
    name: { ru: 'f(z) = sin z', en: 'f(z) = sin z' },
    note: { ru: 'цепь нулей на оси x', en: 'periodic zeros along ℝ' },
    mode: 'sin',
    zeros: [],
    poles: [],
    scale: 1,
  },
  {
    id: 'exp',
    name: { ru: 'f(z) = exp z', en: 'f(z) = exp z' },
    note: { ru: 'без нулей и полюсов', en: 'neither zeros nor poles' },
    mode: 'exp',
    zeros: [],
    poles: [],
    scale: 1,
  },
];

export const MAX_ROOTS = 6;
export const CANCEL_EPS = 0.04;

export interface EvalResult {
  /** ln |f(z)| */
  logAbs: number;
  /** arg f(z) in (-π, π] */
  arg: number;
  /** True if z coincides with an uncanceled zero or pole */
  singular: boolean;
}

/**
 * Filter out exact/near-exact zero–pole cancellations for clean algebraic evaluation
 * and explicit singularity masking.
 */
export function filterCanceled(
  zeros: readonly ComplexPoint[],
  poles: readonly ComplexPoint[],
  eps = 1e-9,
): { zeros: ComplexPoint[]; poles: ComplexPoint[]; canceledCount: number } {
  const usedP = new Array(poles.length).fill(false);
  const outZ: ComplexPoint[] = [];
  let canceledCount = 0;

  for (const z of zeros) {
    let matched = -1;
    let bestD = eps;
    for (let j = 0; j < poles.length; j++) {
      if (usedP[j]) continue;
      const d = Math.hypot(z.x - poles[j].x, z.y - poles[j].y);
      if (d < bestD) {
        bestD = d;
        matched = j;
      }
    }
    if (matched >= 0) {
      usedP[matched] = true;
      canceledCount++;
    } else {
      outZ.push(z);
    }
  }
  const outP = poles.filter((_, j) => !usedP[j]);
  return { zeros: outZ, poles: outP, canceledCount };
}

/**
 * Overflow-free evaluation of log|f(z)| and arg f(z) via sum of factor logs & angles.
 */
export function evalDomain(
  zx: number,
  zy: number,
  mode: FormulaMode,
  zeros: readonly ComplexPoint[],
  poles: readonly ComplexPoint[],
  scale = 1,
): EvalResult {
  if (mode === 'exp') {
    // f(z) = exp(scale * z) => log|f| = scale * x, arg f = scale * y
    const logAbs = scale * zx;
    const rawArg = scale * zy;
    const arg = Math.atan2(Math.sin(rawArg), Math.cos(rawArg));
    return { logAbs, arg, singular: false };
  }

  if (mode === 'sin') {
    // sin(u + iv) = sin(u)cosh(v) + i cos(u)sinh(v)
    // For large |v|, |sin(u+iv)| ~ 0.5 * exp(|v|) -> compute without overflow
    const u = scale * zx;
    const v = scale * zy;
    const av = Math.abs(v);
    let logAbs: number;
    let arg: number;
    if (av > 12) {
      logAbs = av - Math.LN2;
      const re = Math.sin(u);
      const im = Math.cos(u) * (v >= 0 ? 1 : -1);
      arg = Math.atan2(im, re);
    } else {
      const re = Math.sin(u) * Math.cosh(v);
      const im = Math.cos(u) * Math.sinh(v);
      const r = Math.hypot(re, im);
      if (r < 1e-12) return { logAbs: -30, arg: 0, singular: true };
      logAbs = Math.log(r);
      arg = Math.atan2(im, re);
    }
    return { logAbs, arg, singular: false };
  }

  // Rational: f(z) = ∏(z - a_i) / ∏(z - b_j)
  const clean = filterCanceled(zeros, poles, 1e-9);
  let logAbs = 0;
  let phase = 0;
  for (const a of clean.zeros) {
    const dx = zx - a.x;
    const dy = zy - a.y;
    const r = Math.hypot(dx, dy);
    if (r < 1e-12) return { logAbs: -30, arg: 0, singular: true };
    logAbs += Math.log(r);
    phase += Math.atan2(dy, dx);
  }
  for (const b of clean.poles) {
    const dx = zx - b.x;
    const dy = zy - b.y;
    const r = Math.hypot(dx, dy);
    if (r < 1e-12) return { logAbs: 30, arg: 0, singular: true };
    logAbs -= Math.log(r);
    phase -= Math.atan2(dy, dx);
  }
  const arg = Math.atan2(Math.sin(phase), Math.cos(phase));
  return { logAbs, arg, singular: false };
}

/**
 * Compute discrete winding number of f(z) around a circle of radius `R` centered at `(cx, cy)`.
 */
export function windingNumber(
  mode: FormulaMode,
  zeros: readonly ComplexPoint[],
  poles: readonly ComplexPoint[],
  cx = 0,
  cy = 0,
  R = 1,
  samples = 256,
): number {
  let total = 0;
  let prev = evalDomain(cx + R, cy, mode, zeros, poles).arg;
  for (let i = 1; i <= samples; i++) {
    const t = (i / samples) * Math.PI * 2;
    const cur = evalDomain(cx + R * Math.cos(t), cy + R * Math.sin(t), mode, zeros, poles).arg;
    let d = cur - prev;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    total += d;
    prev = cur;
  }
  return total / (Math.PI * 2);
}

/**
 * Monotone bounded lightness from log|f| + constant-chroma OKLCH -> linear sRGB.
 * Chroma C = 0.11 * (1 - ((L - 0.5)/0.38)^2) stays strictly inside sRGB gamut for all hues.
 */
export function oklchDomainColor(logAbs: number, arg: number): { L: number; C: number; r: number; g: number; b: number } {
  const L = 0.58 + 0.28 * Math.tanh(0.32 * logAbs);
  const u = (L - 0.58) / 0.34;
  const C = Math.max(0, 0.098 * (1 - u * u));
  const a = C * Math.cos(arg);
  const b = C * Math.sin(arg);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  return { L, C, r, g, b: bl };
}
