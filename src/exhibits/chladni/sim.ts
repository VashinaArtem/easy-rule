import type { Zone } from '../../app/composition';
import { createFullscreenTriangle, createProgram, FULLSCREEN_VS, getGL2, type Program } from '../../gl/gl';
import { invert, lookAt, multiply, perspective, transform, type Mat4 } from '../../gl/mat4';
import { hexToRgb01, themes } from '../../theme/halls';
import { MODES, SAND } from './math';
import { BLUR_FS, DENSITY_FS, DENSITY_VS, FIELD_FS, GRAIN_FS, GRAIN_VS, PLATE_FS, SAND_INIT_FS, SAND_STEP_FS } from './shaders';

export const FIELD_SIZE = 256;
const HEAP_SIZE = 160;
const TILT = (28 * Math.PI) / 180;
const FOV = (30 * Math.PI) / 180;
/** Light direction, shared with the shaders. */
const L = [-0.55, 0.45, 0.7].map((c) => c / 0.9975);

export interface Camera {
  viewProj: Mat4;
  invViewProj: Mat4;
  eye: [number, number, number];
  /** clip.w at the plate centre, to keep grain size constant in pixels there. */
  centerW: number;
}

/**
 * Camera looking down at the plate 28° from vertical, with a 2D post-transform that fits the
 * plate and its frame into the composition zone (device pixels).
 */
export function plateCamera(width: number, height: number, zone: Zone): Camera {
  const d = 2.2;
  const eye: [number, number, number] = [0, -d * Math.sin(TILT), d * Math.cos(TILT)];
  const view = lookAt(eye, [0, 0, -0.01], [0, 0, 1]);
  const proj = perspective(FOV, width / height, 0.1, 10);
  const base = multiply(proj, view);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const x of [-0.505, 0.505]) {
    for (const y of [-0.505, 0.505]) {
      for (const z of [0, -0.0255]) {
        const c = transform(base, [x, y, z, 1]);
        x0 = Math.min(x0, c[0] / c[3]);
        x1 = Math.max(x1, c[0] / c[3]);
        y0 = Math.min(y0, c[1] / c[3]);
        y1 = Math.max(y1, c[1] / c[3]);
      }
    }
  }
  const zx0 = (zone.x / width) * 2 - 1;
  const zx1 = ((zone.x + zone.w) / width) * 2 - 1;
  const zy0 = 1 - ((zone.y + zone.h) / height) * 2;
  const zy1 = 1 - (zone.y / height) * 2;
  const s = Math.min((zx1 - zx0) / (x1 - x0), (zy1 - zy0) / (y1 - y0));
  const tx = (zx0 + zx1) / 2 - s * ((x0 + x1) / 2);
  const ty = (zy0 + zy1) / 2 - s * ((y0 + y1) / 2);
  const post = new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1, 0, tx, ty, 0, 1]);
  const viewProj = multiply(post, base);
  return { viewProj, invViewProj: invert(viewProj), eye, centerW: transform(viewProj, [0, 0, 0, 1])[3] };
}

/** Canvas point (CSS px) → plate coordinates (0…1), or null when the ray misses the plate plane. */
export function pickPlate(cam: Camera, x: number, y: number, width: number, height: number): [number, number] | null {
  const nx = (x / width) * 2 - 1;
  const ny = 1 - (y / height) * 2;
  const a = transform(cam.invViewProj, [nx, ny, -1, 1]);
  const b = transform(cam.invViewProj, [nx, ny, 1, 1]);
  const ro = [a[0] / a[3], a[1] / a[3], a[2] / a[3]];
  const rb = [b[0] / b[3], b[1] / b[3], b[2] / b[3]];
  const rd = [rb[0] - ro[0], rb[1] - ro[1], rb[2] - ro[2]];
  if (Math.abs(rd[2]) < 1e-9) return null;
  const t = -ro[2] / rd[2];
  if (t < 0) return null;
  return [ro[0] + rd[0] * t + 0.5, ro[1] + rd[1] * t + 0.5];
}

/** Plate coordinates (0…1) → canvas point (CSS px). */
export function projectPlate(cam: Camera, p: [number, number], width: number, height: number): [number, number] {
  const c = transform(cam.viewProj, [p[0] - 0.5, p[1] - 0.5, 0, 1]);
  return [((c[0] / c[3] + 1) / 2) * width, ((1 - c[1] / c[3]) / 2) * height];
}

interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
}

export interface RenderParams {
  cam: Camera;
  source: [number, number];
  studState: number;
  showVib: number;
  vibPhase: number;
  vibScale: number;
  /** Median grain diameter in device pixels at the plate centre. */
  grainPx: number;
  frame: number;
}

