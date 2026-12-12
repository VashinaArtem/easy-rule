import { gaussian3x3Weights, type PhysarumParams } from './math';

const FULLSCREEN_VS = `#version 300 es
precision highp float;
const vec2 P[3] = vec2[](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = P[gl_VertexID];
  vUv = 0.5 * (p + 1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// Pass 1: Update agents (x, y, theta, seed) stored in RGBA32F ping-pong texture
const AGENT_UPDATE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outAgent;

uniform sampler2D uAgents;
uniform sampler2D uTrail;     // R = trail T, G = attractant A
uniform float uSensorDist;
uniform float uSensorAngle;
uniform float uTurnAngle;
uniform float uSpeed;
uniform float uDt;
uniform float uStep;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float sense(vec2 pos, float ang) {
  vec2 uv = fract(pos + uSensorDist * vec2(cos(ang), sin(ang)));
  vec2 tr = texture(uTrail, uv).rg;
  // Attractant is separate from visible trail; strongly guides agents to build bridges
  return tr.r + 3.6 * tr.g;
}

void main() {
  vec4 ag = texture(uAgents, vUv);
  vec2 pos = ag.xy;
  float theta = ag.z;
  float seed = ag.w;

  float f = sense(pos, theta);
  float l = sense(pos, theta + uSensorAngle);
  float r = sense(pos, theta - uSensorAngle);

  float rnd = hash12(vec2(seed * 127.1 + uStep * 0.37, dot(pos, vec2(43.1, 71.7))));

  if (f >= l && f >= r) {
    // Keep heading
  } else if (f < l && f < r) {
    theta += (rnd >= 0.5 ? 1.0 : -1.0) * uTurnAngle;
  } else if (l > r) {
    theta += uTurnAngle;
  } else if (r > l) {
    theta -= uTurnAngle;
  }

  // Tiny seeded angular jitter prevents degenerate locking
  theta += (rnd - 0.5) * 0.015;
  pos = fract(pos + uSpeed * uDt * vec2(cos(theta), sin(theta)));

  outAgent = vec4(pos, mod(theta + 6.2831853, 6.2831853), seed);
}
`;

// Pass 2: Deposit agent trail into trail FBO using additive gl.POINTS
const DEPOSIT_VS = `#version 300 es
precision highp float;
uniform sampler2D uAgents;
uniform int uAgentSide;
void main() {
  int id = gl_VertexID;
  ivec2 coord = ivec2(id % uAgentSide, id / uAgentSide);
  vec2 pos = texelFetch(uAgents, coord, 0).xy;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}
`;

const DEPOSIT_FS = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform float uDeposit;
void main() {
  fragColor = vec4(uDeposit, 0.0, 0.0, 0.0);
}
`;

// Pass 3: Periodic 3x3 Gaussian diffusion + exact exponential decay + user attractant brush
const DIFFUSE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTrail;
uniform vec2 uTexel;
uniform float uWCenter;
uniform float uWAxis;
uniform float uWDiag;
uniform float uDecay;
uniform float uAttrDecay;
uniform vec4 uBrush; // xy = uv, z = radius, w = strength (0 if inactive)

void main() {
  vec2 c  = texture(uTrail, vUv).rg;
  vec2 l  = texture(uTrail, vUv + vec2(-uTexel.x, 0.0)).rg;
  vec2 r  = texture(uTrail, vUv + vec2( uTexel.x, 0.0)).rg;
  vec2 d  = texture(uTrail, vUv + vec2(0.0, -uTexel.y)).rg;
  vec2 u  = texture(uTrail, vUv + vec2(0.0,  uTexel.y)).rg;
  vec2 dl = texture(uTrail, vUv + vec2(-uTexel.x, -uTexel.y)).rg;
  vec2 dr = texture(uTrail, vUv + vec2( uTexel.x, -uTexel.y)).rg;
  vec2 ul = texture(uTrail, vUv + vec2(-uTexel.x,  uTexel.y)).rg;
  vec2 ur = texture(uTrail, vUv + vec2( uTexel.x,  uTexel.y)).rg;

  vec2 blurred = uWCenter * c + uWAxis * (l + r + d + u) + uWDiag * (dl + dr + ul + ur);
  float trail = min(25.0, blurred.r * uDecay);
  float attr  = min(4.0, blurred.g * uAttrDecay);

  if (uBrush.w > 0.0) {
    vec2 dp = vUv - uBrush.xy;
    dp -= round(dp); // torus distance
    float dist = length(dp);
    float spot = exp(-(dist * dist) / max(1e-6, uBrush.z * uBrush.z));
    attr = min(4.0, attr + uBrush.w * spot);
  }

  fragColor = vec4(trail, attr, 0.0, 1.0);
}
`;

