import { createFullscreenTriangle, createProgram, FULLSCREEN_VS, getGL2, hexToRgb, type Program } from '../../gl/gl';
import type { Mat4 } from '../../gl/mat4';

const TRAIL_VS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec3 a_pos;
uniform mat4 u_mvp;
uniform int u_head;
uniform int u_T;
uniform int u_N;
uniform float u_alpha;
uniform bool u_two;
out vec2 v_weight;

void main() {
  int slot = gl_VertexID / u_N;
  int p = gl_VertexID - slot * u_N;
  float age = float((u_head - slot + u_T) % u_T) / float(max(u_T - 1, 1));
  float t = u_N > 1 ? float(p) / float(u_N - 1) : 0.0;
  float w = u_alpha * pow(1.0 - age, 1.55);
  v_weight = u_two ? (t < 0.5 ? vec2(w, 0.0) : vec2(0.0, w)) : vec2(w, 0.0);
  gl_Position = u_mvp * vec4(a_pos, 1.0);
}`;

const TRAIL_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_weight;
out vec4 outColor;
void main() {
  outColor = vec4(v_weight.x, v_weight.y, 0.0, 1.0);
}`;

/** Fixed-reference asinh tone mapping: smoke of bone on charcoal, dense loops heated by ember (spec v2 §5.6). */
const TONE_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D u_dens;
uniform vec3 u_wall;
uniform vec3 u_bone;
uniform vec3 u_ember;
uniform bool u_two;
out vec4 outColor;

float comp(float d, float refD) {
  return asinh(max(0.0, d) / refD) / asinh(1.0 / refD);
}

void main() {
  vec2 d = texelFetch(u_dens, ivec2(gl_FragCoord.xy), 0).xy;
  vec3 col = u_wall;
  if (u_two) {
    float a = clamp(comp(d.x, 0.55) * 0.85, 0.0, 1.0);
    float b = clamp(comp(d.y, 0.55) * 0.85, 0.0, 1.0);
    vec3 ca = mix(u_wall, u_bone, a);
    vec3 cb = mix(u_wall, u_ember, b);
    col = clamp(u_wall + (ca - u_wall) + (cb - u_wall), 0.0, 1.0);
  } else {
    float t = comp(d.x, 0.45);
    float smoke = clamp(t * 0.78, 0.0, 1.0);
    float heat = smoothstep(0.65, 2.2, t);
    vec3 tint = mix(u_bone, u_ember, heat * 0.72);
    tint = mix(tint, vec3(1.0, 0.96, 0.88), smoothstep(1.8, 3.2, t) * 0.55);
    col = mix(u_wall, tint, smoke);
  }
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  outColor = vec4(clamp(col + dither / 255.0, 0.0, 1.0), 1.0);
}`;

const DIRECT_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_weight;
uniform vec3 u_bone;
uniform vec3 u_ember;
out vec4 outColor;
void main() {
  vec3 col = u_bone * v_weight.x + u_ember * v_weight.y;
  outColor = vec4(col, v_weight.x + v_weight.y);
}`;

const POINT_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec3 a_pos;
uniform mat4 u_mvp;
uniform float u_size;
void main() {
  gl_Position = u_mvp * vec4(a_pos, 1.0);
  gl_PointSize = u_size;
}`;

const POINT_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec3 u_color;
out vec4 outColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d);
  float ring = smoothstep(0.5, 0.42, r) * smoothstep(0.22, 0.3, r);
  outColor = vec4(u_color * ring, ring);
}`;

export interface LorenzPalette {
  wall: string;
  bone: string;
  ember: string;
}

/**
 * Trails stored in a ring buffer of T time slots × N particles. Segments join
 * slot t to slot t+1 for every particle; the segment that would join the newest
 * slot to the oldest is skipped when drawing.
 */
