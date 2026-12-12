import { WATER_IOR, WATER_IOR_RGB } from './math';

export type CausticsPresetId = 'two-drops' | 'waves' | 'calm';

const QUAD_VS = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Symplectic Verlet water wave equation: h_tt = c^2 Δh - γ h_t (CFL: c*dt/dx <= 1/sqrt(2))
const WAVE_STEP_FS = `#version 300 es
precision highp float;
uniform sampler2D uWave; // r = height h, g = velocity v
uniform vec2 uTexel;
uniform float uC2Dt;     // (c * dt / dx)^2 <= 0.45
uniform float uDamp;     // exp(-gamma * dt)
in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 state = texture(uWave, vUv).rg;
  float h = state.r;
  float v = state.g;

  // Reflective Neumann walls on pool boundaries
  float hL = texture(uWave, clamp(vUv - vec2(uTexel.x, 0.0), uTexel * 0.5, 1.0 - uTexel * 0.5)).r;
  float hR = texture(uWave, clamp(vUv + vec2(uTexel.x, 0.0), uTexel * 0.5, 1.0 - uTexel * 0.5)).r;
  float hB = texture(uWave, clamp(vUv - vec2(0.0, uTexel.y), uTexel * 0.5, 1.0 - uTexel * 0.5)).r;
  float hT = texture(uWave, clamp(vUv + vec2(0.0, uTexel.y), uTexel * 0.5, 1.0 - uTexel * 0.5)).r;

  float lap = (hL + hR + hB + hT - 4.0 * h);
  v = (v + uC2Dt * lap) * uDamp;

  // Gentle edge absorption in outer 3% border so drops don't echo endlessly
  float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float edgeDamp = mix(0.985, 1.0, smoothstep(0.0, 0.04, edgeDist));
  v *= edgeDamp;
  h += v;

  fragColor = vec4(h, v, 0.0, 1.0);
}
`;

// Smooth Gaussian ripple drop impulse
const WAVE_DROP_FS = `#version 300 es
precision highp float;
uniform sampler2D uWave;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uStrength;
uniform float uAspect;
in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 state = texture(uWave, vUv).rg;
  vec2 d = vUv - uCenter;
  d.x *= uAspect;
  float r = length(d) / max(uRadius, 1e-4);
  if (r < 1.0) {
    float drop = 0.5 * (1.0 + cos(r * 3.14159265)) * uStrength;
    state.r += drop;
  }
  fragColor = vec4(state, 0.0, 1.0);
}
`;

// Evan Wallace GPU Ray-Splatting Caustics Vertex Shader (Snell refraction -> seamless 100% basin coverage)
const CAUSTIC_VS = `#version 300 es
precision highp float;
in vec2 aUv;
uniform sampler2D uWave;
uniform vec2 uTexel;
uniform vec3 uSunDir; // unit downward sun ray (z < 0)
uniform float uDepth; // water depth H
uniform float uIor;   // refractive index (1.333 or RGB dispersion 1.331/1.333/1.337)
out vec2 vOldPos;
out vec2 vNewPos;

vec3 refractRay(vec3 I, vec3 N, float ior) {
  float eta = 1.0 / ior;
  float c1 = -dot(I, N);
  float k = 1.0 - eta * eta * (1.0 - c1 * c1);
  if (k <= 0.0) return vec3(0.0, 0.0, -1.0);
  return normalize(eta * I + (eta * c1 - sqrt(k)) * N);
}

void main() {
  // Sample wave height directly at aUv so ripples fill 100% of the basin edge-to-edge with zero offset!
  vec2 cUv = clamp(aUv, uTexel, 1.0 - uTexel);
  float h   = texture(uWave, cUv).r;

  // Smooth 3x3 Sobel gradient eliminates grid aliasing / stair-stepping completely
  float hTL = texture(uWave, clamp(cUv + vec2(-uTexel.x,  uTexel.y), 0.0, 1.0)).r;
  float hT  = texture(uWave, clamp(cUv + vec2( 0.0,       uTexel.y), 0.0, 1.0)).r;
  float hTR = texture(uWave, clamp(cUv + vec2( uTexel.x,  uTexel.y), 0.0, 1.0)).r;
  float hL  = texture(uWave, clamp(cUv + vec2(-uTexel.x,  0.0     ), 0.0, 1.0)).r;
  float hR  = texture(uWave, clamp(cUv + vec2( uTexel.x,  0.0     ), 0.0, 1.0)).r;
  float hBL = texture(uWave, clamp(cUv + vec2(-uTexel.x, -uTexel.y), 0.0, 1.0)).r;
  float hB  = texture(uWave, clamp(cUv + vec2( 0.0,      -uTexel.y), 0.0, 1.0)).r;
  float hBR = texture(uWave, clamp(cUv + vec2( uTexel.x, -uTexel.y), 0.0, 1.0)).r;

  float gradScale = 0.72;
  float hx = ((hTR + 2.0 * hR + hBR) - (hTL + 2.0 * hL + hBL)) / (8.0 * uTexel.x) * gradScale;
  float hy = ((hTL + 2.0 * hT + hTR) - (hBL + 2.0 * hB + hBR)) / (8.0 * uTexel.y) * gradScale;

  // Smoothly dampen only *outside* [0, 1]^2 margin so the border triangles stay perfectly flat
  float outMask = smoothstep(-0.04, 0.005, aUv.x) * smoothstep(1.04, 0.995, aUv.x)
                * smoothstep(-0.04, 0.005, aUv.y) * smoothstep(1.04, 0.995, aUv.y);
  vec3 N = normalize(vec3(-hx * outMask, -hy * outMask, 1.0));

  // Unperturbed flat-water shift (subtracting global flatShift keeps the lit floor centered 1:1 in the basin)
  vec3 Tflat = refractRay(uSunDir, vec3(0.0, 0.0, 1.0), uIor);
  vec2 flatShift = Tflat.xy * (uDepth / max(0.12, -Tflat.z));

  vec3 Twave = refractRay(uSunDir, N, uIor);
  float hitDist = (uDepth + h * outMask) / max(0.12, -Twave.z);

  vOldPos = aUv;
  vNewPos = aUv + (Twave.xy * hitDist - flatShift);

  gl_Position = vec4(vNewPos * 2.0 - 1.0, 0.0, 1.0);
}
`;

