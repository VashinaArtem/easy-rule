export type Vec4 = readonly [number, number, number, number];
export type Vec3 = readonly [number, number, number];

export interface Rot4D {
  /** Rotation in xw plane (radians) */
  xw: number;
  /** Rotation in yw plane (radians) */
  yw: number;
  /** Rotation in zw plane (radians) */
  zw: number;
}

export interface SliceFace {
  /** Ordered 3D vertices of a convex polygonal face (counter-clockwise looking against normal) */
  verts: Vec3[];
  /** Outward unit 3D normal */
  normal: Vec3;
  /** Centroid of the face */
  center: Vec3;
}

export interface HypercubeSlice {
  verts: Vec3[];
  faces: SliceFace[];
  edges: [Vec3, Vec3][];
}

/** Multiply two 4x4 row-major matrices. */
export function mul4(A: Float64Array, B: Float64Array): Float64Array {
  const C = new Float64Array(16);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += A[r * 4 + k] * B[k * 4 + c];
      C[r * 4 + c] = s;
    }
  }
  return C;
}

/** Givens rotation matrix in coordinate plane (i, j) by angle `theta`. */
export function givens4(i: number, j: number, theta: number): Float64Array {
  const M = new Float64Array(16);
  M[0] = M[5] = M[10] = M[15] = 1;
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  M[i * 4 + i] = c;
  M[j * 4 + j] = c;
  M[i * 4 + j] = -s;
  M[j * 4 + i] = s;
  return M;
}

/** Orthogonal 4D rotation matrix R = R_zw · R_yw · R_xw ∈ SO(4). */
export function rotationMatrix4D(rot: Rot4D): Float64Array {
  const Rxw = givens4(0, 3, rot.xw);
  const Ryw = givens4(1, 3, rot.yw);
  const Rzw = givens4(2, 3, rot.zw);
  return mul4(Rzw, mul4(Ryw, Rxw));
}

export function applyMat4(M: Float64Array, v: Vec4): Vec4 {
  return [
    M[0] * v[0] + M[1] * v[1] + M[2] * v[2] + M[3] * v[3],
    M[4] * v[0] + M[5] * v[1] + M[6] * v[2] + M[7] * v[3],
    M[8] * v[0] + M[9] * v[1] + M[10] * v[2] + M[11] * v[3],
    M[12] * v[0] + M[13] * v[1] + M[14] * v[2] + M[15] * v[3],
  ];
}

/** 16 vertices of the unit hypercube [-1, 1]^4 indexed by 4-bit mask. */
export const TESSERACT_VERTS: readonly Vec4[] = Array.from({ length: 16 }, (_, mask) => [
  mask & 1 ? 1 : -1,
  mask & 2 ? 1 : -1,
  mask & 4 ? 1 : -1,
  mask & 8 ? 1 : -1,
]);

/** 32 edges of [-1, 1]^4 as vertex index pairs differing in exactly one bit. */
export const TESSERACT_EDGES: readonly [number, number][] = (() => {
  const edges: [number, number][] = [];
  for (let v = 0; v < 16; v++) {
    for (let bit = 0; bit < 4; bit++) {
      const u = v | (1 << bit);
      if (u !== v) edges.push([v, u]);
    }
  }
  return edges;
})();

/** Analytic 3D sphere radius of the hyperplane slice w = s through the unit 4-sphere Σ x_i² = 1. */
export function hypersphereSliceRadius(s: number): number {
  const rem = 1 - s * s;
  return rem > 0 ? Math.sqrt(rem) : 0;
}

/**
 * Exact 3D cross-section of the rotated hypercube [-1, 1]^4 by hyperplane w = s.
 * Each of the 8 cubic 3-cells (x_axis = ±1) yields at most one convex polygonal face
 * whose 3D vertices are the unique intersections of that cell's 12 edges with w = s.
 */
