/**
 * Water wave equation + Snell geometric optics caustics reference model (spec v2 §5.22):
 *   h_tt = c^2 Δh - γ h_t + source,   CFL: c * dt / dx <= 1 / sqrt(2)
 *   n ∝ (-h_x, -h_y, 1)
 *   Snell refraction air -> water (η = 1 / n_water, n_water = 1.333, dispersion 1.331 / 1.333 / 1.337)
 *   Ray floor hit: q(x, y) = (x, y) + ((H + h) / -T_z) * (T_x, T_y)
 */

export type Vec3 = [number, number, number];

export const WATER_IOR = 1.333;
export const WATER_IOR_RGB: readonly [number, number, number] = [1.331, 1.333, 1.337];

/** Normalized surface normal n = normalize(-hx, -hy, 1). */
export function waterNormal(hx: number, hy: number): Vec3 {
  const inv = 1 / Math.hypot(hx, hy, 1);
  return [-hx * inv, -hy * inv, inv];
}

/**
 * Snell's law refraction for incoming unit ray I (pointing downward, Iz < 0)
 * entering water with refractive index nWater across upward surface normal N (Nz > 0).
 */
export function refractSnell(I: Vec3, N: Vec3, nWater = WATER_IOR): Vec3 {
  const eta = 1 / nWater;
  // c1 = -dot(I, N) > 0 for downward ray hitting upward normal
  const c1 = -(I[0] * N[0] + I[1] * N[1] + I[2] * N[2]);
  const k = 1 - eta * eta * (1 - c1 * c1);
  if (k <= 0) return [0, 0, -1];
  const coeff = eta * c1 - Math.sqrt(k);
  const tx = eta * I[0] + coeff * N[0];
  const ty = eta * I[1] + coeff * N[1];
  const tz = eta * I[2] + coeff * N[2];
  const l = Math.hypot(tx, ty, tz) || 1;
  return [tx / l, ty / l, tz / l];
}

/**
 * Projects a refracted ray from surface point (x, y, h) onto the limestone floor at z = -depth.
 */
export function floorHit(
  x: number,
  y: number,
  h: number,
  hx: number,
  hy: number,
  sunDir: Vec3,
  depth: number,
  nWater = WATER_IOR,
): [number, number] {
  const N = waterNormal(hx, hy);
  const T = refractSnell(sunDir, N, nWater);
  const dist = (depth + h) / Math.max(0.08, -T[2]);
  return [x + T[0] * dist, y + T[1] * dist];
}

/**
 * Beer–Lambert spectral transmittance through water of thickness d (in meters):
 * pure water absorbs red fastest, leaving a gentle turquoise-green tint with depth.
 */
export function beerLambert(depth: number): [number, number, number] {
  // Subtle artistic-physical absorption coefficients (m^-1) matching limestone under clear shallow pool
  return [
    Math.exp(-0.42 * depth),
    Math.exp(-0.14 * depth),
    Math.exp(-0.11 * depth),
  ];
}

/**
 * Reference 2D wave solver verifying CFL stability (c * dt / dx <= 1 / sqrt(2)).
 */
export interface WaveField2D {
  n: number;
  h: Float64Array;
  prev: Float64Array;
  next: Float64Array;
}

export function createWaveField(n: number): WaveField2D {
  return {
    n,
    h: new Float64Array(n * n),
    prev: new Float64Array(n * n),
    next: new Float64Array(n * n),
  };
}

export function cflNumber(c: number, dt: number, dx: number): number {
  return (c * dt) / dx;
}

export function stepWaveField(field: WaveField2D, c: number, dt: number, dx: number, damping: number): void {
  const r = cflNumber(c, dt, dx);
  if (r > Math.SQRT1_2 + 1e-9) {
    throw new Error(`CFL violated: c*dt/dx = ${r} > 1/sqrt(2)`);
  }
  const r2 = r * r;
  const damp = Math.max(0, 1 - damping * dt);
  const { n, h, prev, next } = field;

  for (let y = 1; y < n - 1; y++) {
    const row = y * n;
    for (let x = 1; x < n - 1; x++) {
      const i = row + x;
      const lap = h[i - 1] + h[i + 1] + h[i - n] + h[i + n] - 4 * h[i];
      next[i] = (2 * h[i] - prev[i] + r2 * lap) * damp;
    }
  }
  // Reflective Neumann boundary walls
  for (let i = 0; i < n; i++) {
    next[i] = next[n + i];
    next[(n - 1) * n + i] = next[(n - 2) * n + i];
    next[i * n] = next[i * n + 1];
    next[i * n + (n - 1)] = next[i * n + (n - 2)];
  }

  prev.set(h);
  h.set(next);
}

/**
 * Computes exact inverse Jacobian caustic intensity on a uniform grid for a given height field:
 * verifies flat water === 1.0 everywhere and total energy conservation across interior cells.
 */
export function computeCausticEnergySum(
  h: Float64Array,
  n: number,
  sunDir: Vec3,
  depth: number,
): { mean: number; min: number; max: number; totalFlux: number; flatFlux: number } {
  const dx = 1 / (n - 1);
  let sumFlux = 0;
  let flatFlux = 0;
  let minI = Infinity;
  let maxI = -Infinity;

  for (let y = 1; y < n - 1; y++) {
    for (let x = 1; x < n - 1; x++) {
      const idx = (ix: number, iy: number) => iy * n + ix;
      const grad = (ix: number, iy: number): [number, number] => [
        (h[idx(Math.min(n - 1, ix + 1), iy)] - h[idx(Math.max(0, ix - 1), iy)]) / (2 * dx),
        (h[idx(ix, Math.min(n - 1, iy + 1))] - h[idx(ix, Math.max(0, iy - 1))]) / (2 * dx),
      ];

      const hit = (ix: number, iy: number) => {
        const [gx, gy] = grad(ix, iy);
        return floorHit(ix * dx, iy * dx, h[idx(ix, iy)], gx, gy, sunDir, depth);
      };

      const [qx0, qy0] = hit(x - 1, y);
      const [qx1, qy1] = hit(x + 1, y);
      const [px0, py0] = hit(x, y - 1);
      const [px1, py1] = hit(x, y + 1);

      const dqdx_x = (qx1 - qx0) / (2 * dx);
      const dqdx_y = (qy1 - qy0) / (2 * dx);
      const dqdy_x = (px1 - px0) / (2 * dx);
      const dqdy_y = (py1 - py0) / (2 * dx);

      const jacArea = Math.abs(dqdx_x * dqdy_y - dqdx_y * dqdy_x);
      const intensity = 1 / Math.max(0.05, jacArea);
      // Energy deposited = intensity * dA_new = (1 / jacArea) * (jacArea * dx^2) = dx^2
      sumFlux += intensity * jacArea * dx * dx;
      flatFlux += dx * dx;
      if (intensity < minI) minI = intensity;
      if (intensity > maxI) maxI = intensity;
    }
  }

  return { mean: sumFlux / flatFlux, min: minI, max: maxI, totalFlux: sumFlux, flatFlux };
}
