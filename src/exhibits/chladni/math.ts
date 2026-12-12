/**
 * Thin isotropic simply supported square plate (Kirchhoff), modal expansion.
 *
 *   ρh ∂²w/∂t² + c ∂w/∂t + D∇⁴w = F(x, y, t),  D = E h³ / [12(1 − ν²)]
 *   φ_mn = sin(mπx/L) sin(nπy/L),  ω_mn = (π²/L²) √(D/ρh) (m² + n²)
 *
 * Coordinates x, y are in units of L (0…1). Each mode is a damped oscillator
 *   q̈ + 2ζω q̇ + ω² q = Σ_j b_j A_j sin θ_j,  b_j = φ_mn(source) / M,  M = ρhL²/4.
 */

export const PLATE = {
  E: 200e9,
  rho: 7850,
  nu: 0.3,
  h: 0.001,
  L: 0.3,
} as const;

export const G = 9.80665;
export const MODES = 12;
export const MODE_COUNT = MODES * MODES;

export const RIGIDITY = (PLATE.E * PLATE.h ** 3) / (12 * (1 - PLATE.nu ** 2));
export const MASS_PER_AREA = PLATE.rho * PLATE.h;
export const MODAL_MASS = (MASS_PER_AREA * PLATE.L ** 2) / 4;
/** ω_mn = OMEGA_UNIT · (m² + n²), rad/s. */
export const OMEGA_UNIT = (Math.PI ** 2 / PLATE.L ** 2) * Math.sqrt(RIGIDITY / MASS_PER_AREA);

export const omega = (m: number, n: number) => OMEGA_UNIT * (m * m + n * n);
export const modeFrequency = (m: number, n: number) => omega(m, n) / (2 * Math.PI);

export const F11 = modeFrequency(1, 1);
export const F_TOP = modeFrequency(MODES, MODES);
export const F_MIN = 0.5 * F11;
/** Upper limit of the base frequency range: above it a pure sine becomes piercing. */
export const F_BASE_MAX = 2600;

export const DEFAULT_ZETA = 0.008;
export const ZETA_RANGE: [number, number] = [0.002, 0.08];
export const DEFAULT_SOURCE: [number, number] = [0.37, 0.41];
/**
 * Drive force (N). At a resonance the antinodes reach roughly 5–10 g: the still regions (Γ < 1)
 * are thin bands. The off-resonant modes add a level that grows with the force but not with
 * 1/ζ; a much stronger drive lifts parts of the nodal lines above 1 g and they break into dots.
 */
export const DEFAULT_FORCE = 0.15;
export const FORCE_RANGE: [number, number] = [0.05, 1.5];

export function phi(m: number, n: number, x: number, y: number): number {
  return Math.sin(m * Math.PI * x) * Math.sin(n * Math.PI * y);
}

/** Index of mode (m, n), 1-based, in flat arrays. */
export const modeIndex = (m: number, n: number) => (n - 1) * MODES + (m - 1);

export interface Resonance {
  /** m² + n² — modes with the same sum share one frequency. */
  s: number;
  f: number;
  modes: [number, number][];
}

/** All distinct mode frequencies of the basis, ascending, with the modes that share each one. */
export function resonances(maxHz = Infinity): Resonance[] {
  const bySum = new Map<number, [number, number][]>();
  for (let m = 1; m <= MODES; m++) {
    for (let n = 1; n <= MODES; n++) {
      const s = m * m + n * n;
      if (!bySum.has(s)) bySum.set(s, []);
      bySum.get(s)!.push([m, n]);
    }
  }
  return [...bySum.entries()]
    .map(([s, modes]) => ({ s, f: (OMEGA_UNIT * s) / (2 * Math.PI), modes }))
    .filter((r) => r.f <= maxHz)
    .sort((a, b) => a.f - b.f);
}

/** Resonance nearest to f on a logarithmic scale. */
export function nearestResonance(f: number, list: Resonance[]): Resonance {
  let best = list[0];
  for (const r of list) if (Math.abs(Math.log(r.f / f)) < Math.abs(Math.log(best.f / f))) best = r;
  return best;
}

export interface Tone {
  f: number;
  /** Force amplitude, N. */
  force: number;
}

/**
 * Steady-state complex acceleration amplitude of mode (m, n) for forcing A sin(Ωt + ψ) at the source.
 * The modal acceleration is Im(a · e^{i(Ωt + ψ)}), with a = −Ω² b A / (ω² − Ω² + 2iζωΩ).
 */
