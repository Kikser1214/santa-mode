/**
 * The renderer and the post chain.
 *
 *   scene -> HDR target (half float, MSAA, depth resolved)
 *         -> ambient occlusion (half size, blurred)             medium, high
 *         -> depth of field (half size, only while post.dof > 0)  medium, high
 *         -> bloom (thresholded 13-tap down / tent up mip chain) + light shafts
 *         -> composite: x occlusion, + bloom, vignette, exposure, tone map, split-tone grade, grain, dither
 *         -> (low only) FXAA -> canvas
 */
import * as THREE from 'three';
import { AO_BLUR_FRAG, AO_FRAG, AO_UPSAMPLE, DOF_BLUR_FRAG, DOF_PRE_FRAG, SHAFT_BLUR_FRAG, SHAFT_MASK_FRAG } from './passes';
import { queryQuality } from './auto';
import { installTwins } from './thrift';
import type { PostSettings, Quality, QualityTier, Stage } from './types';

export const QUALITY_TIERS: Record<Quality, QualityTier> = {
  low: {
    pixelRatio: 1,
    maxPixels: 1.15e6,
    msaa: 0,
    depthEffects: false,
    fxaa: true,
    bloomScale: 4,
    bloomMips: 4,
    grain: false,
    chromaticAberration: false,
    shadowMap: 1024,
    shadowRange: 110,
    snowflakes: 2500,
    stars: 900,
    clouds: false,
  },
  medium: {
    pixelRatio: 1.25,
    maxPixels: 2.4e6,
    msaa: 4,
    depthEffects: true,
    fxaa: false,
    bloomScale: 2,
    bloomMips: 5,
    grain: true,
    chromaticAberration: false,
    shadowMap: 2048,
    shadowRange: 180,
    snowflakes: 6000,
    stars: 2200,
    clouds: true,
  },
  high: {
    pixelRatio: 2,
    maxPixels: 6.5e6,
    msaa: 4,
    depthEffects: true,
    fxaa: false,
    bloomScale: 2,
    bloomMips: 6,
    grain: true,
    chromaticAberration: true,
    shadowMap: 3072,
    shadowRange: 260,
    snowflakes: 12000,
    stars: 4000,
    clouds: true,
  },
};

