/**
 * Snow: the endless GPU snowfall and the snow ground material.
 */
import * as THREE from 'three';
import { createRng } from '../core/rng';
import { MIRROR_GLSL, mirrorShared } from './mirror';
import { getNoiseTexture, getSnowReliefTexture } from './noise';

// ---------------------------------------------------------------- shared lighting hints

/**
 * Written by the active atmosphere every frame, read by the snow ground (and anything else that
 * wants to know where the key light is without holding a reference to the atmosphere).
 */
export const snowShared = {
  /** Glint strength (the atmosphere fades it with the key light). */
  uSnowSparkle: { value: 1 },
  /** Multiplier on the snow albedo. 1 outdoors; the studio darkens its floor with it. */
  uSnowAlbedo: { value: new THREE.Color(1, 1, 1) },
  /**
   * Studio only: the floor dissolves into the fog colour as the view ray flattens towards the
   * horizon. (tan of the depression angle where it is fully gone, tan where it is untouched);
   * y = 0 disables it. Angular, so the fade covers the same band of screen at any model size.
   */
  uSnowHorizonFade: { value: new THREE.Vector2(0, 0) },
  /** Light that has travelled through the snow: its colour times the ambient level. */
  uSnowDeep: { value: new THREE.Color(0, 0, 0) },
  /** 0 = deep winter, 1 = high summer: moss, grass and wet stone show through in patches. */
  uSnowMelt: { value: 0 },
  /** What grows under it: green in June, rust and heather in September. */
  uSnowMoss: { value: new THREE.Color(0.16, 0.22, 0.05) },
  uSnowMoss2: { value: new THREE.Color(0.3, 0.3, 0.07) },
  uSnowTime: { value: 0 },
  /** Footprints and ruts (trails.ts): the mask, and centre x, centre z, 1 / size, on. */
  uTrailMap: { value: null as THREE.Texture | null },
  uTrailInfo: { value: new THREE.Vector4(0, 0, 0, 0) },
  noTrail: blackTexel(),
};
snowShared.uTrailMap.value = snowShared.noTrail;