export function steadyAcceleration(m: number, n: number, tone: Tone, source: [number, number], zeta: number): [number, number] {
  const w = omega(m, n);
  const W = 2 * Math.PI * tone.f;
  const b = phi(m, n, source[0], source[1]) / MODAL_MASS;
  const re = w * w - W * W;
  const im = 2 * zeta * w * W;
  const den = re * re + im * im;
  const k = (-W * W * b * tone.force) / den;
  return [k * re, -k * im];
}

/**
 * Modal acceleration amplitudes for up to two tones, relaxing toward the steady state.
 *
 * Approximation (spec §4.3): when the frequency or source changes, each mode's complex
 * amplitude approaches the new steady state with the free decay rate ζω_mn. This is the
 * slowly-varying envelope of the exact transient; the brief beat between the free and the
 * forced frequency during the transient is not shown. For constant parameters it is exact.
 */
export class PlateResponse {
  /** [re₁, im₁, re₂, im₂] per mode, in m/s². */
  readonly amp = new Float32Array(MODE_COUNT * 4);
  private target = new Float64Array(MODE_COUNT * 4);

  computeTarget(tones: (Tone | null)[], source: [number, number], zeta: number) {
    const t = this.target;
    for (let n = 1; n <= MODES; n++) {
      for (let m = 1; m <= MODES; m++) {
        const i = modeIndex(m, n) * 4;
        for (let j = 0; j < 2; j++) {
          const tone = tones[j];
          if (tone && tone.force > 0) {
            const [re, im] = steadyAcceleration(m, n, tone, source, zeta);
            t[i + 2 * j] = re;
            t[i + 2 * j + 1] = im;
          } else {
            t[i + 2 * j] = 0;
            t[i + 2 * j + 1] = 0;
          }
        }
      }
    }
  }

  /** Jump straight to the steady state (used for a settled starting composition). */
  settle(tones: (Tone | null)[], source: [number, number], zeta: number) {
    this.computeTarget(tones, source, zeta);
    for (let i = 0; i < this.amp.length; i++) this.amp[i] = this.target[i];
  }

  step(dt: number, tones: (Tone | null)[], source: [number, number], zeta: number) {
    this.computeTarget(tones, source, zeta);
    for (let n = 1; n <= MODES; n++) {
      for (let m = 1; m <= MODES; m++) {
        const k = Math.exp(-zeta * omega(m, n) * dt);
        const i = modeIndex(m, n) * 4;
        for (let c = 0; c < 4; c++) this.amp[i + c] = this.target[i + c] + (this.amp[i + c] - this.target[i + c]) * k;
      }
    }
  }
}

/**
 * Effective acceleration of the plate at (x, y) in units of g:
 *   Γ = √(2 ⟨ẅ²⟩) / g,
 * the fast-time mean taken over the audio period. For one tone Γ is the peak acceleration.
 * Sand stays put where Γ < 1 and is thrown up where Γ > 1, so the sand model uses Γ.
 *
 * `beat` = θ₁ − θ₂, the phase difference of the two tones; `cross` ∈ [0, 1] weights the
 * slow cross term (1 for close tones that beat visibly, 0 when the beat is averaged out).
 */
export function effectiveAcceleration(amp: Float32Array, x: number, y: number, beat: number, cross: number): number {
  let u1r = 0;
  let u1i = 0;
  let u2r = 0;
  let u2i = 0;
  for (let n = 1; n <= MODES; n++) {
    const sy = Math.sin(n * Math.PI * y);
    for (let m = 1; m <= MODES; m++) {
      const p = Math.sin(m * Math.PI * x) * sy;
      const i = modeIndex(m, n) * 4;
      u1r += amp[i] * p;
      u1i += amp[i + 1] * p;
      u2r += amp[i + 2] * p;
      u2i += amp[i + 3] * p;
    }
  }
  const mean = 0.5 * (u1r * u1r + u1i * u1i + u2r * u2r + u2i * u2i);
  // Re(U₁ Ū₂ e^{i·beat})
  const cr = u1r * u2r + u1i * u2i;
  const ci = u1i * u2r - u1r * u2i;
  const crossTerm = cross * (cr * Math.cos(beat) - ci * Math.sin(beat));
  return Math.sqrt(Math.max(0, 2 * (mean + crossTerm))) / G;
}

/** Weight of the slow cross term: full below 3 Hz apart, gone above 8 Hz. */
export function crossWeight(f1: number, f2: number): number {
  const d = Math.abs(f1 - f2);
  if (d <= 3) return 1;
  if (d >= 8) return 0;
  const t = (d - 3) / 5;
  return 1 - t * t * (3 - 2 * t);
}

