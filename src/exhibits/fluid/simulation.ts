import { EBRU_PIGMENTS, combToothOffsets } from './math';

export type FluidLook = 'ebru' | 'ink';
export type FluidPresetId = 'peacock' | 'ink' | 'battal';

const QUAD_VS = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Semi-Lagrangian advection (for velocity or first pass of BFECC)
const ADVECT_FS = `#version 300 es
precision highp float;
uniform sampler2D uVel;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uDt;
uniform float uDissipation;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec2 vel = texture(uVel, vUv).xy;
  vec2 back = clamp(vUv - vel * uDt, uTexel * 0.5, 1.0 - uTexel * 0.5);
  fragColor = texture(uSrc, back) * uDissipation;
}
`;

// Clamped MacCormack / BFECC advection for razor-sharp Ebru dye ribbons!
const MACCORMACK_FS = `#version 300 es
precision highp float;
uniform sampler2D uVel;
uniform sampler2D uPhi0;
uniform sampler2D uPhiHat;
uniform sampler2D uPhiHatBack;
uniform vec2 uTexel;
uniform float uDt;
uniform float uDissipation;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec2 vel = texture(uVel, vUv).xy;
  vec2 back = clamp(vUv - vel * uDt, uTexel * 0.5, 1.0 - uTexel * 0.5);

  vec4 phiHat = texture(uPhiHat, vUv);
  vec4 phi0 = texture(uPhi0, vUv);
  vec4 phiHatBack = texture(uPhiHatBack, vUv);

  // MacCormack correction
  vec4 corr = phiHat + 0.5 * (phi0 - phiHatBack);

  // Local min/max clamp around back-traced neighborhood to prevent any overshoot/ringing
  vec4 c00 = texture(uPhi0, back + vec2(-uTexel.x, -uTexel.y) * 0.5);
  vec4 c10 = texture(uPhi0, back + vec2( uTexel.x, -uTexel.y) * 0.5);
  vec4 c01 = texture(uPhi0, back + vec2(-uTexel.x,  uTexel.y) * 0.5);
  vec4 c11 = texture(uPhi0, back + vec2( uTexel.x,  uTexel.y) * 0.5);
  vec4 lo = min(min(c00, c10), min(c01, c11));
  vec4 hi = max(max(c00, c10), max(c01, c11));

  fragColor = clamp(corr, lo, hi) * uDissipation;
}
`;

// Viscous diffusion Jacobi step: (I - nu * dt * Laplacian) u_new = u_old
const VISCOSITY_FS = `#version 300 es
precision highp float;
uniform sampler2D uX;
uniform sampler2D uB;
uniform vec2 uTexel;
uniform float uAlpha; // dx^2 / (nu * dt)
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec2 L = texture(uX, vUv - vec2(uTexel.x, 0.0)).xy;
  vec2 R = texture(uX, vUv + vec2(uTexel.x, 0.0)).xy;
  vec2 B = texture(uX, vUv - vec2(0.0, uTexel.y)).xy;
  vec2 T = texture(uX, vUv + vec2(0.0, uTexel.y)).xy;
  vec2 bC = texture(uB, vUv).xy;
  vec2 res = (L + R + B + T + uAlpha * bC) / (4.0 + uAlpha);
  // Enforce closed no-slip boundary walls
  if (vUv.x < uTexel.x * 1.5 || vUv.x > 1.0 - uTexel.x * 1.5 ||
      vUv.y < uTexel.y * 1.5 || vUv.y > 1.0 - uTexel.y * 1.5) {
    res = vec2(0.0);
  }
  fragColor = vec4(res, 0.0, 1.0);
}
`;

