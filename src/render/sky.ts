/**
 * Sky pieces: gradient dome (moon, sun, dawn glow, cloud wisps), star field, aurora ribbons and
 * the studio backdrop. Everything here is drawn "at infinity": the vertex shaders drop the
 * camera translation and write depth = far, so the sky never needs to follow the player and
 * only costs fragments where no geometry covers it.
 */
import * as THREE from 'three';
import { createRng } from '../core/rng';
import { HAZE_GLOW_GLSL } from './mist';
import { getMoonTexture, getNoiseTexture } from './noise';

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}`;

const CLOUD_GLSL = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
uniform vec2 uWind;
uniform float uCloud;
float cloudCover(vec3 d) {
  float h = d.y;
  if (h <= 0.0 || uCloud <= 0.0) return 0.0;
  vec2 cuv = d.xz / (h + 0.2);
  vec2 w = uWind * uTime;
  float n = texture2D(uNoise, cuv * 0.03 + w).r;
  float n2 = texture2D(uNoise, cuv * 0.085 + w * 1.6 + 0.37).g;
  float c = n * 0.62 + n2 * 0.38;
  return smoothstep(1.0 - uCloud, 1.28 - uCloud, c) * smoothstep(0.03, 0.3, h);
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uFog;
uniform float uHorizonPow;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform float uMoonSize;
uniform float uMoonDisc;
uniform float uMoonHalo;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunDisc;
uniform vec3 uGlowLow;
uniform vec3 uGlowHigh;
uniform float uGlowSpread;
uniform vec3 uCityGlow;
uniform vec3 uCloudColor;
uniform vec3 uCloudLit;
uniform vec4 uHazeGlow;
uniform float uMilky;
uniform float uBank;
uniform vec3 uBankBody;
uniform vec3 uBankLit;
varying vec3 vDir;
${CLOUD_GLSL}
uniform sampler2D uMoonMap;
uniform vec4 uShootHead;   // xyz direction, w brightness (0 = none)
uniform vec3 uShootTail;
${HAZE_GLOW_GLSL}

#ifdef USE_CLOUDS
// A bank of cumulus on the horizon: three cardboard layers, each with a noisy skyline, a lit crest and
// a body that sinks into the haze. Explicit mip level: the angle wraps, and the seam would show otherwise.
vec3 cloudBank(vec3 col, vec3 d, vec3 fogC, float toLight) {
  float a = atan(d.x, d.z) * 0.15915494;
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    float turns = i == 0 ? 3.0 : i == 1 ? 2.0 : 2.0;
    float u = a * turns + f * 0.37 + uTime * (0.00025 + 0.0002 * f);
    float ridge = textureLod(uNoise, vec2(u, 0.13 + f * 0.31), 0.0).r;
    float puff = textureLod(uNoise, vec2(u * 4.0, d.y * 3.1 + f * 0.23 - uTime * 0.0012), 0.0).g;
    float curl = textureLod(uNoise, vec2(u * 5.0 + 0.5, d.y * 5.2 + f * 0.4), 0.0).b;
    float top = 0.012 + (0.2 - 0.05 * f) * ridge * ridge + 0.05 * (puff - 0.5) + 0.022 * (curl - 0.5);
    float deep = top - d.y;
    float cover = smoothstep(0.0, 0.01 + 0.012 * (1.0 - curl), deep);
    float crest = exp(-max(deep, 0.0) * 34.0) * (0.25 + 0.75 * puff);
    float billow = smoothstep(0.35, 0.8, puff * 0.6 + curl * 0.5) * exp(-max(deep, 0.0) * 9.0);
    vec3 c = mix(uBankBody * (0.8 + 0.12 * f), fogC, smoothstep(0.075, 0.0, d.y));
    c += uBankLit * (crest * (0.18 + 0.8 * toLight) + billow * (0.06 + 0.22 * toLight));
    col = mix(col, c, cover * uBank * 0.92);
  }
  return col;
}
#endif

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float hh = clamp(h, 0.0, 1.0);

  // base gradient
  vec3 col = mix(uZenith, uHorizon, pow(clamp(1.0 - hh, 0.0, 1.0), uHorizonPow));

  // dawn: a tight hot band hugging the horizon in the east, a wide pink wash above it
  vec2 sunAz = normalize(uSunDir.xz);
  // clamp: rounding can push this a hair below 0, and pow(negative, x) is NaN, which the PMREM
  // blur then spreads over every reflection in the scene (everything lit goes black)
  float az = clamp(dot(normalize(d.xz + vec2(1e-5)), sunAz) * 0.5 + 0.5, 0.0, 1.0);
  col += uGlowLow * pow(az, uGlowSpread) * exp(-hh * 6.0);
  col += uGlowHigh * pow(az, uGlowSpread * 0.3) * exp(-hh * 3.2);

  // city light pollution
  col += uCityGlow * exp(-hh * 13.0);

  // moon
  float md = dot(d, uMoonDir);
  float ang = acos(clamp(md, -1.0, 1.0));
  float halo = exp(-ang * 22.0) * 0.55 + exp(-ang * 7.0) * 0.16 + exp(-ang * 2.4) * 0.05;
  // the wide part of the halo is scattered light: cooler than the disc so it never reads as mud
  vec3 haloTint = mix(vec3(0.62, 0.76, 1.0) * dot(uMoonColor, vec3(0.3333)), uMoonColor, exp(-ang * 9.0));
  col += haloTint * halo * uMoonHalo;
  float edge = fwidth(ang) * 1.5 + 1e-5;
  float disc = smoothstep(uMoonSize + edge, uMoonSize - edge, ang);
  if (disc > 0.0) {
    vec3 mr = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir));
    vec3 mu = cross(uMoonDir, mr);
    vec2 muv = vec2(dot(d, mr), dot(d, mu)) / sin(uMoonSize);
    float face = texture2D(uMoonMap, muv * 0.5 + 0.5).r;
    // the seas lean blue, the highlands keep the colour of the light
    vec3 stone = mix(vec3(0.55, 0.68, 1.0) * dot(uMoonColor, vec3(0.3333)), uMoonColor, smoothstep(0.3, 0.8, face));
    col = mix(col, stone * (uMoonDisc * face * 1.15) + col * 0.35, disc * smoothstep(0.02, 0.5, uMoonDisc));
  }

  if (uMilky > 0.0) {
    // the Milky Way: a soft band across the sky with dark lanes in it
    const vec3 pole = vec3(0.62, 0.42, 0.66);
    float across = dot(d, pole);
    vec2 mw = vec2(dot(d, vec3(0.73, 0.0, -0.684)), across);
    float cloudy = texture2D(uNoise, mw * vec2(0.55, 1.1) + 0.2).r * 0.6 + texture2D(uNoise, mw * vec2(1.7, 3.1)).g * 0.4;
    float lane = smoothstep(0.4, 0.75, texture2D(uNoise, mw * vec2(0.9, 2.4) + 0.55).g);
    float band = exp(-across * across * 26.0) * smoothstep(0.3, 0.75, cloudy) * (1.0 - 0.65 * lane * exp(-across * across * 120.0));
    col += mix(vec3(0.16, 0.2, 0.42), vec3(0.42, 0.34, 0.44), exp(-across * across * 90.0)) * (band * uMilky * smoothstep(0.02, 0.35, h) * 0.75);
  }
  if (uShootHead.w > 0.0) {
    vec3 seg = uShootHead.xyz - uShootTail;
    float at = clamp(dot(d - uShootTail, seg) / max(dot(seg, seg), 1e-6), 0.0, 1.0);
    float off = length(d - uShootTail - seg * at);
    col += vec3(0.8, 0.92, 1.0) * uShootHead.w * (exp(-off * 900.0) * at * at * 3.0 + exp(-length(d - uShootHead.xyz) * 420.0) * 4.0);
  }

  // sun
  float sang = acos(clamp(dot(d, uSunDir), -1.0, 1.0));
  col += uSunColor * uSunDisc * (smoothstep(0.03, 0.022, sang) * 6.0 + exp(-sang * 26.0) * 1.6 + exp(-sang * 7.0) * 0.35);

  // thin cloud wisps, silver-lined towards the moon, lit from below at dawn
  #ifdef USE_CLOUDS
    float cov = cloudCover(d);
    if (cov > 0.0) {
      float detail = texture2D(uNoise, d.xz / (h + 0.2) * 0.3 + uWind * uTime * 2.4).b;
      float a = cov * (0.5 + 0.5 * detail);
      // a veil over the sky behind it: slightly denser, then lit by the moon
      vec3 cc = col * 0.72 + uCloudColor + uCloudLit * (0.1 + pow(max(md, 0.0), 10.0) * 1.3 + pow(max(md, 0.0), 80.0) * 2.0);
      cc += (uGlowLow + uGlowHigh) * pow(az, 1.5) * (1.0 - hh) * 0.5;
      col = mix(col, cc, a * 0.62);
    }
    if (uBank > 0.0 && h > -0.01 && h < 0.26) {
      vec3 hz = uFog * hazeGlow(d, uHazeGlow);
      col = cloudBank(col, d, hz, clamp(uHazeGlow.w * (hazeGlow(d, vec4(uHazeGlow.xyz, 1.0)) - 1.0) * 1.8, 0.0, 1.0));
    }
  #endif

  // everything below the horizon is fog, so far geometry melts into the sky
  col = mix(col, uFog * hazeGlow(d, uHazeGlow), 1.0 - smoothstep(-0.004, 0.022, h));
  // never hand a NaN or a runaway value to the PMREM blur: one bad texel poisons all reflections
  // (comparisons are false for NaN; written this way so a compiler cannot fold the test away)
  bool finite = col.r >= 0.0 && col.g >= 0.0 && col.b >= 0.0 && col.r + col.g + col.b < 1.0e5;
  col = finite ? min(col, vec3(64.0)) : uFog;
  gl_FragColor = vec4(col, 1.0);
}`;