function blackTexel(): THREE.Texture {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- snowfall

const FALL_VERT = /* glsl */ `
attribute vec3 aBase;
attribute vec4 aRand; // size, phase, sway, speed class
uniform vec3 uOffset;
uniform vec3 uCenter;
uniform vec3 uBox;
uniform vec3 uVel;
uniform vec3 uCamVel;
uniform vec3 uKeyDir;
uniform float uShutter;
uniform float uPixelScale;
uniform float uTime;
uniform float uSize;
uniform float uDensity;
uniform float uPerFlake;
varying vec2 vUv;
varying float vAlpha;
varying float vStretch;
varying float vSoft;
varying float vGlint;
void main() {
  float fac = aRand.w;
  vec3 w = mod(aBase + uOffset * fac - uCenter + 0.5 * uBox, uBox) - 0.5 * uBox;
  // lazy tumble on top of the straight fall
  float ph = aRand.y * 6.2831;
  w.x += sin(uTime * (0.7 + aRand.z) + ph) * 0.22 * aRand.z;
  w.z += cos(uTime * (0.55 + aRand.z * 0.8) + ph * 1.7) * 0.22 * aRand.z;
  vec3 world = uCenter + w;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  float dist = max(-mv.z, 0.001);

  // motion streak: stretch the quad along the flake's velocity relative to the camera
  vec3 rel = mat3(viewMatrix) * (uVel * fac - uCamVel);
  float speed = length(rel.xy);
  vec2 dir = speed > 1e-4 ? rel.xy / speed : vec2(0.0, 1.0);

  // out of focus close to the lens: a wide, faint disc instead of a hard white dot
  float bokeh = 1.0 - smoothstep(1.5, 9.0, dist);
  // a flake turns as it falls and is only bright when it lies flat to you
  float flat01 = 0.62 + 0.38 * sin(uTime * (1.5 + aRand.z * 3.0) + ph * 3.0);
  float r = uSize * aRand.x * (1.0 + 1.9 * bokeh * bokeh);
  float minR = 0.75 * dist / uPixelScale;         // never thinner than ~1.5 px
  float fadeSmall = clamp(r / minR, 0.0, 1.0);
  r = max(r, minR);
  float halfLen = min(max(speed - 3.0, 0.0) * uShutter * 0.5, 1.6);
  vStretch = (r + halfLen) / r;

  vec2 corner = position.xy;
  mv.xy += dir * corner.y * (r + halfLen) + vec2(dir.y, -dir.x) * corner.x * r;
  gl_Position = projectionMatrix * mv;

  vUv = corner;
  float near = smoothstep(0.35, 1.1, dist);        // do not slap the lens
  float far = 1.0 - smoothstep(0.55, 1.0, length(w / (0.5 * uBox)));
  vSoft = mix(0.25, 0.45, bokeh);
  // thins out flake by flake, softly, as the snowfall changes
  float here = smoothstep(0.0, 0.06, uDensity - float(gl_InstanceID) * uPerFlake);
  vAlpha = near * far * here * flat01 * mix(1.0, 0.24, bokeh) * mix(0.35, 1.0, fadeSmall) * pow(1.0 / vStretch, 0.6);
  vec3 toFlake = normalize(world - cameraPosition);
  vGlint = pow(max(dot(toFlake, uKeyDir), 0.0), 8.0);
}`;

const FALL_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uGlintColor;
uniform float uOpacity;
varying vec2 vUv;
varying float vAlpha;
varying float vStretch;
varying float vSoft;
varying float vGlint;
void main() {
  // capsule: round caps, straight body when stretched
  vec2 q = vec2(vUv.x, max(abs(vUv.y) * vStretch - (vStretch - 1.0), 0.0));
  float d = length(q);
  float fall = clamp((1.0 - d) / (1.0 - vSoft), 0.0, 1.0);
  float a = fall * fall * (3.0 - 2.0 * fall) * vAlpha * uOpacity;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor + uGlintColor * vGlint, a);
}`;

export interface Snowfall {
  mesh: THREE.Mesh;
  /** World-space drift of the flakes in m/s (wind + gravity). */
  velocity: THREE.Vector3;
  color: THREE.Color;
  glintColor: THREE.Color;
  setCount(n: number): void;
  setDensity(k: number): void;
  update(dt: number, t: number, camera: THREE.PerspectiveCamera, keyDir: THREE.Vector3, viewportHeightPx: number): void;
  dispose(): void;
}

const BOX = new THREE.Vector3(46, 30, 46);
const SPEED_CLASSES = 8; // speed factors are multiples of 1/8 so the offset can wrap exactly

export function createSnowfall(maxCount: number): Snowfall {
  const rng = createRng(77);
  const base = new Float32Array(maxCount * 3);
  const rand = new Float32Array(maxCount * 4);
  for (let i = 0; i < maxCount; i++) {
    base[i * 3] = rng() * BOX.x;
    base[i * 3 + 1] = rng() * BOX.y;
    base[i * 3 + 2] = rng() * BOX.z;
    rand[i * 4] = 0.55 + Math.pow(rng(), 3) * 2.1; // mostly small, a few fat ones
    rand[i * 4 + 1] = rng();
    rand[i * 4 + 2] = rng();
    rand[i * 4 + 3] = (6 + rng.int(0, 4)) / SPEED_CLASSES; // 0.75 .. 1.25
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
  geometry.setAttribute('aRand', new THREE.InstancedBufferAttribute(rand, 4));
  geometry.instanceCount = maxCount;

  const uniforms = {
    uOffset: { value: new THREE.Vector3() },
    uCenter: { value: new THREE.Vector3() },
    uBox: { value: BOX.clone() },
    uVel: { value: new THREE.Vector3(0, -1.6, 0) },
    uCamVel: { value: new THREE.Vector3() },
    uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
    uShutter: { value: 1 / 45 },
    uPixelScale: { value: 700 },
    uTime: { value: 0 },
    uSize: { value: 0.028 },
    uDensity: { value: 1.1 },
    uPerFlake: { value: 1 / maxCount },
    uColor: { value: new THREE.Color(0.5, 0.6, 0.8) },
    uGlintColor: { value: new THREE.Color(0.4, 0.45, 0.6) },
    uOpacity: { value: 0.85 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FALL_VERT,
    fragmentShader: FALL_FRAG,
    transparent: true,
    side: THREE.DoubleSide, forceSinglePass: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'snowfall';
  mesh.frustumCulled = false;
  mesh.renderOrder = 50; // after other transparent things at the same depth bucket
  mesh.matrixAutoUpdate = false;

  let count = maxCount;
  let density = 1;
  const lastCam = new THREE.Vector3();
  const camVel = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let primed = false;
  const wrap = new THREE.Vector3(BOX.x * SPEED_CLASSES, BOX.y * SPEED_CLASSES, BOX.z * SPEED_CLASSES);

  return {
    mesh,
    velocity: uniforms.uVel.value,
    color: uniforms.uColor.value,
    glintColor: uniforms.uGlintColor.value,
    setCount(n) {
      count = Math.min(n, maxCount);
      uniforms.uPerFlake.value = 1 / Math.max(1, count);
      this.setDensity(density);
    },
    setDensity(k) {
      density = THREE.MathUtils.clamp(k, 0, 1);
      uniforms.uDensity.value = density * 1.07;
      geometry.instanceCount = Math.min(count, Math.ceil(count * density * 1.07));
      mesh.visible = geometry.instanceCount > 0;
    },
    update(dt, t, camera, keyDir, viewportHeightPx) {
      const off = uniforms.uOffset.value;
      off.addScaledVector(uniforms.uVel.value, dt);
      off.x = ((off.x % wrap.x) + wrap.x) % wrap.x;
      off.y = ((off.y % wrap.y) + wrap.y) % wrap.y;
      off.z = ((off.z % wrap.z) + wrap.z) % wrap.z;

      camera.getWorldPosition(tmp);
      if (primed && dt > 1e-4) {
        const vx = (tmp.x - lastCam.x) / dt;
        const vy = (tmp.y - lastCam.y) / dt;
        const vz = (tmp.z - lastCam.z) / dt;
        if (vx * vx + vy * vy + vz * vz < 400 * 400) {
          const k = 1 - Math.exp(-dt * 12);
          camVel.x += (vx - camVel.x) * k;
          camVel.y += (vy - camVel.y) * k;
          camVel.z += (vz - camVel.z) * k;
        } // else: a camera cut, keep the old velocity for a frame
      }
      lastCam.copy(tmp);
      primed = true;
      uniforms.uCamVel.value.copy(camVel);

      // window of the infinite flake lattice: centred a little ahead of the camera
      camera.getWorldDirection(uniforms.uCenter.value).multiplyScalar(BOX.z * 0.28).add(tmp);
      uniforms.uKeyDir.value.copy(keyDir);
      uniforms.uTime.value = t;
      uniforms.uPixelScale.value = viewportHeightPx / (2 * Math.tan((camera.fov * Math.PI) / 360));
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

// ---------------------------------------------------------------- snow ground

/**
 * The house snow material: standard PBR snow with soft drifts, wind ripples, light that seems to travel
 * through it (blue in the shade, brighter against the light) and crystals that flash in direct light.
 * Everything is driven by world position at unrelated scales, so it never tiles and needs no UVs;
 * a `map`, vertex colour and instance colour all tint it. Darkness in the tint (baked occlusion) turns
 * into deep blue, not grey.
 *
 * Ground (`thaw: true`, the default) also melts with the season into grass, moss and wet stone, and shows
 * the prints of `createTrails`. Snow lying on things (`thaw: false`, T_snow) only gets wet and glassy.
 */
export function createSnowMaterial(
  opts: {
    color?: THREE.ColorRepresentation;
    sparkle?: number;
    /** Dissolve into the fog colour towards this local radius (ground planes). */
    edgeRadius?: number;
    /** Ground that thaws in summer and takes footprints. Default true. */
    thaw?: boolean;
  } = {},
): THREE.MeshStandardMaterial {
  const thaw = opts.thaw !== false;
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xdfe9f5,
    roughness: 0.8,
    metalness: 0,
    envMapIntensity: 0.55,
  });
  const own = {
    uSnowSparkleAmount: { value: opts.sparkle ?? 1 },
    uSnowNoise: { value: getNoiseTexture() },
    uSnowRelief: { value: getSnowReliefTexture() },
    uSnowEdge: { value: opts.edgeRadius ?? 0 },
  };
  mat.onBeforeCompile = (shader) => {
    const { noTrail: _unused, ...shared } = snowShared;
    Object.assign(shader.uniforms, own, shared, mirrorShared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSnowWorld;\nvarying vec3 vSnowLocal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec4 snowAt = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    snowAt = instanceMatrix * snowAt;
  #endif
  vSnowWorld = (modelMatrix * snowAt).xyz;
}
vSnowLocal = position;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
${thaw ? '#define SNOW_GROUND' : ''}
varying vec3 vSnowWorld;
varying vec3 vSnowLocal;
uniform float uSnowEdge;
uniform sampler2D uSnowNoise;
uniform sampler2D uSnowRelief;
uniform float uSnowSparkleAmount;
uniform float uSnowSparkle;
uniform vec3 uSnowAlbedo;
uniform vec2 uSnowHorizonFade;
uniform vec3 uSnowDeep;
uniform float uSnowMelt;
uniform vec3 uSnowMoss;
uniform vec3 uSnowMoss2;
uniform float uSnowTime;
uniform sampler2D uTrailMap;
uniform vec4 uTrailInfo;
${thaw ? MIRROR_GLSL : ''}
vec3 snowHash3(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
vec3 snowGlints(vec2 p, float cell, vec3 viewDirW) {
  vec2 g = p / cell;
  vec3 h = snowHash3(floor(g));
  if (h.z < 0.76) return vec3(0.0);
  vec2 f = fract(g) - 0.5 - (h.yz - 0.5) * 0.6;
  // each crystal has its own facet: it flashes when the view direction sweeps past it, or just now and then
  float facet = fract(h.x * 17.0 + dot(viewDirW, vec3(13.1, 7.7, 11.3)) * (1.5 + h.y * 2.0) + uSnowTime * (0.03 + 0.05 * h.y));
  float on = smoothstep(0.86, 1.0, 1.0 - abs(facet * 2.0 - 1.0));
  // a hint of the prism in it
  return (0.75 + 0.5 * cos(6.2831 * (h.x * 5.0 + vec3(0.0, 0.33, 0.67)))) * (on * on * smoothstep(0.2, 0.0, length(f)));
}`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
// steep sides sample along their height too, or the relief would smear down them
vec2 snowP = vSnowWorld.xz + vSnowWorld.y * vec2(0.73, -0.61);
vec4 snowBroad = texture2D(uSnowNoise, snowP * 0.0059);
vec4 snowMid = texture2D(uSnowNoise, vec2(snowP.x * 0.8 - snowP.y * 0.6, snowP.x * 0.6 + snowP.y * 0.8) * 0.031);
vec2 snowLump = texture2D(uSnowRelief, snowP * 0.047).rg * 2.0 - 1.0;
vec2 snowFine = texture2D(uSnowRelief, vec2(snowP.x * 0.6 + snowP.y * 0.8, -snowP.x * 0.8 + snowP.y * 0.6) * 0.29).ba * 2.0 - 1.0;
float snowBare = 0.0;   // how much of the ground under it shows
float snowWet = 0.0;
float snowPress = 0.0;
float snowIce = 0.0;     // frozen puddles on the trodden ground of the town
float snowSheen = 0.0;   // packed snow: a dull polish
vec2 snowSlope = snowLump * 0.5 + snowFine * 0.3;
// baked occlusion and dark tints go blue and deep instead of grey
float snowShade = clamp(dot(diffuseColor.rgb, vec3(0.3333)), 0.0, 1.0);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.9, 1.3), (1.0 - snowShade) * 0.55);
// packed, wind-scoured patches read slightly darker and bluer
diffuseColor.rgb *= mix(vec3(0.84, 0.9, 1.0), vec3(1.0), smoothstep(0.3, 0.7, snowBroad.r * 0.6 + snowMid.g * 0.4));
#ifdef SNOW_GROUND
  if (uSnowMelt > 0.001) {
    // the sun eats the thin crowns first and leaves snow lying in the hollows and in ragged islands
    float thaw = snowBroad.g * 0.45 + snowMid.r * 0.38 + snowMid.b * 0.17 ;
    float line = mix(0.98, 0.44, uSnowMelt);
    snowBare = smoothstep(line, line + 0.05, thaw);
    snowWet = smoothstep(line - 0.1, line + 0.02, thaw) * (1.0 - smoothstep(line + 0.02, line + 0.16, thaw));
    vec3 h = snowHash3(floor(snowP * 7.0));
    float tuft = texture2D(uSnowNoise, snowP * 0.21).b;
    vec3 grass = mix(uSnowMoss, uSnowMoss2, smoothstep(0.35, 0.65, tuft * 0.6 + snowMid.g * 0.4)) * (0.6 + 0.8 * tuft);
    vec3 stone = mix(vec3(0.13, 0.15, 0.19), vec3(0.27, 0.28, 0.31), snowMid.b * tuft * 2.0);
    vec3 under = mix(grass, stone, smoothstep(0.55, 0.66, snowBroad.b * 0.5 + snowMid.b * 0.5));
    // a few arctic flowers, only where it is green and only close enough to be a dot
    vec2 fl = fract(snowP * 7.0) - 0.5 - (h.xy - 0.5) * 0.5;
    float bloomDot = step(0.965, h.z) * smoothstep(0.24, 0.12, length(fl)) * smoothstep(0.75, 1.0, uSnowMelt) * smoothstep(90.0, 30.0, length(vViewPosition));
    under = mix(under, h.x > 0.5 ? vec3(0.9, 0.86, 0.8) : vec3(0.75, 0.3, 0.5), bloomDot);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.78, 0.95), snowWet * (1.0 - snowBare));   // soaked rim
    // the tint of the ground (paths, pads) stays readable through the grass
    diffuseColor.rgb = mix(diffuseColor.rgb, under * (0.45 + 0.6 * snowShade) * (1.0 - 0.45 * snowWet), snowBare);
    snowSlope = mix(snowSlope, snowSlope * 1.6 + (vec2(tuft, snowMid.b) - 0.5) * 0.8, snowBare);
  }
  if (uTrailInfo.w > 0.0) {
    vec2 tq = abs(vSnowWorld.xz - uTrailInfo.xy) * uTrailInfo.z;
    float inside = 1.0 - smoothstep(0.4, 0.485, max(tq.x, tq.y));
    if (inside > 0.0) {
      vec2 tuv = vSnowWorld.xz * uTrailInfo.z;
      const float te = 1.5 / 1024.0;
      vec2 t0 = textureLod(uTrailMap, tuv, 0.0).rg;
      vec2 tx = textureLod(uTrailMap, tuv + vec2(te, 0.0), 0.0).rg - textureLod(uTrailMap, tuv - vec2(te, 0.0), 0.0).rg;
      vec2 tz = textureLod(uTrailMap, tuv + vec2(0.0, te), 0.0).rg - textureLod(uTrailMap, tuv - vec2(0.0, te), 0.0).rg;
      inside *= 1.0 - snowBare * 0.75;
      snowPress = t0.r * inside;
      // slope of (rim up, print down); a print is steep, so it catches the light on one side
      snowSlope += vec2(tx.x - tx.y * 0.55, tz.x - tz.y * 0.55) * 1.5 * inside;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.52, 0.66, 0.9), snowPress * 0.85);
      diffuseColor.rgb *= 1.0 + 0.16 * t0.g * inside;
    }
  }
  if (uMirrorOn > 0.5) {
    float level = 1.0 - smoothstep(0.02, 0.14, abs(vSnowWorld.y));
    if (level > 0.0) {
      // streets and yards are painted darker than open snow: that is where boots and runners polish it.
      // Read from a small copy of the painting, so ice never ends on the straight edge of a street.
      #ifdef USE_MAP
        float painted = dot(textureLod(map, vMapUv, 4.6).rgb, vec3(0.3333));
      #else
        float painted = snowShade;
      #endif
      float trodden = level * smoothstep(0.9, 0.7, painted);
      snowSheen = trodden;
      float shore = texture2D(uSnowNoise, snowP * 0.021 + 0.31).r * 0.72 + texture2D(uSnowNoise, snowP * 0.067 + 0.7).r * 0.28 + (trodden - 1.0) * 0.3;
      snowIce = level * smoothstep(0.532, 0.545, shore);
      float edge = level * smoothstep(0.505, 0.532, shore) * (1.0 - snowIce);
      // clear and deep in the middle, milky with frost and air towards the edge, a few white cracks
      float milk = smoothstep(0.575, 0.535, shore) * 0.7 + 0.2 * texture2D(uSnowNoise, snowP * 0.13).g;
      float crack = smoothstep(0.02, 0.0, abs(texture2D(uSnowNoise, snowP * 0.05 + 0.13).b - 0.5)) * smoothstep(0.4, 0.6, snowMid.r);
      vec3 ice = mix(vec3(0.05, 0.19, 0.33), vec3(0.46, 0.7, 0.88), clamp(milk + crack * 0.35, 0.0, 1.0));
      ice = mix(ice, vec3(0.1, 0.15, 0.18), uSnowMelt * 0.8);   // in summer it is a puddle
      diffuseColor.rgb = mix(diffuseColor.rgb, ice, snowIce * 0.92);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.99, 1.0), edge * 0.55 * (1.0 - uSnowMelt));
      snowSlope = mix(snowSlope, snowSlope * 0.1, snowIce);
      snowPress *= 1.0 - snowIce * 0.8;
      snowBare *= 1.0 - snowIce;
    }
  }