export function defaultPostSettings(): PostSettings {
  return {
    exposure: 1,
    exposureBias: 1,
    toneMapping: 'film',
    bloomStrength: 1,
    bloomThreshold: 1.0,
    bloomKnee: 0.5,
    bloomRadius: 0.8,
    vignette: 0.3,
    grain: 0.018,
    saturation: 1.08,
    contrast: 1.04,
    shadowTint: new THREE.Color().setRGB(0.96, 0.98, 1.06),
    highlightTint: new THREE.Color().setRGB(1.03, 1.0, 0.96),
    shadowBias: new THREE.Color(1, 1, 1),
    highlightBias: new THREE.Color(1, 1, 1),
    chromaticAberration: 0,
    ao: 1,
    aoRadius: 2.2,
    aoTint: new THREE.Color().setRGB(0.1, 0.15, 0.42),
    dof: 0,
    dofFocus: 30,
    dofRange: 4,
    shafts: 0.5,
    shaftDirection: new THREE.Vector3(0, -1, 0),
    fade: 0,
    fadeColor: new THREE.Color(0x000000),
  };
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const PREFILTER_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
vec3 fetch(vec2 o) {
  vec3 c = texture2D(tSrc, vUv + o * uTexel).rgb;
  // NaN / negative guard, and a ceiling so one hot texel cannot flood the frame
  bool finite = c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0 && c.r + c.g + c.b < 1.0e5;
  return finite ? min(c, vec3(48.0)) : vec3(0.0);
}
float karis(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }
void main() {
  vec3 a = fetch(vec2(-2.0, 2.0)), b = fetch(vec2(0.0, 2.0)), c = fetch(vec2(2.0, 2.0));
  vec3 d = fetch(vec2(-2.0, 0.0)), e = fetch(vec2(0.0, 0.0)), f = fetch(vec2(2.0, 0.0));
  vec3 g = fetch(vec2(-2.0, -2.0)), h = fetch(vec2(0.0, -2.0)), i = fetch(vec2(2.0, -2.0));
  vec3 j = fetch(vec2(-1.0, 1.0)), k = fetch(vec2(1.0, 1.0)), l = fetch(vec2(-1.0, -1.0)), m = fetch(vec2(1.0, -1.0));
  // five overlapping boxes, each weighted by 1/(1+max) so fireflies do not pop (Karis average)
  vec3 g0 = (j + k + l + m) * 0.25;
  vec3 g1 = (a + b + d + e) * 0.25;
  vec3 g2 = (b + c + e + f) * 0.25;
  vec3 g3 = (d + e + g + h) * 0.25;
  vec3 g4 = (e + f + h + i) * 0.25;
  float w0 = karis(g0) * 0.5, w1 = karis(g1) * 0.125, w2 = karis(g2) * 0.125, w3 = karis(g3) * 0.125, w4 = karis(g4) * 0.125;
  vec3 col = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
  float br = max(col.r, max(col.g, col.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  col *= max(soft, br - uThreshold) / max(br, 1e-4);
  gl_FragColor = vec4(col, 1.0);
}`;

const DOWN_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
vec3 fetch(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
void main() {
  vec3 a = fetch(vec2(-2.0, 2.0)), b = fetch(vec2(0.0, 2.0)), c = fetch(vec2(2.0, 2.0));
  vec3 d = fetch(vec2(-2.0, 0.0)), e = fetch(vec2(0.0, 0.0)), f = fetch(vec2(2.0, 0.0));
  vec3 g = fetch(vec2(-2.0, -2.0)), h = fetch(vec2(0.0, -2.0)), i = fetch(vec2(2.0, -2.0));
  vec3 j = fetch(vec2(-1.0, 1.0)), k = fetch(vec2(1.0, 1.0)), l = fetch(vec2(-1.0, -1.0)), m = fetch(vec2(1.0, -1.0));
  vec3 col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  gl_FragColor = vec4(col, 1.0);
}`;

const UP_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uWeight;
varying vec2 vUv;
void main() {
  vec4 d = uTexel.xyxy * vec4(1.0, 1.0, -1.0, 0.0);
  vec3 s = texture2D(tSrc, vUv - d.xy).rgb + texture2D(tSrc, vUv - d.wy).rgb * 2.0 + texture2D(tSrc, vUv - d.zy).rgb
    + texture2D(tSrc, vUv + d.zw).rgb * 2.0 + texture2D(tSrc, vUv).rgb * 4.0 + texture2D(tSrc, vUv + d.xw).rgb * 2.0
    + texture2D(tSrc, vUv + d.zy).rgb + texture2D(tSrc, vUv + d.wy).rgb * 2.0 + texture2D(tSrc, vUv + d.xy).rgb;
  gl_FragColor = vec4(s * (uWeight / 16.0), 1.0);
}`;

const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tDof;
uniform float uDof;
uniform vec2 uRes;
uniform float uBloom;
uniform float uExposure;
uniform float uVignette;
uniform float uGrain;
uniform float uTime;
uniform float uSaturation;
uniform float uContrast;
uniform vec3 uShadowTint;
uniform vec3 uHighTint;
uniform float uCA;
uniform float uFade;
uniform vec3 uFadeColor;
varying vec2 vUv;
#ifdef USE_AO
${AO_UPSAMPLE}
#endif

vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 tonemapACES(vec3 color) {
  const mat3 inM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 outM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color = inM * (color / 0.6);
  color = RRTAndODTFit(color);
  return clamp(outM * color, 0.0, 1.0);
}
vec3 agxContrast(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 tonemapAgX(vec3 color) {
  const mat3 toRec2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
  const mat3 fromRec2020 = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
  const mat3 inset = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
  const mat3 outset = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
  color = inset * (toRec2020 * color);
  color = clamp((log2(max(color, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  color = outset * agxContrast(color);
  color = pow(max(vec3(0.0), color), vec3(2.2));
  return clamp(fromRec2020 * color, 0.0, 1.0);
}
// Gran Turismo style curve (Uchimura 2017): straight middle, soft toe, long shoulder
vec3 gtCurve(vec3 x) {
  const float P = 1.0, a = 1.06, m = 0.2, l = 0.34, c = 1.18;
  const float l0 = ((P - m) * l) / a, S0 = m + l0, S1 = m + a * l0, C2 = (a * P) / (P - S1), CP = -C2 / P;
  vec3 w0 = 1.0 - smoothstep(0.0, m, x);
  vec3 w2 = step(m + l0, x);
  vec3 w1 = 1.0 - w0 - w2;
  vec3 T = m * pow(max(x, 1e-6) / m, vec3(c));
  vec3 L = m + a * (x - m);
  vec3 S = P - (P - S1) * exp(CP * (x - S0));
  return T * w0 + L * w1 + S * w2;
}
vec3 tonemapFilm(vec3 x) {
  // per channel alone turns every bright colour white or yellow; per peak alone looks digital. Half way is film.
  float peak = max(max(x.r, x.g), max(x.b, 1e-5));
  vec3 hue = x / peak * gtCurve(vec3(peak));
  hue = mix(hue, vec3(1.0), smoothstep(2.0, 14.0, peak) * 0.6);
  return clamp(mix(gtCurve(x), hue, 0.5), 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uv = vUv;
  vec2 fromCentre = uv - 0.5;
  vec3 c;
  #ifdef USE_CA
    vec2 off = fromCentre * dot(fromCentre, fromCentre) * uCA;
    c.r = texture2D(tScene, uv - off).r;
    c.g = texture2D(tScene, uv).g;
    c.b = texture2D(tScene, uv + off).b;
  #else
    c = texture2D(tScene, uv).rgb;
  #endif
  c = (c.r + c.g + c.b < 1.0e6 && c.r + c.g + c.b > -1.0e6) ? max(c, 0.0) : vec3(0.0);
  if (uDof > 0.0) {
    // four taps between the half-size texels: irons out the pattern of the blur
    vec2 h = 1.5 / vec2(textureSize(tDof, 0));
    vec4 soft = 0.25 * (texture2D(tDof, uv + h) + texture2D(tDof, uv - h) + texture2D(tDof, uv + vec2(h.x, -h.y)) + texture2D(tDof, uv + vec2(-h.x, h.y)));
    c = mix(c, soft.rgb, smoothstep(0.03, 0.22, soft.a));
  }
  #ifdef USE_AO
    // blue, not black: in snow country the light in a corner comes off the sky. Lamps and windows are left alone.
    float az = viewZ(textureLod(tDepth, uv, 0.0).r);
    float occ = az > uNearFar.y * 0.98 ? 1.0 : aoAt(uv, az);
    c *= mix(vec3(1.0), mix(uAOTint, vec3(1.0), occ), 1.0 - smoothstep(0.8, 1.8, max(c.r, max(c.g, c.b))));
  #endif
  #ifdef USE_BLOOM
    c += texture2D(tBloom, uv).rgb * uBloom;
  #endif

  // optical vignette, in scene light so it rolls off like a lens
  float r = length(fromCentre * vec2(1.0, 0.82)) * 1.42;
  c *= 1.0 - uVignette * smoothstep(0.38, 1.05, r);

  c *= uExposure;
  #ifdef TONEMAP_AGX
    c = tonemapAgX(c);
  #elif defined(TONEMAP_ACES)
    c = tonemapACES(c);
  #else
    c = tonemapFilm(c);
  #endif
  c = toSRGB(c);

  // grade in display space: split tone (cool shadows, warm highlights), saturation, contrast
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(uShadowTint, uHighTint, smoothstep(0.05, 0.75, l));
  l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSaturation);
  c = (c - 0.42) * uContrast + 0.42;

  c = mix(c, uFadeColor, uFade);

  float n = hash12(gl_FragCoord.xy + fract(uTime) * 517.0);
  #ifdef USE_GRAIN
    float n2 = hash12(gl_FragCoord.yx * 1.37 + fract(uTime * 1.31) * 311.0);
    c += (n + n2 - 1.0) * uGrain * (1.0 - 0.55 * l);
  #endif
  // dither: kills banding in the night-sky gradients
  c += (n - 0.5) / 255.0;

  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

const FXAA_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  const vec3 lw = vec3(0.299, 0.587, 0.114);
  vec3 rgbNW = texture2D(tSrc, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
  vec3 rgbNE = texture2D(tSrc, vUv + vec2(1.0, -1.0) * uTexel).rgb;
  vec3 rgbSW = texture2D(tSrc, vUv + vec2(-1.0, 1.0) * uTexel).rgb;
  vec3 rgbSE = texture2D(tSrc, vUv + vec2(1.0, 1.0) * uTexel).rgb;
  vec3 rgbM = texture2D(tSrc, vUv).rgb;
  float lNW = dot(rgbNW, lw), lNE = dot(rgbNE, lw), lSW = dot(rgbSW, lw), lSE = dot(rgbSE, lw), lM = dot(rgbM, lw);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float reduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + reduce);
  dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * uTexel;
  vec3 A = 0.5 * (texture2D(tSrc, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tSrc, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 B = A * 0.5 + 0.25 * (texture2D(tSrc, vUv - dir * 0.5).rgb + texture2D(tSrc, vUv + dir * 0.5).rgb);
  float lB = dot(B, lw);
  gl_FragColor = vec4((lB < lMin || lB > lMax) ? A : B, 1.0);
}`;

function passMaterial(frag: string, uniforms: Record<string, THREE.IUniform>, additive = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: frag,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    blending: additive ? THREE.CustomBlending : THREE.NoBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    transparent: additive,
  });
}

export function createStage(container: HTMLElement, opts: { quality?: Quality } = {}): Stage {
  let quality: Quality = opts.quality ?? queryQuality() ?? 'medium';
  let tier = QUALITY_TIERS[quality];

  const renderer = new THREE.WebGLRenderer({
    antialias: false, // the scene is rendered into our own MSAA target
    alpha: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  installTwins(renderer);
  // asking after every shader makes the browser wait for each one in turn
  renderer.debug.checkShaderErrors = import.meta.env?.DEV ?? false;
  // Tone mapping happens in the composite pass. These only matter if someone renders straight
  // to the canvas without stage.render().
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // soft: hardware PCF + rotated Vogel disk in r187
  renderer.info.autoReset = false;
  renderer.setClearColor(0x0b1430, 1);
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const hdrType = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 4000);
  const post = defaultPostSettings();

  // ---- targets ----
  let sceneRT = makeSceneTarget(tier.msaa);
  let ldrRT: THREE.WebGLRenderTarget | null = null;
  let mips: THREE.WebGLRenderTarget[] = [];
  /** Half size: occlusion, its blur, and two for depth of field. Quarter size: two for the shafts. */
  let extra: Record<'ao' | 'ao2' | 'dof' | 'dof2' | 'shaft' | 'shaft2', THREE.WebGLRenderTarget> | null = null;

  function makeSceneTarget(samples: number): THREE.WebGLRenderTarget {
    const rt = new THREE.WebGLRenderTarget(4, 4, {
      type: hdrType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples,
    });
    if (tier.depthEffects) {
      rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
      rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
    }
    rt.texture.name = 'stage.scene';
    return rt;
  }
  function makeBlitTarget(type: THREE.TextureDataType): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(4, 4, {
      type,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
  }

  // ---- passes ----
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsMesh = new THREE.Mesh(tri);
  fsMesh.frustumCulled = false;

  const uPre = { tSrc: { value: null as THREE.Texture | null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1 }, uKnee: { value: 0.5 } };
  const uDown = { tSrc: { value: null as THREE.Texture | null }, uTexel: { value: new THREE.Vector2() } };
  const uUp = { tSrc: { value: null as THREE.Texture | null }, uTexel: { value: new THREE.Vector2() }, uWeight: { value: 1 } };
  const uComp = {
    tScene: { value: null as THREE.Texture | null },
    tBloom: { value: null as THREE.Texture | null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uBloom: { value: 1 },
    uExposure: { value: 1 },
    uVignette: { value: 0 },
    uGrain: { value: 0 },
    uTime: { value: 0 },
    uSaturation: { value: 1 },
    uContrast: { value: 1 },
    uShadowTint: { value: new THREE.Color() },
    uHighTint: { value: new THREE.Color() },
    uCA: { value: 0 },
    uFade: { value: 0 },
    uFadeColor: { value: post.fadeColor },
  };
  const uFxaa = { tSrc: { value: null as THREE.Texture | null }, uTexel: { value: new THREE.Vector2() } };

  const preMat = passMaterial(PREFILTER_FRAG, uPre);
  const downMat = passMaterial(DOWN_FRAG, uDown);
  const upMat = passMaterial(UP_FRAG, uUp, true);
  const compMat = passMaterial(COMPOSITE_FRAG, uComp);
  const fxaaMat = passMaterial(FXAA_FRAG, uFxaa);

  // ---- depth effects ----
  const tex = () => ({ value: null as THREE.Texture | null });
  const depthTex = tex();
  const nearFar = { value: new THREE.Vector2(0.1, 1000) };
  const light = { value: new THREE.Vector3() };
  const uAO = { tDepth: depthTex, uNearFar: nearFar, uTexel: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector4() }, uRadius: { value: 2 }, uStrength: { value: 1 }, uFade: { value: new THREE.Vector2(140, 280) } };
  const uAOBlur = { tSrc: tex(), uStep: { value: new THREE.Vector2() } };
  const uDofPre = { tSrc: tex(), tDepth: depthTex, uNearFar: nearFar, uFocus: { value: new THREE.Vector3() } };
  const uDofBlur = { tSrc: tex(), uTexel: { value: new THREE.Vector2() } };
  const uShaftMask = { tSrc: tex(), tDepth: depthTex, uLight: light };
  const uShaft = { tSrc: tex(), uLight: light, uSpan: { value: 1 }, uGain: { value: 1 } };
  const aoMat = passMaterial(AO_FRAG, uAO);
  const aoBlurMat = passMaterial(AO_BLUR_FRAG, uAOBlur);
  const dofPreMat = passMaterial(DOF_PRE_FRAG, uDofPre);
  const dofBlurMat = passMaterial(DOF_BLUR_FRAG, uDofBlur);
  const shaftMaskMat = passMaterial(SHAFT_MASK_FRAG, uShaftMask);
  const shaftMat = passMaterial(SHAFT_BLUR_FRAG, uShaft);
  const shaftAddMat = passMaterial(SHAFT_BLUR_FRAG, uShaft, true);
  const depthMats = [aoMat, aoBlurMat, dofPreMat, dofBlurMat, shaftMaskMat, shaftMat, shaftAddMat];
  Object.assign(uComp, { tAO: tex(), tDof: tex(), uDof: { value: 0 }, tDepth: depthTex, uNearFar: nearFar, uAOSize: { value: new THREE.Vector2(1, 1) }, uAOTint: { value: new THREE.Color() } });
  const uCompX = uComp as typeof uComp & { tAO: ReturnType<typeof tex>; tDof: ReturnType<typeof tex>; uDof: { value: number }; uAOSize: { value: THREE.Vector2 }; uAOTint: { value: THREE.Color } };
  const lightView = new THREE.Vector3();
  let warmed = false;

  function depthPrepare(): void {
    depthTex.value = sceneRT.depthTexture;
    nearFar.value.set(camera.near, camera.far);
  }
  function runAO(): void {
    const { ao, ao2 } = extra!;
    const ty = Math.tan((camera.getEffectiveFOV() * Math.PI) / 360);
    uAO.uTexel.value.set(1 / sceneRT.width, 1 / sceneRT.height);
    uAO.uProj.value.set(ty * camera.aspect, ty, 0.5 / ty, 1 / camera.aspect);
    uAO.uRadius.value = post.aoRadius;
    uAO.uStrength.value = 1.5;
    pass(aoMat, ao);
    uAOBlur.tSrc.value = ao.texture;
    uAOBlur.uStep.value.set(1 / ao.width, 0);
    pass(aoBlurMat, ao2);
    uAOBlur.tSrc.value = ao2.texture;
    uAOBlur.uStep.value.set(0, 1 / ao.height);
    pass(aoBlurMat, ao);
    uCompX.tAO.value = ao.texture;
    uCompX.uAOSize.value.set(ao.width, ao.height);
  }
  function runDof(k: number): void {
    const { dof, dof2 } = extra!;
    uDofPre.tSrc.value = sceneRT.texture;
    uDofPre.uFocus.value.set(post.dofFocus, post.dofRange, k);
    pass(dofPreMat, dof);
    uDofBlur.tSrc.value = dof.texture;
    // same look at every resolution: the widest blur is a fixed share of the picture height
    uDofBlur.uTexel.value.set(1 / dof.width, 1 / dof.height).multiplyScalar(dof.height / 360);
    pass(dofBlurMat, dof2);
    uCompX.tDof.value = dof2.texture;
  }
  /** How visible the sun or moon is as a source of shafts, 0 when it is behind us or far outside the frame. */
  function shaftLevel(): number {
    if (post.shafts <= 0) return 0;
    lightView.copy(post.shaftDirection).transformDirection(camera.matrixWorldInverse);
    if (lightView.z > -0.15) return 0;
    lightView.applyMatrix4(camera.projectionMatrix);
    light.value.set(lightView.x * 0.5 + 0.5, lightView.y * 0.5 + 0.5, camera.aspect);
    const out = Math.max(Math.abs(lightView.x), Math.abs(lightView.y));
    return post.shafts * THREE.MathUtils.clamp((1.7 - out) / 0.7, 0, 1);
  }
  function runShafts(k: number): void {
    const { shaft, shaft2 } = extra!;
    uShaftMask.tSrc.value = sceneRT.texture;
    pass(shaftMaskMat, shaft);
    uShaft.tSrc.value = shaft.texture;
    uShaft.uSpan.value = 0.85;
    uShaft.uGain.value = 1;
    pass(shaftMat, shaft2);
    uShaft.tSrc.value = shaft2.texture;
    uShaft.uSpan.value = 0.85 / 9;
    uShaft.uGain.value = k;
    renderer.autoClear = false;
    pass(shaftAddMat, mips[0]);
    renderer.autoClear = true;
  }

  function pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    fsMesh.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(fsMesh, fsCam);
  }

  let compKey = '';
  function syncCompositeDefines(bloomOn: boolean, aoOn: boolean): void {
    const key = `${bloomOn}|${tier.grain && post.grain > 0}|${tier.chromaticAberration && post.chromaticAberration > 0}|${post.toneMapping}|${aoOn}`;
    if (key === compKey) return;
    compKey = key;
    const d: Record<string, string> = {};
    if (bloomOn) d.USE_BLOOM = '';
    if (aoOn) d.USE_AO = '';
    if (tier.grain && post.grain > 0) d.USE_GRAIN = '';
    if (tier.chromaticAberration && post.chromaticAberration > 0) d.USE_CA = '';
    if (post.toneMapping === 'agx') d.TONEMAP_AGX = '';
    else if (post.toneMapping === 'aces') d.TONEMAP_ACES = '';
    compMat.defines = d;
    compMat.needsUpdate = true;
  }

  const size = new THREE.Vector2();
  const listeners = new Set<(q: Quality) => void>();
  const stats = { calls: 0, triangles: 0 };
  let time = 0;
  let disposed = false;
  let scale = 1;
  /** Phones have tiny pixels and few of them: a ratio of 1 is a blur there. */
  const phone = window.matchMedia?.('(hover: none) and (pointer: coarse)').matches ? 1.5 : 1;

  function allocate(): void {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    let pr = Math.min(window.devicePixelRatio || 1, tier.pixelRatio * phone);
    const px = w * h * pr * pr;
    if (px > tier.maxPixels) pr *= Math.sqrt(tier.maxPixels / px);
    pr *= scale;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    renderer.getDrawingBufferSize(size);
    const bw = Math.max(1, size.x);
    const bh = Math.max(1, size.y);

    if (sceneRT.samples !== tier.msaa || !!sceneRT.depthTexture !== tier.depthEffects) {
      sceneRT.depthTexture?.dispose();
      sceneRT.dispose();
      sceneRT = makeSceneTarget(tier.msaa);
    }
    sceneRT.setSize(bw, bh);

    if (tier.fxaa) {
      ldrRT ??= makeBlitTarget(THREE.UnsignedByteType);
      ldrRT.setSize(bw, bh);
    } else if (ldrRT) {
      ldrRT.dispose();
      ldrRT = null;
    }

    while (mips.length > tier.bloomMips) mips.pop()!.dispose();
    while (mips.length < tier.bloomMips) mips.push(makeBlitTarget(hdrType));
    let mw = Math.max(1, Math.round(bw / tier.bloomScale));
    let mh = Math.max(1, Math.round(bh / tier.bloomScale));
    for (const m of mips) {
      m.setSize(mw, mh);
      mw = Math.max(1, Math.round(mw / 2));
      mh = Math.max(1, Math.round(mh / 2));
    }

    if (tier.depthEffects) {
      extra ??= {
        ao: makeBlitTarget(hdrType),
        ao2: makeBlitTarget(hdrType),
        dof: makeBlitTarget(hdrType),
        dof2: makeBlitTarget(hdrType),
        shaft: makeBlitTarget(hdrType),
        shaft2: makeBlitTarget(hdrType),
      };
      for (const [k, t] of Object.entries(extra)) {
        const f = k.startsWith('shaft') ? 0.25 : 0.5;
        t.setSize(Math.max(1, Math.round(bw * f)), Math.max(1, Math.round(bh * f)));
      }
    } else if (extra) {
      for (const t of Object.values(extra)) t.dispose();
      extra = null;
    }

    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const onWindowResize = () => stage.resize();
  let observer: ResizeObserver | null = null;

  const stage: Stage = {
    renderer,
    scene,
    camera,
    canvas: renderer.domElement,
    post,
    stats,
    get quality() {
      return quality;
    },
    render(dt: number) {
      if (disposed) return;
      time += dt;
      const info = renderer.info;
      info.reset();

      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      stats.calls = info.render.calls;
      stats.triangles = info.render.triangles;

      const bloomOn = post.bloomStrength > 0 && mips.length > 1;
      let aoOn = false;
      uCompX.uDof.value = 0;
      if (extra && sceneRT.depthTexture) {
        depthPrepare();
        aoOn = post.ao > 0;
        if (aoOn) runAO();
        const k = THREE.MathUtils.clamp(post.dof, 0, 1);
        // once at the very start with nothing to show for it, so no program is built in the middle of the game
        if (k > 0.002 || !warmed) runDof(k);
        uCompX.uDof.value = k > 0.002 ? 1 : 0;
      }
      if (bloomOn) {
        uPre.tSrc.value = sceneRT.texture;
        uPre.uTexel.value.set((tier.bloomScale * 0.5) / sceneRT.width, (tier.bloomScale * 0.5) / sceneRT.height);
        uPre.uThreshold.value = post.bloomThreshold;
        uPre.uKnee.value = post.bloomKnee;
        pass(preMat, mips[0]);
        for (let i = 1; i < mips.length; i++) {
          uDown.tSrc.value = mips[i - 1].texture;
          uDown.uTexel.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height);
          pass(downMat, mips[i]);
        }
        const k = THREE.MathUtils.clamp(post.bloomRadius, 0, 1) * 1.15;
        renderer.autoClear = false;
        for (let i = mips.length - 2; i >= 0; i--) {
          uUp.tSrc.value = mips[i + 1].texture;
          uUp.uTexel.value.set(1 / mips[i + 1].width, 1 / mips[i + 1].height);
          uUp.uWeight.value = k;
          pass(upMat, mips[i]);
        }
        renderer.autoClear = true;
        if (extra) {
          const k = shaftLevel();
          if (k > 0.01 || !warmed) runShafts(k);
          warmed = true;
        }
        let norm = 0;
        for (let i = 0; i < mips.length; i++) norm += Math.pow(k, i);
        uComp.uBloom.value = (post.bloomStrength * 2.2) / norm;
        uComp.tBloom.value = mips[0].texture;
      }

      syncCompositeDefines(bloomOn, aoOn);
      uCompX.uAOTint.value.setRGB(1, 1, 1).lerp(post.aoTint, THREE.MathUtils.clamp(post.ao, 0, 1.5));
      uComp.tScene.value = sceneRT.texture;
      uComp.uRes.value.set(sceneRT.width, sceneRT.height);
      uComp.uExposure.value = post.exposure * post.exposureBias;
      uComp.uVignette.value = post.vignette;
      uComp.uGrain.value = post.grain;
      uComp.uTime.value = time;
      uComp.uSaturation.value = post.saturation;
      uComp.uContrast.value = post.contrast;
      uComp.uShadowTint.value.copy(post.shadowTint).multiply(post.shadowBias);
      uComp.uHighTint.value.copy(post.highlightTint).multiply(post.highlightBias);
      uComp.uCA.value = post.chromaticAberration * 0.05;
      uComp.uFade.value = post.fade;
      uComp.uFadeColor.value = post.fadeColor;

      if (tier.fxaa && ldrRT) {
        pass(compMat, ldrRT);
        uFxaa.tSrc.value = ldrRT.texture;
        uFxaa.uTexel.value.set(1 / ldrRT.width, 1 / ldrRT.height);
        pass(fxaaMat, null);
      } else {
        pass(compMat, null);
      }

      // Report the scene pass, not our fullscreen triangles, to anyone reading renderer.info.
      info.render.calls = stats.calls;
      info.render.triangles = stats.triangles;
    },
    async compile(onProgress) {
      if (disposed) return;
      // the picture is drawn into the HDR target: programs made for the screen would be different ones
      renderer.setRenderTarget(sceneRT);
      renderer.compile(scene, camera);
      renderer.setRenderTarget(mips[0] ?? sceneRT);
      for (const m of [preMat, downMat, upMat, ...(tier.depthEffects ? depthMats : [])]) {
        fsMesh.material = m;
        renderer.compile(fsMesh, fsCam);
      }
      renderer.setRenderTarget(null);
      const all = renderer.info.programs as unknown as { isReady(): boolean }[];
      const t0 = performance.now();
      // a driver that never answers must not keep anybody on the loading screen
      while (!disposed && performance.now() - t0 < 30000) {
        const ready = all.filter((p) => p.isReady()).length;
        onProgress?.(all.length ? ready / all.length : 1);
        if (ready === all.length) break;
        await new Promise((r) => setTimeout(r, 25));
      }
    },
    resize() {
      if (disposed) return;
      allocate();
    },
    setQuality(q: Quality) {
      if (disposed || q === quality) return;
      quality = q;
      tier = QUALITY_TIERS[q];
      compKey = '';
      allocate();
      for (const cb of listeners) cb(q);
    },
    setScale(k: number) {
      if (disposed || k === scale) return;
      scale = k;
      allocate();
    },
    onQuality(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      window.removeEventListener('resize', onWindowResize);
      observer?.disconnect();
      listeners.clear();
      sceneRT.dispose();
      ldrRT?.dispose();
      for (const m of mips) m.dispose();
      mips = [];
      if (extra) for (const t of Object.values(extra)) t.dispose();
      extra = null;
      for (const m of [preMat, downMat, upMat, compMat, fxaaMat, ...depthMats]) m.dispose();
      tri.dispose();
      renderer.setRenderTarget(null);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };

  // dev aid: the most recent stage, for poking at from the console or tools/shot.mjs --eval
  (window as unknown as { __santaStage?: Stage }).__santaStage = stage;

  allocate();
  window.addEventListener('resize', onWindowResize);
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      if (w !== renderer.domElement.clientWidth || h !== renderer.domElement.clientHeight) stage.resize();
    });
    observer.observe(container);
  }
  return stage;
}