// Divergence with closed wall reflection
const DIVERGENCE_FS = `#version 300 es
precision highp float;
uniform sampler2D uVel;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec2 C = texture(uVel, vUv).xy;
  float L = vUv.x - uTexel.x < 0.0 ? -C.x : texture(uVel, vUv - vec2(uTexel.x, 0.0)).x;
  float R = vUv.x + uTexel.x > 1.0 ? -C.x : texture(uVel, vUv + vec2(uTexel.x, 0.0)).x;
  float B = vUv.y - uTexel.y < 0.0 ? -C.y : texture(uVel, vUv - vec2(0.0, uTexel.y)).y;
  float T = vUv.y + uTexel.y > 1.0 ? -C.y : texture(uVel, vUv + vec2(0.0, uTexel.y)).y;
  float div = 0.5 * (R - L + T - B);
  fragColor = vec4(div, 0.0, 0.0, 1.0);
}
`;

// Pressure Poisson Jacobi iteration
const PRESSURE_FS = `#version 300 es
precision highp float;
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 fragColor;
void main() {
  float L = texture(uPressure, clamp(vUv - vec2(uTexel.x, 0.0), 0.0, 1.0)).x;
  float R = texture(uPressure, clamp(vUv + vec2(uTexel.x, 0.0), 0.0, 1.0)).x;
  float B = texture(uPressure, clamp(vUv - vec2(0.0, uTexel.y), 0.0, 1.0)).x;
  float T = texture(uPressure, clamp(vUv + vec2(0.0, uTexel.y), 0.0, 1.0)).x;
  float div = texture(uDivergence, vUv).x;
  fragColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
}
`;

// Gradient subtraction: u = u* - grad(p) with closed wall enforcement
const GRAD_SUB_FS = `#version 300 es
precision highp float;
uniform sampler2D uPressure;
uniform sampler2D uVel;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 fragColor;
void main() {
  float L = texture(uPressure, clamp(vUv - vec2(uTexel.x, 0.0), 0.0, 1.0)).x;
  float R = texture(uPressure, clamp(vUv + vec2(uTexel.x, 0.0), 0.0, 1.0)).x;
  float B = texture(uPressure, clamp(vUv - vec2(0.0, uTexel.y), 0.0, 1.0)).x;
  float T = texture(uPressure, clamp(vUv + vec2(0.0, uTexel.y), 0.0, 1.0)).x;
  vec2 vel = texture(uVel, vUv).xy - 0.5 * vec2(R - L, T - B);
  if (vUv.x < uTexel.x * 1.5 || vUv.x > 1.0 - uTexel.x * 1.5 ||
      vUv.y < uTexel.y * 1.5 || vUv.y > 1.0 - uTexel.y * 1.5) {
    vel = vec2(0.0);
  }
  fragColor = vec4(vel, 0.0, 1.0);
}
`;

// Gaussian force splat for velocity
const FORCE_SPLAT_FS = `#version 300 es
precision highp float;
uniform sampler2D uVel;
uniform vec2 uPoint;
uniform vec2 uForce;
uniform float uRadius;
uniform float uAspect;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec2 base = texture(uVel, vUv).xy;
  vec2 d = vUv - uPoint;
  d.x *= uAspect;
  float w = exp(-dot(d, d) / max(uRadius * uRadius, 1e-6));
  fragColor = vec4(base + uForce * w, 0.0, 1.0);
}
`;

// Dye brush splat (alpha-blended pigment layer so colors stay crisp, not muddy!)
const DYE_SPLAT_FS = `#version 300 es
precision highp float;
uniform sampler2D uDye;
uniform vec2 uPoint;
uniform vec3 uColor;
uniform float uRadius;
uniform float uStrength;
uniform float uAspect;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec4 base = texture(uDye, vUv);
  vec2 d = vUv - uPoint;
  d.x *= uAspect;
  float dist2 = dot(d, d);
  float w = exp(-dist2 / max(uRadius * uRadius, 1e-6)) * uStrength;
  float outA = clamp(base.a + w * (1.0 - base.a), 0.0, 1.0);
  vec3 outRgb = outA > 1e-5
    ? mix(base.rgb, uColor, clamp(w / max(outA, w), 0.0, 1.0))
    : base.rgb;
  fragColor = vec4(outRgb, outA);
}
`;

