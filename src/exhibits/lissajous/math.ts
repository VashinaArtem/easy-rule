import type { Localized } from '../../i18n/lang';

export type Pt = [number, number];

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) [x, y] = [y, x % y];
  return x || 1;
}

/** Lissajous curve point: x = A sin(2π fx t + φ), y = B sin(2π fy t). */
export function lissajousPoint(t: number, fx: number, fy: number, phiRad: number, A = 1, B = 1): Pt {
  return [A * Math.sin(2 * Math.PI * fx * t + phiRad), B * Math.sin(2 * Math.PI * fy * t)];
}

/** Exact period for integer frequency multiples kx·f0 and ky·f0. */
export function integerPeriod(kx: number, ky: number, f0 = 1): number {
  return 1 / (gcd(kx, ky) * f0);
}

/**
 * Adaptive sampling along [t0, t1] so arc length between consecutive points stays below maxChord,
 * independent of frame rate.
 */
export function sampleArc(
  t0: number,
  t1: number,
  fx: number,
  fy: number,
  phiRad: number,
  A = 1,
  B = 1,
  maxChord = 0.025,
): { t: number; x: number; y: number }[] {
  const span = Math.max(0, t1 - t0);
  if (span === 0) return [];
  const maxSpeed = 2 * Math.PI * Math.hypot(A * fx, B * fy);
  const steps = Math.max(1, Math.min(4000, Math.ceil((span * maxSpeed) / maxChord)));
  const out: { t: number; x: number; y: number }[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = t0 + (span * i) / steps;
    const [x, y] = lissajousPoint(t, fx, fy, phiRad, A, B);
    out.push({ t, x, y });
  }
  return out;
}

export interface LissajousPreset {
  id: string;
  name: Localized;
  note: Localized;
  fx: number;
  fy: number;
  phiDeg: number;
}

export const presets: LissajousPreset[] = [
  { id: 'fifth', name: { ru: 'Квинта 2 : 3', en: 'Fifth 2 : 3' }, note: { ru: 'Чистое отношение — фигура замирает', en: 'Pure ratio — the figure stands still' }, fx: 2, fy: 3, phiDeg: 45 },
  { id: 'circle', name: { ru: 'Унисон 1 : 1', en: 'Unison 1 : 1' }, note: { ru: 'Круг при сдвиге фазы 90°', en: 'A circle at 90° phase shift' }, fx: 1, fy: 1, phiDeg: 90 },
  { id: 'octave', name: { ru: 'Октава 1 : 2', en: 'Octave 1 : 2' }, note: { ru: 'Восьмёрка — удвоенная частота', en: 'Figure eight — doubled frequency' }, fx: 1, fy: 2, phiDeg: 90 },
  { id: 'fourth', name: { ru: 'Кварта 3 : 4', en: 'Fourth 3 : 4' }, note: { ru: 'Три петли на четыре', en: 'Three loops by four' }, fx: 3, fy: 4, phiDeg: 60 },
  { id: 'sixth', name: { ru: 'Секста 3 : 5', en: 'Sixth 3 : 5' }, note: { ru: 'Симметричный узел', en: 'Symmetric knot' }, fx: 3, fy: 5, phiDeg: 45 },
  { id: 'detuned', name: { ru: 'Лёгкая расстройка', en: 'Slight detune' }, note: { ru: '2 : 3,02 — фигура медленно вращается', en: '2 : 3.02 — the pattern slowly turns' }, fx: 2, fy: 3.02, phiDeg: 30 },
];
