/**
 * The land: one mesh, one draw call. The house snow, and on it everything the plan drew: roads with wheel
 * tracks and slush, ploughed banks, trodden pavements and park paths, the frozen river, ponds, the railway bed.
 *
 * All of that is read from one small map of distances (metres to the nearest kerb, river bank, path), which
 * stays sharp at any height because a distance is smooth where a picture would be blurred.
 * A second, coarse map holds the light of the houses that are awake: it washes over snow and road alike.
 */
import * as THREE from 'three';
import { createSnowMaterial, getNoiseTexture } from '../render';
import { CITY_HALF, type Plan } from './plan';

/** Half the width of the map, metres. */
const MAP = 700;
const RES = 1024;
const GLOW_RES = 192;
const GLOW_HALF = 540;

const enc = (v: number, lo: number, hi: number) => Math.max(0, Math.min(255, Math.round(((v - lo) / (hi - lo)) * 255)));
const ROAD = [-6, 10] as const;
const ICE = [-14, 10] as const;
const PATH = [-2, 6] as const;

function drawMap(plan: Plan): THREE.DataTexture {
  const d = new Uint8Array(RES * RES * 4).fill(255);
  const cell = (MAP * 2) / RES;
  const at = (i: number) => (i + 0.5) * cell - MAP;
  const ix = (v: number) => Math.floor((v + MAP) / cell);
  /** Smallest distance wins, for every texel within `reach` of a segment. */
  const segment = (ch: number, x0: number, z0: number, x1: number, z1: number, half: number, reach: number, lo: number, hi: number) => {
    const dx = x1 - x0, dz = z1 - z0;
    const l2 = dx * dx + dz * dz || 1;
    const r = half + reach;
    const a0 = Math.max(0, ix(Math.min(x0, x1) - r)), a1 = Math.min(RES - 1, ix(Math.max(x0, x1) + r));
    const b0 = Math.max(0, ix(Math.min(z0, z1) - r)), b1 = Math.min(RES - 1, ix(Math.max(z0, z1) + r));
    for (let b = b0; b <= b1; b++) {
      const z = at(b);
      for (let a = a0; a <= a1; a++) {
        const x = at(a);
        const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2));
        const ex = x - x0 - dx * t, ez = z - z0 - dz * t;
        const q = ex * ex + ez * ez;
        if (q > r * r) continue;
        const v = enc(Math.sqrt(q) - half, lo, hi);
        const k = (b * RES + a) * 4 + ch;
        if (v < d[k]) d[k] = v;
      }
    }
  };
  for (const e of plan.edges) {
    const A = plan.nodes[e.a], B = plan.nodes[e.b];
    segment(0, A.x, A.z, B.x, B.z, e.half, 10, ROAD[0], ROAD[1]);
  }
  for (let v = -MAP; v < MAP; v += 14) {
    segment(1, v, plan.riverZ(v), v + 14, plan.riverZ(v + 14), plan.riverHalf, 10, ICE[0], ICE[1]);
    segment(3, plan.railX(v), v, plan.railX(v + 14), v + 14, 2.1, 6, PATH[0], PATH[1]);
  }
  for (const p of plan.parks) {
    for (const line of p.paths) for (let k = 0; k < line.length - 1; k++) segment(2, line[k][0], line[k][1], line[k + 1][0], line[k + 1][1], 1.1, 6, PATH[0], PATH[1]);
    const w = p.pond;
    if (!w) continue;
    for (let b = ix(w.z - w.rz - 12); b <= ix(w.z + w.rz + 12); b++)
      for (let a = ix(w.x - w.rx - 12); a <= ix(w.x + w.rx + 12); a++) {
        const x = at(a) - w.x, z = at(b) - w.z;
        const ang = Math.atan2(z, x);
        const q = Math.hypot(x / w.rx, z / w.rz) * (1 + 0.09 * Math.sin(ang * 3 + w.x));
        const k = (b * RES + a) * 4 + 1;
        d[k] = Math.min(d[k], enc((q - 1) * Math.min(w.rx, w.rz), ICE[0], ICE[1]));
      }
  }
  const t = new THREE.DataTexture(d, RES, RES, THREE.RGBAFormat);
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Hills behind the forest; the town itself is flat. */
export function hillAt(x: number, z: number): number {
  const q = Math.max(Math.abs(x), Math.abs(z));
  const r = Math.hypot(x, z);
  const k = Math.max(0, Math.min(1, (Math.max(q, r * 0.86) - CITY_HALF - 80) / 420));
  if (k <= 0) return 0;
  const lump = 0.62 + 0.24 * Math.sin(x * 0.0091 + 1.3) * Math.sin(z * 0.0083 - 0.4) + 0.2 * Math.sin(x * 0.021 - z * 0.017);
  // the mansions look up at the highest ones
  return k * k * (3 - 2 * k) * (z < 0 ? 105 : 74) * lump;
}

