/**
 * E8 root system (240 roots in R^8, 6720 edges, Weyl reflections, and exact Coxeter plane).
 * All roots are generated in doubled integer coordinates (2*alpha ∈ Z^8, norm^2 = 8)
 * so adjacency (dot = 4) and Weyl reflections are exact without floating-point drift.
 */

export type Vec8 = readonly [number, number, number, number, number, number, number, number];

export interface E8System {
  /** 240 roots in doubled integer coords (real root = raw / 2, real norm^2 = 2). */
  rawRoots: readonly Vec8[];
  /** 240 roots in unit-scaled R^8 (norm^2 = 2). */
  roots: readonly Vec8[];
  /** 6720 undirected edges [i, j] where alpha_i · alpha_j = 1. */
  edges: readonly [number, number][];
  /** Adjacency list: each root has exactly 56 neighbors. */
  neighbors: readonly (readonly number[])[];
  /** Orthonormal 2×8 Coxeter projection basis [u1, u2] where C acts as rotation by 2π/30. */
  coxeterU: Vec8;
  coxeterV: Vec8;
  /** 8×8 Coxeter matrix C = (s1 s4 s6 s8)(s2 s3 s5 s7), satisfying C^30 = I. */
  coxeterMatrix: Float64Array;
  /** 8 simple roots (Bourbaki convention) in doubled integer coords. */
  simpleRaw: readonly Vec8[];
}

/** Standard Bourbaki simple roots of E8 in doubled integer coords (2*alpha). */
export const E8_SIMPLE_RAW: readonly Vec8[] = [
  [1, -1, -1, -1, -1, -1, -1, 1], // alpha_1
  [2, 2, 0, 0, 0, 0, 0, 0],       // alpha_2 (branch off alpha_4)
  [-2, 2, 0, 0, 0, 0, 0, 0],      // alpha_3
  [0, -2, 2, 0, 0, 0, 0, 0],      // alpha_4
  [0, 0, -2, 2, 0, 0, 0, 0],      // alpha_5
  [0, 0, 0, -2, 2, 0, 0, 0],      // alpha_6
  [0, 0, 0, 0, -2, 2, 0, 0],      // alpha_7
  [0, 0, 0, 0, 0, -2, 2, 0],      // alpha_8
];

export function dot8(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < 8; i++) s += a[i] * b[i];
  return s;
}

/** Weyl reflection s_alpha(v) = v - 2 (v·alpha)/(alpha·alpha) alpha in doubled coords (alpha·alpha = 8). */
export function reflectRaw(v: Vec8, alphaRaw: Vec8): Vec8 {
  const k = dot8(v, alphaRaw) / 4; // 2 * (v·a) / 8 = (v·a) / 4 (always integer for roots!)
  return [
    v[0] - k * alphaRaw[0],
    v[1] - k * alphaRaw[1],
    v[2] - k * alphaRaw[2],
    v[3] - k * alphaRaw[3],
    v[4] - k * alphaRaw[4],
    v[5] - k * alphaRaw[5],
    v[6] - k * alphaRaw[6],
    v[7] - k * alphaRaw[7],
  ];
}

/** 8×8 reflection matrix for a real root alpha (norm^2 = 2): S = I - alpha alpha^T. */
export function reflectionMatrix8(alphaRaw: Vec8): Float64Array {
  const M = new Float64Array(64);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      // (alpha_r * alpha_c) = (alphaRaw_r * alphaRaw_c) / 4
      M[r * 8 + c] = (r === c ? 1 : 0) - (alphaRaw[r] * alphaRaw[c]) * 0.25;
    }
  }
  return M;
}

export function mul8(A: Float64Array, B: Float64Array): Float64Array {
  const C = new Float64Array(64);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      let s = 0;
      for (let k = 0; k < 8; k++) s += A[r * 8 + k] * B[k * 8 + c];
      C[r * 8 + c] = s;
    }
  }
  return C;
}

export function applyMat8(M: Float64Array, v: readonly number[]): Vec8 {
  const out = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let r = 0; r < 8; r++) {
    let s = 0;
    for (let c = 0; c < 8; c++) s += M[r * 8 + c] * v[c];
    out[r] = s;
  }
  return out as unknown as Vec8;
}

export function identity8(): Float64Array {
  const I = new Float64Array(64);
  for (let i = 0; i < 8; i++) I[i * 8 + i] = 1;
  return I;
}

/** Multiply orthogonal 8×8 matrix R on the left by a Givens rotation in coordinate plane (i, j). */
export function applyGivens8(R: Float64Array, i: number, j: number, theta: number): Float64Array {
  const out = new Float64Array(R);
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  for (let col = 0; col < 8; col++) {
    const ri = R[i * 8 + col];
    const rj = R[j * 8 + col];
    out[i * 8 + col] = c * ri - s * rj;
    out[j * 8 + col] = s * ri + c * rj;
  }
  return out;
}

/** Re-orthonormalize an 8×8 matrix via Gram-Schmidt (maintains exact R ∈ SO(8)). */
export function orthonormalize8(M: Float64Array): Float64Array {
  const rows: number[][] = Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: 8 }, (_, c) => M[r * 8 + c]),
  );
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < i; j++) {
      const d = dot8(rows[i], rows[j]);
      for (let k = 0; k < 8; k++) rows[i][k] -= d * rows[j][k];
    }
    const norm = Math.sqrt(dot8(rows[i], rows[i]));
    if (norm > 1e-12) {
      for (let k = 0; k < 8; k++) rows[i][k] /= norm;
    }
  }
  const out = new Float64Array(64);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) out[r * 8 + c] = rows[r][c];
  }
  return out;
}