export class ChladniSim {
  readonly gl: WebGL2RenderingContext;
  readonly width: number;
  readonly height: number;
  readonly count: number;
  private modes: WebGLTexture;
  private field: Target;
  private sandA: Target[] = [];
  private sandB: WebGLTexture[] = [];
  private cur = 0;
  private density: Target;
  private blurTmp: Target;
  private heap: Target;
  private tri: WebGLVertexArrayObject;
  private empty: WebGLVertexArrayObject;
  private p: Record<'field' | 'init' | 'step' | 'density' | 'blur' | 'plate' | 'grain', Program>;
  private stepCount = 0;
  private seed = 1;

  constructor(canvas: HTMLCanvasElement, grains: number) {
    const gl = (this.gl = getGL2(canvas, { alpha: false, antialias: false }));
    if (!gl.getExtension('EXT_color_buffer_float')) {
      throw new Error('Floating-point textures (EXT_color_buffer_float) are required, but this browser or GPU does not support them.');
    }
    this.width = 256;
    this.height = Math.max(1, Math.round(grains / this.width));
    this.count = this.width * this.height;
    this.tri = createFullscreenTriangle(gl);
    this.empty = gl.createVertexArray()!;
    this.p = {
      field: createProgram(gl, FULLSCREEN_VS, FIELD_FS),
      init: createProgram(gl, FULLSCREEN_VS, SAND_INIT_FS),
      step: createProgram(gl, FULLSCREEN_VS, SAND_STEP_FS),
      density: createProgram(gl, DENSITY_VS, DENSITY_FS),
      blur: createProgram(gl, FULLSCREEN_VS, BLUR_FS),
      plate: createProgram(gl, FULLSCREEN_VS, PLATE_FS),
      grain: createProgram(gl, GRAIN_VS, GRAIN_FS),
    };

    this.modes = this.texture(MODES, MODES, gl.RGBA32F, gl.NEAREST);
    this.field = this.target(FIELD_SIZE, FIELD_SIZE, gl.RGBA16F, gl.LINEAR);
    for (let i = 0; i < 2; i++) {
      const a = this.texture(this.width, this.height, gl.RGBA32F, gl.NEAREST);
      const b = this.texture(this.width, this.height, gl.RGBA32F, gl.NEAREST);
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, b, 0);
      this.checkFbo();
      this.sandA.push({ tex: a, fbo });
      this.sandB.push(b);
    }
    this.density = this.target(HEAP_SIZE, HEAP_SIZE, gl.RGBA16F, gl.NEAREST);
    this.blurTmp = this.target(HEAP_SIZE, HEAP_SIZE, gl.RGBA16F, gl.NEAREST);
    this.heap = this.target(HEAP_SIZE, HEAP_SIZE, gl.RGBA16F, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.scatter(1);
  }

  private texture(w: number, h: number, format: number, filter: number): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  private target(w: number, h: number, format: number, filter: number): Target {
    const gl = this.gl;
    const tex = this.texture(w, h, format, filter);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    this.checkFbo();
    return { tex, fbo };
  }

