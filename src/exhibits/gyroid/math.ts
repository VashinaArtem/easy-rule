/**
 * Trigonometric approximation of the gyroid surface (spec v2 §5.17):
 *   F(x, y, z) = sin(x)cos(y) + sin(y)cos(z) + sin(z)cos(x)
 * Note: this is a level-set approximation, not the exact Weierstrass minimal surface.
 */

export function gyroidF(x: number, y: number, z: number): number {
  return Math.sin(x) * Math.cos(y) + Math.sin(y) * Math.cos(z) + Math.sin(z) * Math.cos(x);
}

/** Exact analytic gradient ∇F(x, y, z) for smooth porcelain/glaze surface normals. */
export function gyroidGrad(x: number, y: number, z: number): [number, number, number] {
  const gx = Math.cos(x) * Math.cos(y) - Math.sin(z) * Math.sin(x);
  const gy = -Math.sin(x) * Math.sin(y) + Math.cos(y) * Math.cos(z);
  const gz = -Math.sin(y) * Math.sin(z) + Math.cos(z) * Math.cos(x);
  return [gx, gy, gz];
}

export interface GyroidMeshData {
  /** Surface positions (3 floats per vertex, non-indexed triangles) */
  positions: Float32Array;
  /** Analytic unit normals (3 floats per vertex) */
  normals: Float32Array;
  /** 0 = porcelain surface (F = t + δ), 1 = cobalt glaze surface (F = t - δ), 2 = matte biscuit cross-section cap */
  material: Float32Array;
  /** Triangle count */
  triangles: number;
}

export interface GyroidBuildOptions {
  /** Half-extent in radians (π = one 2π period cell, 2π = 2×2×2 labyrinth) */
  halfExtent: number;
  /** Grid resolution per axis (e.g. 32..46) */
  res: number;
  /** Iso-level t ∈ [-0.5, 0.5] */
  t: number;
  /** Shell half-thickness δ ∈ [0.03, 0.25] in field units (0 for single sheet F = t) */
  delta: number;
  /** Slicing plane along Z in normalized [-1, 1] box coordinates (1 = full uncut) */
  cutZ: number;
}

// 6 tetrahedra decomposing a unit cube [0,1]^3 along its main diagonal (0 -> 7).
// Sharing the same diagonal across all neighboring cubes guarantees a watertight mesh with zero cracks!
const TETRAS: readonly (readonly [number, number, number, number])[] = [
  [0, 5, 1, 6],
  [0, 1, 2, 6],
  [0, 2, 3, 6],
  [0, 3, 7, 6],
  [0, 7, 4, 6],
  [0, 4, 5, 6],
];

const CUBE_OFFSETS: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], // 0
  [1, 0, 0], // 1
  [1, 1, 0], // 2
  [0, 1, 0], // 3
  [0, 0, 1], // 4
  [1, 0, 1], // 5
  [1, 1, 1], // 6
  [0, 1, 1], // 7
];

/**
 * Watertight Marching Tetrahedra extraction for F(x, y, z) = iso with 2 Newton
 * projection steps onto the exact level set and analytic unit normals ∇F / |∇F|.
 */