// Inverse Jacobian energy-conserving caustic splatting Fragment Shader
const CAUSTIC_FS = `#version 300 es
precision highp float;
uniform vec3 uColorMask;
in vec2 vOldPos;
in vec2 vNewPos;
out vec4 fragColor;

void main() {
  vec2 odx = dFdx(vOldPos);
  vec2 ody = dFdy(vOldPos);
  vec2 ndx = dFdx(vNewPos);
  vec2 ndy = dFdy(vNewPos);

  float oldArea = abs(odx.x * ody.y - odx.y * ody.x);
  float newArea = abs(ndx.x * ndy.y - ndx.y * ndy.x);

  float intensity = oldArea / max(newArea, oldArea * 0.14 + 1e-9);
  intensity = clamp(intensity, 0.0, 6.5);
  fragColor = vec4(uColorMask * intensity, 1.0);
}
`;

// Final pool display shader: clean, smooth deep-cerulean architectural pool floor with silky warm sunlight caustics,
// Beer–Lambert depth modulation, framed cleanly inside Hall V depth (#071A1F).
const DISPLAY_FS = `#version 300 es
precision highp float;
uniform sampler2D uCaustics;
uniform sampler2D uWave;
uniform vec2 uWaveTexel;
uniform vec2 uCausticTexel;
uniform vec3 uSunDir;
uniform float uDepth;
uniform vec2 uRes;
uniform vec4 uRect; // (x0, y0, x1, y1) of basin in UV
in vec2 vUv;
out vec4 fragColor;

void main() {
  vec3 hallDeep = vec3(0.0275, 0.1020, 0.1216); // #071A1F
  vec2 pUv = (vUv - uRect.xy) / max(uRect.zw - uRect.xy, vec2(0.001));

  if (pUv.x < 0.0 || pUv.x > 1.0 || pUv.y < 0.0 || pUv.y > 1.0) {
    // Soft ambient aquatic glow around the sunlit basin on the dark Hall V wall
    vec2 clamped = clamp(vUv, uRect.xy, uRect.zw);
    float distPx = length((vUv - clamped) * uRes);
    float glow = exp(-distPx * 0.038) * 0.11;
    fragColor = vec4(hallDeep + vec3(0.05, 0.22, 0.26) * glow, 1.0);
    return;
  }

  // Clean, smooth, monotonous Mediterranean cerulean-turquoise pool floor (no muddy grey noise!)
  float vignette = 1.0 - 0.10 * dot(pUv - 0.5, pUv - 0.5) * 2.0;
  vec3 baseFloor = vec3(0.11, 0.49, 0.57) * vignette;

  // Silky 9-tap Gaussian filter over the high-res caustic map for liquid-smooth sunlight filaments
  vec2 ct = uCausticTexel * 1.15;
  vec3 caustic =
    texture(uCaustics, pUv).rgb * 0.25 +
    (texture(uCaustics, pUv + vec2( ct.x,  0.0)).rgb +
     texture(uCaustics, pUv + vec2(-ct.x,  0.0)).rgb +
     texture(uCaustics, pUv + vec2( 0.0,  ct.y)).rgb +
     texture(uCaustics, pUv + vec2( 0.0, -ct.y)).rgb) * 0.125 +
    (texture(uCaustics, pUv + vec2( ct.x,  ct.y)).rgb +
     texture(uCaustics, pUv + vec2(-ct.x,  ct.y)).rgb +
     texture(uCaustics, pUv + vec2( ct.x, -ct.y)).rgb +
     texture(uCaustics, pUv + vec2(-ct.x, -ct.y)).rgb) * 0.0625;

  // Beer–Lambert depth transmittance smoothly deepens the turquoise-cerulean water as H grows
  vec3 transmittance = exp(-vec3(0.32, 0.10, 0.06) * uDepth);
  vec3 deepTint = baseFloor * mix(vec3(0.88, 0.96, 1.0), transmittance * 1.25, 0.65);

  // Warm sunlit caustic lines (#FFF6DC) riding cleanly over the luminous pool floor
  vec3 sunLight = vec3(0.99, 0.96, 0.85);
  vec3 baseLit = deepTint * (0.58 + 0.42 * min(caustic, vec3(1.6)));
  vec3 crests = max(caustic - 0.95, vec3(0.0));
  vec3 causticGlow = sunLight * (crests / (1.0 + 0.42 * crests)) * 0.78;

  vec3 col = baseLit + causticGlow;

  // Delicate surface wave specular sheen
  float hL = texture(uWave, clamp(pUv - vec2(uWaveTexel.x, 0.0), 0.0, 1.0)).r;
  float hR = texture(uWave, clamp(pUv + vec2(uWaveTexel.x, 0.0), 0.0, 1.0)).r;
  float hB = texture(uWave, clamp(pUv - vec2(0.0, uWaveTexel.y), 0.0, 1.0)).r;
  float hT = texture(uWave, clamp(pUv + vec2(0.0, uWaveTexel.y), 0.0, 1.0)).r;
  vec3 N = normalize(vec3(-(hR - hL) * 36.0, -(hT - hB) * 36.0, 1.0));
  vec3 L = normalize(-uSunDir);
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(N, H), 0.0), 110.0) * 0.24;
  col += sunLight * spec;

  // Soft highlight compression so the brightest intersections glow creamy-white without clipping harshly
  col = col / (1.0 + 0.14 * col);

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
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
    throw new Error(gl.getShaderInfoLog(s) || 'Caustics shader compile error');
  }
  return s;
}

function makeProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const p = gl.createProgram()!;
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p) || 'Caustics program link error');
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

export class CausticsSimulation {
  readonly gl: WebGL2RenderingContext;
  readonly waveRes: number;
  readonly causticRes: number;

  private quadVao: WebGLVertexArrayObject;
  private quadVbo: WebGLBuffer;
  private meshVao: WebGLVertexArrayObject;
  private meshVbo: WebGLBuffer;
  private meshIbo: WebGLBuffer;
  private meshIndexCount: number;

  private wave: DoubleFBO;
  private caustics: FBO;

  private waveStepProg: WebGLProgram;
  private waveDropProg: WebGLProgram;
  private causticProg: WebGLProgram;
  private displayProg: WebGLProgram;

  private aspect = 1.38;

  constructor(canvas: HTMLCanvasElement, mobile: boolean) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL2 is required for Water & Caustics');
    if (!gl.getExtension('EXT_color_buffer_float')) {
      throw new Error('EXT_color_buffer_float is required');
    }
    const linear = gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST;

    this.gl = gl;
    this.waveRes = mobile ? 160 : 256;
    this.causticRes = mobile ? 512 : 1024;

    this.wave = createDoubleFBO(gl, this.waveRes, this.waveRes, linear);
    this.caustics = createFBO(gl, this.causticRes, this.causticRes, linear);

    this.waveStepProg = makeProgram(gl, QUAD_VS, WAVE_STEP_FS);
    this.waveDropProg = makeProgram(gl, QUAD_VS, WAVE_DROP_FS);
    this.causticProg = makeProgram(gl, CAUSTIC_VS, CAUSTIC_FS);
    this.displayProg = makeProgram(gl, QUAD_VS, DISPLAY_FS);

    // Full-screen quad VAO
    this.quadVao = gl.createVertexArray()!;
    this.quadVbo = gl.createBuffer()!;
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // High-density ray-splatting mesh spanning [-0.10, 1.10]^2 for silky seamless edge-to-edge coverage
    const gridN = mobile ? 144 : 256;
    const cols = gridN + 1;
    const verts = new Float32Array(cols * cols * 2);
    const lo = -0.10;
    const hi = 1.10;
    let vi = 0;
    for (let y = 0; y < cols; y++) {
      const v = lo + (y / gridN) * (hi - lo);
      for (let x = 0; x < cols; x++) {
        const u = lo + (x / gridN) * (hi - lo);
        verts[vi++] = u;
        verts[vi++] = v;
      }
    }
    const indices = new Uint32Array(gridN * gridN * 6);
    let ii = 0;
    for (let y = 0; y < gridN; y++) {
      for (let x = 0; x < gridN; x++) {
        const a = y * cols + x;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices[ii++] = a; indices[ii++] = b; indices[ii++] = d;
        indices[ii++] = a; indices[ii++] = d; indices[ii++] = c;
      }
    }
    this.meshIndexCount = indices.length;

    this.meshVao = gl.createVertexArray()!;
    this.meshVbo = gl.createBuffer()!;
    this.meshIbo = gl.createBuffer()!;
    gl.bindVertexArray(this.meshVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshVbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.causticProg, 'aUv');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.meshIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  setAspect(aspect: number): void {
    this.aspect = Math.max(0.5, aspect);
  }

  clear(): void {
    const gl = this.gl;
    for (const f of [this.wave.read, this.wave.write]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.fbo);
      gl.viewport(0, 0, f.w, f.h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  addDrop(u: number, v: number, radius = 0.042, strength = 0.011): void {
    const gl = this.gl;
    gl.useProgram(this.waveDropProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.wave.read.tex);
    gl.uniform1i(gl.getUniformLocation(this.waveDropProg, 'uWave'), 0);
    gl.uniform2f(gl.getUniformLocation(this.waveDropProg, 'uCenter'), u, v);
    gl.uniform1f(gl.getUniformLocation(this.waveDropProg, 'uRadius'), radius);
    gl.uniform1f(gl.getUniformLocation(this.waveDropProg, 'uStrength'), strength);
    gl.uniform1f(gl.getUniformLocation(this.waveDropProg, 'uAspect'), this.aspect);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.wave.write.fbo);
    gl.viewport(0, 0, this.wave.write.w, this.wave.write.h);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.wave.swap();
  }

  step(subSteps = 2): void {
    const gl = this.gl;
    const texel = 1 / this.waveRes;
    gl.useProgram(this.waveStepProg);
    gl.uniform2f(gl.getUniformLocation(this.waveStepProg, 'uTexel'), texel, texel);
    // (c*dt/dx)^2 = 0.24 <= 0.5 (strictly within CFL 1/sqrt(2) stability limit!)
    gl.uniform1f(gl.getUniformLocation(this.waveStepProg, 'uC2Dt'), 0.24);
    gl.uniform1f(gl.getUniformLocation(this.waveStepProg, 'uDamp'), 0.9945);

    for (let s = 0; s < subSteps; s++) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.wave.read.tex);
      gl.uniform1i(gl.getUniformLocation(this.waveStepProg, 'uWave'), 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.wave.write.fbo);
      gl.viewport(0, 0, this.wave.write.w, this.wave.write.h);
      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.wave.swap();
    }
  }

  seedPreset(id: CausticsPresetId): void {
    this.clear();
    if (id === 'calm') {
      return;
    }
    if (id === 'two-drops') {
      // Two crisp concentric drops whose expanding rings intersect right in the middle of the limestone basin!
      this.addDrop(0.38, 0.52, 0.050, 0.015);
      this.addDrop(0.62, 0.48, 0.050, 0.015);
      for (let i = 0; i < 34; i++) this.step(1);
      // Secondary concentric pulse to create a rich overlapping lattice of sunlight
      this.addDrop(0.38, 0.52, 0.040, 0.010);
      this.addDrop(0.62, 0.48, 0.040, 0.010);
      for (let i = 0; i < 20; i++) this.step(1);
    } else if (id === 'waves') {
      // Mediterranean shallow-pool crossing swells
      const drops: [number, number, number, number][] = [
        [0.24, 0.30, 0.08, 0.011],
        [0.74, 0.34, 0.075, -0.010],
        [0.52, 0.72, 0.085, 0.011],
        [0.34, 0.68, 0.065, -0.009],
        [0.68, 0.66, 0.07, 0.010],
      ];
      for (const [x, y, r, st] of drops) {
        this.addDrop(x, y, r, st);
        for (let i = 0; i < 12; i++) this.step(1);
      }
      for (let i = 0; i < 24; i++) this.step(1);
    }
  }

  render(
    sunDir: [number, number, number],
    depth: number,
    dispersion: boolean,
    width: number,
    height: number,
    poolRect: [number, number, number, number],
  ): void {
    const gl = this.gl;
    const waveTexel = 1 / this.waveRes;

    // 1. Splat refracted sun rays onto the limestone floor FBO using additive blending
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.caustics.fbo);
    gl.viewport(0, 0, this.caustics.w, this.caustics.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    gl.useProgram(this.causticProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.wave.read.tex);
    gl.uniform1i(gl.getUniformLocation(this.causticProg, 'uWave'), 0);
    gl.uniform2f(gl.getUniformLocation(this.causticProg, 'uTexel'), waveTexel, waveTexel);
    gl.uniform3f(gl.getUniformLocation(this.causticProg, 'uSunDir'), sunDir[0], sunDir[1], sunDir[2]);
    gl.uniform1f(gl.getUniformLocation(this.causticProg, 'uDepth'), depth);

    const iorLoc = gl.getUniformLocation(this.causticProg, 'uIor');
    const maskLoc = gl.getUniformLocation(this.causticProg, 'uColorMask');
    gl.bindVertexArray(this.meshVao);

    if (dispersion) {
      // Three physical wavelengths: n_R = 1.331, n_G = 1.333, n_B = 1.337 (subtle chromatic edges!)
      const masks: [number, number, number][] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      for (let c = 0; c < 3; c++) {
        // Exaggerate dispersion delta just slightly (3.5x) so prismatic edges read cleanly at natural shallow depths
        const ior = WATER_IOR + (WATER_IOR_RGB[c] - WATER_IOR) * 4.5;
        gl.uniform1f(iorLoc, ior);
        gl.uniform3f(maskLoc, masks[c][0], masks[c][1], masks[c][2]);
        gl.drawElements(gl.TRIANGLES, this.meshIndexCount, gl.UNSIGNED_INT, 0);
      }
    } else {
      gl.uniform1f(iorLoc, WATER_IOR);
      gl.uniform3f(maskLoc, 1, 1, 1);
      gl.drawElements(gl.TRIANGLES, this.meshIndexCount, gl.UNSIGNED_INT, 0);
    }

    gl.disable(gl.BLEND);

    // 2. Render textured limestone + warm caustics + Beer–Lambert depth tint to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.displayProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.caustics.tex);
    gl.uniform1i(gl.getUniformLocation(this.displayProg, 'uCaustics'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.wave.read.tex);
    gl.uniform1i(gl.getUniformLocation(this.displayProg, 'uWave'), 1);
    gl.uniform2f(gl.getUniformLocation(this.displayProg, 'uWaveTexel'), waveTexel, waveTexel);
    gl.uniform2f(
      gl.getUniformLocation(this.displayProg, 'uCausticTexel'),
      1 / this.causticRes,
      1 / this.causticRes,
    );
    gl.uniform3f(gl.getUniformLocation(this.displayProg, 'uSunDir'), sunDir[0], sunDir[1], sunDir[2]);
    gl.uniform1f(gl.getUniformLocation(this.displayProg, 'uDepth'), depth);
    gl.uniform2f(gl.getUniformLocation(this.displayProg, 'uRes'), width, height);
    gl.uniform4f(
      gl.getUniformLocation(this.displayProg, 'uRect'),
      poolRect[0],
      poolRect[1],
      poolRect[2],
      poolRect[3],
    );
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  dispose(): void {
    const gl = this.gl;
    for (const p of [this.waveStepProg, this.waveDropProg, this.causticProg, this.displayProg]) {
      gl.deleteProgram(p);
    }
    for (const f of [this.wave.read, this.wave.write, this.caustics]) {
      gl.deleteFramebuffer(f.fbo);
      gl.deleteTexture(f.tex);
    }
    gl.deleteBuffer(this.quadVbo);
    gl.deleteVertexArray(this.quadVao);
    gl.deleteBuffer(this.meshVbo);
    gl.deleteBuffer(this.meshIbo);
    gl.deleteVertexArray(this.meshVao);
  }
}
