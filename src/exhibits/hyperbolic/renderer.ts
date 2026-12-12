import type { Mobius, TilingGeometry } from './math';

const VS = `#version 300 es
precision highp float;
const vec2 P[3] = vec2[](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(P[gl_VertexID], 0.0, 1.0);
}
`;

const FS = `#version 300 es
precision highp float;

out vec4 fragColor;

uniform vec2 uRes;          // CSS px
uniform vec2 uDiskCenter;   // CSS px (top-left origin)
uniform float uDiskRadius;  // CSS px (inner hyperbolic disk radius)
uniform float uDpr;
uniform vec2 uMobA;         // Möbius translation parameter a
uniform float uMobTheta;    // Möbius rotation angle
uniform float uP;
uniform float uC;           // Geodesic circle center x
uniform float uR;           // Geodesic circle radius
uniform float uShowEdges;   // Emphasize p-gon edges (0..1)

const vec3 CONCRETE  = vec3(0.8314, 0.8392, 0.8235); // #D4D6D2
const vec3 PORCELAIN = vec3(0.9569, 0.9529, 0.9373); // #F4F3EF
const vec3 COBALT    = vec3(0.1216, 0.2471, 0.8196); // #1F3FD1
const vec3 COBALT_DK = vec3(0.0667, 0.1451, 0.5686); // deeper glaze edge
const vec3 GLAZE_LT  = vec3(0.7686, 0.8157, 0.9451); // subtle cobalt bleed on porcelain

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

vec2 applyMobius(vec2 z) {
  vec2 num = z - uMobA;
  // 1 - conj(a) * z
  vec2 den = vec2(1.0 - (uMobA.x * z.x + uMobA.y * z.y), uMobA.y * z.x - uMobA.x * z.y);
  float d2 = max(1e-10, dot(den, den));
  vec2 q = vec2(num.x * den.x + num.y * den.y, num.y * den.x - num.x * den.y) / d2;
  float ct = cos(uMobTheta);
  float st = sin(uMobTheta);
  return vec2(q.x * ct - q.y * st, q.x * st + q.y * ct);
}

vec3 sampleDisk(vec2 w, vec2 rayN) {
  float r2 = dot(w, w);
  if (r2 >= 0.9998) return COBALT_DK;

  vec2 z = applyMobius(w);
  float R2 = uR * uR;
  int flips = 0;

  for (int i = 0; i < 84; i++) {
    bool moved = false;
    if (z.y < 0.0) {
      z.y = -z.y;
      flips++;
      moved = true;
    }
    float dRay = dot(z, rayN);
    if (dRay > 0.0) {
      z -= 2.0 * dRay * rayN;
      flips++;
      moved = true;
    }
    vec2 dC = z - vec2(uC, 0.0);
    float dc2 = dot(dC, dC);
    if (dc2 < R2) {
      z = vec2(uC, 0.0) + dC * (R2 / max(dc2, 1e-10));
      flips++;
      moved = true;
    }
    if (!moved) break;
  }

  // Hyperbolic distance to the p-gon boundary arc AB (invariant under isometries!)
  float metricScale = 2.0 / max(0.02, 1.0 - dot(z, z));
  float dArc = (length(z - vec2(uC, 0.0)) - uR) * metricScale;
  float dAxis = z.y * metricScale;
  float dRay = max(0.0, -dot(z, rayN)) * metricScale;
  float dTri = min(dArc, min(dAxis, dRay));

  bool isCobalt = (flips & 1) == 1;
  vec3 col;
  if (isCobalt) {
    // Rich Gzhel cobalt with deeper pooled glaze toward the edges of the tile
    float pool = exp(-dTri * 5.2);
    col = mix(COBALT, COBALT_DK, pool * 0.58);
  } else {
    // Warm porcelain with a delicate cobalt glaze bleed right near the seam
    float bleed = exp(-dTri * 11.0);
    col = mix(PORCELAIN, GLAZE_LT, bleed * 0.32);
  }

  // Crisp p-gon geodesic border line
  if (uShowEdges > 0.5) {
    float edgeLine = 1.0 - smoothstep(0.008, 0.036, dArc);
    col = mix(col, COBALT_DK, edgeLine * 0.65);
  }

  // Fine convergence softening right against the horizon |w| -> 1
  float rimFade = smoothstep(0.955, 0.999, sqrt(r2));
  col = mix(col, mix(PORCELAIN, COBALT, 0.45), rimFade * 0.65);

  return col;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x / uDpr, uRes.y - gl_FragCoord.y / uDpr);
  vec2 rel = px - uDiskCenter;
  float dist = length(rel);

  float rimOuter = uDiskRadius * 1.045;
  float rimStripe = uDiskRadius * 1.022;

  // Concrete wall + soft contact shadow cast down-right from the porcelain plate
  vec3 bg = CONCRETE;
  vec2 shRel = rel - vec2(uDiskRadius * 0.022, uDiskRadius * 0.042);
  float shDist = length(shRel) - rimOuter;
  float shadow = exp(-max(0.0, shDist) / (uDiskRadius * 0.095)) * 0.24;
  float tightShadow = exp(-max(0.0, dist - rimOuter) / (uDiskRadius * 0.018)) * 0.16;
  bg *= (1.0 - shadow - tightShadow);

  // Outside the porcelain plate
  if (dist > rimOuter + 1.5) {
    bg += (ign(gl_FragCoord.xy) - 0.5) / 255.0;
    fragColor = vec4(bg, 1.0);
    return;
  }

  // Porcelain plate rim with delicate cobalt glaze line and studio bevel shading
  vec2 nRim = rel / max(dist, 1.0);
  float lightDot = dot(nRim, normalize(vec2(-0.65, -0.76)));
  vec3 rimCol = PORCELAIN + vec3(0.028 * lightDot);
  float cobaltBand = 1.0 - smoothstep(0.8, 2.2, abs(dist - rimStripe));
  rimCol = mix(rimCol, COBALT, cobaltBand * 0.72);
  float innerRimLine = 1.0 - smoothstep(0.5, 1.8, abs(dist - uDiskRadius));
  rimCol = mix(rimCol, COBALT_DK, innerRimLine * 0.55);

  vec3 col = rimCol;

  // Inside the Poincaré disk: 2x2 rotated grid supersampling for crisp horizon detail
  if (dist < uDiskRadius + 1.2) {
    float ang = 3.14159265359 / uP;
    vec2 rayN = vec2(-sin(ang), cos(ang));
    vec2 stepW = vec2(1.0 / (uDiskRadius * uDpr));

    vec2 w0 = vec2(rel.x, -rel.y) / uDiskRadius;
    vec3 acc =
      sampleDisk(w0 + vec2(-0.35, -0.15) * stepW, rayN) +
      sampleDisk(w0 + vec2( 0.35,  0.15) * stepW, rayN) +
      sampleDisk(w0 + vec2(-0.15,  0.35) * stepW, rayN) +
      sampleDisk(w0 + vec2( 0.15, -0.35) * stepW, rayN);
    vec3 diskCol = acc * 0.25;

    // Gentle overhead studio glaze highlight across the porcelain face
    float spec = pow(max(0.0, 1.0 - length(w0 - vec2(-0.32, 0.38)) * 0.72), 2.4);
    diskCol = mix(diskCol, vec3(1.0), spec * 0.085);

    float diskMask = 1.0 - smoothstep(uDiskRadius - 0.8, uDiskRadius + 0.8, dist);
    col = mix(rimCol, diskCol, diskMask);
  }

  // Smooth anti-aliased outer edge of the porcelain plate against concrete
  float plateMask = 1.0 - smoothstep(rimOuter - 0.9, rimOuter + 0.9, dist);
  vec3 outCol = mix(bg, col, plateMask);
  outCol += (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  fragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
}
`;

