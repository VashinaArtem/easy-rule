import { MAX_ROOTS, type ComplexPoint, type FormulaMode } from './math';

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

uniform vec2 uRes;          // canvas size in CSS px
uniform vec4 uPlate;        // atlas plate rect in CSS px (x0, y0, x1, y1), top-left origin
uniform vec2 uCenter;       // complex plane center
uniform float uHalfSpan;    // half vertical span of complex plane inside plate
uniform int uMode;          // 0 = rational, 1 = sin, 2 = exp
uniform float uScale;       // scale factor for sin / exp
uniform int uZeroCount;
uniform int uPoleCount;
uniform vec2 uZeros[${MAX_ROOTS}];
uniform vec2 uPoles[${MAX_ROOTS}];
uniform float uModLines;    // 0 or 1
uniform float uPhaseLines;  // 0 or 1
uniform float uDpr;

const vec3 PAPER = vec3(0.9294, 0.9373, 0.9216); // #EDEFEB
const vec3 INK   = vec3(0.0824, 0.0902, 0.1137); // #15171D

vec3 linearToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  vec3 lo = 12.92 * c;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

vec3 oklchToSrgb(float L, float C, float h) {
  float a = C * cos(h);
  float b = C * sin(h);
  float l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  float m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  float s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  float l = l_ * l_ * l_;
  float m = m_ * m_ * m_;
  float s = s_ * s_ * s_;
  vec3 lin = vec3(
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
  return linearToSrgb(lin);
}

// Interleaved gradient noise for banding-free 8-bit gradients
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  // Convert gl_FragCoord (bottom-left physical px) to top-left CSS px
  vec2 px = vec2(gl_FragCoord.x / uDpr, uRes.y - gl_FragCoord.y / uDpr);

  // Atlas plate border and 4% paper margins
  vec2 dMin = px - uPlate.xy;
  vec2 dMax = uPlate.zw - px;
  float edgeDist = min(min(dMin.x, dMax.x), min(dMin.y, dMax.y));

  if (edgeDist < -0.5) {
    fragColor = vec4(PAPER, 1.0);
    return;
  }

  // Hairline ink border around the atlas frame
  float frameInk = 1.0 - smoothstep(0.0, 1.15, abs(edgeDist));

  // Map pixel inside plate to complex coordinate z = x + i y (y upward)
  vec2 plateCenter = 0.5 * (uPlate.xy + uPlate.zw);
  float plateHalfH = max(1.0, 0.5 * (uPlate.w - uPlate.y));
  vec2 z = uCenter + vec2(px.x - plateCenter.x, plateCenter.y - px.y) * (uHalfSpan / plateHalfH);

  float logAbs = 0.0;
  float phase = 0.0;
  float minSingDist = 1e6;

  if (uMode == 2) {
    // exp(uScale * z)
    logAbs = uScale * z.x;
    phase = uScale * z.y;
  } else if (uMode == 1) {
    // sin(uScale * z) overflow-free
    float u = uScale * z.x;
    float v = uScale * z.y;
    float av = abs(v);
    if (av > 10.0) {
      logAbs = av - 0.69314718;
      phase = atan(cos(u) * (v >= 0.0 ? 1.0 : -1.0), sin(u));
    } else {
      float ch = 0.5 * (exp(v) + exp(-v));
      float sh = 0.5 * (exp(v) - exp(-v));
      float re = sin(u) * ch;
      float im = cos(u) * sh;
      float r = length(vec2(re, im));
      minSingDist = r / max(uScale, 0.1);
      logAbs = log(max(r, 1e-8));
      phase = atan(im, re);
    }
  } else {
    // Rational f(z) = ∏(z - a_i) / ∏(z - b_j)
    for (int i = 0; i < ${MAX_ROOTS}; i++) {
      if (i >= uZeroCount) break;
      vec2 d = z - uZeros[i];
      float r = length(d);
      minSingDist = min(minSingDist, r);
      logAbs += log(max(r, 1e-8));
      phase += atan(d.y, d.x);
    }
    for (int j = 0; j < ${MAX_ROOTS}; j++) {
      if (j >= uPoleCount) break;
      vec2 d = z - uPoles[j];
      float r = length(d);
      minSingDist = min(minSingDist, r);
      logAbs -= log(max(r, 1e-8));
      phase -= atan(d.y, d.x);
    }
  }

  // Constant-chroma OKLCH within sRGB gamut (matches CPU math.ts)
  float L = 0.58 + 0.28 * tanh(0.32 * logAbs);
  float u = (L - 0.58) / 0.34;
  float C = max(0.0, 0.098 * (1.0 - u * u));
  vec3 col = oklchToSrgb(L, C, phase);

  // Fade isolines smoothly right inside the core of a singularity to prevent aliasing clutter
  float pxWorld = uHalfSpan / plateHalfH;
  float singFade = smoothstep(3.0 * pxWorld, 11.0 * pxWorld, minSingDist);

  // Modulus isolines: |f| = 2^k  <=>  log2|f| ∈ Z
  if (uModLines > 0.5) {
    float lv = logAbs * 1.44269504; // log2|f|
    float g = length(vec2(dFdx(lv), dFdy(lv)));
    // Suppress lines when gradient explodes near poles/essential regions
    float densityFade = 1.0 - smoothstep(0.18, 0.45, g);
    float dist = abs(fract(lv + 0.5) - 0.5) / max(g, 1e-4);
    float line = (1.0 - smoothstep(0.45, 1.35, dist)) * singFade * densityFade;
    col = mix(col, INK, line * 0.36);
  }

  // Phase isolines: 12 rays (every 30° = π/6), computed branch-cut-free via sin(6*phase), cos(6*phase)
  if (uPhaseLines > 0.5) {
    float s6 = sin(6.0 * phase);
    float c6 = cos(6.0 * phase);
    vec2 grad6 = c6 * vec2(dFdx(s6), dFdy(s6)) - s6 * vec2(dFdx(c6), dFdy(c6));
    float g = length(grad6);
    float densityFade = 1.0 - smoothstep(0.35, 0.95, g);
    float dist = abs(asin(clamp(s6, -1.0, 1.0))) / max(g, 1e-4);
    float line = (1.0 - smoothstep(0.35, 1.15, dist)) * singFade * densityFade;
    col = mix(col, INK, line * 0.20);
  }

  // Subtle coordinate axes hairlines at Re(z)=0 and Im(z)=0
  float axX = abs(z.x) / pxWorld;
  float axY = abs(z.y) / pxWorld;
  float axes = (1.0 - smoothstep(0.4, 1.2, min(axX, axY))) * 0.14;
  col = mix(col, INK, axes);

  // Blend into paper margin cleanly at plate edge and draw frame line
  float inside = smoothstep(-0.5, 0.5, edgeDist);
  col = mix(PAPER, col, inside);
  col = mix(col, INK, frameInk * 0.28);

  // Subtle IGN dither
  col += (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export interface RenderParams {
  width: number;
  height: number;
  dpr: number;
  plate: readonly [number, number, number, number];
  center: readonly [number, number];
  halfSpan: number;
  mode: FormulaMode;
  scale: number;
  zeros: readonly ComplexPoint[];
  poles: readonly ComplexPoint[];
  modLines: boolean;
  phaseLines: boolean;
}

export class DomainRenderer {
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
      'uPlate',
      'uCenter',
      'uHalfSpan',
      'uMode',
      'uScale',
      'uZeroCount',
      'uPoleCount',
      'uZeros',
      'uPoles',
      'uModLines',
      'uPhaseLines',
      'uDpr',
    ];
    this.loc = {};
    for (const n of names) this.loc[n] = gl.getUniformLocation(prog, n);
  }

  render(p: RenderParams) {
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
    gl.uniform4f(this.loc.uPlate, p.plate[0], p.plate[1], p.plate[2], p.plate[3]);
    gl.uniform2f(this.loc.uCenter, p.center[0], p.center[1]);
    gl.uniform1f(this.loc.uHalfSpan, p.halfSpan);
    gl.uniform1i(this.loc.uMode, p.mode === 'rational' ? 0 : p.mode === 'sin' ? 1 : 2);
    gl.uniform1f(this.loc.uScale, p.scale);
    gl.uniform1i(this.loc.uZeroCount, Math.min(MAX_ROOTS, p.zeros.length));
    gl.uniform1i(this.loc.uPoleCount, Math.min(MAX_ROOTS, p.poles.length));

    const zArr = new Float32Array(MAX_ROOTS * 2);
    for (let i = 0; i < Math.min(MAX_ROOTS, p.zeros.length); i++) {
      zArr[i * 2] = p.zeros[i].x;
      zArr[i * 2 + 1] = p.zeros[i].y;
    }
    gl.uniform2fv(this.loc.uZeros, zArr);

    const pArr = new Float32Array(MAX_ROOTS * 2);
    for (let i = 0; i < Math.min(MAX_ROOTS, p.poles.length); i++) {
      pArr[i * 2] = p.poles[i].x;
      pArr[i * 2 + 1] = p.poles[i].y;
    }
    gl.uniform2fv(this.loc.uPoles, pArr);

    gl.uniform1f(this.loc.uModLines, p.modLines ? 1 : 0);
    gl.uniform1f(this.loc.uPhaseLines, p.phaseLines ? 1 : 0);
    gl.uniform1f(this.loc.uDpr, p.dpr);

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