#else
  snowWet = uSnowMelt * 0.6;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.93, 1.0), snowWet);
#endif
diffuseColor.rgb *= mix(uSnowAlbedo, vec3(1.0), snowBare);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.42, snowWet * 0.8), 0.1, snowIce);')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
float snowDist = length(vViewPosition);
normal = normalize(normal + (viewMatrix * vec4(snowSlope.x, 0.0, snowSlope.y, 0.0)).xyz * (1.0 / (1.0 + snowDist * 0.004)));`,
      )
      .replace(
        '#include <fog_fragment>',
        /* glsl */ `#include <fog_fragment>
#ifdef USE_FOG
  if (uSnowEdge > 0.0) {
    vec3 far = fogColor;
    #ifdef FOG_EXP2
      far *= hazeGlow(vFogRay, fogGlow);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, far, smoothstep(0.7, 0.98, length(vSnowLocal) / uSnowEdge));
  }
  if (uSnowHorizonFade.y > 0.0) {
    float dip = (cameraPosition.y - vSnowWorld.y) / max(distance(cameraPosition.xz, vSnowWorld.xz), 1e-3);
    gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, smoothstep(uSnowHorizonFade.x, uSnowHorizonFade.y, dip));
  }
#endif`,
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
{
  vec3 viewDirW = normalize(cameraPosition - vSnowWorld);
  float snowOn = (1.0 - snowBare) * (1.0 - snowIce);
  float direct = dot(reflectedLight.directDiffuse, vec3(0.3333)) / max(dot(diffuseColor.rgb, vec3(0.3333)), 0.02);
  // light that went in somewhere else and comes out blue: fills the shade, the prints and the dark creases
  float grazing = 1.0 - saturate(dot(normal, geometryViewDir));
  float through = (0.34 * exp(-direct * 5.0) + 0.3 * grazing * grazing * grazing) * (0.75 + 0.5 * (1.0 - snowShade)) + snowPress * 0.12;
  reflectedLight.indirectDiffuse += uSnowDeep * uSnowAlbedo * (through * snowOn);
  reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.35 + 1.4 * snowIce));   // wet ground shines, it does not burn
  #ifdef SNOW_GROUND
    if (uMirrorOn > 0.5) {
      float facing = dot(normal, geometryViewDir);
      if (snowSheen > 0.01) {
        // lamps and signs smeared over the packed snow: reads as their light lying on it
        vec3 smear = mirrorAt(vSnowWorld, snowSlope * 0.5, 4.5);
        reflectedLight.indirectSpecular += smear * (snowSheen * (1.0 - snowIce) * (0.1 + 0.2 * snowWet + 0.3 * pow(1.0 - saturate(facing), 3.0)));
      }
      if (snowIce > 0.01) {
        reflectedLight.directDiffuse *= 1.0 - 0.3 * snowIce;
        reflectedLight.indirectDiffuse *= 1.0 - 0.3 * snowIce;
        vec3 clear = mirrorAt(vSnowWorld, snowSlope * 1.2, 0.35);
        reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, clear * vec3(0.84, 1.0, 1.16) * mirrorShare(facing, 0.72), snowIce);
      }
    }
  #endif
  // crystals sized to stay around a pixel or two at any distance, lit only by direct light
  float lod = log2(max(snowDist, 0.5) * 0.9);
  float l0 = floor(lod);
  float cell = 0.014 * exp2(l0);
  vec3 glint = mix(snowGlints(snowP, cell, viewDirW), snowGlints(snowP + 37.0, cell * 2.0, viewDirW), lod - l0);
  float graze = pow(1.0 - saturate(viewDirW.y), 2.0);
  reflectedLight.directSpecular += min(glint * (direct * (13.0 + 26.0 * graze) * uSnowSparkleAmount * uSnowSparkle * snowOn * (1.0 - snowPress) / (1.0 + snowDist * 0.012)), vec3(5.0));
}`,
      );
  };
  mat.customProgramCacheKey = () => (thaw ? 'santa-snow-ground' : 'santa-snow-cap');
  return mat;
}

/** A big snowy ground plane with the house snow material. */
export function createSnowGround(size: number): THREE.Mesh {
  // the plane dissolves into the fog colour before its edge, so a finite ground never shows a rim
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 1, 1), createSnowMaterial({ edgeRadius: size / 2 }));
  m.name = 'snow-ground';
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}