export function sliceHypercube(rot: Rot4D, s: number): HypercubeSlice {
  const R = rotationMatrix4D(rot);
  const rotVerts: Vec4[] = TESSERACT_VERTS.map((v) => applyMat4(R, v));
  const EPS = 1e-6;

  // Helper to intersect a 4D edge (a, b) with w = s
  const intersectEdge = (va: Vec4, vb: Vec4, out: Vec3[]) => {
    const wa = va[3] - s;
    const wb = vb[3] - s;
    if (Math.abs(wa) <= EPS && Math.abs(wb) <= EPS) {
      out.push([va[0], va[1], va[2]], [vb[0], vb[1], vb[2]]);
      return;
    }
    if (Math.abs(wa) <= EPS) {
      out.push([va[0], va[1], va[2]]);
      return;
    }
    if (Math.abs(wb) <= EPS) {
      out.push([vb[0], vb[1], vb[2]]);
      return;
    }
    if ((wa < 0 && wb > 0) || (wa > 0 && wb < 0)) {
      const t = -wa / (wb - wa);
      out.push([
        va[0] + (vb[0] - va[0]) * t,
        va[1] + (vb[1] - va[1]) * t,
        va[2] + (vb[2] - va[2]) * t,
      ]);
    }
  };

  const dedup = (pts: Vec3[]): Vec3[] => {
    const uniq: Vec3[] = [];
    for (const p of pts) {
      let dup = false;
      for (const q of uniq) {
        if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-4) {
          dup = true;
          break;
        }
      }
      if (!dup) uniq.push(p);
    }
    return uniq;
  };

  // Global unique vertices
  const allRaw: Vec3[] = [];
  for (const [ia, ib] of TESSERACT_EDGES) {
    intersectEdge(rotVerts[ia], rotVerts[ib], allRaw);
  }
  const verts = dedup(allRaw);
  if (verts.length < 3) return { verts, faces: [], edges: [] };

  // Compute global centroid of the 3D slice to verify outward normal orientation
  let gx = 0, gy = 0, gz = 0;
  for (const v of verts) {
    gx += v[0];
    gy += v[1];
    gz += v[2];
  }
  gx /= verts.length;
  gy /= verts.length;
  gz /= verts.length;

  const faces: SliceFace[] = [];

  // 8 cubic 3-cells: fix coordinate `axis` (0..3) to `sign` (-1 or +1)
  for (let axis = 0; axis < 4; axis++) {
    for (const sign of [-1, 1] as const) {
      const bitMask = 1 << axis;
      const expectedBit = sign > 0 ? bitMask : 0;

      // Collect intersections of the 12 edges belonging to this cubic cell
      const cellPts: Vec3[] = [];
      for (const [ia, ib] of TESSERACT_EDGES) {
        if ((ia & bitMask) === expectedBit && (ib & bitMask) === expectedBit) {
          intersectEdge(rotVerts[ia], rotVerts[ib], cellPts);
        }
      }
      const fVerts = dedup(cellPts);
      if (fVerts.length < 3) continue;

      // Outward 4D cell normal projected to 3D gives the exact face plane normal
      const eCell: Vec4 = [
        axis === 0 ? sign : 0,
        axis === 1 ? sign : 0,
        axis === 2 ? sign : 0,
        axis === 3 ? sign : 0,
      ];
      const rotN = applyMat4(R, eCell);
      let nx = rotN[0], ny = rotN[1], nz = rotN[2];
      let nLen = Math.hypot(nx, ny, nz);

      // Face centroid
      let cx = 0, cy = 0, cz = 0;
      for (const v of fVerts) {
        cx += v[0];
        cy += v[1];
        cz += v[2];
      }
      cx /= fVerts.length;
      cy /= fVerts.length;
      cz /= fVerts.length;

      // Fallback normal via cross product if the cell lies parallel to w = s (e.g. w = ±1)
      if (nLen < 1e-5) {
        const u0 = [fVerts[1][0] - fVerts[0][0], fVerts[1][1] - fVerts[0][1], fVerts[1][2] - fVerts[0][2]];
        const u1 = [fVerts[2][0] - fVerts[0][0], fVerts[2][1] - fVerts[0][1], fVerts[2][2] - fVerts[0][2]];
        nx = u0[1] * u1[2] - u0[2] * u1[1];
        ny = u0[2] * u1[0] - u0[0] * u1[2];
        nz = u0[0] * u1[1] - u0[1] * u1[0];
        nLen = Math.hypot(nx, ny, nz);
        if (nLen < 1e-6) continue;
      }
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      // Ensure outward orientation away from slice centroid
      if ((cx - gx) * nx + (cy - gy) * ny + (cz - gz) * nz < -1e-6) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }

      // Build orthonormal tangent basis (tx, ty) in the face plane to order polygon vertices cleanly
      const ref: Vec3 = Math.abs(nx) < 0.8 ? [1, 0, 0] : [0, 1, 0];
      // t1 = normalize(cross(n, ref))
      let t1x = ny * ref[2] - nz * ref[1];
      let t1y = nz * ref[0] - nx * ref[2];
      let t1z = nx * ref[1] - ny * ref[0];
      const t1l = Math.hypot(t1x, t1y, t1z);
      t1x /= t1l;
      t1y /= t1l;
      t1z /= t1l;
      // t2 = cross(n, t1)
      const t2x = ny * t1z - nz * t1y;
      const t2y = nz * t1x - nx * t1z;
      const t2z = nx * t1y - ny * t1x;

      const ordered = [...fVerts].sort((a, b) => {
        const ax = a[0] - cx, ay = a[1] - cy, az = a[2] - cz;
        const bx = b[0] - cx, by = b[1] - cy, bz = b[2] - cz;
        const angA = Math.atan2(ax * t2x + ay * t2y + az * t2z, ax * t1x + ay * t1y + az * t1z);
        const angB = Math.atan2(bx * t2x + by * t2y + bz * t2z, bx * t1x + by * t1y + bz * t1z);
        return angA - angB;
      });

      faces.push({
        verts: ordered,
        normal: [nx, ny, nz],
        center: [cx, cy, cz],
      });
    }
  }

  // Extract deduplicated undirected edges from face boundaries
  const edgeMap = new Set<string>();
  const edges: [Vec3, Vec3][] = [];
  const keyPt = (p: Vec3) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)},${Math.round(p[2] * 1000)}`;
  for (const f of faces) {
    const m = f.verts.length;
    for (let i = 0; i < m; i++) {
      const a = f.verts[i];
      const b = f.verts[(i + 1) % m];
      const ka = keyPt(a);
      const kb = keyPt(b);
      const ek = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      if (!edgeMap.has(ek)) {
        edgeMap.add(ek);
        edges.push([a, b]);
      }
    }
  }

  return { verts, faces, edges };
}

/** Maximum |w| extent of rotated [-1, 1]^4 is Σ |R_{3,k}|. */
export function hypercubeMaxW(rot: Rot4D): number {
  const R = rotationMatrix4D(rot);
  return Math.abs(R[12]) + Math.abs(R[13]) + Math.abs(R[14]) + Math.abs(R[15]);
}
