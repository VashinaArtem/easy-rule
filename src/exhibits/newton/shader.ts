import { MAX_ROOTS } from './math';

/** GPU version of `solve()` in math.ts, coloured in Hall I glazes on paper with iteration shading. */
export const NEWTON_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 u_res;
uniform vec2 u_center;
uniform float u_scale;
uniform vec2 u_roots[${MAX_ROOTS}];
uniform vec3 u_colors[${MAX_ROOTS}];
uniform vec3 u_paper;
uniform vec3 u_ink;
uniform int u_n;
uniform float u_a;
uniform int u_maxIter;
uniform int u_ss;
out vec4 outColor;

const float EPS = 1e-3;

vec3 sampleAt(vec2 z) {
  for (int n = 0; n < u_maxIter; n++) {
    for (int i = 0; i < ${MAX_ROOTS}; i++) {
      if (i >= u_n) break;
      float d = length(z - u_roots[i]);
      if (d < EPS) {
        // Fractional step from the quadratic convergence d -> d^2, so shading is smooth.
        float f = clamp(log2(log(max(d, 1e-30)) / log(EPS)), 0.0, 1.0);
        float k = max(0.0, float(n) - f);
        // Glaze on paper: fast convergence lifts toward paper, slow convergence deepens toward ink.
        float paperMix = 0.42 * exp(-0.18 * k);
        float inkMix = 1.0 - exp(-0.075 * max(0.0, k - 2.0));
        // Subtle engraving contour hatching as a second channel for iteration count.
        float hatch = 0.96 + 0.04 * cos(k * 2.4);
        vec3 col = mix(u_colors[i], u_paper, paperMix);
        col = mix(col, u_ink, clamp(inkMix * 0.88, 0.0, 0.92));
        return col * hatch;
      }
    }
    vec2 s = vec2(0.0);
    for (int i = 0; i < ${MAX_ROOTS}; i++) {
      if (i >= u_n) break;
      vec2 d = z - u_roots[i];
      s += vec2(d.x, -d.y) / dot(d, d);
    }
    z -= u_a * vec2(s.x, -s.y) / dot(s, s);
  }
  return u_ink;
}

void main() {
  float pixel = 2.0 * u_scale / u_res.y;
  vec3 acc = vec3(0.0);
  for (int sy = 0; sy < u_ss; sy++) {
    for (int sx = 0; sx < u_ss; sx++) {
      vec2 jitter = (vec2(float(sx), float(sy)) + 0.5) / float(u_ss) - 0.5;
      acc += sampleAt(u_center + (gl_FragCoord.xy + jitter - 0.5 * u_res) * pixel);
    }
  }
  vec3 col = acc / float(u_ss * u_ss);
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  outColor = vec4(clamp(col + dither / 255.0, 0.0, 1.0), 1.0);
}
`;