export interface SkyUniforms {
  uZenith: { value: THREE.Color };
  uHorizon: { value: THREE.Color };
  uFog: { value: THREE.Color };
  uHorizonPow: { value: number };
  uMoonDir: { value: THREE.Vector3 };
  uMoonColor: { value: THREE.Color };
  uMoonSize: { value: number };
  uMoonDisc: { value: number };
  uMoonHalo: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSunDisc: { value: number };
  uGlowLow: { value: THREE.Color };
  uGlowHigh: { value: THREE.Color };
  uGlowSpread: { value: number };
  uCityGlow: { value: THREE.Color };
  uCloudColor: { value: THREE.Color };
  uCloudLit: { value: THREE.Color };
  uNoise: { value: THREE.Texture };
  uTime: { value: number };
  uWind: { value: THREE.Vector2 };
  uCloud: { value: number };
  /** Same light and strength as the haze on the ground (mist.ts), so land and sky meet seamlessly. */
  uHazeGlow: { value: THREE.Vector4 };
  uMilky: { value: number };
  uMoonMap: { value: THREE.Texture };
  uShootHead: { value: THREE.Vector4 };
  uShootTail: { value: THREE.Vector3 };
  uBank: { value: number };
  uBankBody: { value: THREE.Color };
  uBankLit: { value: THREE.Color };
}