// Exact area-preserving Ebru marbling drop (pushes existing pigment rings outward!)
const EBRU_DROP_FS = `#version 300 es
precision highp float;
uniform sampler2D uDye;
uniform vec2 uCenter;
uniform vec3 uColor;
uniform float uRadius;
uniform float uAspect;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec2 d = vUv - uCenter;
  vec2 dScaled = vec2(d.x * uAspect, d.y);
  float r2 = dot(dScaled, dScaled);
  float R2 = uRadius * uRadius;
  // Soft feathered edge (1.5 px)
  float edge = smoothstep(uRadius - 0.0025, uRadius + 0.0025, sqrt(r2));
  if (r2 < R2) {
    // Inside the new drop: crisp pigment disk with soft edge blend
    vec4 displaced = texture(uDye, vUv);
    fragColor = mix(vec4(uColor, 0.96), displaced, edge);
    return;
  }
  // Exact incompressible displacement map P_src = C + (P - C) * sqrt(1 - R^2 / |P - C|^2)
  float factor = sqrt(max(0.0, 1.0 - R2 / max(r2, 1e-8)));
  vec2 srcUv = clamp(uCenter + d * factor, vec2(0.001), vec2(0.999));
  fragColor = texture(uDye, srcUv);
}
`;

// Display shader: renders either Ebru paper sheet inside Hall V tray (#071A1F) or full-bleed Ink in water
const DISPLAY_FS = `#version 300 es
precision highp float;
uniform sampler2D uDye;
uniform sampler2D uVel;
uniform int uLook; // 0 = ebru, 1 = ink
uniform vec2 uRes;
uniform vec4 uRect; // (x0, y0, x1, y1) in UV for Ebru paper sheet
in vec2 vUv;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec3 hallDeep = vec3(0.0275, 0.1020, 0.1216); // #071A1F

  if (uLook == 0) {
    // Ebru cotton paper sheet (#ECE7DC) resting inside the dark marbling tray
    vec2 pUv = (vUv - uRect.xy) / max(uRect.zw - uRect.xy, vec2(0.001));
    if (pUv.x < 0.0 || pUv.x > 1.0 || pUv.y < 0.0 || pUv.y > 1.0) {
      // Soft contact shadow around the paper sheet on the dark Hall V background
      vec2 clamped = clamp(vUv, uRect.xy, uRect.zw);
      float distPx = length((vUv - clamped) * uRes);
      float sh = exp(-distPx * 0.08) * 0.35;
      fragColor = vec4(hallDeep * (1.0 - sh), 1.0);
      return;
    }

    vec4 d = texture(uDye, pUv);
    float grain = hash21(floor(pUv * uRes * 0.75)) - 0.5;
    vec3 paper = vec3(0.9255, 0.9059, 0.8627); // #ECE7DC
    float fiber = (hash21(floor(pUv * uRes * 0.5)) - 0.5) * 0.018
                + (hash21(floor(pUv * uRes * 0.18)) - 0.5) * 0.012;
    paper += fiber;

    float density = clamp(d.a, 0.0, 1.0);
    float edgeBand = density * (1.0 - density) * 4.0;
    float gran = 1.0 + grain * 0.07 * edgeBand;
    vec3 pigment = clamp(d.rgb * gran, 0.0, 1.0);
    vec3 blended = mix(paper, pigment * (0.94 + 0.06 * paper), smoothstep(0.01, 0.96, density));
    fragColor = vec4(blended, 1.0);
  } else {
    // Ink in deep water (#071A1F — Hall V depth)
    vec4 d = texture(uDye, vUv);
    vec2 vel = texture(uVel, vUv).xy;
    float grain = hash21(floor(vUv * uRes * 0.75)) - 0.5;
    float speed = length(vel);
    float caustic = clamp(speed * 0.25, 0.0, 0.18) * (0.5 + 0.5 * grain);
    vec3 waterBg = hallDeep + vec3(0.05, 0.12, 0.13) * caustic;

    float density = clamp(d.a, 0.0, 1.0);
    vec3 lifted = pow(clamp(d.rgb * 1.42 + vec3(0.04, 0.08, 0.10), 0.0, 1.0), vec3(0.80));
    float innerGlow = pow(density, 1.5) * 0.34;
    vec3 glowTint = mix(lifted, vec3(0.965, 0.922, 0.784), 0.34); // warm #F6EBC8 sunlight tint
    vec3 col = mix(waterBg, lifted, smoothstep(0.015, 0.88, density)) + glowTint * innerGlow;
    col += grain * 0.012;
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
}
`;

