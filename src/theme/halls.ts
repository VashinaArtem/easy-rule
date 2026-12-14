import type { HallId } from '../exhibits/types';

export type ThemeId = 'lobby' | HallId;

export interface HallTheme {
  scheme: 'light' | 'dark';
  /** Room background; the canvas background of every work in the hall matches it exactly. */
  wall: string;
  /** Raised interface surfaces: panels, buttons, sheets. */
  surface: string;
  ink: string;
  inkSoft: string;
  /** Hairlines and borders. */
  line: string;
  /** Interface accent (focus, active state, markers). Cobalt across the building, tuned per wall for contrast. */
  ui: string;
  /** Material accents used by the works of the hall. */
  materials: Record<string, string>;
}

export const themes: Record<ThemeId, HallTheme> = {
  lobby: {
    scheme: 'light',
    wall: '#F6EFDC',
    surface: '#EAE0C7',
    ink: '#192D49',
    inkSoft: '#514D43',
    line: '#B6AA91',
    ui: '#2E47F5',
    materials: {},
  },
  infinity: {
    scheme: 'light',
    wall: '#EDEFEB',
    surface: '#D5D9D3',
    ink: '#15171D',
    inkSoft: '#4A5157',
    line: '#C3C8C1',
    ui: '#2E47F5',
    materials: { halo: '#8C9BFF', gold: '#B8913A' },
  },
  chaos: {
    scheme: 'dark',
    wall: '#15120F',
    surface: '#2A2520',
    ink: '#E9E2D2',
    inkSoft: '#A39A8B',
    line: '#3A332C',
    ui: '#8C9BFF',
    materials: { bone: '#E9E2D2', ember: '#E3A857', lichen: '#8FA77A' },
  },
  harmony: {
    scheme: 'dark',
    wall: '#10163A',
    surface: '#1C2452',
    ink: '#F0ECE3',
    inkSoft: '#9AA0BE',
    line: '#2B3576',
    ui: '#8C9BFF',
    materials: { brass: '#C9A35E', quartz: '#E6DDCB', steel: '#1E2127', milk: '#F0ECE3' },
  },
  space: {
    scheme: 'light',
    wall: '#D4D6D2',
    surface: '#C6C9C4',
    ink: '#1A1C22',
    inkSoft: '#4D535A',
    line: '#B3B7B1',
    ui: '#1F3FD1',
    materials: { floor: '#B8BBB5', porcelain: '#F4F3EF', glaze: '#1F3FD1', biscuit: '#E7E3DA' },
  },
  flows: {
    scheme: 'dark',
    wall: '#071A1F',
    surface: '#0F2E34',
    ink: '#E4EEEC',
    inkSoft: '#8FA9A6',
    line: '#1C3F46',
    ui: '#8C9BFF',
    materials: { limestone: '#D8D1C0', sunlight: '#F6EBC8', foam: '#E4EEEC' },
  },
};

const VARS: [keyof HallTheme, string][] = [
  ['wall', '--wall'],
  ['surface', '--surface'],
  ['ink', '--ink'],
  ['inkSoft', '--ink-soft'],
  ['line', '--line'],
  ['ui', '--ui'],
];

/** Writes the theme tokens as CSS custom properties on `el` (the document root by default). */
export function applyTheme(id: ThemeId, el: HTMLElement = document.documentElement) {
  const t = themes[id];
  for (const [key, name] of VARS) el.style.setProperty(name, t[key] as string);
  el.dataset.hall = id;
  el.style.colorScheme = t.scheme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.wall);
}

export function hexToRgb01(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// ---- OKLab interpolation, used for the lobby enfilade ----

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function rgbToOklab([r, g, b]: [number, number, number]): [number, number, number] {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToRgb([L, a, b]: [number, number, number]): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb: [number, number, number] = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return rgb.map((c) => Math.min(1, Math.max(0, toGamma(c)))) as [number, number, number];
}

export function mixOklab(a: string, b: string, t: number): string {
  const A = rgbToOklab(hexToRgb01(a));
  const B = rgbToOklab(hexToRgb01(b));
  const rgb = oklabToRgb([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
  return '#' + rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
}

/** Interpolated tokens between two themes, for scroll-linked transitions. */
export function mixThemes(a: ThemeId, b: ThemeId, t: number): Pick<HallTheme, 'wall' | 'surface' | 'ink' | 'inkSoft' | 'line' | 'ui'> {
  const A = themes[a];
  const B = themes[b];
  return {
    wall: mixOklab(A.wall, B.wall, t),
    surface: mixOklab(A.surface, B.surface, t),
    ink: mixOklab(A.ink, B.ink, t),
    inkSoft: mixOklab(A.inkSoft, B.inkSoft, t),
    line: mixOklab(A.line, B.line, t),
    ui: mixOklab(A.ui, B.ui, t),
  };
}