  private checkFbo() {
    const gl = this.gl;
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) {
      throw new Error('This GPU cannot render to floating-point textures.');
    }
  }

  private bindTex(unit: number, tex: WebGLTexture, loc: WebGLUniformLocation | null) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(loc, unit);
  }

  /** Pours fresh sand uniformly over the plate. */
  scatter(seed: number) {
    const gl = this.gl;
    this.seed = seed >>> 0 || 1;
    this.stepCount = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sandA[this.cur].fbo);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.BLEND);
    gl.useProgram(this.p.init.program);
    gl.uniform1ui(this.p.init.u.u_seed, this.seed);
    gl.uniform1i(this.p.init.u.u_width, this.width);
    gl.bindVertexArray(this.tri);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.updateHeap();
  }

  /** Uploads modal amplitudes and recomputes Γ on the field grid. */
  updateField(amp: Float32Array, beat: number, cross: number) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.modes);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MODES, MODES, gl.RGBA, gl.FLOAT, amp);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.field.fbo);
    gl.viewport(0, 0, FIELD_SIZE, FIELD_SIZE);
    gl.disable(gl.BLEND);
    const { program, u } = this.p.field;
    gl.useProgram(program);
    this.bindTex(0, this.modes, u.u_modes);
    gl.uniform1f(u.u_beat, beat);
    gl.uniform1f(u.u_cross, cross);
    gl.uniform1f(u.u_size, FIELD_SIZE);
    gl.bindVertexArray(this.tri);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  stepSand(steps: number) {
    const gl = this.gl;
    const { program, u } = this.p.step;
    gl.useProgram(program);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, this.width, this.height);
    gl.uniform1i(u.u_width, this.width);
    gl.uniform1f(u.u_dt, SAND.dt);
    gl.uniform4f(u.u_k, SAND.kappa, SAND.gamma, SAND.sigma, SAND.g0);
    gl.uniform3f(u.u_gate, SAND.gateLo, SAND.gateHi, SAND.restitution);
    gl.uniform3f(u.u_hop, 5, 0.12, 8);
    gl.uniform1f(u.u_fieldSize, FIELD_SIZE);
    gl.uniform1ui(u.u_seed, this.seed);
    gl.bindVertexArray(this.tri);
    for (let i = 0; i < steps; i++) {
      const next = 1 - this.cur;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sandA[next].fbo);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      this.bindTex(0, this.sandA[this.cur].tex, u.u_A);
      this.bindTex(1, this.sandB[this.cur], u.u_B);
      this.bindTex(2, this.field.tex, u.u_field);
      gl.uniform1ui(u.u_step, this.stepCount++);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.cur = next;
    }
  }

  /** Grain counts per cell, smoothed; 1 = the density of evenly poured sand. */
  updateHeap() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.density.fbo);
    gl.viewport(0, 0, HEAP_SIZE, HEAP_SIZE);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const d = this.p.density;
    gl.useProgram(d.program);
    this.bindTex(0, this.sandA[this.cur].tex, d.u.u_A);
    gl.uniform1i(d.u.u_width, this.width);
    gl.uniform1f(d.u.u_weight, (HEAP_SIZE * HEAP_SIZE) / this.count);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.disable(gl.BLEND);

    const b = this.p.blur;
    gl.useProgram(b.program);
    gl.bindVertexArray(this.tri);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.blurTmp.fbo);
    this.bindTex(0, this.density.tex, b.u.u_src);
    gl.uniform2f(b.u.u_dir, 1, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.heap.fbo);
    this.bindTex(0, this.blurTmp.tex, b.u.u_src);
    gl.uniform2f(b.u.u_dir, 0, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  render(r: RenderParams) {
    const gl = this.gl;
    const harmony = themes.harmony;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.disable(gl.BLEND);

    const pl = this.p.plate;
    gl.useProgram(pl.program);
    gl.uniformMatrix4fv(pl.u.u_invViewProj, false, r.cam.invViewProj);
    gl.uniform3fv(pl.u.u_eye, r.cam.eye);
    gl.uniform2f(pl.u.u_viewport, gl.drawingBufferWidth, gl.drawingBufferHeight);
    this.bindTex(0, this.heap.tex, pl.u.u_heap);
    this.bindTex(1, this.field.tex, pl.u.u_field);
    gl.uniform1f(pl.u.u_fieldSize, FIELD_SIZE);
    gl.uniform2f(pl.u.u_source, r.source[0], r.source[1]);
    gl.uniform1f(pl.u.u_studState, r.studState);
    gl.uniform1f(pl.u.u_showVib, r.showVib);
    gl.uniform1f(pl.u.u_vibPhase, r.vibPhase);
    gl.uniform1f(pl.u.u_vibScale, r.vibScale);
    gl.uniform3fv(pl.u.u_wall, hexToRgb01(harmony.wall));
    gl.uniform3fv(pl.u.u_pool, hexToRgb01(harmony.surface));
    gl.uniform3fv(pl.u.u_brass, hexToRgb01(harmony.materials.brass));
    gl.uniform3fv(pl.u.u_steel, hexToRgb01(harmony.materials.steel));
    gl.uniform3fv(pl.u.u_focus, hexToRgb01(harmony.ui));
    gl.bindVertexArray(this.tri);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const g = this.p.grain;
    gl.useProgram(g.program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(g.u.u_viewProj, false, r.cam.viewProj);
    this.bindTex(0, this.sandA[this.cur].tex, g.u.u_A);
    this.bindTex(1, this.sandB[this.cur], g.u.u_B);
    this.bindTex(2, this.heap.tex, g.u.u_heap);
    gl.uniform1i(g.u.u_width, this.width);
    gl.uniform1f(g.u.u_lift, 1);
    gl.uniform1f(g.u.u_pointScale, r.grainPx * r.cam.centerW);
    gl.uniform2f(g.u.u_shadowDir, -L[0] / L[2], -L[1] / L[2]);
    gl.uniform1ui(g.u.u_frame, r.frame >>> 0);
    gl.bindVertexArray(this.empty);
    gl.uniform1f(g.u.u_shadow, 1);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.uniform1f(g.u.u_shadow, 0);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.disable(gl.BLEND);
  }

  dispose() {
    const gl = this.gl;
    const targets = [this.field, this.density, this.blurTmp, this.heap];
    for (const t of targets) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    }
    for (const t of this.sandA) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    }
    this.sandB.forEach((t) => gl.deleteTexture(t));
    gl.deleteTexture(this.modes);
    Object.values(this.p).forEach((p) => gl.deleteProgram(p.program));
    gl.deleteVertexArray(this.tri);
    gl.deleteVertexArray(this.empty);
  }
}