interface FBO {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
}

interface DoubleFBO {
  read: FBO;
  write: FBO;
  swap(): void;
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(s) || 'Fluid shader compile error');
  }
  return s;
}

function makeProgram(gl: WebGL2RenderingContext, fsSrc: string): WebGLProgram {
  const p = gl.createProgram()!;
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, QUAD_VS));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p) || 'Fluid program link error');
  }
  return p;
}

function createFBO(gl: WebGL2RenderingContext, w: number, h: number, filter: number): FBO {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);

  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fbo, w, h };
}

function createDoubleFBO(gl: WebGL2RenderingContext, w: number, h: number, filter: number): DoubleFBO {
  let a = createFBO(gl, w, h, filter);
  let b = createFBO(gl, w, h, filter);
  return {
    get read() { return a; },
    get write() { return b; },
    swap() { const t = a; a = b; b = t; },
  };
}

export class FluidSimulation {
  readonly gl: WebGL2RenderingContext;
  readonly simRes: number;
  readonly dyeRes: number;

  private vao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;
  private vel: DoubleFBO;
  private dye: DoubleFBO;
  private dyeHat: FBO;
  private dyeBack: FBO;
  private pressure: DoubleFBO;
  private divergence: FBO;

  private advectProg: WebGLProgram;
  private maccormackProg: WebGLProgram;
  private viscosityProg: WebGLProgram;
  private divergenceProg: WebGLProgram;
  private pressureProg: WebGLProgram;
  private gradSubProg: WebGLProgram;
  private forceSplatProg: WebGLProgram;
  private dyeSplatProg: WebGLProgram;
  private ebruDropProg: WebGLProgram;
  private displayProg: WebGLProgram;

  private aspect = 1.5;

  constructor(canvas: HTMLCanvasElement, mobile: boolean) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL2 is required for Fluid & Ebru');
    if (!gl.getExtension('EXT_color_buffer_float')) {
      throw new Error('EXT_color_buffer_float is required');
    }
    const linear = gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST;

    this.gl = gl;
    this.simRes = mobile ? 128 : 256;
    this.dyeRes = mobile ? 512 : 1024;

    this.vel = createDoubleFBO(gl, this.simRes, this.simRes, linear);
    this.pressure = createDoubleFBO(gl, this.simRes, this.simRes, gl.NEAREST);
    this.divergence = createFBO(gl, this.simRes, this.simRes, gl.NEAREST);
    this.dye = createDoubleFBO(gl, this.dyeRes, this.dyeRes, linear);
    this.dyeHat = createFBO(gl, this.dyeRes, this.dyeRes, linear);
    this.dyeBack = createFBO(gl, this.dyeRes, this.dyeRes, linear);

    this.advectProg = makeProgram(gl, ADVECT_FS);
    this.maccormackProg = makeProgram(gl, MACCORMACK_FS);
    this.viscosityProg = makeProgram(gl, VISCOSITY_FS);
    this.divergenceProg = makeProgram(gl, DIVERGENCE_FS);
    this.pressureProg = makeProgram(gl, PRESSURE_FS);
    this.gradSubProg = makeProgram(gl, GRAD_SUB_FS);
    this.forceSplatProg = makeProgram(gl, FORCE_SPLAT_FS);
    this.dyeSplatProg = makeProgram(gl, DYE_SPLAT_FS);
    this.ebruDropProg = makeProgram(gl, EBRU_DROP_FS);
    this.displayProg = makeProgram(gl, DISPLAY_FS);