export function buildGyroidMesh(opts: GyroidBuildOptions): GyroidMeshData {
  const { halfExtent, res, t, delta, cutZ } = opts;
  const N = res;
  const step = (2 * halfExtent) / N;
  const zMaxWorld = -halfExtent + (0.5 + 0.5 * cutZ) * (2 * halfExtent);

  // Determine active Z slabs up to cutZ so the cut sits cleanly on the slicing plane
  const zLayers = Math.max(2, Math.min(N, Math.round(((zMaxWorld + halfExtent) / (2 * halfExtent)) * N)));
  const actualZMax = -halfExtent + zLayers * step;

  // Evaluate field on (N+1) × (N+1) × (zLayers+1) lattice
  const strideY = N + 1;
  const strideZ = (N + 1) * (N + 1);
  const field = new Float32Array((N + 1) * (N + 1) * (zLayers + 1));

  for (let iz = 0; iz <= zLayers; iz++) {
    const wz = -halfExtent + iz * step;
    const zBase = iz * strideZ;
    for (let iy = 0; iy <= N; iy++) {
      const wy = -halfExtent + iy * step;
      const yBase = zBase + iy * strideY;
      for (let ix = 0; ix <= N; ix++) {
        const wx = -halfExtent + ix * step;
        field[yBase + ix] = gyroidF(wx, wy, wz);
      }
    }
  }

  const posOut: number[] = [];
  const normOut: number[] = [];
  const matOut: number[] = [];

  const pushVert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, mat: number) => {
    posOut.push(x, y, z);
    normOut.push(nx, ny, nz);
    matOut.push(mat);
  };

  /** Interpolate edge crossing and polish with 2 Newton steps so |F - iso| < 1e-6. */
  const interpIso = (
    ax: number, ay: number, az: number, fa: number,
    bx: number, by: number, bz: number, fb: number,
    iso: number,
  ): [number, number, number] => {
    const denom = fb - fa;
    const u = Math.abs(denom) > 1e-9 ? (iso - fa) / denom : 0.5;
    let x = ax + (bx - ax) * u;
    let y = ay + (by - ay) * u;
    let z = az + (bz - az) * u;
    for (let k = 0; k < 2; k++) {
      const err = gyroidF(x, y, z) - iso;
      const [gx, gy, gz] = gyroidGrad(x, y, z);
      const g2 = gx * gx + gy * gy + gz * gz;
      if (g2 > 1e-9) {
        const s = err / g2;
        x -= gx * s;
        y -= gy * s;
        z -= gz * s;
      }
    }
    // Clamp strictly inside the cut box so Newton never pokes through the cut plane
    x = Math.max(-halfExtent, Math.min(halfExtent, x));
    y = Math.max(-halfExtent, Math.min(halfExtent, y));
    z = Math.max(-halfExtent, Math.min(actualZMax, z));
    return [x, y, z];
  };

  const emitSurfaceTri = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    flipSign: number,
    matId: number,
  ) => {
    const [g0x, g0y, g0z] = gyroidGrad(p0[0], p0[1], p0[2]);
    const [g1x, g1y, g1z] = gyroidGrad(p1[0], p1[1], p1[2]);
    const [g2x, g2y, g2z] = gyroidGrad(p2[0], p2[1], p2[2]);

    const l0 = Math.hypot(g0x, g0y, g0z) || 1;
    const l1 = Math.hypot(g1x, g1y, g1z) || 1;
    const l2 = Math.hypot(g2x, g2y, g2z) || 1;

    const n0: [number, number, number] = [(g0x / l0) * flipSign, (g0y / l0) * flipSign, (g0z / l0) * flipSign];
    const n1: [number, number, number] = [(g1x / l1) * flipSign, (g1y / l1) * flipSign, (g1z / l1) * flipSign];
    const n2: [number, number, number] = [(g2x / l2) * flipSign, (g2y / l2) * flipSign, (g2z / l2) * flipSign];

    // Ensure geometric triangle winding agrees with average analytic normal
    const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
    const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    const avgNx = n0[0] + n1[0] + n2[0];
    const avgNy = n0[1] + n1[1] + n2[1];
    const avgNz = n0[2] + n1[2] + n2[2];

    if (cx * avgNx + cy * avgNy + cz * avgNz >= 0) {
      pushVert(p0[0], p0[1], p0[2], n0[0], n0[1], n0[2], matId);
      pushVert(p1[0], p1[1], p1[2], n1[0], n1[1], n1[2], matId);
      pushVert(p2[0], p2[1], p2[2], n2[0], n2[1], n2[2], matId);
    } else {
      pushVert(p0[0], p0[1], p0[2], n0[0], n0[1], n0[2], matId);
      pushVert(p2[0], p2[1], p2[2], n2[0], n2[1], n2[2], matId);
      pushVert(p1[0], p1[1], p1[2], n1[0], n1[1], n1[2], matId);
    }
  };

  // Extract either single level F = t (when delta == 0) or both shell walls F = t + delta and F = t - delta
  const levels: { iso: number; sign: number; matId: number }[] =
    delta > 0.005
      ? [
          { iso: t + delta, sign: 1, matId: 0 },  // outer wall facing F > t (porcelain)
          { iso: t - delta, sign: -1, matId: 1 }, // inner wall facing F < t (cobalt glaze)
        ]
      : [{ iso: t, sign: 1, matId: 0 }];

  const cxArr = new Float64Array(8);
  const cyArr = new Float64Array(8);
  const czArr = new Float64Array(8);
  const cfArr = new Float64Array(8);

  for (const lvl of levels) {
    const iso = lvl.iso;
    for (let iz = 0; iz < zLayers; iz++) {
      const z0 = -halfExtent + iz * step;
      for (let iy = 0; iy < N; iy++) {
        const y0 = -halfExtent + iy * step;
        for (let ix = 0; ix < N; ix++) {
          const x0 = -halfExtent + ix * step;
          let minV = Infinity;
          let maxV = -Infinity;
          for (let c = 0; c < 8; c++) {
            const [ox, oy, oz] = CUBE_OFFSETS[c];
            const v = field[(iz + oz) * strideZ + (iy + oy) * strideY + (ix + ox)];
            cfArr[c] = v;
            if (v < minV) minV = v;
            if (v > maxV) maxV = v;
            cxArr[c] = x0 + ox * step;
            cyArr[c] = y0 + oy * step;
            czArr[c] = z0 + oz * step;
          }
          if (maxV < iso || minV > iso) continue;

          for (let ti = 0; ti < 6; ti++) {
            const tet = TETRAS[ti];
            const inside: number[] = [];
            const outside: number[] = [];
            for (let k = 0; k < 4; k++) {
              const idx = tet[k];
              if (cfArr[idx] >= iso) inside.push(idx);
              else outside.push(idx);
            }
            if (inside.length === 0 || outside.length === 0) continue;

            const edgePt = (a: number, b: number) =>
              interpIso(cxArr[a], cyArr[a], czArr[a], cfArr[a], cxArr[b], cyArr[b], czArr[b], cfArr[b], iso);

            if (inside.length === 1) {
              const a = inside[0];
              emitSurfaceTri(edgePt(a, outside[0]), edgePt(a, outside[1]), edgePt(a, outside[2]), lvl.sign, lvl.matId);
            } else if (outside.length === 1) {
              const a = outside[0];
              emitSurfaceTri(edgePt(a, inside[0]), edgePt(a, inside[1]), edgePt(a, inside[2]), lvl.sign, lvl.matId);
            } else {
              // 2 inside, 2 outside -> quad split into 2 triangles
              const i0 = inside[0], i1 = inside[1], o0 = outside[0], o1 = outside[1];
              const p00 = edgePt(i0, o0);
              const p01 = edgePt(i0, o1);
              const p10 = edgePt(i1, o0);
              const p11 = edgePt(i1, o1);
              emitSurfaceTri(p00, p01, p11, lvl.sign, lvl.matId);
              emitSurfaceTri(p00, p11, p10, lvl.sign, lvl.matId);
            }
          }
        }
      }
    }
  }

  // Emit smooth, exact matte unglazed biscuit (#E7E3DA) cross-section caps on all 6 box faces
  // by clipping each face's triangles against the exact band [t - delta, t + delta]!
  if (delta > 0.005) {
    type CapVert = { x: number; y: number; z: number; f: number };
    const clipHalfspace = (poly: CapVert[], threshold: number, keepGreater: boolean): CapVert[] => {
      const out: CapVert[] = [];
      const n = poly.length;
      if (n === 0) return out;
      const inside = (v: CapVert) => (keepGreater ? v.f >= threshold : v.f <= threshold);
      for (let i = 0; i < n; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % n];
        const aIn = inside(a);
        const bIn = inside(b);
        if (aIn) out.push(a);
        if (aIn !== bIn) {
          const denom = b.f - a.f;
          const u = Math.abs(denom) > 1e-12 ? (threshold - a.f) / denom : 0.5;
          out.push({
            x: a.x + (b.x - a.x) * u,
            y: a.y + (b.y - a.y) * u,
            z: a.z + (b.z - a.z) * u,
            f: threshold,
          });
        }
      }
      return out;
    };

    const emitCapTri = (a: CapVert, b: CapVert, c: CapVert, nx: number, ny: number, nz: number) => {
      let poly = clipHalfspace([a, b, c], t - delta, true);
      if (poly.length < 3) return;
      poly = clipHalfspace(poly, t + delta, false);
      if (poly.length < 3) return;
      const p0 = poly[0];
      for (let i = 1; i + 1 < poly.length; i++) {
        const p1 = poly[i];
        const p2 = poly[i + 1];
        pushVert(p0.x, p0.y, p0.z, nx, ny, nz, 2);
        pushVert(p1.x, p1.y, p1.z, nx, ny, nz, 2);
        pushVert(p2.x, p2.y, p2.z, nx, ny, nz, 2);
      }
    };

    const emitCapQuad = (
      u0: number, v0: number, u1: number, v1: number,
      mapPt: (u: number, v: number) => [number, number, number],
      nx: number, ny: number, nz: number,
    ) => {
      const mk = (u: number, v: number): CapVert => {
        const [x, y, z] = mapPt(u, v);
        return { x, y, z, f: gyroidF(x, y, z) };
      };
      const c00 = mk(u0, v0);
      const c10 = mk(u1, v0);
      const c11 = mk(u1, v1);
      const c01 = mk(u0, v1);
      emitCapTri(c00, c10, c11, nx, ny, nz);
      emitCapTri(c00, c11, c01, nx, ny, nz);
    };

    // Front cut plane (+Z) and back plane (-Z)
    for (let iy = 0; iy < N; iy++) {
      const y0 = -halfExtent + iy * step;
      const y1 = y0 + step;
      for (let ix = 0; ix < N; ix++) {
        const x0 = -halfExtent + ix * step;
        const x1 = x0 + step;
        emitCapQuad(x0, y0, x1, y1, (u, v) => [u, v, actualZMax], 0, 0, 1);
        emitCapQuad(x0, y0, x1, y1, (u, v) => [u, v, -halfExtent], 0, 0, -1);
      }
    }
    // Left/right (±X) and top/bottom (±Y) walls up to actualZMax
    for (let iz = 0; iz < zLayers; iz++) {
      const z0 = -halfExtent + iz * step;
      const z1 = z0 + step;
      for (let i = 0; i < N; i++) {
        const a0 = -halfExtent + i * step;
        const a1 = a0 + step;
        emitCapQuad(a0, z0, a1, z1, (u, v) => [halfExtent, u, v], 1, 0, 0);
        emitCapQuad(a0, z0, a1, z1, (u, v) => [-halfExtent, u, v], -1, 0, 0);
        emitCapQuad(a0, z0, a1, z1, (u, v) => [u, halfExtent, v], 0, 1, 0);
        emitCapQuad(a0, z0, a1, z1, (u, v) => [u, -halfExtent, v], 0, -1, 0);
      }
    }
  }

  return {
    positions: new Float32Array(posOut),
    normals: new Float32Array(normOut),
    material: new Float32Array(matOut),
    triangles: posOut.length / 9,
  };
}
