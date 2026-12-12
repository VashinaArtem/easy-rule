import { MODES } from './math';

const COMMON = /* glsl */ `
const float PI = 3.14159265358979;
const float G = 9.80665;

uint pcg(uint v) {
  uint s = v * 747796405u + 2891336453u;
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
float rand01(uint a, uint b, uint c) {
  return float(pcg(a ^ pcg(b ^ pcg(c)))) / 4294967296.0;
}
`;

/**
 * Field pass: Γ = √(2⟨ẅ²⟩)/g on a grid whose first and last texels sit exactly on the edges.
 * R = Γ, G/B = complex acceleration of tone 1 in g (for the slowed "show vibration" view).
 */
export const FIELD_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D u_modes;
uniform float u_beat;
uniform float u_cross;
uniform float u_size;
out vec4 o;
${COMMON}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5) / (u_size - 1.0);
  float sx[${MODES}];
  float sy[${MODES}];
  for (int k = 0; k < ${MODES}; k++) {
    sx[k] = sin(float(k + 1) * PI * p.x);
    sy[k] = sin(float(k + 1) * PI * p.y);
  }
  vec2 u1 = vec2(0.0);
  vec2 u2 = vec2(0.0);
  for (int n = 0; n < ${MODES}; n++) {
    for (int m = 0; m < ${MODES}; m++) {
      vec4 a = texelFetch(u_modes, ivec2(m, n), 0);
      float ph = sx[m] * sy[n];
      u1 += a.xy * ph;
      u2 += a.zw * ph;
    }
  }
  float mean = 0.5 * (dot(u1, u1) + dot(u2, u2));
  float cr = dot(u1, u2);
  float ci = u1.y * u2.x - u1.x * u2.y;
  float crossTerm = u_cross * (cr * cos(u_beat) - ci * sin(u_beat));
  float gam = sqrt(max(0.0, 2.0 * (mean + crossTerm))) / G;
  o = vec4(gam, u1 / G, 0.0);
}`;

const SAMPLE_FIELD = /* glsl */ `
uniform sampler2D u_field;
uniform float u_fieldSize;
float gammaAt(vec2 p) {
  vec2 uv = (clamp(p, 0.0, 1.0) * (u_fieldSize - 1.0) + 0.5) / u_fieldSize;
  return texture(u_field, uv).r;
}
`;

/** Sand initial state: uniform on the plate, at rest. A = (x, y, vx, vy), B = (z, vz, size seed, tone seed). */
export const SAND_INIT_FS = /* glsl */ `#version 300 es
precision highp float;
uniform uint u_seed;
uniform int u_width;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
${COMMON}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  uint id = uint(c.y * u_width + c.x);
  float x = 0.004 + 0.992 * rand01(id, u_seed, 1u);
  float y = 0.004 + 0.992 * rand01(id, u_seed, 2u);
  oA = vec4(x, y, 0.0, 0.0);
  oB = vec4(0.0, 0.0, rand01(id, 17u, 3u), rand01(id, 23u, 4u));
}`;

/** One fixed step of the approximate sand model (mirrors sandStep in math.ts). */
export const SAND_STEP_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D u_A;
uniform sampler2D u_B;
uniform uint u_step;
uniform uint u_seed;
uniform int u_width;
uniform float u_dt;
uniform vec4 u_k;      // kappa, gamma, sigma, g0
uniform vec3 u_gate;   // lo, hi, restitution
uniform vec3 u_hop;    // rate (1/s), launch scale, gravity (plate units / s²)
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
${COMMON}
${SAMPLE_FIELD}
float mobility(float g) {
  return smoothstep(u_gate.x, u_gate.y, g);
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 A = texelFetch(u_A, c, 0);
  vec4 B = texelFetch(u_B, c, 0);
  uint id = uint(c.y * u_width + c.x);
  vec2 p = A.xy;
  vec2 v = A.zw;
  float h = 1.0 / (u_fieldSize - 1.0);
  float g = gammaAt(p);
  float mu = mobility(g);
  vec2 grad = vec2(gammaAt(p + vec2(h, 0.0)) - gammaAt(p - vec2(h, 0.0)), gammaAt(p + vec2(0.0, h)) - gammaAt(p - vec2(0.0, h))) / (2.0 * h);
  float sat = inversesqrt(1.0 + dot(grad, grad) / (u_k.w * u_k.w));
  float r1 = max(1e-7, rand01(id, u_step, u_seed));
  float r2 = rand01(id, u_step, u_seed ^ 0x9e3779b9u);
  vec2 xi = sqrt(-2.0 * log(r1)) * vec2(cos(2.0 * PI * r2), sin(2.0 * PI * r2));
  float amp = u_k.z * mu * sqrt(max(0.0, g)) * sqrt(u_dt);
  v += (-u_k.x * mu * grad * sat - u_k.y * v) * u_dt + amp * xi;
  p += v * u_dt;
  if (p.x < 0.0) { p.x = -p.x; v.x = -v.x * u_gate.z; }
  if (p.x > 1.0) { p.x = 2.0 - p.x; v.x = -v.x * u_gate.z; }
  if (p.y < 0.0) { p.y = -p.y; v.y = -v.y * u_gate.z; }
  if (p.y > 1.0) { p.y = 2.0 - p.y; v.y = -v.y * u_gate.z; }

  // Visual hops: height only, never the position on the plate.
  float z = B.x;
  float vz = B.y;
  if (z <= 0.0) {
    z = 0.0;
    vz = 0.0;
    float r3 = rand01(id, u_step, u_seed ^ 0x85ebca6bu);
    if (mu > 0.0 && r3 < u_hop.x * mu * u_dt) {
      float r4 = rand01(id, u_step, u_seed ^ 0xc2b2ae35u);
      vz = u_hop.y * sqrt(max(0.0, g - u_gate.x)) * (0.4 + 0.6 * r4);
    }
  } else {
    vz -= u_hop.z * u_dt;
  }
  z = max(0.0, z + vz * u_dt);
  oA = vec4(p, v);
  oB = vec4(z, vz, B.zw);
}`;

