/**
 * Shader source of the depth-based passes: ambient occlusion, depth of field, light shafts.
 * All of them run at half resolution or less. stage.ts owns the targets and the order.
 */

/** Needs `uniform sampler2D tDepth; uniform vec2 uNearFar;` */
const VIEW_Z = /* glsl */ `
float viewZ(float d) { return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)); } // positive metres`;

/**
 * Occlusion from depth alone. A spiral of taps around each pixel, dense near the centre: the inner ones give
 * the contact line under feet and crates, the outer ones the soft dark between houses.
 * Writes r = light that gets through, g = distance (the blur and the upsample must not cross edges).
 */
export const AO_FRAG = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uNearFar;
uniform vec2 uTexel;     // one full-resolution pixel
uniform vec4 uProj;      // x, y half extents of the view plane at 1 m, z pixels per metre at 1 m (uv units per metre, y), w aspect
uniform float uRadius;
uniform float uStrength;
uniform vec2 uFade;
varying vec2 vUv;
${VIEW_Z}
vec3 posAt(vec2 uv) {
  uv = (floor(uv / uTexel) + 0.5) * uTexel;   // the middle of a real pixel, or flat ground comes out in stripes
  float z = viewZ(textureLod(tDepth, uv, 0.0).r);
  return vec3((uv * 2.0 - 1.0) * uProj.xy * z, -z);
}
void main() {
  vec2 uv = (floor(vUv / uTexel) + 0.5) * uTexel;
  float d = textureLod(tDepth, uv, 0.0).r;
  float z = viewZ(d);
  if (d >= 0.99999 || z > uFade.y) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
  vec3 p = vec3((uv * 2.0 - 1.0) * uProj.xy * z, -z);
  // the flatter of the two neighbours on each side, so normals do not bend at silhouettes
  vec2 e = uTexel * 1.0;
  vec3 l = p - posAt(uv - vec2(e.x, 0.0)), r = posAt(uv + vec2(e.x, 0.0)) - p;
  vec3 b = p - posAt(uv - vec2(0.0, e.y)), t = posAt(uv + vec2(0.0, e.y)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  float reach = min(uRadius * uProj.z / z, 0.14);
  if (reach < uTexel.y * 2.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
  float phi = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float r2 = uRadius * uRadius;
  float sum = 0.0;
  const int N = 10;
  for (int i = 0; i < N; i++) {
    float k = (float(i) + 0.5) / float(N);
    float a = float(i) * 2.3999632 + phi;
    vec2 q = uv + vec2(cos(a) * uProj.w, sin(a)) * (reach * k * k + uTexel.y * 1.5);
    vec3 v = posAt(q) - p;
    float vv = dot(v, v);
    float f = max(1.0 - vv / r2, 0.0);
    sum += f * f * max(dot(v, n) - 0.012 * z * 0.1 - 0.015, 0.0) / sqrt(vv + 0.0025);
  }
  float ao = clamp(1.0 - uStrength * 2.6 * sum / float(N), 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(uFade.x, uFade.y, z));
  gl_FragColor = vec4(ao, z, 0.0, 1.0);
}`;

export const AO_BLUR_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec2 c = textureLod(tSrc, vUv, 0.0).rg;
  float sum = c.r * 0.28, w = 0.28;
  for (int i = 1; i <= 3; i++) {
    float g = i == 1 ? 0.22 : i == 2 ? 0.12 : 0.06;
    for (int s = -1; s <= 1; s += 2) {
      vec2 t = textureLod(tSrc, vUv + uStep * float(i * s), 0.0).rg;
      float k = g * max(0.0, 1.0 - abs(t.g - c.g) / (0.03 * c.g + 0.05));
      sum += t.r * k;
      w += k;
    }
  }
  gl_FragColor = vec4(sum / w, c.g, 0.0, 1.0);
}`;

/** Used by the composite: the half-size occlusion, picked from the neighbours that lie at the same depth. */
export const AO_UPSAMPLE = /* glsl */ `
uniform sampler2D tAO;
uniform sampler2D tDepth;
uniform vec2 uNearFar;
uniform vec2 uAOSize;
uniform vec3 uAOTint;
${VIEW_Z}
float aoAt(vec2 uv, float z) {
  vec2 g = uv * uAOSize - 0.5;
  vec2 b = floor(g), f = g - b;
  float sum = 0.0, w = 1e-4;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1), float(i >> 1));
    vec2 s = textureLod(tAO, (b + o + 0.5) / uAOSize, 0.0).rg;
    float k = mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) + 0.02;
    k *= 1.0 / (0.02 + abs(s.g - z) / z * 8.0);
    sum += s.r * k;
    w += k;
  }
  return sum / w;
}`;

/** Half-size colour with the blur radius (0..1) in alpha. */
export const DOF_PRE_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform sampler2D tDepth;
uniform vec2 uNearFar;
uniform vec3 uFocus;     // distance, sharp range, strength
varying vec2 vUv;
${VIEW_Z}
void main() {
  float z = viewZ(textureLod(tDepth, vUv, 0.0).r);
  float coc = clamp((abs(z - uFocus.x) - uFocus.y) / max(z, 0.01) * 1.6, 0.0, 1.0) * uFocus.z;
  // a wide, highlight-shy average: the blur below has few taps, and a lone glint would show every one of them
  vec2 px = 1.5 * coc / vec2(textureSize(tSrc, 0));
  vec4 sum = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 c = textureLod(tSrc, vUv + vec2(float(x), float(y)) * px, 0.0).rgb;
    c = c.r + c.g + c.b < 1.0e5 ? min(c, vec3(8.0)) : vec3(0.0);
    sum += vec4(c, 1.0) / (1.0 + 0.6 * max(c.r, max(c.g, c.b)));
  }
  gl_FragColor = vec4(sum.rgb / sum.a, coc);
}`;

export const DOF_BLUR_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec4 c = textureLod(tSrc, vUv, 0.0);
  vec4 sum = vec4(c.rgb, 1.0);
  float spread = c.a;
  const float R = 13.0;
  for (int i = 0; i < 28; i++) {
    float k = sqrt((float(i) + 0.5) / 28.0);
    float a = float(i) * 2.3999632;
    vec4 s = textureLod(tSrc, vUv + vec2(cos(a), sin(a)) * k * R * uTexel, 0.0);
    // a tap only reaches this pixel if its own blur is wide enough
    float w = smoothstep(k - 0.15, k + 0.1, s.a);
    sum += vec4(s.rgb, 1.0) * w;
    spread = max(spread, s.a * w * 0.9);
  }
  gl_FragColor = vec4(sum.rgb / sum.a, spread);
}`;

/** What of the sky around the sun or moon can send shafts: quarter size, everything solid is black. */
export const SHAFT_MASK_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform sampler2D tDepth;
uniform vec3 uLight;     // xy screen position 0..1, z aspect
varying vec2 vUv;
void main() {
  float sky = step(0.99999, textureLod(tDepth, vUv, 0.0).r);
  vec2 d = (vUv - uLight.xy) * vec2(uLight.z, 1.0);
  float near = exp(-dot(d, d) * 9.0);
  vec3 c = textureLod(tSrc, vUv, 0.0).rgb;
  c = c.r + c.g + c.b < 1.0e5 ? min(c, vec3(3.0)) : vec3(0.0);
  gl_FragColor = vec4(c * sky * near, 1.0);
}`;

export const SHAFT_BLUR_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec3 uLight;
uniform float uSpan;
uniform float uGain;
varying vec2 vUv;
void main() {
  vec2 to = (uLight.xy - vUv) * uSpan;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    float k = (float(i) + j) / 9.0;
    sum += textureLod(tSrc, vUv + to * k, 0.0).rgb * (1.0 - 0.5 * k);
  }
  gl_FragColor = vec4(sum * (uGain / 6.75), 1.0);
}`;