// Pass 4: Hall II charcoal -> bone -> ember fixed-reference asinh tone map + static fine grain
const DISPLAY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTrail;
uniform vec2 uRes;
uniform vec4 uFieldRect; // x0, y0, x1, y1 in CSS px (top-left origin)
uniform float uDpr;

const vec3 WALL  = vec3(0.0824, 0.0706, 0.0588); // #15120F
const vec3 BONE  = vec3(0.9137, 0.8863, 0.8235); // #E9E2D2
const vec3 EMBER = vec3(0.8902, 0.6588, 0.3412); // #E3A857
const vec3 GOLD  = vec3(0.965,  0.860,  0.580);  // heated vessel core

float staticGrain(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
}

float asinhTone(float x, float refVal, float capVal) {
  float a = log(x / refVal + sqrt((x / refVal) * (x / refVal) + 1.0));
  float b = log(capVal / refVal + sqrt((capVal / refVal) * (capVal / refVal) + 1.0));
  return clamp(a / b, 0.0, 1.0);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x / uDpr, uRes.y - gl_FragCoord.y / uDpr);
  vec2 uv = (px - uFieldRect.xy) / max(vec2(1.0), uFieldRect.zw - uFieldRect.xy);

  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(WALL, 1.0);
    return;
  }

  // Flip y to match texture bottom-left origin
  vec2 tuv = vec2(uv.x, 1.0 - uv.y);
  vec2 tr = texture(uTrail, tuv).rg;

  // Fixed-reference asinh tone compression preserves delicate capillary filaments
  float tone = asinhTone(max(0.0, tr.r), 0.24, 5.8);

  // Charcoal -> bone filaments -> ember & warm gold core along heaviest arteries
  vec3 col;
  if (tone < 0.58) {
    float u = pow(tone / 0.58, 0.92);
    col = mix(WALL, BONE, u);
  } else if (tone < 0.86) {
    float u = (tone - 0.58) / 0.28;
    col = mix(BONE, EMBER, u);
  } else {
    float u = (tone - 0.86) / 0.14;
    col = mix(EMBER, GOLD, u);
  }

  // Whisper-subtle hint where user painted attractant (fades out as vessels form)
  float cue = clamp(tr.g * 0.06, 0.0, 0.12);
  col = mix(col, EMBER, cue);

  // Soft edge vignette into the charcoal wall
  vec2 edge = min(uv, 1.0 - uv);
  float vig = smoothstep(0.0, 0.025, min(edge.x, edge.y));
  col = mix(WALL, col, vig);

  // Light static film grain
  col += staticGrain(floor(gl_FragCoord.xy)) * 0.018;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class PhysarumSimulation {
  readonly trailSize: number;
  readonly agentSide: number;
  readonly agentCount: number;

  private gl: WebGL2RenderingContext;
  private vao: WebGLVertexArrayObject;
  private agentTex: [WebGLTexture, WebGLTexture];
  private agentFbo: [WebGLFramebuffer, WebGLFramebuffer];
  private trailTex: [WebGLTexture, WebGLTexture];
  private trailFbo: [WebGLFramebuffer, WebGLFramebuffer];
  private agentIdx = 0;
  private trailIdx = 0;
  private stepNum = 0;

  private updateProg: WebGLProgram;
  private depositProg: WebGLProgram;
  private diffuseProg: WebGLProgram;
  private displayProg: WebGLProgram;

  constructor(canvas: HTMLCanvasElement, isMobile: boolean) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 unavailable');
    const extFloat = gl.getExtension('EXT_color_buffer_float');
    if (!extFloat) throw new Error('EXT_color_buffer_float unavailable');
    gl.getExtension('OES_texture_float_linear');

    this.gl = gl;
    this.trailSize = isMobile ? 256 : 512;
    this.agentSide = isMobile ? 180 : 340; // 32,400 mobile / 115,600 desktop agents
    this.agentCount = this.agentSide * this.agentSide;
    this.vao = gl.createVertexArray()!;

    this.updateProg = link(gl, FULLSCREEN_VS, AGENT_UPDATE_FS);
    this.depositProg = link(gl, DEPOSIT_VS, DEPOSIT_FS);
    this.diffuseProg = link(gl, FULLSCREEN_VS, DIFFUSE_FS);
    this.displayProg = link(gl, FULLSCREEN_VS, DISPLAY_FS);

    this.agentTex = [
      createFloatTex(gl, this.agentSide, this.agentSide, gl.RGBA32F, gl.NEAREST),
      createFloatTex(gl, this.agentSide, this.agentSide, gl.RGBA32F, gl.NEAREST),
    ];
    this.agentFbo = [createFbo(gl, this.agentTex[0]), createFbo(gl, this.agentTex[1])];

    const trailFilter = gl.getExtension('OES_texture_half_float_linear') || gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST;
    this.trailTex = [
      createFloatTex(gl, this.trailSize, this.trailSize, gl.RGBA16F, trailFilter),
      createFloatTex(gl, this.trailSize, this.trailSize, gl.RGBA16F, trailFilter),
    ];
    this.trailFbo = [createFbo(gl, this.trailTex[0]), createFbo(gl, this.trailTex[1])];

    this.reset(2026);
  }

  /** Seed agents on an organic ring & disk facing inward so vessels knit cleanly. */
  reset(seed = 2026) {
    const { gl, agentSide, trailSize } = this;
    const data = new Float32Array(agentSide * agentSide * 4);
    let s = seed >>> 0;
    const rand = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < agentSide * agentSide; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 0.44;
      const x = 0.5 + r * Math.cos(a);
      const y = 0.5 + r * Math.sin(a);
      const theta = rand() * Math.PI * 2;
      data[i * 4 + 0] = x;
      data[i * 4 + 1] = y;
      data[i * 4 + 2] = theta;
      data[i * 4 + 3] = rand();
    }

    for (let k = 0; k < 2; k++) {
      gl.bindTexture(gl.TEXTURE_2D, this.agentTex[k]);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, agentSide, agentSide, gl.RGBA, gl.FLOAT, data);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.trailFbo[k]);
      gl.viewport(0, 0, trailSize, trailSize);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.agentIdx = 0;
    this.trailIdx = 0;
    this.stepNum = 0;
  }

  /** Advance one fixed 1/60s simulation step on GPU. */
  step(p: PhysarumParams, brush: readonly [number, number, number, number] | null = null, dt = 1 / 60) {
    const { gl, agentSide, trailSize } = this;
    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);

    const srcA = this.agentIdx;
    const dstA = 1 - srcA;
    const srcT = this.trailIdx;
    const dstT = 1 - srcT;

    // 1. Update agents
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.agentFbo[dstA]);
    gl.viewport(0, 0, agentSide, agentSide);
    gl.useProgram(this.updateProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.agentTex[srcA]);
    gl.uniform1i(gl.getUniformLocation(this.updateProg, 'uAgents'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.trailTex[srcT]);
    gl.uniform1i(gl.getUniformLocation(this.updateProg, 'uTrail'), 1);
    gl.uniform1f(gl.getUniformLocation(this.updateProg, 'uSensorDist'), p.sensorDist);
    gl.uniform1f(gl.getUniformLocation(this.updateProg, 'uSensorAngle'), (p.sensorAngleDeg * Math.PI) / 180);
    gl.uniform1f(gl.getUniformLocation(this.updateProg, 'uTurnAngle'), (p.turnAngleDeg * Math.PI) / 180);
    gl.uniform1f(gl.getUniformLocation(this.updateProg, 'uSpeed'), p.speed);
    gl.uniform1f(gl.getUniformLocation(this.updateProg, 'uDt'), dt);
    gl.uniform1f(gl.getUniformLocation(this.updateProg, 'uStep'), this.stepNum++);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.agentIdx = dstA;

    // 2. Deposit trail additively into srcT
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.trailFbo[srcT]);
    gl.viewport(0, 0, trailSize, trailSize);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.depositProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.agentTex[dstA]);
    gl.uniform1i(gl.getUniformLocation(this.depositProg, 'uAgents'), 0);
    gl.uniform1i(gl.getUniformLocation(this.depositProg, 'uAgentSide'), agentSide);
    // Normalize deposit by texels-per-agent so desktop & mobile brightness match identically
    const densityScale = (trailSize * trailSize) / this.agentCount;
    gl.uniform1f(gl.getUniformLocation(this.depositProg, 'uDeposit'), p.deposit * dt * densityScale * 0.42);
    gl.drawArrays(gl.POINTS, 0, this.agentCount);
    gl.disable(gl.BLEND);

    // 3. Diffuse + exponential decay from srcT -> dstT
    const w = gaussian3x3Weights(trailSize, p.diffusion, dt);
    const decay = Math.exp(-dt / Math.max(0.1, p.trailLife));
    const attrDecay = Math.exp(-dt * 0.22);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.trailFbo[dstT]);
    gl.viewport(0, 0, trailSize, trailSize);
    gl.useProgram(this.diffuseProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.trailTex[srcT]);
    gl.uniform1i(gl.getUniformLocation(this.diffuseProg, 'uTrail'), 0);
    gl.uniform2f(gl.getUniformLocation(this.diffuseProg, 'uTexel'), 1 / trailSize, 1 / trailSize);
    gl.uniform1f(gl.getUniformLocation(this.diffuseProg, 'uWCenter'), w.center);
    gl.uniform1f(gl.getUniformLocation(this.diffuseProg, 'uWAxis'), w.axis);
    gl.uniform1f(gl.getUniformLocation(this.diffuseProg, 'uWDiag'), w.diag);
    gl.uniform1f(gl.getUniformLocation(this.diffuseProg, 'uDecay'), decay);
    gl.uniform1f(gl.getUniformLocation(this.diffuseProg, 'uAttrDecay'), attrDecay);
    if (brush) {
      gl.uniform4f(gl.getUniformLocation(this.diffuseProg, 'uBrush'), brush[0], brush[1], brush[2], brush[3]);
    } else {
      gl.uniform4f(gl.getUniformLocation(this.diffuseProg, 'uBrush'), 0, 0, 0.04, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.trailIdx = dstT;
  }

  /** Render current trail texture into screen canvas inside `fieldRect`. */
  render(width: number, height: number, dpr: number, fieldRect: readonly [number, number, number, number]) {
    const { gl } = this;
    const pw = Math.max(1, Math.round(width * dpr));
    const ph = Math.max(1, Math.round(height * dpr));
    if (gl.canvas.width !== pw || gl.canvas.height !== ph) {
      gl.canvas.width = pw;
      gl.canvas.height = ph;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, pw, ph);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    gl.useProgram(this.displayProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.trailTex[this.trailIdx]);
    gl.uniform1i(gl.getUniformLocation(this.displayProg, 'uTrail'), 0);
    gl.uniform2f(gl.getUniformLocation(this.displayProg, 'uRes'), width, height);
    gl.uniform4f(gl.getUniformLocation(this.displayProg, 'uFieldRect'), fieldRect[0], fieldRect[1], fieldRect[2], fieldRect[3]);
    gl.uniform1f(gl.getUniformLocation(this.displayProg, 'uDpr'), dpr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    const { gl } = this;
    for (let k = 0; k < 2; k++) {
      gl.deleteFramebuffer(this.agentFbo[k]);
      gl.deleteFramebuffer(this.trailFbo[k]);
      gl.deleteTexture(this.agentTex[k]);
      gl.deleteTexture(this.trailTex[k]);
    }
    gl.deleteProgram(this.updateProg);
    gl.deleteProgram(this.depositProg);
    gl.deleteProgram(this.diffuseProg);
    gl.deleteProgram(this.displayProg);
    gl.deleteVertexArray(this.vao);
  }
}

function createFloatTex(
  gl: WebGL2RenderingContext,
  w: number,
  h: number,
  internalFormat: number,
  filter: number,
): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  const type = internalFormat === gl.RGBA32F ? gl.FLOAT : gl.HALF_FLOAT;
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, gl.RGBA, type, null);
  return tex;
}

function createFbo(gl: WebGL2RenderingContext, tex: WebGLTexture): WebGLFramebuffer {
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error('Framebuffer incomplete');
  }
  return fbo;
}

function link(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) ?? 'link failed');
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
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