/** Grains read their state by vertex id; no vertex buffers. */
const GRAIN_COMMON = /* glsl */ `
uniform highp sampler2D u_A;
uniform highp sampler2D u_B;
uniform int u_width;
vec4 grainA() { return texelFetch(u_A, ivec2(gl_VertexID % u_width, gl_VertexID / u_width), 0); }
vec4 grainB() { return texelFetch(u_B, ivec2(gl_VertexID % u_width, gl_VertexID / u_width), 0); }
`;

/** Accumulates grain counts per cell; used for heap shading and contact shadow on the plate. */
export const DENSITY_VS = /* glsl */ `#version 300 es
precision highp float;
${GRAIN_COMMON}
void main() {
  vec4 A = grainA();
  gl_Position = vec4(A.xy * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}`;

export const DENSITY_FS = /* glsl */ `#version 300 es
precision highp float;
uniform float u_weight;
out vec4 o;
void main() { o = vec4(u_weight, 0.0, 0.0, 0.0); }`;

/** Box blur of the density, separable, to smooth the heap surface. */
export const BLUR_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D u_src;
uniform vec2 u_dir;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  ivec2 s = textureSize(u_src, 0);
  float acc = 0.0;
  float wsum = 0.0;
  for (int i = -3; i <= 3; i++) {
    ivec2 q = clamp(c + ivec2(u_dir) * i, ivec2(0), s - 1);
    float w = 1.0 - abs(float(i)) / 4.0;
    acc += texelFetch(u_src, q, 0).r * w;
    wsum += w;
  }
  o = vec4(acc / wsum, 0.0, 0.0, 0.0);
}`;

const PLATE_GEOM = /* glsl */ `
uniform mat4 u_viewProj;
uniform float u_lift;  // visual height scale of hops
vec3 plateWorld(vec2 p, float z) { return vec3(p.x - 0.5, p.y - 0.5, z * u_lift); }
`;

export const GRAIN_VS = /* glsl */ `#version 300 es
precision highp float;
${GRAIN_COMMON}
${PLATE_GEOM}
uniform highp sampler2D u_heap;
uniform float u_pointScale;
uniform float u_shadow;   // 1 for the shadow pass
uniform vec2 u_shadowDir; // plate units per unit of height
uniform uint u_frame;
out vec3 v_color;
out float v_alpha;
out float v_glint;
${COMMON}
void main() {
  vec4 A = grainA();
  vec4 B = grainB();
  float z = B.x;
  vec2 p = A.xy;
  if (u_shadow > 0.5) p += u_shadowDir * z * u_lift;
  vec4 clip = u_viewProj * vec4(plateWorld(p, u_shadow > 0.5 ? 0.0 : z), 1.0);
  gl_Position = clip;
  // Log-normal grain size, median 1, sigma 0.35.
  float r1 = max(1e-6, B.z);
  float r2 = fract(B.z * 91.7 + B.w * 13.1);
  float n = sqrt(-2.0 * log(r1)) * cos(2.0 * PI * r2);
  float size = exp(0.35 * n);
  gl_PointSize = max(1.0, u_pointScale * size / clip.w * (u_shadow > 0.5 ? 1.25 : 1.0));

  // Heap slope from the smoothed density: lit side brighter, lee side darker.
  ivec2 hs = textureSize(u_heap, 0);
  vec2 huv = A.xy;
  float e = 1.0 / float(hs.x);
  float hx = texture(u_heap, huv + vec2(e, 0.0)).r - texture(u_heap, huv - vec2(e, 0.0)).r;
  float hy = texture(u_heap, huv + vec2(0.0, e)).r - texture(u_heap, huv - vec2(0.0, e)).r;
  float heap = texture(u_heap, huv).r;
  vec3 nrm = normalize(vec3(-hx * 0.9, -hy * 0.9, 1.0));
  vec3 L = normalize(vec3(-0.55, 0.45, 0.7));
  float lit = clamp(dot(nrm, L), 0.0, 1.0);

  // Three quartz tones, ±4% lightness, one slightly warmer.
  vec3 quartz = vec3(0.788, 0.722, 0.604); // #E6DDCB in linear light
  float t = B.w;
  vec3 tone = t < 0.33 ? quartz * 0.92 : (t < 0.66 ? quartz : quartz * vec3(1.06, 1.04, 0.98));
  float speed = length(A.zw);
  float glintSeed = fract(B.w * 57.3);
  v_glint = glintSeed < 0.006 ? smoothstep(0.02, 0.08, speed) * step(0.5, rand01(uint(gl_VertexID), u_frame / 3u, 5u)) : 0.0;
  v_color = tone * (0.62 + 0.55 * lit) * (1.0 + 0.25 * clamp(z * 120.0, 0.0, 1.0));
  v_alpha = u_shadow > 0.5 ? 0.32 * clamp(1.0 - heap * 0.15, 0.4, 1.0) : 1.0;
}`;

export const GRAIN_FS = /* glsl */ `#version 300 es
precision highp float;
uniform float u_shadow;
in vec3 v_color;
in float v_alpha;
in float v_glint;
out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float edge = 1.0 - smoothstep(0.55, 1.0, r2);
  if (u_shadow > 0.5) {
    float a = v_alpha * edge;
    o = vec4(0.0, 0.0, 0.0, a);
    return;
  }
  // Tiny sphere: brighter toward the light, dark rim.
  float shade = 0.82 + 0.3 * (-q.x * 0.55 + q.y * 0.45) * (1.0 - r2);
  vec3 c = v_color * shade + v_glint * vec3(1.4, 1.35, 1.2);
  vec3 srgb = pow(c, vec3(1.0 / 2.2));
  o = vec4(srgb * edge, edge);
}`;

/**
 * Plate, its brass support, and the floor of the hall, ray-traced per pixel.
 * Plate top face is z = 0 over [−½, ½]²; the plate is PLATE_T thick and rests on a brass frame.
 */
export const PLATE_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
uniform mat4 u_invViewProj;
uniform vec3 u_eye;
uniform vec2 u_viewport;
uniform sampler2D u_heap;
uniform sampler2D u_field;
uniform float u_fieldSize;
uniform vec2 u_source;
uniform float u_studState;   // 0 idle, 1 hover, 2 drag/focus
uniform float u_showVib;     // 0…1
uniform float u_vibPhase;
uniform float u_vibScale;
uniform vec3 u_wall;
uniform vec3 u_pool;
uniform vec3 u_brass;
uniform vec3 u_steel;
uniform vec3 u_focus;
out vec4 o;
${COMMON}

const float PLATE_T = 0.0035;
const float FRAME_IN = 0.47;
const float FRAME_OUT = 0.505;
const float FRAME_H = 0.022;
const float FLOOR_Z = -0.09;
const vec3 L = vec3(-0.55, 0.45, 0.7) / 0.99750;

vec3 toLin(vec3 c) { return pow(c, vec3(2.2)); }

// Ray / axis-aligned box. Returns t and the hit normal.
bool box(vec3 ro, vec3 rd, vec3 lo, vec3 hi, out float t, out vec3 n) {
  vec3 inv = 1.0 / rd;
  vec3 t0 = (lo - ro) * inv;
  vec3 t1 = (hi - ro) * inv;
  vec3 tmin = min(t0, t1);
  vec3 tmax = max(t0, t1);
  float tn = max(max(tmin.x, tmin.y), tmin.z);
  float tf = min(min(tmax.x, tmax.y), tmax.z);
  if (tn > tf || tf < 0.0) return false;
  t = tn;
  n = tn == tmin.x ? vec3(-sign(rd.x), 0.0, 0.0) : (tn == tmin.y ? vec3(0.0, -sign(rd.y), 0.0) : vec3(0.0, 0.0, -sign(rd.z)));
  return true;
}

float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}

// Soft shadow of the plate and frame on the floor, light from L.
float floorShadow(vec3 pos) {
  vec2 q = pos.xy + L.xy / L.z * (0.0 - pos.z);
  vec2 d = abs(q) - vec2(FRAME_OUT - 0.01);
  float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  return 1.0 - 0.62 * (1.0 - smoothstep(-0.03, 0.09, dist));
}

vec3 steelTop(vec2 p, vec3 V) {
  vec2 uv = p + 0.5;
  // Brushed finish along the diagonal.
  vec2 dir = normalize(vec2(1.0, 1.0));
  float along = dot(uv, dir);
  float across = dot(uv, vec2(-dir.y, dir.x));
  float brush = vnoise(vec2(across * 1400.0, along * 9.0)) * 0.6 + vnoise(vec2(across * 380.0, along * 3.0)) * 0.4;
  vec3 base = toLin(u_steel) * (0.93 + 0.12 * brush);
  vec3 N = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  vec3 T = vec3(dir, 0.0);
  vec3 B = vec3(-dir.y, dir.x, 0.0);
  float ht = dot(H, T) / 0.09;
  float hb = dot(H, B) / 0.42;
  float hn = max(dot(H, N), 0.05);
  float aniso = exp(-(ht * ht + hb * hb) / (hn * hn));
  float spec = 0.22 * aniso * (0.7 + 0.6 * brush);
  float diff = 0.55 + 0.45 * max(dot(N, L), 0.0);
  // Wide reflection of the hall light; the plate is darker toward its far edge.
  float sheen = 0.06 * smoothstep(0.9, -0.2, uv.y) * (1.0 - uv.x * 0.4);
  vec3 c = base * diff + vec3(0.9, 0.85, 0.75) * spec + vec3(0.12, 0.13, 0.2) * sheen;
  // Contact shading under the sand.
  float heap = texture(u_heap, uv).r;
  c *= 1.0 - 0.28 * smoothstep(0.2, 3.0, heap);
  // Edge darkening toward the rim.
  vec2 e = min(uv, 1.0 - uv);
  c *= 0.86 + 0.14 * smoothstep(0.0, 0.03, min(e.x, e.y));
  return c;
}

vec3 brassShade(vec3 n, vec3 V, float rough) {
  vec3 b = toLin(u_brass);
  float diff = 0.35 + 0.65 * max(dot(n, L), 0.0);
  vec3 H = normalize(L + V);
  float s = pow(max(dot(n, H), 0.0), rough);
  return b * diff * 0.75 + b * s * 1.2 + vec3(0.02);
}

void main() {
  vec2 ndc = gl_FragCoord.xy / u_viewport * 2.0 - 1.0;
  vec4 a = u_invViewProj * vec4(ndc, -1.0, 1.0);
  vec4 b = u_invViewProj * vec4(ndc, 1.0, 1.0);
  vec3 ro = a.xyz / a.w;
  vec3 rd = normalize(b.xyz / b.w - ro);
  vec3 V = -rd;

  vec3 col;
  float tP, tF;
  vec3 nP, nF;
  bool hitP = box(ro, rd, vec3(-0.5, -0.5, -PLATE_T), vec3(0.5, 0.5, 0.0), tP, nP);
  bool hitF = box(ro, rd, vec3(-FRAME_OUT, -FRAME_OUT, -PLATE_T - FRAME_H), vec3(FRAME_OUT, FRAME_OUT, -PLATE_T), tF, nF);
  // The frame is a ring: ignore hits on its open middle (seen from above).
  if (hitF) {
    vec3 q = ro + rd * tF;
    if (nF.z > 0.5 && max(abs(q.x), abs(q.y)) < FRAME_IN) hitF = false;
  }
  if (hitP && (!hitF || tP <= tF)) {
    vec3 pos = ro + rd * tP;
    if (nP.z > 0.5) {
      col = steelTop(pos.xy, V);
      vec2 uv = pos.xy + 0.5;
      // Slowed view of the vibration: cobalt below, brass above.
      if (u_showVib > 0.0) {
        vec2 fuv = (uv * (u_fieldSize - 1.0) + 0.5) / u_fieldSize;
        vec2 U = texture(u_field, fuv).gb;
        float w = (U.x * sin(u_vibPhase) + U.y * cos(u_vibPhase)) * u_vibScale;
        float s = clamp(w, -1.0, 1.0);
        vec3 tint = s > 0.0 ? toLin(u_brass) : toLin(u_focus);
        col = mix(col, tint * 0.8, u_showVib * 0.42 * abs(s));
      }
      // Brass drive pin.
      float d = length((uv - u_source) * vec2(1.0));
      float r = 0.011 + 0.002 * step(0.5, u_studState);
      if (d < r * 1.9) col *= mix(0.55, 1.0, smoothstep(r, r * 1.9, d));
      if (d < r) {
        vec2 q = (uv - u_source) / r;
        vec3 n = normalize(vec3(q * 0.9, sqrt(max(0.0, 1.0 - dot(q, q))) + 0.2));
        col = brassShade(n, V, 60.0);
        col *= smoothstep(1.0, 0.82, length(q)) * 0.4 + 0.6;
      }
      if (u_studState > 1.5) {
        float ring = abs(d - r * 2.3);
        col = mix(col, toLin(u_focus), smoothstep(0.0025, 0.0008, ring));
      }
    } else {
      // Plate side: dark polished steel.
      col = toLin(u_steel) * 0.6 + vec3(0.02) * max(dot(nP, L), 0.0);
    }
  } else if (hitF) {
    vec3 pos = ro + rd * tF;
    col = brassShade(nF, V, 24.0) * (nF.z > 0.5 ? 1.0 : 0.62);
  } else {
    // Floor of the hall with a pool of warm evening light and the plate's shadow.
    float t = (FLOOR_Z - ro.z) / rd.z;
    vec3 pos = ro + rd * max(t, 0.0);
    float r = length(pos.xy * vec2(0.85, 1.0));
    float pool = exp(-r * r * 1.4);
    col = mix(toLin(u_wall), toLin(u_pool), pool);
    if (t > 0.0) col *= floorShadow(pos);
    if (rd.z >= 0.0) col = toLin(u_wall);
  }

  vec3 srgb = pow(max(col, 0.0), vec3(1.0 / 2.2));
  // Interleaved gradient noise dither, ±0.5/255, against banding on the dark wall.
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  srgb += (ign - 0.5) / 255.0;
  o = vec4(srgb, 1.0);
}`;