    this.vao = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  setAspect(aspect: number): void {
    this.aspect = Math.max(0.4, aspect);
  }

  private blit(target: FBO | null, w?: number, h?: number): void {
    const gl = this.gl;
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      gl.viewport(0, 0, target.w, target.h);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w ?? gl.canvas.width, h ?? gl.canvas.height);
    }
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private bindTex(unit: number, tex: WebGLTexture, loc: WebGLUniformLocation | null): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(loc, unit);
  }

  clear(): void {
    const gl = this.gl;
    for (const f of [this.vel.read, this.vel.write, this.pressure.read, this.pressure.write, this.dye.read, this.dye.write]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.fbo);
      gl.viewport(0, 0, f.w, f.h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Adds an area-preserving Ebru marbling drop that radially pushes existing dye outward! */
  addDrop(u: number, v: number, radius: number, rgb: [number, number, number]): void {
    const gl = this.gl;
    gl.useProgram(this.ebruDropProg);
    this.bindTex(0, this.dye.read.tex, gl.getUniformLocation(this.ebruDropProg, 'uDye'));
    gl.uniform2f(gl.getUniformLocation(this.ebruDropProg, 'uCenter'), u, v);
    gl.uniform3f(gl.getUniformLocation(this.ebruDropProg, 'uColor'), rgb[0], rgb[1], rgb[2]);
    gl.uniform1f(gl.getUniformLocation(this.ebruDropProg, 'uRadius'), radius);
    gl.uniform1f(gl.getUniformLocation(this.ebruDropProg, 'uAspect'), this.aspect);
    this.blit(this.dye.write);
    this.dye.swap();
  }

  /** Adds velocity impulse and optional brush pigment along a stroke. */
  addImpulse(
    u: number,
    v: number,
    fx: number,
    fy: number,
    radius: number,
    rgb: [number, number, number] | null,
    dyeStrength = 0.85,
  ): void {
    const gl = this.gl;
    gl.useProgram(this.forceSplatProg);
    this.bindTex(0, this.vel.read.tex, gl.getUniformLocation(this.forceSplatProg, 'uVel'));
    gl.uniform2f(gl.getUniformLocation(this.forceSplatProg, 'uPoint'), u, v);
    gl.uniform2f(gl.getUniformLocation(this.forceSplatProg, 'uForce'), fx, fy);
    gl.uniform1f(gl.getUniformLocation(this.forceSplatProg, 'uRadius'), radius);
    gl.uniform1f(gl.getUniformLocation(this.forceSplatProg, 'uAspect'), this.aspect);
    this.blit(this.vel.write);
    this.vel.swap();

    if (rgb && dyeStrength > 0.01) {
      gl.useProgram(this.dyeSplatProg);
      this.bindTex(0, this.dye.read.tex, gl.getUniformLocation(this.dyeSplatProg, 'uDye'));
      gl.uniform2f(gl.getUniformLocation(this.dyeSplatProg, 'uPoint'), u, v);
      gl.uniform3f(gl.getUniformLocation(this.dyeSplatProg, 'uColor'), rgb[0], rgb[1], rgb[2]);
      gl.uniform1f(gl.getUniformLocation(this.dyeSplatProg, 'uRadius'), radius * 0.85);
      gl.uniform1f(gl.getUniformLocation(this.dyeSplatProg, 'uStrength'), dyeStrength);
      gl.uniform1f(gl.getUniformLocation(this.dyeSplatProg, 'uAspect'), this.aspect);
      this.blit(this.dye.write);
      this.dye.swap();
    }
  }

  /** Pulls a multi-tooth Ebru comb across the water surface without adding muddying dye. */
  addCombStroke(u: number, v: number, dx: number, dy: number, forceScale = 14): void {
    const teeth = combToothOffsets(dx, dy, 7, 0.075);
    for (const [ox, oy] of teeth) {
      const tu = u + ox / this.aspect;
      const tv = v + oy;
      if (tu > 0.02 && tu < 0.98 && tv > 0.02 && tv < 0.98) {
        this.addImpulse(tu, tv, dx * forceScale, dy * forceScale, 0.016, null, 0);
      }
    }
  }

  /** Advances the incompressible Navier–Stokes + MacCormack dye equations by dt. */
  step(dt: number, viscosity: number, dyeFade = 0): void {
    const gl = this.gl;
    const clampedDt = Math.min(0.018, Math.max(0.002, dt));
    const simTexel = 1 / this.simRes;
    const dyeTexel = 1 / this.dyeRes;

    // 1. Velocity self-advection (gentle natural drag so fluids calm down like marbling size)
    gl.useProgram(this.advectProg);
    this.bindTex(0, this.vel.read.tex, gl.getUniformLocation(this.advectProg, 'uVel'));
    this.bindTex(1, this.vel.read.tex, gl.getUniformLocation(this.advectProg, 'uSrc'));
    gl.uniform2f(gl.getUniformLocation(this.advectProg, 'uTexel'), simTexel, simTexel);
    gl.uniform1f(gl.getUniformLocation(this.advectProg, 'uDt'), clampedDt);
    gl.uniform1f(gl.getUniformLocation(this.advectProg, 'uDissipation'), 1.0 - Math.min(0.12, viscosity * 14 * clampedDt + 0.012));
    this.blit(this.vel.write);
    this.vel.swap();

    // 2. Viscous diffusion (implicit Jacobi solves (I - nu dt Laplacian) u = u*)
    if (viscosity > 1e-6) {
      const alpha = (simTexel * simTexel) / (viscosity * clampedDt);
      gl.useProgram(this.viscosityProg);
      gl.uniform2f(gl.getUniformLocation(this.viscosityProg, 'uTexel'), simTexel, simTexel);
      gl.uniform1f(gl.getUniformLocation(this.viscosityProg, 'uAlpha'), alpha);
      const srcTex = this.vel.read.tex;
      for (let i = 0; i < 6; i++) {
        this.bindTex(0, this.vel.read.tex, gl.getUniformLocation(this.viscosityProg, 'uX'));
        this.bindTex(1, srcTex, gl.getUniformLocation(this.viscosityProg, 'uB'));
        this.blit(this.vel.write);
        this.vel.swap();
      }
    }

    // 3. Divergence of intermediate velocity u*
    gl.useProgram(this.divergenceProg);
    this.bindTex(0, this.vel.read.tex, gl.getUniformLocation(this.divergenceProg, 'uVel'));
    gl.uniform2f(gl.getUniformLocation(this.divergenceProg, 'uTexel'), simTexel, simTexel);
    this.blit(this.divergence);

    // 4. Pressure Poisson solve Δp = div(u*) via 28 Jacobi iterations (warm-started)
    gl.useProgram(this.pressureProg);
    gl.uniform2f(gl.getUniformLocation(this.pressureProg, 'uTexel'), simTexel, simTexel);
    this.bindTex(1, this.divergence.tex, gl.getUniformLocation(this.pressureProg, 'uDivergence'));
    for (let i = 0; i < 28; i++) {
      this.bindTex(0, this.pressure.read.tex, gl.getUniformLocation(this.pressureProg, 'uPressure'));
      this.blit(this.pressure.write);
      this.pressure.swap();
    }

    // 5. Hodge projection: u = u* - grad(p)
    gl.useProgram(this.gradSubProg);
    this.bindTex(0, this.pressure.read.tex, gl.getUniformLocation(this.gradSubProg, 'uPressure'));
    this.bindTex(1, this.vel.read.tex, gl.getUniformLocation(this.gradSubProg, 'uVel'));
    gl.uniform2f(gl.getUniformLocation(this.gradSubProg, 'uTexel'), simTexel, simTexel);
    this.blit(this.vel.write);
    this.vel.swap();

    // 6. Clamped MacCormack (BFECC) advection of dye — razor sharp marbling layers!
    const dyeDiss = 1.0 - dyeFade * clampedDt;
    // Forward predictor phiHat = Advect(phi0, +dt)
    gl.useProgram(this.advectProg);
    this.bindTex(0, this.vel.read.tex, gl.getUniformLocation(this.advectProg, 'uVel'));
    this.bindTex(1, this.dye.read.tex, gl.getUniformLocation(this.advectProg, 'uSrc'));
    gl.uniform2f(gl.getUniformLocation(this.advectProg, 'uTexel'), dyeTexel, dyeTexel);
    gl.uniform1f(gl.getUniformLocation(this.advectProg, 'uDt'), clampedDt);
    gl.uniform1f(gl.getUniformLocation(this.advectProg, 'uDissipation'), 1.0);
    this.blit(this.dyeHat);

    // Backward reverse step phiHatBack = Advect(phiHat, -dt)
    this.bindTex(1, this.dyeHat.tex, gl.getUniformLocation(this.advectProg, 'uSrc'));
    gl.uniform1f(gl.getUniformLocation(this.advectProg, 'uDt'), -clampedDt);
    this.blit(this.dyeBack);

    // Final clamped MacCormack correction
    gl.useProgram(this.maccormackProg);
    this.bindTex(0, this.vel.read.tex, gl.getUniformLocation(this.maccormackProg, 'uVel'));
    this.bindTex(1, this.dye.read.tex, gl.getUniformLocation(this.maccormackProg, 'uPhi0'));
    this.bindTex(2, this.dyeHat.tex, gl.getUniformLocation(this.maccormackProg, 'uPhiHat'));
    this.bindTex(3, this.dyeBack.tex, gl.getUniformLocation(this.maccormackProg, 'uPhiHatBack'));
    gl.uniform2f(gl.getUniformLocation(this.maccormackProg, 'uTexel'), dyeTexel, dyeTexel);
    gl.uniform1f(gl.getUniformLocation(this.maccormackProg, 'uDt'), clampedDt);
    gl.uniform1f(gl.getUniformLocation(this.maccormackProg, 'uDissipation'), dyeDiss);
    this.blit(this.dye.write);
    this.dye.swap();
  }

  /** Seeds a curated, authentic museum marbling or ink-in-water composition. */
  seedPreset(id: FluidPresetId, viscosity: number): void {
    this.clear();
    const [indigo, madder, saffron, malachite, soot] = EBRU_PIGMENTS.map((p) => p.rgb);

    if (id === 'peacock') {
      // Classic Ottoman Ebru concentric drops combed into a peacock-feather motif!
      const centers: [number, number][] = [
        [0.32, 0.54],
        [0.50, 0.52],
        [0.68, 0.54],
        [0.41, 0.34],
        [0.59, 0.34],
        [0.41, 0.70],
        [0.59, 0.70],
      ];
      for (const [cx, cy] of centers) {
        this.addDrop(cx, cy, 0.105, indigo);
        this.addDrop(cx, cy, 0.082, malachite);
        this.addDrop(cx, cy, 0.062, madder);
        this.addDrop(cx, cy, 0.044, saffron);
        this.addDrop(cx, cy, 0.025, soot);
      }
      // Run alternating horizontal & vertical comb passes through the Navier–Stokes solver
      for (let i = 0; i < 24; i++) {
        const s = i / 23;
        const u = 0.18 + s * 0.64;
        const dir = i % 2 === 0 ? 1 : -1;
        this.addCombStroke(u, 0.52, 0.028, 0.008 * dir, 9.5);
        this.step(0.014, viscosity, 0);
      }
      // Final subtle diagonal wave pass
      for (let i = 0; i < 18; i++) {
        const s = i / 17;
        const v = 0.24 + s * 0.52;
        const u = 0.50 + Math.sin(s * Math.PI * 2) * 0.18;
        this.addCombStroke(u, v, -0.016, 0.022, 8.0);
        this.step(0.014, viscosity, 0);
      }
      for (let i = 0; i < 14; i++) this.step(0.012, viscosity, 0);
    } else if (id === 'ink') {
      // Luminous ink ribbons colliding inside deep #071A1F water
      const jets: { x: number; y: number; vx: number; vy: number; c: [number, number, number] }[] = [
        { x: 0.28, y: 0.52, vx: 0.92, vy: 0.24, c: saffron },
        { x: 0.72, y: 0.48, vx: -0.92, vy: -0.22, c: malachite },
        { x: 0.48, y: 0.26, vx: 0.18, vy: 0.85, c: madder },
        { x: 0.52, y: 0.74, vx: -0.18, vy: -0.85, c: indigo },
      ];
      for (let step = 0; step < 36; step++) {
        const fade = Math.max(0, 1 - step / 26);
        if (fade > 0) {
          for (const j of jets) {
            this.addImpulse(j.x, j.y, j.vx * fade * 0.85, j.vy * fade * 0.85, 0.042, j.c, 0.42 * fade);
          }
        }
        this.step(0.016, viscosity, 0);
      }
    } else {
      // 'battal' — stone marbling scatter of concentric drops waiting for the viewer's comb!
      const palette = [indigo, madder, saffron, malachite, soot];
      let seed = 42;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 0xffffffff;
      };
      for (let k = 0; k < 28; k++) {
        const u = 0.22 + rand() * 0.56;
        const v = 0.22 + rand() * 0.56;
        const r = 0.032 + rand() * 0.068;
        this.addDrop(u, v, r, palette[k % palette.length]);
      }
      // One gentle S-curve ripple so the drops already feel alive on water
      for (let i = 0; i < 12; i++) {
        const s = i / 11;
        this.addImpulse(0.30 + s * 0.40, 0.50 + Math.sin(s * Math.PI * 2) * 0.12, 0.32, Math.cos(s * Math.PI * 2) * 0.22, 0.06, null, 0);
        this.step(0.014, viscosity, 0);
      }
    }
  }

  render(
    look: FluidLook,
    width: number,
    height: number,
    paperRect: [number, number, number, number] = [0, 0, 1, 1],
  ): void {
    const gl = this.gl;
    gl.useProgram(this.displayProg);
    this.bindTex(0, this.dye.read.tex, gl.getUniformLocation(this.displayProg, 'uDye'));
    this.bindTex(1, this.vel.read.tex, gl.getUniformLocation(this.displayProg, 'uVel'));
    gl.uniform1i(gl.getUniformLocation(this.displayProg, 'uLook'), look === 'ebru' ? 0 : 1);
    gl.uniform2f(gl.getUniformLocation(this.displayProg, 'uRes'), width, height);
    gl.uniform4f(
      gl.getUniformLocation(this.displayProg, 'uRect'),
      paperRect[0],
      paperRect[1],
      paperRect[2],
      paperRect[3],
    );
    this.blit(null, width, height);
  }

  dispose(): void {
    const gl = this.gl;
    for (const p of [
      this.advectProg, this.maccormackProg, this.viscosityProg, this.divergenceProg,
      this.pressureProg, this.gradSubProg, this.forceSplatProg, this.dyeSplatProg,
      this.ebruDropProg, this.displayProg,
    ]) {
      gl.deleteProgram(p);
    }
    for (const f of [
      this.vel.read, this.vel.write, this.pressure.read, this.pressure.write,
      this.divergence, this.dye.read, this.dye.write, this.dyeHat, this.dyeBack,
    ]) {
      gl.deleteFramebuffer(f.fbo);
      gl.deleteTexture(f.tex);
    }
    gl.deleteBuffer(this.vbo);
    gl.deleteVertexArray(this.vao);
  }
}
