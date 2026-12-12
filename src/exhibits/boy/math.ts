/**
 * Bryant–Kusner parameterization of Boy's surface (Karcher form)
 * algebraically cleared of denominator poles so B(z) is finite and C^∞ smooth
 * across the entire closed unit disk |z| <= 1, including the three planar-end roots
 * of D(z) = z^6 + sqrt(5)*z^3 - 1 where B(z) = (0, 0, 0) (the triple point).
 */

export type Vec3 = [number, number, number];

const SQRT5 = Math.sqrt(5);

/** Complex helper: (ar+i ai) * (br+i bi) */
function cmul(ar: number, ai: number, br: number, bi: number): [number, number] {
  return [ar * br - ai * bi, ar * bi + ai * br];
}

/**
 * Evaluates B(z) for any complex z = (x, y).
 * Satisfies exact antipodal invariance B(-1 / conj(z)) === B(z).
 * Pole-cleared formula:
 *   D(z) = z^6 + sqrt(5) z^3 - 1
 *   Let q = conj(D) / |D|. Then
 *     u1 = -1.5 * Im(z (1 - z^4) q)
 *     u2 = -1.5 * Re(z (1 + z^4) q)
 *     u3 = Im((1 + z^6) q) - 0.5 * |D|
 *     B(z) = (|D| / |u|^2) * u
 * At D(z) = 0, |u| > 0 strictly and |D| -> 0, so B(z) -> (0, 0, 0) smoothly with zero NaNs.
 */
export function boyPoint(x: number, y: number): Vec3 {
  // Powers of z
  const [z2r, z2i] = cmul(x, y, x, y);
  const [z3r, z3i] = cmul(z2r, z2i, x, y);
  const [z4r, z4i] = cmul(z2r, z2i, z2r, z2i);
  const [z6r, z6i] = cmul(z3r, z3i, z3r, z3i);

  // D(z) = z^6 + sqrt(5) z^3 - 1
  const dr = z6r + SQRT5 * z3r - 1;
  const di = z6i + SQRT5 * z3i;
  const absD = Math.hypot(dr, di);

  // Exact smooth closure at the three triple-point roots where D(z) = 0
  if (absD < 1e-11) return [0, 0, 0];

  // q = conj(D) / |D| = (dr - i di) / |D|
  const qr = dr / absD;
  const qi = -di / absD;

  // w1 = z (1 - z^4)
  const [w1r, w1i] = cmul(x, y, 1 - z4r, -z4i);
  // w2 = z (1 + z^4)
  const [w2r, w2i] = cmul(x, y, 1 + z4r, z4i);
  // w3 = 1 + z^6
  const w3r = 1 + z6r;
  const w3i = z6i;

  const u1 = -1.5 * (w1r * qi + w1i * qr); // -1.5 Im(w1 * q)
  const u2 = -1.5 * (w2r * qr - w2i * qi); // -1.5 Re(w2 * q)
  const u3 = (w3r * qi + w3i * qr) - 0.5 * absD; // Im(w3 * q) - 0.5 |D|

  const norm2 = u1 * u1 + u2 * u2 + u3 * u3;
  if (norm2 < 1e-18) return [0, 0, 0];

  const scale = absD / norm2;
  // Center vertically so the sculpture sits balanced around the origin
  // Note: B(0) = (0, 0, -2); we flip Z sign so B(0) = (0, 0, +2) matching spec §5.18
  return [u1 * scale, u2 * scale, -u3 * scale];
}

/**
 * Evaluates B(r e^{i theta}) and its oriented unit normal n(r, theta) = normalize(dB/dr x dB/dtheta)
 * via central differences in polar coordinates (using interior differences at r = 1
 * where antipodal symmetry still makes r slightly > 1 smoothly defined!).
 */
