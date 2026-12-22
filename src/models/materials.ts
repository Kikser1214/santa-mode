/**
 * The shared surfaces. A Blender material called T_<name> is swapped for one of these when the
 * model loads, so a hundred buildings share a dozen materials and can be merged and instanced.
 * Vertex colour is always the tint (with the baked occlusion already in it).
 *
 *   T_brick T_plank T_shingle T_plaster T_stone T_knit T_felt T_leather T_metal T_bark T_ice
 *   T_plain     smooth painted surface (toys, enamel, trim)
 *   T_gold      polished brass / gold, tint ignored apart from occlusion
 *   T_snow      the house snow: world-space drifts and glints, needs no UVs
 *   T_window    a lit room behind glass: vertex colour = colour of the light, UV 0..1 across one pane (a pane is best
 *               0.6 to 2.5 m; give a wall of glass several). Instance colour 0..1 = brightness, 0 = dark, mirrors the sky
 *   T_glow1 / T_glow3 / T_glow8   light sources: vertex colour times 1.5 / 3 / 8 (signs, lamps, bulbs)
 *   T_bulb      string lights: like T_glow8, every bulb twinkles on its own
 *               (instance colour is the brightness of glows and bulbs too; 0 leaves the unlit glass)
 */
import * as THREE from 'three';
import { glaze } from '../render/mirror';
import { skyShared } from '../render/mist';
import { createSnowMaterial } from '../render/snow';

export const TEXTURED = ['brick', 'plank', 'shingle', 'plaster', 'stone', 'knit', 'felt', 'leather', 'metal', 'bark', 'ice'] as const;
type Textured = (typeof TEXTURED)[number];

/** Seconds, for twinkling bulbs. Whoever owns the frame loop calls `tickMaterials(t)`. */
export const materialTime = { value: 0 };
export function tickMaterials(t: number): void {
  materialTime.value = t;
}

const SETUP: Record<Textured, { metal?: number; bump: number; env?: number; rough?: number }> = {
  brick: { bump: 1 },
  plank: { bump: 0.9 },
  shingle: { bump: 1 },
  plaster: { bump: 0.7 },
  stone: { bump: 1 },
  knit: { bump: 0.9 },
  felt: { bump: 0.7 },
  leather: { bump: 0.6 },
  metal: { bump: 0.5, metal: 0.85, env: 1.3 },
  bark: { bump: 1 },
  ice: { bump: 0.8, env: 1.6 },
};

const cache = new Map<string, THREE.Material>();
const textures = new Map<string, Promise<THREE.Texture>>();
const loader = new THREE.TextureLoader();

function texture(file: string, srgb: boolean): Promise<THREE.Texture> {
  let p = textures.get(file);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL}tex/${file}.webp`).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.flipY = false; // glTF UV convention
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 8;
      return t;
    });
    textures.set(file, p);
  }
  return p;
}

const pending: Promise<unknown>[] = [];
/** Resolves when the textures of every material handed out so far are in. */
export function texturesReady(): Promise<unknown> {
  return Promise.all(pending);
}

/**
 * A finished picture from public/tex, for anything too slow to paint in the browser. The texture is there at
 * once and fills when the file is in; the loading screen waits for it (`texturesReady`).
 */
export function bakedTexture(file: string, srgb: boolean): THREE.Texture {
  let done = () => {};
  pending.push(new Promise<void>((r) => (done = r)));
  const t = loader.load(`${import.meta.env.BASE_URL}tex/${file}`, () => done(), undefined, () => {
    console.error(`texture ${file} did not load`);
    done();
  });
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

const WORLD_VERTEX = /* glsl */ `
vec4 surfAt = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  surfAt = instanceMatrix * surfAt;
#endif
surfAt = modelMatrix * surfAt;`;

/**
 * Light sources. Vertex colour is their colour, instance colour their brightness: at 0 the lamp is off
 * and only its glass shows, faintly, in the light of the sky.
 */
function glowMaterial(k: number, twinkle: boolean): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.color.setScalar(k);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, skyShared, { uTime: materialTime });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying float vTwinkle;\nvarying vec3 vGlass;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vTwinkle = 1.0;
        vGlass = vec3(1.0);
        #ifdef USE_COLOR
          vGlass = color.rgb;
        #endif
        ${
          twinkle
            ? `{
          ${WORLD_VERTEX}
          vec3 cell = floor(surfAt.xyz * 2.2);
          float ph = fract(sin(dot(cell, vec3(12.98, 78.23, 37.72))) * 43758.55);
          vTwinkle = 0.45 + 0.55 * smoothstep(-0.3, 0.5, sin(uTime * (1.4 + ph * 2.2) + ph * 40.0));
        }`
            : ''
        }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTwinkle;\nvarying vec3 vGlass;\nuniform vec3 uSkyLow;')
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = diffuseColor.rgb * vTwinkle + (vGlass * 0.35 + 0.05) * uSkyLow * (1.0 - min(1.0, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))));`);
  };
  m.customProgramCacheKey = () => (twinkle ? 'model-bulb' : 'model-glow');
  m.userData.noShadow = true;
  return m;
}