export class LorenzRenderer {
  readonly gl: WebGL2RenderingContext;
  private trail: Program;
  private tone: Program | null = null;
  private point: Program;
  private vao: WebGLVertexArrayObject;
  private pos: WebGLBuffer;
  private idx: WebGLBuffer;
  private pointVao: WebGLVertexArrayObject;
  private pointBuf: WebGLBuffer;
  private fsVao: WebGLVertexArrayObject;
  private fbo: WebGLFramebuffer | null = null;
  private densTex: WebGLTexture | null = null;
  private fboW = 0;
  private fboH = 0;
  private hdr: boolean;
  private scratch = new Float32Array(0);
  N = 0;
  T = 0;
  head = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = getGL2(canvas, { antialias: true });
    const gl = this.gl;
    this.hdr = Boolean(gl.getExtension('EXT_color_buffer_float'));
    this.trail = createProgram(gl, TRAIL_VS, this.hdr ? TRAIL_FS : DIRECT_FS);
    if (this.hdr) this.tone = createProgram(gl, FULLSCREEN_VS, TONE_FS);
    this.point = createProgram(gl, POINT_VS, POINT_FS);
    this.fsVao = createFullscreenTriangle(gl);
    this.vao = gl.createVertexArray()!;
    this.pos = gl.createBuffer()!;
    this.idx = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pos);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idx);
    gl.bindVertexArray(null);
    this.pointVao = gl.createVertexArray()!;
    this.pointBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.pointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  private ensureTarget(w: number, h: number) {
    if (!this.hdr || (this.fboW === w && this.fboH === h && this.fbo)) return;
    const gl = this.gl;
    if (this.densTex) gl.deleteTexture(this.densTex);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      this.hdr = false;
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fbo);
      this.densTex = null;
      this.fbo = null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return;
    }
    this.densTex = tex;
    this.fbo = fbo;
    this.fboW = w;
    this.fboH = h;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Allocates buffers and fills every slot with the initial state. */
  reset(state: Float64Array, N: number, T: number) {
    const gl = this.gl;
    this.N = N;
    this.T = T;
    this.head = 0;
    const all = new Float32Array(N * T * 3);
    for (let t = 0; t < T; t++) for (let i = 0; i < N * 3; i++) all[t * N * 3 + i] = state[i];
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pos);
    gl.bufferData(gl.ARRAY_BUFFER, all, gl.DYNAMIC_DRAW);
    const indices = new Uint32Array(T * N * 2);
    let k = 0;
    for (let t = 0; t < T; t++) {
      const next = (t + 1) % T;
      for (let p = 0; p < N; p++) {
        indices[k++] = t * N + p;
        indices[k++] = next * N + p;
      }
    }
    gl.bindVertexArray(this.vao);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.scratch = new Float32Array(N * 3);
  }

  /** Records the current state into the next ring slot. */
  push(state: Float64Array) {
    const gl = this.gl;
    this.head = (this.head + 1) % this.T;
    for (let i = 0; i < this.N * 3; i++) this.scratch[i] = state[i];
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pos);
    gl.bufferSubData(gl.ARRAY_BUFFER, this.head * this.N * 3 * 4, this.scratch);
  }

  draw(mvp: Mat4, palette: LorenzPalette, two: boolean, alpha: number, equilibria: number[][]) {
    const gl = this.gl;
    const W = gl.drawingBufferWidth;
    const H = gl.drawingBufferHeight;
    this.ensureTarget(W, H);

    const wall = hexToRgb(palette.wall);
    const bone = hexToRgb(palette.bone);
    const ember = hexToRgb(palette.ember);

    if (this.hdr && this.fbo && this.tone) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.clearColor(wall[0], wall[1], wall[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    const { u } = this.trail;
    gl.useProgram(this.trail.program);
    gl.uniformMatrix4fv(u.u_mvp, false, mvp);
    gl.uniform1i(u.u_head, this.head);
    gl.uniform1i(u.u_T, this.T);
    gl.uniform1i(u.u_N, this.N);
    gl.uniform1f(u.u_alpha, alpha);
    gl.uniform1i(u.u_two, two ? 1 : 0);
    if (!this.hdr) {
      gl.uniform3f(u.u_bone, ...bone);
      gl.uniform3f(u.u_ember, ...ember);
    }
    gl.bindVertexArray(this.vao);
    const row = this.N * 2;
    const tail = this.T - this.head - 1;
    if (tail > 0) gl.drawElements(gl.LINES, tail * row, gl.UNSIGNED_INT, (this.head + 1) * row * 4);
    if (this.head > 0) gl.drawElements(gl.LINES, this.head * row, gl.UNSIGNED_INT, 0);

    if (this.hdr && this.densTex && this.tone) {
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.useProgram(this.tone.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.densTex);
      gl.uniform1i(this.tone.u.u_dens, 0);
      gl.uniform3f(this.tone.u.u_wall, ...wall);
      gl.uniform3f(this.tone.u.u_bone, ...bone);
      gl.uniform3f(this.tone.u.u_ember, ...ember);
      gl.uniform1i(this.tone.u.u_two, two ? 1 : 0);
      gl.bindVertexArray(this.fsVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    if (equilibria.length) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.point.program);
      gl.uniformMatrix4fv(this.point.u.u_mvp, false, mvp);
      gl.uniform1f(this.point.u.u_size, 14 * Math.min(2, window.devicePixelRatio || 1));
      gl.uniform3f(this.point.u.u_color, ...ember);
      gl.bindVertexArray(this.pointVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(equilibria.flat()), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.POINTS, 0, equilibria.length);
    }
    gl.bindVertexArray(null);
  }

  dispose() {
    const gl = this.gl;
    if (this.densTex) gl.deleteTexture(this.densTex);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    gl.deleteBuffer(this.pos);
    gl.deleteBuffer(this.idx);
    gl.deleteBuffer(this.pointBuf);
    gl.deleteVertexArray(this.vao);
    gl.deleteVertexArray(this.pointVao);
    gl.deleteVertexArray(this.fsVao);
    gl.deleteProgram(this.trail.program);
    if (this.tone) gl.deleteProgram(this.tone.program);
    gl.deleteProgram(this.point.program);
  }
}