export interface HyperbolicRenderParams {
  width: number;
  height: number;
  dpr: number;
  center: readonly [number, number];
  radius: number;
  mobius: Mobius;
  geom: TilingGeometry;
  showEdges: boolean;
}

export class HyperbolicRenderer {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private loc: Record<string, WebGLUniformLocation | null>;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;

    const vs = compile(gl, gl.VERTEX_SHADER, VS);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FS);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) ?? 'link failed');
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.prog = prog;
    this.vao = gl.createVertexArray()!;

    const names = [
      'uRes',
      'uDiskCenter',
      'uDiskRadius',
      'uDpr',
      'uMobA',
      'uMobTheta',
      'uP',
      'uC',
      'uR',
      'uShowEdges',
    ];
    this.loc = {};
    for (const n of names) this.loc[n] = gl.getUniformLocation(prog, n);
  }

  render(p: HyperbolicRenderParams) {
    const { gl } = this;
    const pw = Math.max(1, Math.round(p.width * p.dpr));
    const ph = Math.max(1, Math.round(p.height * p.dpr));
    if (gl.canvas.width !== pw || gl.canvas.height !== ph) {
      gl.canvas.width = pw;
      gl.canvas.height = ph;
    }
    gl.viewport(0, 0, pw, ph);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);

    gl.uniform2f(this.loc.uRes, p.width, p.height);
    gl.uniform2f(this.loc.uDiskCenter, p.center[0], p.center[1]);
    gl.uniform1f(this.loc.uDiskRadius, p.radius);
    gl.uniform1f(this.loc.uDpr, p.dpr);
    gl.uniform2f(this.loc.uMobA, p.mobius.ax, p.mobius.ay);
    gl.uniform1f(this.loc.uMobTheta, p.mobius.theta);
    gl.uniform1f(this.loc.uP, p.geom.p);
    gl.uniform1f(this.loc.uC, p.geom.c);
    gl.uniform1f(this.loc.uR, p.geom.R);
    gl.uniform1f(this.loc.uShowEdges, p.showEdges ? 1 : 0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  destroy() {
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.prog);
  }
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh) ?? 'shader compile failed');
  }
  return sh;
}