export interface SkyDome {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  uniforms: SkyUniforms;
  setClouds(on: boolean): void;
  dispose(): void;
}

export function createSkyDome(): SkyDome {
  const uniforms: SkyUniforms = {
    uZenith: { value: new THREE.Color(0x030714) },
    uHorizon: { value: new THREE.Color(0x15244f) },
    uFog: { value: new THREE.Color(0x15244f) },
    uHorizonPow: { value: 3 },
    uMoonDir: { value: new THREE.Vector3(0, 0.3, 1).normalize() },
    uMoonColor: { value: new THREE.Color(0xfff2d8) },
    uMoonSize: { value: 0.06 },
    uMoonDisc: { value: 1.5 },
    uMoonHalo: { value: 1 },
    uSunDir: { value: new THREE.Vector3(-1, -0.1, 0.6).normalize() },
    uSunColor: { value: new THREE.Color(0xffb070) },
    uSunDisc: { value: 0 },
    uGlowLow: { value: new THREE.Color(0) },
    uGlowHigh: { value: new THREE.Color(0) },
    uGlowSpread: { value: 6 },
    uCityGlow: { value: new THREE.Color(0) },
    uCloudColor: { value: new THREE.Color(0x10182e) },
    uCloudLit: { value: new THREE.Color(0x8fa6d8) },
    uNoise: { value: getNoiseTexture() },
    uTime: { value: 0 },
    uWind: { value: new THREE.Vector2(0.0011, 0.0004) },
    uCloud: { value: 0.5 },
    uHazeGlow: { value: new THREE.Vector4(0, 1, 0, 0) },
    uMilky: { value: 0 },
    uMoonMap: { value: getMoonTexture() },
    uShootHead: { value: new THREE.Vector4() },
    uShootTail: { value: new THREE.Vector3() },
    uBank: { value: 0 },
    uBankBody: { value: new THREE.Color(0x2c3f90) },
    uBankLit: { value: new THREE.Color(0x9cb4f0) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
    defines: { USE_CLOUDS: '' },
  });
  const geometry = new THREE.IcosahedronGeometry(1, 5);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sky-dome';
  mesh.frustumCulled = false;
  mesh.renderOrder = 9000; // last of the opaque list: early-z skips everything geometry covers
  mesh.matrixAutoUpdate = false;
  return {
    mesh,
    material,
    uniforms,
    setClouds(on) {
      const has = 'USE_CLOUDS' in material.defines!;
      if (on === has) return;
      if (on) material.defines!.USE_CLOUDS = '';
      else delete material.defines!.USE_CLOUDS;
      material.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

// ---------------------------------------------------------------- stars

const STAR_VERT = /* glsl */ `
attribute vec4 aStar; // size px, brightness, twinkle phase, twinkle speed
attribute vec3 aTint;
uniform float uPixelRatio;
uniform float uBrightness;
uniform float uSize;
uniform vec3 uMoonDir;
uniform float uMoonSize;
uniform float uTwinkle;
varying vec3 vColor;
${CLOUD_GLSL}
void main() {
  vec3 d = normalize(position);
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
  gl_Position = p.xyww;
  float tw = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * aStar.w + aStar.z)) * (0.55 + 0.45 * sin(uTime * aStar.w * 2.7 + aStar.z * 3.1));
  float ext = smoothstep(0.0, 0.28, d.y);                       // haze near the horizon
  float moon = smoothstep(uMoonSize * 1.25, uMoonSize * 3.5, acos(clamp(dot(d, uMoonDir), -1.0, 1.0)));
  float b = aStar.y * tw * ext * moon * (1.0 - cloudCover(d) * 0.92) * uBrightness;
  vColor = aTint * b;
  gl_PointSize = max(aStar.x * uSize * uPixelRatio, 1.0) * step(0.004, b);
}`;

const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(q));
  gl_FragColor = vec4(vColor * a * a, 1.0);
}`;

export interface StarField {
  points: THREE.Points;
  uniforms: {
    uPixelRatio: { value: number };
    uBrightness: { value: number };
    uSize: { value: number };
    uMoonDir: { value: THREE.Vector3 };
    uMoonSize: { value: number };
    uTwinkle: { value: number };
    uNoise: { value: THREE.Texture };
    uTime: { value: number };
    uWind: { value: THREE.Vector2 };
    uCloud: { value: number };
  };
  setCount(n: number): void;
  dispose(): void;
}

export function createStarField(maxCount: number, sky: SkyUniforms): StarField {
  const rng = createRng(2412);
  const pos = new Float32Array(maxCount * 3);
  const star = new Float32Array(maxCount * 4);
  const tint = new Float32Array(maxCount * 3);
  for (let i = 0; i < maxCount; i++) {
    // uniform on the sphere above y = -0.05; brightest stars first so low counts keep the best ones
    const y = rng.range(-0.05, 1);
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = Math.sin(a) * r;
    const rank = i / maxCount;
    const mag = Math.pow(1 - rank, 3.2); // few bright, many faint
    star[i * 4] = 1.3 + mag * 2.6 + rng() * 0.5;
    star[i * 4 + 1] = 0.22 + mag * 2.4 + rng() * 0.15;
    star[i * 4 + 2] = rng.range(0, Math.PI * 2);
    star[i * 4 + 3] = rng.range(0.6, 3.2);
    const temp = rng();
    const warm = temp > 0.86;
    const blue = temp < 0.3;
    tint[i * 3] = warm ? 1.0 : blue ? 0.72 : 0.92;
    tint[i * 3 + 1] = warm ? 0.82 : blue ? 0.84 : 0.95;
    tint[i * 3 + 2] = warm ? 0.6 : 1.0;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('aStar', new THREE.BufferAttribute(star, 4));
  geometry.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
  const uniforms = {
    uPixelRatio: { value: 1 },
    uBrightness: { value: 1 },
    uSize: { value: 1 },
    uMoonDir: sky.uMoonDir,
    uMoonSize: sky.uMoonSize,
    uTwinkle: { value: 0.6 },
    uNoise: sky.uNoise,
    uTime: sky.uTime,
    uWind: sky.uWind,
    uCloud: sky.uCloud,
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    blending: THREE.AdditiveBlending,
    transparent: false, // stays in the opaque list so it draws right after the dome
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'stars';
  points.frustumCulled = false;
  points.renderOrder = 9001;
  points.matrixAutoUpdate = false;
  return {
    points,
    uniforms,
    setCount(n) {
      geometry.setDrawRange(0, Math.min(n, maxCount));
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

// ---------------------------------------------------------------- aurora

const AURORA_VERT = /* glsl */ `
attribute vec3 aParam; // u along the ribbon, v up the curtain, seed
uniform float uTime;
uniform float uAzimuth;
varying vec3 vParam;
varying float vHorizon;
void main() {
  float u = aParam.x, v = aParam.y, seed = aParam.z;
  float t = uTime;
  float x = (u - 0.5) * 15.0;
  // the last ribbon lives behind the viewer so the sky is never empty when you turn around
  float back = step(0.95, seed);
  float dist = mix(1.0 + seed * 3.0, 1.9, back);
  // big lazy S-bends, scaled with distance so far ribbons still read as curtains, plus small folds
  float z = dist
    + sin(u * 3.9 + seed * 17.0 + t * 0.09) * 0.55 * dist
    + sin(u * 9.5 - t * 0.07 + seed * 5.0) * 0.2 * dist
    + sin(u * 23.0 + t * 0.2 + seed * 9.0) * 0.06;
  x += sin(u * 6.0 + t * 0.05 + seed * 3.0) * 0.45;
  // each ribbon runs at its own slant across the sky
  float slant = (seed - 0.5) * 1.1 + sin(seed * 40.0) * 0.25;
  float cs = cos(slant), sn = sin(slant);
  vec2 xz = vec2(cs * x + sn * (z - dist), -sn * x + cs * (z - dist) + dist);
  x = xz.x;
  z = xz.y;
  // the hem rises and dips, and the curtain is taller where a fold turns towards us
  float hem = 0.44 + 0.13 * sin(u * 8.3 + seed * 6.0 + t * 0.06) + 0.07 * sin(u * 19.0 - t * 0.09 + seed * 3.0);
  float tall = 0.62 + 0.24 * sin(u * 11.0 + seed * 4.0 + t * 0.13);
  // high up the rays lean together, as they do towards the magnetic zenith
  vec3 p = vec3(x * (1.0 - 0.12 * v) + sin(u * 31.0 + t * 0.15 + seed * 8.0) * 0.05, hem + v * tall, mix(z, -z, back));
  float c = cos(uAzimuth), s = sin(uAzimuth);
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  vec3 d = normalize(p);
  vHorizon = smoothstep(0.02, 0.12, d.y);
  vParam = aParam;
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
  gl_Position = clip.xyww;
}`;

const AURORA_FRAG = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
uniform float uStrength;
uniform vec3 uColorLow;
uniform vec3 uColorHigh;
varying vec3 vParam;
varying float vHorizon;
void main() {
  float u = vParam.x, v = vParam.y, seed = vParam.z;
  float t = uTime;
  // vertical rays: noise that only varies along the ribbon
  float broad = texture2D(uNoise, vec2(u * 1.7 + seed * 3.1 + t * 0.006, seed * 0.37 + t * 0.003)).r;
  float rays = texture2D(uNoise, vec2(u * 9.0 + seed * 1.3 - t * 0.012, 0.21 + seed * 0.53)).g;
  float fine = texture2D(uNoise, vec2(u * 38.0 + t * 0.03, 0.67 + seed)).b;
  float ray = smoothstep(0.25, 0.85, broad) * (0.35 + 0.9 * rays) * (0.7 + 0.6 * fine);
  float height = mix(0.35, 1.0, rays);                    // bright rays reach higher
  float vv = v / height;
  float body = smoothstep(0.0, 0.05, v) * exp(-vv * 3.4);
  float hem = exp(-v * 26.0) * 0.45;                        // hot lower edge
  float ends = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.88, u) * smoothstep(1.0, 0.55, v);
  float pulse = 0.78 + 0.22 * sin(t * 0.35 + u * 7.0 + seed * 11.0);
  vec3 col = uColorLow * (body + hem) + uColorHigh * smoothstep(0.08, 0.55, vv) * exp(-vv * 1.5) * 0.85;
  gl_FragColor = vec4(col * ray * ends * pulse * vHorizon * uStrength, 1.0);
}`;

export interface Aurora {
  mesh: THREE.Mesh;
  uniforms: {
    uNoise: { value: THREE.Texture };
    uTime: { value: number };
    uStrength: { value: number };
    uAzimuth: { value: number };
    uColorLow: { value: THREE.Color };
    uColorHigh: { value: THREE.Color };
  };
  dispose(): void;
}

export function createAurora(ribbons = 5): Aurora {
  const segU = 180;
  const segV = 10;
  const vertsPer = (segU + 1) * (segV + 1);
  const param = new Float32Array(ribbons * vertsPer * 3);
  const index: number[] = [];
  for (let r = 0; r < ribbons; r++) {
    const seed = ribbons > 1 ? r / (ribbons - 1) : 0;
    const base = r * vertsPer;
    for (let j = 0; j <= segV; j++) {
      for (let i = 0; i <= segU; i++) {
        const o = (base + j * (segU + 1) + i) * 3;
        param[o] = i / segU;
        // more rows near the bottom edge where the falloff is sharp
        param[o + 1] = Math.pow(j / segV, 1.8);
        param[o + 2] = seed;
      }
    }
    for (let j = 0; j < segV; j++) {
      for (let i = 0; i < segU; i++) {
        const a = base + j * (segU + 1) + i;
        const b = a + 1;
        const c = a + segU + 1;
        const d = c + 1;
        index.push(a, b, c, b, d, c);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('aParam', new THREE.BufferAttribute(param, 3));
  // three wants a position attribute for bookkeeping; the shader ignores it
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ribbons * vertsPer * 3), 3));
  geometry.setIndex(index);
  const uniforms = {
    uNoise: { value: getNoiseTexture() as THREE.Texture },
    uTime: { value: 0 },
    uStrength: { value: 1 },
    uAzimuth: { value: 0 },
    uColorLow: { value: new THREE.Color().setRGB(0.1, 1.0, 0.42) },
    uColorHigh: { value: new THREE.Color().setRGB(0.95, 0.16, 0.72) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: AURORA_VERT,
    fragmentShader: AURORA_FRAG,
    blending: THREE.AdditiveBlending,
    transparent: false,
    side: THREE.DoubleSide, forceSinglePass: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'aurora';
  mesh.frustumCulled = false;
  mesh.renderOrder = 9002;
  mesh.matrixAutoUpdate = false;
  return {
    mesh,
    uniforms,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

// ---------------------------------------------------------------- studio backdrop

const BACKDROP_FRAG = /* glsl */ `
uniform vec3 uFloor;
uniform vec3 uGlow;
uniform vec3 uTop;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  // seamless cove: exactly the fog colour at the horizon, a soft lift behind the subject, dark above
  vec3 col = mix(uFloor, uGlow, smoothstep(0.0, 0.22, h) * (1.0 - smoothstep(0.22, 0.75, h)));
  col = mix(col, uTop, smoothstep(0.3, 0.95, h));
  col = mix(col, uFloor, smoothstep(0.0, -0.02, h));
  gl_FragColor = vec4(col, 1.0);
}`;

export interface Backdrop {
  mesh: THREE.Mesh;
  uniforms: { uFloor: { value: THREE.Color }; uGlow: { value: THREE.Color }; uTop: { value: THREE.Color } };
  dispose(): void;
}

export function createBackdrop(): Backdrop {
  const uniforms = {
    uFloor: { value: new THREE.Color(0x141a2c) },
    uGlow: { value: new THREE.Color(0x2c3654) },
    uTop: { value: new THREE.Color(0x070a14) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERT,
    fragmentShader: BACKDROP_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });
  const geometry = new THREE.IcosahedronGeometry(1, 4);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'studio-backdrop';
  mesh.frustumCulled = false;
  mesh.renderOrder = 9000;
  mesh.matrixAutoUpdate = false;
  return {
    mesh,
    uniforms,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
