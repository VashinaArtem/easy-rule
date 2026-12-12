import { DU, DV, F_RANGE, K_RANGE } from './math';

const f = (x: number) => x.toFixed(5);

/** One Gray–Scott step plus an optional brush stroke; mirrors `step()` in math.ts. */
export const STEP_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_state;
uniform ivec2 u_size;
uniform float u_F;
uniform float u_k;
uniform float u_dt;
uniform bool u_atlas;
uniform vec4 u_stroke;   // x0, y0, x1, y1 in cells
uniform float u_radius;  // < 0: no brush
out vec4 o;

vec2 at(ivec2 p) {
  return texelFetch(u_state, ivec2((p.x + u_size.x) % u_size.x, (p.y + u_size.y) % u_size.y), 0).xy;
}

float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  return length(p - (a + ab * t));
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 c = at(p);
  vec2 lap = -c
    + 0.2 * (at(p + ivec2(1, 0)) + at(p - ivec2(1, 0)) + at(p + ivec2(0, 1)) + at(p - ivec2(0, 1)))
    + 0.05 * (at(p + ivec2(1, 1)) + at(p + ivec2(1, -1)) + at(p + ivec2(-1, 1)) + at(p + ivec2(-1, -1)));
  float F = u_F;
  float k = u_k;
  if (u_atlas) {
    vec2 uv = (vec2(p) + 0.5) / vec2(u_size);
    F = mix(${f(F_RANGE[0])}, ${f(F_RANGE[1])}, uv.x);
    k = mix(${f(K_RANGE[0])}, ${f(K_RANGE[1])}, uv.y);
  }
  float uvv = c.x * c.y * c.y;
  vec2 d = vec2(${f(DU)} * lap.x - uvv + F * (1.0 - c.x), ${f(DV)} * lap.y + uvv - (F + k) * c.y);
  vec2 n = clamp(c + u_dt * d, 0.0, 1.0);
  if (u_radius > 0.0) {
    float w = smoothstep(u_radius, u_radius * 0.45, segDist(vec2(p) + 0.5, u_stroke.xy, u_stroke.zw));
    n.y = max(n.y, w);
    n.x = min(n.x, 1.0 - 0.5 * w);
  }
  o = vec4(n, 0.0, 1.0);
}`;

/** Fresh field: u = 1, v = 0, with a few seeds of v. */
export const INIT_FS = /* glsl */ `#version 300 es
precision highp float;
uniform ivec2 u_size;
out vec4 o;
void main() {
  vec2 p = gl_FragCoord.xy / vec2(u_size);
  float m = float(min(u_size.x, u_size.y));
  float v = 0.0;
  float u = 1.0;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    vec2 centre = i == 0 ? vec2(0.5) : vec2(0.5) + (0.12 + 0.045 * fi) * vec2(cos(fi * 2.39996), sin(fi * 2.39996)) * vec2(float(u_size.y) / float(u_size.x), 1.0) * 1.6;
    float r = length((p - centre) * vec2(u_size)) / (0.012 * m * (i == 0 ? 1.3 : 1.0));
    if (r < 1.0) { v = 1.0; u = 0.5; }
  }
  o = vec4(u, v, 0.0, 1.0);
}`;

/**
 * Draws v as a bone-carved coral relief on charcoal, edges warmed by ember along |∇v| (spec v2 §5.7).
 * Bilinear sampling by hand since RGBA32F is not linearly filterable everywhere.
 */
export const SHOW_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D u_state;
uniform ivec2 u_size;
uniform vec2 u_canvas;
uniform vec3 u_wall;
uniform vec3 u_bone;
uniform vec3 u_ember;
out vec4 o;

float vAt(ivec2 p) {
  return texelFetch(u_state, ivec2((p.x + u_size.x) % u_size.x, (p.y + u_size.y) % u_size.y), 0).y;
}

float sampleV(vec2 uv) {
  vec2 q = uv * vec2(u_size) - 0.5;
  ivec2 i = ivec2(floor(q));
  vec2 f = fract(q);
  return mix(mix(vAt(i), vAt(i + ivec2(1, 0)), f.x), mix(vAt(i + ivec2(0, 1)), vAt(i + ivec2(1, 1)), f.x), f.y);
}

void main() {
  float ca = u_canvas.x / u_canvas.y;
  float sa = float(u_size.x) / float(u_size.y);
  vec2 uv = gl_FragCoord.xy / u_canvas;
  if (ca > sa) uv.y = (uv.y - 0.5) * (sa / ca) + 0.5;
  else uv.x = (uv.x - 0.5) * (ca / sa) + 0.5;

  float v = sampleV(uv);
  vec2 e = 1.0 / vec2(u_size);
  float dx = sampleV(uv + vec2(e.x, 0.0)) - sampleV(uv - vec2(e.x, 0.0));
  float dy = sampleV(uv + vec2(0.0, e.y)) - sampleV(uv - vec2(0.0, e.y));
  float grad = length(vec2(dx, dy));

  // Soft cast shadow on the charcoal substrate from key light top-left.
  float vSh = max(sampleV(uv + vec2(-2.5, 2.5) * e), sampleV(uv + vec2(-5.0, 5.0) * e) * 0.7);
  float shadow = 1.0 - 0.55 * smoothstep(0.06, 0.3, vSh) * (1.0 - smoothstep(0.08, 0.25, v));

  vec3 N = normalize(vec3(-dx * 15.0, -dy * 15.0, 1.0));
  vec3 L = normalize(vec3(-0.55, 0.62, 0.56));
  float ndl = max(0.0, dot(N, L));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(0.0, dot(N, H)), 24.0) * 0.14;

  float mask = smoothstep(0.04, 0.24, v);
  float ridge = smoothstep(0.025, 0.14, grad) * mask;
  vec3 base = u_wall * shadow;
  vec3 coral = mix(u_bone * (0.28 + 0.82 * ndl) + spec, u_ember * (0.55 + 0.65 * ndl), ridge * 0.68);
  vec3 col = mix(base, coral, mask);

  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  o = vec4(clamp(col + dither / 255.0, 0.0, 1.0), 1.0);
}`;