export interface Ground {
  mesh: THREE.Mesh;
  /** Paint the light of awake houses: call `dab` for each, then `flush`. */
  glow: GlowMap;
  dispose(): void;
}

export class GlowMap {
  readonly texture: THREE.DataTexture;
  private sum = new Float32Array(GLOW_RES * GLOW_RES * 3);
  private bytes = new Uint8Array(GLOW_RES * GLOW_RES * 4);
  private dirty = false;
  constructor() {
    this.texture = new THREE.DataTexture(this.bytes, GLOW_RES, GLOW_RES, THREE.RGBAFormat);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
  }
  /** Add (or take away, with negative amounts) a soft spot of light. */
  dab(x: number, z: number, radius: number, r: number, g: number, b: number) {
    const cell = (GLOW_HALF * 2) / GLOW_RES;
    const cx = (x + GLOW_HALF) / cell - 0.5, cz = (z + GLOW_HALF) / cell - 0.5;
    const n = radius / cell;
    for (let j = Math.max(0, Math.ceil(cz - n)); j <= Math.min(GLOW_RES - 1, cz + n); j++)
      for (let i = Math.max(0, Math.ceil(cx - n)); i <= Math.min(GLOW_RES - 1, cx + n); i++) {
        const q = 1 - ((i - cx) ** 2 + (j - cz) ** 2) / (n * n);
        if (q <= 0) continue;
        const w = q * q;
        const k = j * GLOW_RES + i;
        this.sum[k * 3] += r * w;
        this.sum[k * 3 + 1] += g * w;
        this.sum[k * 3 + 2] += b * w;
        for (let c = 0; c < 3; c++) this.bytes[k * 4 + c] = Math.max(0, Math.min(255, this.sum[k * 3 + c] * 128));
        this.dirty = true;
      }
  }
  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    this.texture.needsUpdate = true;
  }
}