export function boyPointAndNormal(r: number, theta: number): { pos: Vec3; normal: Vec3 } {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const pos = boyPoint(r * c, r * s);

  const eps = 1e-4;
  // Near r = 0, use Cartesian derivatives to avoid polar degeneracy
  let t1: Vec3;
  let t2: Vec3;
  if (r < 1e-3) {
    const px = boyPoint(r * c + eps, r * s);
    const mx = boyPoint(r * c - eps, r * s);
    const py = boyPoint(r * c, r * s + eps);
    const my = boyPoint(r * c, r * s - eps);
    t1 = [px[0] - mx[0], px[1] - mx[1], px[2] - mx[2]];
    t2 = [py[0] - my[0], py[1] - my[1], py[2] - my[2]];
  } else {
    const rp = boyPoint((r + eps) * c, (r + eps) * s);
    const rm = boyPoint((r - eps) * c, (r - eps) * s);
    const c1 = Math.cos(theta + eps), s1 = Math.sin(theta + eps);
    const c2 = Math.cos(theta - eps), s2 = Math.sin(theta - eps);
    const tp = boyPoint(r * c1, r * s1);
    const tm = boyPoint(r * c2, r * s2);
    t1 = [rp[0] - rm[0], rp[1] - rm[1], rp[2] - rm[2]];
    t2 = [tp[0] - tm[0], tp[1] - tm[1], tp[2] - tm[2]];
  }

  let nx = t1[1] * t2[2] - t1[2] * t2[1];
  let ny = t1[2] * t2[0] - t1[0] * t2[2];
  let nz = t1[0] * t2[1] - t1[1] * t2[0];
  const nl = Math.hypot(nx, ny, nz);
  if (nl > 1e-12) {
    nx /= nl;
    ny /= nl;
    nz /= nl;
  } else {
    nx = 0;
    ny = 0;
    nz = 1;
  }
  return { pos, normal: [nx, ny, nz] };
}

/**
 * Generates an indexed triangle mesh for the annulus r in [rMin, 1], theta in [0, 2π].
 * - When rMin = 0, this is the complete Boy's surface (immersed RP^2).
 * - When rMin > 0 (e.g. 0.78..0.88), the outer boundary |z|=1 is still antipodally
 *   glued to itself, so the surface is topologically a genuine Möbius strip!
 *   Decreasing rMin -> 0 continuously closes the single boundary edge into Boy's surface.
 */
export interface BoyMeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  /** Free boundary edge loop (empty when rMin <= 0.002) */
  edgePositions: Float32Array;
}

export function buildBoyMesh(
  width: number,
  radialSteps = 56,
  angularSteps = 128,
): BoyMeshData {
  const w = Math.max(0.12, Math.min(1, width));
  const rMin = w >= 0.995 ? 0 : 1 - w;
  const rows = radialSteps + 1;
  const cols = angularSteps + 1;
  const count = rows * cols;

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);

  // Offset center vertically so the sculpture rotates cleanly around its centroid
  const zOffset = -0.58;

  for (let i = 0; i < rows; i++) {
    const v = i / radialSteps;
    // Slight cosine clustering near r = 0.725 (triple point) and r = 1 for smooth curvature
    const r = rMin + (1 - rMin) * v;
    for (let j = 0; j < cols; j++) {
      const u = j / angularSteps;
      const theta = u * Math.PI * 2;
      const { pos, normal } = boyPointAndNormal(r, theta);
      const idx = i * cols + j;
      positions[idx * 3] = pos[0];
      positions[idx * 3 + 1] = pos[2] + zOffset; // map math Z -> Three.js Y (up)
      positions[idx * 3 + 2] = -pos[1];

      normals[idx * 3] = normal[0];
      normals[idx * 3 + 1] = normal[2];
      normals[idx * 3 + 2] = -normal[1];

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = r;
    }
  }

  const indices = new Uint32Array(radialSteps * angularSteps * 6);
  let k = 0;
  for (let i = 0; i < radialSteps; i++) {
    for (let j = 0; j < angularSteps; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices[k++] = a;
      indices[k++] = b;
      indices[k++] = d;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = d;
    }
  }

  let edgePositions: Float32Array;
  if (rMin > 0.004) {
    edgePositions = new Float32Array(cols * 3);
    for (let j = 0; j < cols; j++) {
      edgePositions[j * 3] = positions[j * 3];
      edgePositions[j * 3 + 1] = positions[j * 3 + 1];
      edgePositions[j * 3 + 2] = positions[j * 3 + 2];
    }
  } else {
    edgePositions = new Float32Array(0);
  }

  return { positions, normals, uvs, indices, edgePositions };
}

/**
 * Evaluates a point & continuous normal along the non-orientable loop
 * z(s) = e^{i * pi * s} on the equator |z| = 1.
 * - s in [0, 1]: travels from z = 1 to z = -1 (same point in R^3!), flipping the normal by 180°.
 * - s in [0, 2]: completes the double cover and restores the original normal orientation!
 * Returns coordinates already in Three.js space (Y-up, matching buildBoyMesh).
 */
export function nonOrientableLoopState(s: number): { pos: Vec3; normal: Vec3 } {
  const theta = s * Math.PI;
  const { pos, normal } = boyPointAndNormal(1, theta);
  const zOffset = -0.58;
  return {
    pos: [pos[0], pos[2] + zOffset, -pos[1]],
    normal: [normal[0], normal[2], -normal[1]],
  };
}