/** Share of each mode in the response at the current amplitudes, largest first. */
export function dominantModes(amp: Float32Array, limit = 4): { m: number; n: number; share: number }[] {
  const list: { m: number; n: number; e: number }[] = [];
  let total = 0;
  for (let n = 1; n <= MODES; n++) {
    for (let m = 1; m <= MODES; m++) {
      const i = modeIndex(m, n) * 4;
      const e = amp[i] ** 2 + amp[i + 1] ** 2 + amp[i + 2] ** 2 + amp[i + 3] ** 2;
      total += e;
      list.push({ m, n, e });
    }
  }
  if (total === 0) return [];
  return list
    .sort((a, b) => b.e - a.e)
    .slice(0, limit)
    .map(({ m, n, e }) => ({ m, n, share: e / total }));
}

// ---------- Sand (approximate model, spec §4.3) ----------

/**
 * Langevin grains on the plate, in plate units (L = 1), fixed step SAND_DT:
 *   v̇ = −κ μ(Γ) ∇Γ / √(1 + (|∇Γ|/G₀)²) − γ v + σ μ(Γ) √Γ ξ(t)
 * μ(Γ) gates motion: grains rest where the plate's acceleration is below gravity.
 * Multiplicative noise alone already gathers grains where Γ is small; the drift speeds it up.
 * Not a contact model of granular matter.
 */
export const SAND = {
  dt: 1 / 120,
  gamma: 6,
  kappa: 0.12,
  g0: 10,
  sigma: 0.08,
  gateLo: 0.75,
  gateHi: 1.25,
  restitution: 0.4,
} as const;

export function mobility(gamma: number): number {
  const t = Math.min(1, Math.max(0, (gamma - SAND.gateLo) / (SAND.gateHi - SAND.gateLo)));
  return t * t * (3 - 2 * t);
}

/** Seeded generator (mulberry32) for reproducible CPU references and initial sand. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One CPU step of the sand model; mirrors the GPU shader and is used as its reference. */
export function sandStep(
  p: Float32Array,
  v: Float32Array,
  field: (x: number, y: number) => number,
  random: () => number,
) {
  const { dt, gamma, kappa, g0, sigma, restitution } = SAND;
  const e = 1e-3;
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i];
    const y = p[i + 1];
    const g = field(x, y);
    const mu = mobility(g);
    const gx = (field(x + e, y) - field(x - e, y)) / (2 * e);
    const gy = (field(x, y + e) - field(x, y - e)) / (2 * e);
    const sat = 1 / Math.sqrt(1 + (gx * gx + gy * gy) / (g0 * g0));
    // Box–Muller
    const r = Math.sqrt(-2 * Math.log(Math.max(1e-12, random())));
    const a = 2 * Math.PI * random();
    const amp = sigma * mu * Math.sqrt(Math.max(0, g)) * Math.sqrt(dt);
    let vx = v[i] + (-kappa * mu * gx * sat - gamma * v[i]) * dt + amp * r * Math.cos(a);
    let vy = v[i + 1] + (-kappa * mu * gy * sat - gamma * v[i + 1]) * dt + amp * r * Math.sin(a);
    let nx = x + vx * dt;
    let ny = y + vy * dt;
    if (nx < 0) [nx, vx] = [-nx, -vx * restitution];
    if (nx > 1) [nx, vx] = [2 - nx, -vx * restitution];
    if (ny < 0) [ny, vy] = [-ny, -vy * restitution];
    if (ny > 1) [ny, vy] = [2 - ny, -vy * restitution];
    p[i] = nx;
    p[i + 1] = ny;
    v[i] = vx;
    v[i + 1] = vy;
  }
}

// ---------- Music ----------

const NOTES = {
  ru: ['до', 'до♯', 'ре', 'ре♯', 'ми', 'фа', 'фа♯', 'соль', 'соль♯', 'ля', 'ля♯', 'си'],
  en: ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'],
};
const SUB = '₀₁₂₃₄₅₆₇₈₉';

/** Nearest equal-tempered note (A4 = 440 Hz) and the deviation in cents. */
export function nearestNote(f: number, lang: 'ru' | 'en'): { name: string; cents: number } {
  const midi = 69 + 12 * Math.log2(f / 440);
  const k = Math.round(midi);
  const cents = Math.round((midi - k) * 100);
  const octave = Math.floor(k / 12) - 1;
  const name = NOTES[lang][((k % 12) + 12) % 12] + String(octave).replace(/\d/g, (d) => SUB[Number(d)]).replace('-', '₋');
  return { name, cents };
}