let cachedSystem: E8System | null = null;

/** Generate and cache the full E8 root system + exact Coxeter projection plane. */
export function getE8System(): E8System {
  if (cachedSystem) return cachedSystem;

  const rawRoots: Vec8[] = [];

  // 112 integer roots: (±2, ±2, 0, 0, 0, 0, 0, 0) in doubled coordinates
  for (let i = 0; i < 8; i++) {
    for (let j = i + 1; j < 8; j++) {
      for (const si of [-2, 2]) {
        for (const sj of [-2, 2]) {
          const v = [0, 0, 0, 0, 0, 0, 0, 0];
          v[i] = si;
          v[j] = sj;
          rawRoots.push(v as unknown as Vec8);
        }
      }
    }
  }

  // 128 half-integer roots: (±1, ..., ±1) with even number of minus signs
  for (let mask = 0; mask < 256; mask++) {
    let minusCount = 0;
    for (let b = 0; b < 8; b++) if (mask & (1 << b)) minusCount++;
    if (minusCount % 2 !== 0) continue;
    const v = Array.from({ length: 8 }, (_, b) => (mask & (1 << b) ? -1 : 1));
    rawRoots.push(v as unknown as Vec8);
  }

  const roots: Vec8[] = rawRoots.map(
    (r) => [r[0] * 0.5, r[1] * 0.5, r[2] * 0.5, r[3] * 0.5, r[4] * 0.5, r[5] * 0.5, r[6] * 0.5, r[7] * 0.5],
  );

  // Build adjacency: alpha · beta = 1  <=>  rawAlpha · rawBeta = 4
  const edges: [number, number][] = [];
  const neighbors: number[][] = Array.from({ length: rawRoots.length }, () => []);
  for (let i = 0; i < rawRoots.length; i++) {
    for (let j = i + 1; j < rawRoots.length; j++) {
      if (dot8(rawRoots[i], rawRoots[j]) === 4) {
        edges.push([i, j]);
        neighbors[i].push(j);
        neighbors[j].push(i);
      }
    }
  }

  // Bipartite Coxeter element C = (s1 s4 s6 s8)(s2 s3 s5 s7)
  // Indices (0-based): A = [0, 3, 5, 7], B = [1, 2, 4, 6]
  let C = identity8();
  for (const idx of [0, 3, 5, 7, 1, 2, 4, 6]) {
    C = mul8(C, reflectionMatrix8(E8_SIMPLE_RAW[idx]));
  }

  // Symmetric operator S = C + C^T has maximal eigenvalue 2*cos(2π/30) on the 2D Coxeter plane
  // (all other eigenvalues are 2*cos(2πm/30) for m ∈ {7, 11, 13}, strictly smaller in magnitude!).
  // Adding 2*I shifts spectrum to [0.04, 3.956], making power iteration converge rapidly to the exact Coxeter plane.
  const S = new Float64Array(64);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      S[r * 8 + c] = C[r * 8 + c] + C[c * 8 + r] + (r === c ? 2.0 : 0.0);
    }
  }

  let v: number[] = [1, 0.31, -0.47, 0.83, -0.19, 0.61, -0.73, 0.29];
  for (let iter = 0; iter < 180; iter++) {
    const next = applyMat8(S, v);
    const n = Math.sqrt(dot8(next, next));
    v = next.map((x) => x / n);
  }
  const u1 = v as unknown as Vec8;

  // Second basis vector u2 = orthonormalized (C * u1 - cos(12°) u1)
  const cu1 = applyMat8(C, u1);
  const proj = dot8(cu1, u1);
  const orth = cu1.map((x, i) => x - proj * u1[i]);
  const n2 = Math.sqrt(dot8(orth, orth));
  const u2 = orth.map((x) => x / n2) as unknown as Vec8;

  cachedSystem = {
    rawRoots,
    roots,
    edges,
    neighbors,
    coxeterU: u1,
    coxeterV: u2,
    coxeterMatrix: C,
    simpleRaw: E8_SIMPLE_RAW,
  };
  return cachedSystem;
}

/**
 * Construct an 8×8 orthogonal frame whose first two rows are the exact Coxeter plane (u1, u2),
 * extended to a full orthonormal basis of R^8.
 */
export function buildCoxeterFrame(sys: E8System): Float64Array {
  const M = new Float64Array(64);
  for (let c = 0; c < 8; c++) {
    M[0 * 8 + c] = sys.coxeterU[c];
    M[1 * 8 + c] = sys.coxeterV[c];
  }
  // Fill remaining 6 rows with standard basis vectors and Gram-Schmidt orthonormalize
  const basisOrder = [0, 1, 2, 3, 4, 5, 6, 7];
  let row = 2;
  for (const idx of basisOrder) {
    if (row >= 8) break;
    const cand = [0, 0, 0, 0, 0, 0, 0, 0];
    cand[idx] = 1;
    // Subtract projection onto existing rows
    for (let r = 0; r < row; r++) {
      let d = 0;
      for (let c = 0; c < 8; c++) d += cand[c] * M[r * 8 + c];
      for (let c = 0; c < 8; c++) cand[c] -= d * M[r * 8 + c];
    }
    const n = Math.sqrt(dot8(cand, cand));
    if (n > 1e-4) {
      for (let c = 0; c < 8; c++) M[row * 8 + c] = cand[c] / n;
      row++;
    }
  }
  return M;
}