export function createGround(plan: Plan): Ground {
  // fine in the middle, coarse in the hills
  const line: number[] = [];
  for (let v = -1100; v < -520; v += 58) line.push(v);
  for (let v = -520; v < 520; v += 104) line.push(v);
  for (let v = 520; v <= 1101; v += 58) line.push(v);
  const n = line.length;
  const pos = new Float32Array(n * n * 3);
  const idx: number[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      pos.set([line[i], hillAt(line[i], line[j]), line[j]], (j * n + i) * 3);
      if (i < n - 1 && j < n - 1) {
        const a = j * n + i;
        idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const map = drawMap(plan);
  const glow = new GlowMap();
  const mat = createSnowMaterial({ edgeRadius: 1080 });
  const prev = mat.onBeforeCompile;
  const uniforms = { uTown: { value: map }, uTownGlow: { value: glow.texture }, uTownNoise: { value: getNoiseTexture() } };
  mat.onBeforeCompile = (s, renderer) => {
    prev.call(mat, s, renderer);
    Object.assign(s.uniforms, uniforms);
    // the snow keeps its glints off whatever we say is bare
    const bare = /float snowBare\b/.test(s.fragmentShader);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vTownAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTownAt = (modelMatrix * vec4(transformed, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
varying vec2 vTownAt;
uniform sampler2D uTown;
uniform sampler2D uTownGlow;
uniform sampler2D uTownNoise;
float townRough = -1.0;
vec2 townSlope = vec2(0.0);
vec4 townMap(vec2 p) { return texture2D(uTown, p / ${(MAP * 2).toFixed(1)} + 0.5); }
/** A wheel track: 1 in the middle of the line at distance d. */
float townTrack(float d, float at, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(d - at)); }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
{
  vec4 m = townMap(vTownAt);
  float road = m.r * 16.0 - 6.0;
  float ice = m.g * 24.0 - 14.0;
  float path = m.b * 8.0 - 2.0;
  float rail = m.a * 8.0 - 2.0;
  float far = length(vViewPosition);
  float aa = 0.06 + far * 0.0016;
  vec4 nA = texture2D(uTownNoise, vTownAt * 0.043);
  vec4 nB = texture2D(uTownNoise, vTownAt.yx * 0.19);
  float bareTown = 0.0;
  vec2 e = vec2(1.4, 0.0);
  // ---- the frozen river and the ponds
  if (ice < 6.0) {
    vec2 g = vec2(townMap(vTownAt + e.xy).g - townMap(vTownAt - e.xy).g, townMap(vTownAt + e.yx).g - townMap(vTownAt - e.yx).g) * 8.6;
    float on = 1.0 - smoothstep(-aa, aa, ice);
    // the bank falls away towards the ice
    float bank = smoothstep(4.5, 1.2, ice) * smoothstep(-0.6, 0.6, ice);
    townSlope -= g * bank * 1.15;
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.74, 0.96), smoothstep(1.6, 0.0, ice) * (1.0 - on) * 0.75);
    float drift = smoothstep(0.5, 0.64, nA.r * 0.7 + nB.g * 0.3 + smoothstep(-3.5, 0.0, ice) * 0.22);
    float crack = smoothstep(0.022, 0.004, abs(nA.g - 0.5)) + 0.6 * smoothstep(0.03, 0.006, abs(nB.b - 0.47));
    vec3 deep = mix(vec3(0.035, 0.12, 0.19), vec3(0.09, 0.25, 0.33), nA.b);
    vec3 frozen = mix(deep + crack * vec3(0.16, 0.22, 0.25), vec3(0.42, 0.52, 0.68), drift);
    diffuseColor.rgb = mix(diffuseColor.rgb, frozen, on);
    bareTown = max(bareTown, on * (1.0 - drift));
    townRough = mix(townRough, mix(0.16, 0.7, drift), on);
  }
  // ---- park paths and the railway bed
  float trod = (1.0 - smoothstep(-0.35 - aa, 0.35 + aa, path + (nB.r - 0.5) * 1.2));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.31, 0.31) * (0.75 + 0.5 * nB.g), trod * 0.62);
  float bed = 1.0 - smoothstep(-0.2 - aa, 0.5 + aa, rail + (nB.g - 0.5) * 0.9);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.19, 0.21) * (0.6 + 0.8 * nB.r), bed * 0.8);
  bareTown = max(bareTown, max(trod * 0.6, bed * 0.8));
  // ---- roads
  if (road < 5.0) {
    vec2 g = vec2(townMap(vTownAt + e.xy).r - townMap(vTownAt - e.xy).r, townMap(vTownAt + e.yx).r - townMap(vTownAt - e.yx).r) * 5.7;
    float edge = road + (nA.r - 0.5) * 0.9 + (nB.r - 0.5) * 0.35;
    float on = 1.0 - smoothstep(-0.35 - aa, -0.1 + aa, edge);
    float walk = smoothstep(0.55, 0.9, edge) * (1.0 - smoothstep(1.9, 2.5, edge));
    float wob = (nA.g - 0.5) * 0.22;
    // four wheels wide on a street, six on an avenue
    float lines = max(max(townTrack(road, -1.2 + wob, 0.3, aa), townTrack(road, -2.75 + wob, 0.32, aa)), max(townTrack(road, -3.9 - wob, 0.24, aa) * 0.7, townTrack(road, -5.2 + wob, 0.3, aa)));
    lines *= 0.45 + 0.4 * smoothstep(0.3, 0.65, nA.b);
    vec3 packed = mix(vec3(0.2, 0.225, 0.3), vec3(0.33, 0.37, 0.47), nA.b * 0.6 + nB.g * 0.4);
    vec3 slush = vec3(0.15, 0.145, 0.16);
    vec3 wet = vec3(0.085, 0.095, 0.135);
    vec3 col = mix(packed, slush, smoothstep(0.42, 0.7, nB.r) * 0.55 * smoothstep(-0.3, -1.4, road));
    col = mix(col, wet, clamp(lines, 0.0, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, col, on);
    townRough = mix(townRough, mix(0.62, 0.3, clamp(lines, 0.0, 1.0)), on);
    bareTown = max(bareTown, on);
    // trodden pavement, then the bank the plough threw up: lit on one side, blue on the other
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.35, 0.42) * (0.8 + 0.4 * nB.g), walk * 0.6);
    float ridge = (edge - 0.15) / 0.62;
    float bump = exp(-ridge * ridge);
    townSlope += g * (ridge * bump) * 1.7 * (1.0 - on * 0.6);
    diffuseColor.rgb *= 1.0 + 0.28 * bump * (1.0 - on);
  }
  ${bare ? 'snowBare = max(snowBare, bareTown);' : ''}
}
#include <roughnessmap_fragment>
if (townRough > 0.0) roughnessFactor = townRough;`,
      )
      .replace(
        '#include <clearcoat_normal_fragment_begin>',
        /* glsl */ `normal = normalize(normal + (viewMatrix * vec4(townSlope.x, 0.0, townSlope.y, 0.0)).xyz);
