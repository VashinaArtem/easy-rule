/**
 * 2D Incompressible Navier–Stokes reference model & Ebru marbling pigments (spec v2 §5.21):
 *   ∂u/∂t + (u·∇)u = −∇p + νΔu + f,   ∇·u = 0
 *   ∂c/∂t + u·∇c   = κΔc
 * Closed boundary walls (zero normal velocity), semi-Lagrangian advection,
 * viscous Jacobi diffusion, and Hodge projection Δp = div(u*)/dt.
 */

export interface EbruPigment {
  id: string;
  name: { ru: string; en: string };
  hex: string;
  rgb: [number, number, number];
}

/** Traditional Ebru pigments on paper (#ECE7DC) & luminous deep-water counterparts. */
export const EBRU_PIGMENTS: readonly EbruPigment[] = [
  { id: 'indigo',   name: { ru: 'Индиго',  en: 'Indigo' },   hex: '#1D3E72', rgb: [0.114, 0.243, 0.447] },
  { id: 'madder',   name: { ru: 'Марена',  en: 'Madder' },   hex: '#A8382B', rgb: [0.659, 0.220, 0.169] },
  { id: 'saffron',  name: { ru: 'Шафран',  en: 'Saffron' },  hex: '#D49A2A', rgb: [0.831, 0.604, 0.165] },
  { id: 'malachite',name: { ru: 'Малахит', en: 'Malachite' },hex: '#286E59', rgb: [0.157, 0.431, 0.349] },
  { id: 'soot',     name: { ru: 'Сажа',    en: 'Lampblack' },hex: '#23262B', rgb: [0.137, 0.149, 0.169] },
];

export interface FluidGrid2D {
  n: number;
  u: Float64Array;
  v: Float64Array;
  uTmp: Float64Array;
  vTmp: Float64Array;
  p: Float64Array;
  pTmp: Float64Array;
  div: Float64Array;
  dye: Float64Array;
  dyeTmp: Float64Array;
}

export function createFluidGrid(n: number): FluidGrid2D {
  const len = n * n;
  return {
    n,
    u: new Float64Array(len),
    v: new Float64Array(len),
    uTmp: new Float64Array(len),
    vTmp: new Float64Array(len),
    p: new Float64Array(len),
    pTmp: new Float64Array(len),
    div: new Float64Array(len),
    dye: new Float64Array(len),
    dyeTmp: new Float64Array(len),
  };
}

/** Enforce closed no-slip walls around the domain boundary. */
export function enforceClosedWalls(u: Float64Array, v: Float64Array, n: number): void {
  for (let i = 0; i < n; i++) {
    // Bottom & top
    u[i] = 0; v[i] = 0;
    u[(n - 1) * n + i] = 0; v[(n - 1) * n + i] = 0;
    // Left & right
    u[i * n] = 0; v[i * n] = 0;
    u[i * n + (n - 1)] = 0; v[i * n + (n - 1)] = 0;
  }
}

/** Computes discrete L2 norm of velocity divergence inside interior cells. */
export function divergenceL2(u: Float64Array, v: Float64Array, n: number): number {
  let sum = 0;
  const h = 1 / n;
  for (let y = 1; y < n - 1; y++) {
    const row = y * n;
    for (let x = 1; x < n - 1; x++) {
      const d = (u[row + x + 1] - u[row + x - 1] + v[(y + 1) * n + x] - v[(y - 1) * n + x]) / (2 * h);
      sum += d * d;
    }
  }
  return Math.sqrt(sum * h * h);
}

/** Bilinear sample with clamped coordinates. */
function sampleBilinear(field: Float64Array, n: number, fx: number, fy: number): number {
  const x = Math.max(0.5, Math.min(n - 1.5, fx));
  const y = Math.max(0.5, Math.min(n - 1.5, fy));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = x - x0;
  const sy = y - y0;
  const i00 = y0 * n + x0;
  const a = field[i00] * (1 - sx) + field[i00 + 1] * sx;
  const b = field[i00 + n] * (1 - sx) + field[i00 + n + 1] * sx;
  return a * (1 - sy) + b * sy;
}

/** Semi-Lagrangian advection on closed box. */
export function advectScalar(
  src: Float64Array,
  dst: Float64Array,
  u: Float64Array,
  v: Float64Array,
  n: number,
  dt: number,
): void {
  const scale = dt * n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const px = x - u[i] * scale;
      const py = y - v[i] * scale;
      dst[i] = sampleBilinear(src, n, px, py);
    }
  }
}

/** Hodge projection: solves Δp = div(u*) via Jacobi iterations and subtracts ∇p. */
export function projectVelocity(grid: FluidGrid2D, iterations = 80): void {
  const { n, u, v, p, pTmp, div } = grid;
  enforceClosedWalls(u, v, n);

  for (let y = 1; y < n - 1; y++) {
    const row = y * n;
    for (let x = 1; x < n - 1; x++) {
      div[row + x] = 0.5 * (u[row + x + 1] - u[row + x - 1] + v[(y + 1) * n + x] - v[(y - 1) * n + x]);
      p[row + x] = 0;
    }
  }

  let pRead = p;
  let pWrite = pTmp;
  for (let it = 0; it < iterations; it++) {
    for (let y = 1; y < n - 1; y++) {
      const row = y * n;
      for (let x = 1; x < n - 1; x++) {
        pWrite[row + x] =
          0.25 * (pRead[row + x - 1] + pRead[row + x + 1] + pRead[(y - 1) * n + x] + pRead[(y + 1) * n + x] - div[row + x]);
      }
    }
    // Homogeneous Neumann boundary condition ∂p/∂n = 0
    for (let i = 1; i < n - 1; i++) {
      pWrite[i] = pWrite[n + i];
      pWrite[(n - 1) * n + i] = pWrite[(n - 2) * n + i];
      pWrite[i * n] = pWrite[i * n + 1];
      pWrite[i * n + (n - 1)] = pWrite[i * n + (n - 2)];
    }
    const swap = pRead;
    pRead = pWrite;
    pWrite = swap;
  }

  for (let y = 1; y < n - 1; y++) {
    const row = y * n;
    for (let x = 1; x < n - 1; x++) {
      u[row + x] -= 0.5 * (pRead[row + x + 1] - pRead[row + x - 1]);
      v[row + x] -= 0.5 * (pRead[(y + 1) * n + x] - pRead[(y - 1) * n + x]);
    }
  }
  enforceClosedWalls(u, v, n);
}

/** Computes teeth coordinates perpendicular to a stroke direction for the Ebru comb tool. */
export function combToothOffsets(
  dx: number,
  dy: number,
  teethCount = 7,
  spacing = 0.065,
): [number, number][] {
  const len = Math.hypot(dx, dy);
  const px = len > 1e-6 ? -dy / len : 0;
  const py = len > 1e-6 ? dx / len : 1;
  const out: [number, number][] = [];
  const half = (teethCount - 1) * 0.5;
  for (let k = 0; k < teethCount; k++) {
    const offset = (k - half) * spacing;
    out.push([px * offset, py * offset]);
  }
  return out;
}