/**
 * T_window: a small lit room behind every pane, for the price of one quad (interior mapping: the view ray
 * is followed into an imaginary box behind the glass). UV 0..1 is one pane. Curtains, a lamp, here and there a
 * tree, a television, somebody walking past. Which pane gets what comes from its position in the world, through
 * slow sines instead of a hash, so rounding can never make a window flicker between two rooms.
 * Vertex colour times instance colour is the light; at 0 the room is dark and the glass mirrors the sky.
 * Once a pane is only a few pixels wide the shader hands over its own average, so distant houses stay calm.
 */
function windowMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, skyShared, { uTime: materialTime });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaneAt;\nvarying vec2 vPane;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ ${WORLD_VERTEX} vPaneAt = surfAt.xyz; vPane = uv; }`);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
varying vec3 vPaneAt;
varying vec2 vPane;
uniform float uTime;
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
float paneRand(vec3 c, vec3 k, float o) { return 0.5 + 0.5 * sin(dot(c, k) + o); }

/** Light coming out of the room: 1 is "the lamp's colour at normal strength". */
vec3 roomLight(vec2 uv, vec2 size, vec3 ray, vec3 at, float r1, float r2, float r3, float r4) {
  float deep = 1.1 + 0.9 * max(size.x, size.y);
  vec3 rd = ray / vec3(size, deep);
  rd.z = max(rd.z, 0.02);
  vec3 ro = vec3(uv, 0.0);
  // the box: wider and lower than the pane, so walls only come in from the side
  vec3 lo = vec3(-0.55, -0.6, 0.0), hi = vec3(1.55, 1.2, 1.0);
  vec3 t3 = (mix(lo, hi, step(0.0, rd)) - ro) / (rd + vec3(1e-5) * sign(rd + 1e-6));
  float t = min(t3.x, min(t3.y, t3.z));
  vec3 hit = ro + rd * t;
  bool back = t3.z <= t + 1e-4;
  vec3 lamp = vec3(0.2 + 0.6 * r2, 0.72, 0.62);
  vec3 wall = mix(vec3(1.0, 0.86, 0.68), mix(vec3(0.74, 0.92, 0.84), vec3(1.0, 0.7, 0.62), step(0.5, r3)), 0.55 * r4);
  if (!back) wall *= t3.y < t3.x ? (rd.y < 0.0 ? vec3(0.5, 0.36, 0.26) : vec3(1.05)) : vec3(0.82);
  if (back) {
    // a picture, and a shelf or the back of a sofa in front of the wall
    vec2 pic = abs(hit.xy - vec2(0.25 + 0.5 * r4, 0.7)) - vec2(0.13, 0.12);
    float frame = max(pic.x, pic.y);
    wall *= frame < 0.0 ? (frame > -0.025 ? 0.35 : 0.62) : 1.0;
    wall *= hit.y < 0.06 + 0.2 * smoothstep(0.04, 0.0, abs(hit.x - 0.25 - 0.5 * r1) - 0.3) ? vec3(0.42, 0.3, 0.3) : vec3(1.0);
  }
  vec3 toLamp = (hit - lamp) * vec3(1.0, 1.0, 1.3);
  vec3 col = wall * (0.34 + 0.9 / (1.0 + 5.0 * dot(toLamp, toLamp)));

  // things standing in the room, as cut-outs at their own depth
  vec2 q = ro.xy + rd.xy * (0.62 / rd.z);
  if (0.62 / rd.z < t) {
    vec2 l = (q - lamp.xy) * vec2(size.x / size.y, 1.0);
    float shade = smoothstep(0.02, 0.0, max(abs(l.x) - 0.1 - l.y * -0.25, abs(l.y) - 0.075));
    col = mix(col, vec3(2.6, 2.2, 1.6), shade);
    col += vec3(1.0, 0.75, 0.45) * exp(-dot(l, l) * 22.0) * 0.55;
  }
  if (r3 > 0.62) {
    q = ro.xy + rd.xy * (0.45 / rd.z);
    float cx = r2 > 0.5 ? 0.22 : 0.78;
    vec2 p = vec2((q.x - cx) * size.x / size.y, q.y - 0.02);
    float tiers = 0.34 * (0.86 - p.y) * (0.75 + 0.35 * fract(p.y * 4.0 + 0.1) );
    float tree = smoothstep(0.02, -0.01, abs(p.x) - tiers) * step(0.0, p.y) * step(p.y, 0.86) * step(0.45 / rd.z, t);
    vec2 cell = floor(p * 15.0);
    float h = fract(sin(dot(cell, vec2(12.7, 71.3))) * 4371.5);
    float dotOn = smoothstep(0.34, 0.12, length(fract(p * 15.0) - 0.5)) * step(0.6, h) * (0.55 + 0.45 * sin(uTime * (1.5 + h * 3.0) + h * 60.0));
    vec3 bulb = h > 0.88 ? vec3(3.0, 0.5, 0.3) : h > 0.74 ? vec3(0.5, 1.4, 3.0) : vec3(3.0, 1.9, 0.6);
    col = mix(col, vec3(0.1, 0.24, 0.13) + bulb * dotOn, tree);
  }
  if (r4 > 0.8) {
    // the television is on and nobody has changed the channel since October
    float f = 0.55 + 0.25 * sin(uTime * 7.3 + at.x) * sin(uTime * 3.1 + at.z) + 0.2 * step(0.2, sin(uTime * 1.7 + at.x * 3.0));
    col = col * 0.42 + vec3(0.4, 0.66, 1.25) * f * (0.4 + 0.6 * smoothstep(1.2, 0.0, length(hit.xy - vec2(0.5, 0.1))));
  }
  {
    // somebody who lives here
    float walk = fract(uTime * (0.028 + 0.02 * r1) + r2 * 3.0) * 7.0 - 1.5;
    q = ro.xy + rd.xy * (0.3 / rd.z);
    vec2 p = vec2((q.x - (r3 > 0.5 ? walk : 1.0 - walk)) * size.x / size.y, q.y - 0.02 * abs(sin(uTime * 4.0)));
    float body = min(length(p - vec2(0.0, 0.585)) - 0.085, max(length(vec2(p.x, max(p.y - 0.36, 0.0))) - 0.15, -p.y - 0.7));
    col *= mix(1.0, 0.16, smoothstep(0.03, -0.01, body) * step(0.35, r1));
  }
  return col;
}`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
{
  vec3 px = dFdx(vPaneAt), py = dFdy(vPaneAt);
  vec2 ux = dFdx(vPane), uy = dFdy(vPane);
  float det = ux.x * uy.y - ux.y * uy.x;
  det = abs(det) < 1e-12 ? 1e-12 : det;
  vec3 du = (px * uy.y - py * ux.y) / det, dv = (py * ux.x - px * uy.x) / det;
  vec2 size = clamp(vec2(length(du), length(dv)), vec2(0.05), vec2(12.0));
  vec3 at = vPaneAt - du * (vPane.x - 0.5) - dv * (vPane.y - 0.5);
  vec3 side = du / size.x, up = dv / size.y;
  float flip = up.y < 0.0 ? -1.0 : 1.0;
  vec2 pane = clamp(vec2(vPane.x, flip < 0.0 ? 1.0 - vPane.y : vPane.y), 0.0, 1.0);
  vec3 view = normalize(vPaneAt - cameraPosition);
  vec3 inward = normalize(cross(side, up));
  float facing = dot(view, inward);
  if (facing < 0.0) { inward = -inward; facing = -facing; }
  float r1 = paneRand(at, vec3(3.1, 4.7, 2.3), 0.3), r2 = paneRand(at, vec3(-2.2, 3.9, 4.1), 1.9);
  float r3 = paneRand(at, vec3(4.6, -2.8, 1.7), 4.2), r4 = paneRand(at, vec3(1.3, 5.3, -3.7), 2.6);

  vec3 light = diffuseColor.rgb;
  float on = max(light.r, max(light.g, light.b));
  float strong = 0.72 + 0.5 * r1;
  // how many panes fit into one pixel: past a fifth, details would only sparkle
  float tiny = max(length(ux), length(uy));
  vec3 room = vec3(0.86, 0.8, 0.74);
  float sharp = 1.0 - smoothstep(0.05, 0.17, tiny);
  if (sharp > 0.0 && on > 0.002) {
    vec3 inside = roomLight(pane, size, vec3(dot(view, side), dot(view, up) * flip, facing), at, r1, r2, r3, r4);
    // curtains just behind the glass, lit from behind; some people have drawn them
    vec2 c = pane + vec2(dot(view, side), dot(view, up) * flip) / size * (0.05 / max(facing, 0.1));
    float open = r2 > 0.86 ? 0.44 : 0.1 + 0.14 * r4;
    float gather = 0.05 * smoothstep(0.75, 0.2, c.y) * step(open, 0.3);
    float edge = min(c.x, 1.0 - c.x) - open + gather;
    float cloth = smoothstep(0.012, -0.012, edge) * step(0.16, r3 + r4 * 0.4);
    vec3 dye = mix(vec3(1.0, 0.32, 0.22), mix(vec3(1.0, 0.86, 0.62), vec3(0.45, 0.75, 0.42), step(0.62, r1)), step(0.36, r1));
    inside = mix(inside, dye * (0.42 + 0.2 * sin(c.x * 95.0) + 0.1 * c.y), cloth);
    room = mix(room, inside, sharp);
  }
  // frost creeping in from the corners catches the light of the whole room
  vec2 rim = min(pane, 1.0 - pane);
  float frost = smoothstep(0.2, 0.0, rim.x + rim.y * 0.8 + 0.05 * sin(pane.x * 23.0 + r1 * 9.0) * sin(pane.y * 19.0 + r2 * 9.0)) * sharp;
  room = mix(room, vec3(0.95, 0.9, 0.86), frost * 0.55);
  room *= mix(1.0, 0.62 + 0.38 * smoothstep(0.0, 0.07, min(rim.x, rim.y)), sharp);

  // the glass itself
  vec3 out3 = reflect(view, inward);
  vec3 mirror = mix(uSkyLow, uSkyHigh, smoothstep(0.0, 0.7, out3.y)) + uSkyLow * frost * 0.8;
  float fresnel = 0.06 + 0.94 * pow(1.0 - facing, 5.0);
  float dark = 1.0 - min(1.0, on * 1.6);
  diffuseColor.rgb = light * room * (1.75 * strong) + mirror * mix(fresnel * 0.6, 0.3 + 0.7 * fresnel, dark);
}`,
      );
  };
  m.customProgramCacheKey = () => 'model-window';
  m.userData.noShadow = true;
  return m;
}

/** The shared material for T_<name>, or null if there is no such surface. */
export function surface(name: string): THREE.Material | null {
  const hit = cache.get(name);
  if (hit) return hit;
  let m: THREE.Material | null = null;
  // the cobbles of the plaza: the stone surface under a film of ice
  const skin = name === 'glazed' ? 'stone' : name;
  if ((TEXTURED as readonly string[]).includes(skin)) {
    const o = SETUP[skin as Textured];
    const s = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 1, metalness: o.metal ?? 0, envMapIntensity: o.env ?? 1 });
    s.normalScale.set(o.bump, -o.bump); // V runs down in glTF
    pending.push(
      Promise.all([texture(`${skin}_c`, true), texture(`${skin}_n`, false), texture(`${skin}_r`, false)]).then(([c, n, r]) => {
        s.map = c;
        s.normalMap = n;
        s.roughnessMap = r;
        s.needsUpdate = true;
      }),
    );
    if (name === 'ice') glaze(s, { share: 0.6, blur: 0.5, tilt: 0.3, key: 'ice' });
    // the painted star and the blown snow stay dry in places
    if (name === 'glazed') glaze(s, { share: 0.62, blur: 1.15, tilt: 0.26, key: 'plaza', mask: 'icy *= 1.0 - 0.75 * smoothstep(0.55, 0.85, dot(diffuseColor.rgb, vec3(0.3333)));' });
    m = s;
  } else if (name === 'plain') m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  else if (name === 'gold') m = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xf2b441, roughness: 0.24, metalness: 1, envMapIntensity: 1.6 });
  else if (name === 'snow') {
    const s = createSnowMaterial({ color: 0xffffff, sparkle: 0.8, thaw: false });
    s.vertexColors = true;
    m = s;
  } else if (name === 'window') m = windowMaterial();
  else if (name === 'window_off') m = new THREE.MeshStandardMaterial({ color: 0x0d1424, roughness: 0.18, metalness: 0.2, envMapIntensity: 1.8 });
  else if (name === 'glow1') m = glowMaterial(1.5, false);
  else if (name === 'glow3') m = glowMaterial(3, false);
  else if (name === 'glow8') m = glowMaterial(8, false);
  else if (name === 'bulb') m = glowMaterial(6, true);
  if (!m) return null;
  m.name = 'T_' + name;
  cache.set(name, m);
  return m;
}