#include <clearcoat_normal_fragment_begin>`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `{
  vec3 lamps = texture2D(uTownGlow, vTownAt / ${(GLOW_HALF * 2).toFixed(1)} + 0.5).rgb * 2.0;
  outgoingLight += lamps * (diffuseColor.rgb * 0.95 + 0.03);
}
#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'night-ground';
  mat.name = 'night-ground';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'night-ground';
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return {
    mesh,
    glow,
    dispose() {
      geo.dispose();
      mat.dispose();
      map.dispose();
      glow.texture.dispose();
    },
  };
}

/** Rails and sleepers, the crossings' stripes: flat things, two small meshes. */
export function createRails(plan: Plan, plain: THREE.Material): THREE.Mesh {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  const quad = (p: [number, number, number][], n: [number, number, number], c: THREE.Color) => {
    const b = pos.length / 3;
    for (const q of p) {
      pos.push(...q);
      nor.push(...n);
      col.push(c.r, c.g, c.b);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const wood = new THREE.Color(0x54443c), steel = new THREE.Color(0xaab4c8), dark = new THREE.Color(0x4a5064);
  for (let z = -660; z < 660; z += 1.25) {
    const x = plan.railX(z), s = plan.railX(z + 1.25);
    const river = Math.abs(z - plan.riverZ(x)) < plan.riverHalf + 1.5;
    const y = river ? 0.35 : 0.1;
    quad([[x - 1.4, y, z], [x - 1.4, y, z + 0.42], [x + 1.4, y, z + 0.42], [x + 1.4, y, z]], [0, 1, 0], wood);
    for (const o of [-0.75, 0.75]) {
      const h = y + 0.17;
      quad([[x + o - 0.07, h, z], [s + o - 0.07, h, z + 1.25], [s + o + 0.07, h, z + 1.25], [x + o + 0.07, h, z]], [0, 1, 0], steel);
      // one flank each is enough: nobody sees a rail from both sides
      if (o > 0) quad([[x + o - 0.07, y, z], [s + o - 0.07, y, z + 1.25], [s + o - 0.07, h, z + 1.25], [x + o - 0.07, h, z]], [-1, 0, 0], dark);
      else quad([[x + o + 0.07, h, z], [s + o + 0.07, h, z + 1.25], [s + o + 0.07, y, z + 1.25], [x + o + 0.07, y, z]], [1, 0, 0], dark);
    }
  }
  // zebra crossings, half worn away
  const white = new THREE.Color(0xe8edf6);
  for (const c of plan.spots) {
    if (c.kind !== 'crossing') continue;
    const sin = Math.sin(c.rot), cos = Math.cos(c.rot);
    for (let o = -c.s + 0.9; o < c.s - 0.4; o += 1.15) {
      const P = (a: number, l: number): [number, number, number] => [c.x + cos * a + sin * l, 0.05, c.z - sin * a + cos * l];
      quad([P(o, -1.3), P(o, 1.3), P(o + 0.55, 1.3), P(o + 0.55, -1.3)], [0, 1, 0], white);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, plain);
  m.name = 'night-rails';
  m.receiveShadow = true;
  return m;
}
