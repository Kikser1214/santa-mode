/**
 * Everything beyond the last lamp post: eroded mountains in layers, the forest, and what people have put up out there.
 *
 * Models: art/far_*.py. The mountains are one mesh whose vertex colour is data (snow, openness, tint); the house snow
 * material draws them, with rock added where the snow does not hold. The forest is one material: whatever is painted
 * white thaws in summer, and the tops sway.
 */
import * as THREE from 'three';
import type { Vent } from '../../core/model';
import { createRng } from '../../core/rng';
import { materialTime, model, parts, surface } from '../../models';
import { getNoiseTexture } from '../../render/noise';
import { createSnowMaterial, snowShared } from '../../render/snow';
import { createGlowSprite, createLightCone } from '../../render';
import { LAKE } from './world-land';

/** Files in public/models this part needs. */
export const FAR_MODELS = ['far_mountains', 'far_trees', 'far_sights'] as const;

const TAU = Math.PI * 2;
/** The town's own terrain is a square of this half size; the range takes over at its edge. */
const EDGE = 150;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface FarOptions {
  heightAt(x: number, z: number): number;
  seed: number;
  /** True if a thing of radius r may stand at (x, z). Trees inside the town's square ask it. */
  free?(x: number, z: number, r: number): boolean;
}

export interface Far {
  root: THREE.Group;
  vents: Vent[];
  update(dt: number, t: number): void;
}

// ------------------------------------------------------------------ shadows for free

/** Draw a mesh only into the shadow map: in the picture itself it costs no triangles. */
export function shadowOnly<T extends THREE.Mesh>(mesh: T): T {
  mesh.material = (shadowMat ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  const inst = mesh as unknown as THREE.InstancedMesh;
  if (inst.isInstancedMesh) {
    const n = inst.count;
    inst.count = 0;
    mesh.onBeforeShadow = () => void (inst.count = n);
    mesh.onAfterShadow = () => void (inst.count = 0);
  } else {
    mesh.geometry.setDrawRange(0, 0);
    mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, Infinity);
    mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, 0);
  }
  return mesh;
}
let shadowMat: THREE.MeshBasicMaterial | null = null;

// ------------------------------------------------------------------ moving models

/** Blender (x, y, z) -> game. */
export const fromBlender = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

const extraCache = new Map<string, Record<string, unknown>>();
/** Groups of `n` numbers from a custom property the art script left on a node. */
export function tuples(file: string, node: string, key: string, n: number): number[][] {
  const id = `${file}/${node}`;
  let ex = extraCache.get(id);
  if (!ex) {
    ex = {};
    model(file, node).traverse((o) => Object.assign(ex!, o.userData));
    extraCache.set(id, ex);
  }
  const v = ex[key];
  const a = Array.isArray(v) ? (v as number[]) : typeof v === 'number' ? [v] : [];
  const out: number[][] = [];
  for (let i = 0; i + n <= a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}

interface Piece {
  g: THREE.BufferGeometry;
  m: THREE.Matrix4;
  bone: number;
  /** Multiplies the paint. */
  k: number;
  cast: boolean;
}

const GLOW: Record<string, number> = { T_glow1: 1.5 / 8, T_glow3: 3 / 8, T_glow8: 1 };

/**
 * A whole cast of moving things for the price of one: every piece hangs on a bone, pieces of one material are one
 * skinned mesh, all the glows share one material and all the shadows are one extra mesh. Move the bones, that is all.
 */
export class Puppets {
  readonly root = new THREE.Group();
  private readonly bones: THREE.Bone[] = [];
  private readonly casters: Piece[] = [];
  private readonly buckets = new Map<THREE.Material, Piece[]>();

  constructor(name: string) {
    this.root.name = name;
  }

  bone(parent?: THREE.Object3D, x = 0, y = 0, z = 0, yaw = 0): THREE.Bone {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    b.rotation.order = 'YXZ';
    b.rotation.y = yaw;
    (parent ?? this.root).add(b);
    this.bones.push(b);
    return b;
  }

  put(file: string, node: string, bone: THREE.Bone, cast = true): this {
    for (const p of parts(file, node)) this.geometry(p.geometry, p.material, bone, cast);
    return this;
  }

  geometry(g: THREE.BufferGeometry, material: THREE.Material, bone: THREE.Bone, cast = true): this {
    const k = GLOW[material.name];
    const mat = k === undefined ? material : (surface('glow8') as THREE.Material);
    if (!this.buckets.has(mat)) this.buckets.set(mat, []);
    this.buckets.get(mat)!.push({ g, m: new THREE.Matrix4(), bone: this.bones.indexOf(bone), k: k ?? 1, cast });
    return this;
  }

  /** A plain shape that only throws a shadow, in place of a detailed piece that does not. */
  shade(g: THREE.BufferGeometry, bone: THREE.Bone): this {
    this.casters.push({ g, m: new THREE.Matrix4(), bone: this.bones.indexOf(bone), k: 1, cast: true });
    return this;
  }

  build(): THREE.Group {
    const skeleton = new THREE.Skeleton(
      this.bones,
      this.bones.map(() => new THREE.Matrix4()),
    );
    const add = (geo: THREE.BufferGeometry, material: THREE.Material, name: string) => {
      const mesh = new THREE.SkinnedMesh(geo, material);
      mesh.name = `${this.root.name}:${name}`;
      mesh.frustumCulled = false;
      mesh.bind(skeleton, new THREE.Matrix4());
      this.root.add(mesh);
      return mesh;
    };
    const solid: Piece[] = [...this.casters];
    for (const [material, items] of this.buckets) {
      const lit = !material.userData.noShadow;
      const mesh = add(merge(items, true), material, material.name);
      mesh.castShadow = false;
      mesh.receiveShadow = lit;
      if (lit) solid.push(...items.filter((i) => i.cast));
    }
    if (solid.length) shadowOnly(add(merge(solid, false), new THREE.MeshBasicMaterial(), 'shadow'));
    this.buckets.clear();
    return this.root;
  }
}

function merge(items: Piece[], full: boolean): THREE.BufferGeometry {
  let nv = 0;
  let ni = 0;
  let uvs = false;
  for (const { g } of items) {
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
    uvs ||= !!g.attributes.uv;
  }
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(full ? nv * 3 : 0);
  const col = new Float32Array(full ? nv * 3 : 0);
  const uv = new Float32Array(full && uvs ? nv * 2 : 0);
  const si = new Uint16Array(nv * 4);
  const sw = new Float32Array(nv * 4);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  let vo = 0;
  let io = 0;
  for (const { g, m, bone, k } of items) {
    const P = g.attributes.position;
    if (full && !g.attributes.normal) g.computeVertexNormals();
    const N = g.attributes.normal;
    const C = g.attributes.color;
    const U = g.attributes.uv;
    nm.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      const j = vo + i;
      v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(pos, j * 3);
      si[j * 4] = bone;
      sw[j * 4] = 1;
      if (!full) continue;
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(nor, j * 3);
      col[j * 3] = (C ? C.getX(i) : 1) * k;
      col[j * 3 + 1] = (C ? C.getY(i) : 1) * k;
      col[j * 3 + 2] = (C ? C.getZ(i) : 1) * k;
      if (uvs && U) {
        uv[j * 2] = U.getX(i);
        uv[j * 2 + 1] = U.getY(i);
      }
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + vo;
    else for (let i = 0; i < P.count; i++) idx[io++] = vo + i;
    vo += P.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (full) {
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (uvs) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// ------------------------------------------------------------------ mountains

function rangeMaterial(): THREE.MeshStandardMaterial {
  const m = createSnowMaterial({ color: 0xf2f6fc, sparkle: 0.5 });
  m.name = 'far-range';
  m.vertexColors = true;
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.fragmentShader = s.fragmentShader
      // up on the peaks summer is a rumour
      .replace(/uSnowMelt/g, 'mtMelt')
      .replace('uniform float mtMelt;', 'uniform float uSnowMelt;')
      .replace('void main() {', 'void main() {\nfloat mtMelt = uSnowMelt * (1.0 - 0.92 * smoothstep(26.0, 62.0, vSnowWorld.y));')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
vec3 mtData = vColor.rgb;
diffuseColor.rgb *= mix(vec3(0.6, 0.7, 0.9), vec3(1.16), smoothstep(0.1, 0.7, mtData.g));`,
      )
      .replace(
        'diffuseColor.rgb *= mix(uSnowAlbedo, vec3(1.0), snowBare);',
        /* glsl */ `diffuseColor.rgb *= mix(uSnowAlbedo, vec3(1.0), snowBare);
vec3 mtP = vSnowWorld;
vec4 mtA = texture2D(uSnowNoise, vec2(mtP.x + mtP.z * 0.35, mtP.y * 1.3 + mtP.z * 0.8) * 0.0131);
vec4 mtB = texture2D(uSnowNoise, vec2(mtP.x * 0.8 - mtP.z * 0.6, mtP.y * 0.8 + mtP.x * 0.3) * 0.047);
vec3 mtC = texture2D(uSnowRelief, vec2(mtP.x + mtP.z * 0.7, mtP.y * 0.62 - mtP.z * 0.3) * 0.021).rgb * 2.0 - 1.0;
vec3 mtD = texture2D(uSnowRelief, vec2(mtP.x * 0.7 - mtP.z, mtP.y * 0.8 + mtP.x * 0.2) * 0.061).rgb * 2.0 - 1.0;
// the edge of the snow follows ledges and cracks, not triangles
float mtSnow = mtData.r + 0.1 + (mtA.g - 0.5) * 0.34 + (mtB.g - 0.5) * 0.3 + mtC.y * 0.12 + mtD.x * 0.07 - 0.28 * mtMelt;
float mtRock = 1.0 - smoothstep(0.36, 0.5, mtSnow);
float mtBand = 0.5 + 0.5 * sin(mtP.y * 0.62 + mtA.r * 9.0 + mtData.b * 5.0);
vec3 mtStone = mix(vec3(0.17, 0.25, 0.47), vec3(0.33, 0.31, 0.52), smoothstep(0.3, 0.75, mtData.b * 0.6 + mtA.b * 0.4));
mtStone *= 0.66 + 0.4 * mtBand * mtB.r + 0.5 * mtB.g;
mtStone *= mix(0.5, 1.25, mtData.g);
diffuseColor.rgb = mix(diffuseColor.rgb, mtStone, mtRock);
snowBare = max(snowBare, mtRock);
snowSlope = mix(snowSlope, mtC.xy * 1.25 + mtD.xy * 0.7, mtRock);`,
      )
      .replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
#ifdef FOG_EXP2
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * fogLight, 0.34 * smoothstep(230.0, 560.0, length(vFogRay)));
#endif`,
      );
  };
  m.customProgramCacheKey = () => 'far-range';
  return m;
}

/** The range as a few meshes round the compass, so what is behind the camera costs nothing. */
function buildRange(heightAt: FarOptions['heightAt']): THREE.Group {
  const root = new THREE.Group();
  root.name = 'mountains';
  const src = parts('far_mountains', 'range')[0].geometry;
  const pos = src.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const e = Math.max(Math.abs(x), Math.abs(z));
    if (e > EDGE + 40) continue;
    const g = heightAt(x, z);
    pos.setY(i, e < EDGE ? g - 0.25 - (EDGE - e) * 0.5 : g + (pos.getY(i) - g) * smooth(EDGE, EDGE + 38, e) - 0.25 * (1 - smooth(EDGE, EDGE + 6, e)));
  }
  src.computeVertexNormals();
  const material = rangeMaterial();
  const idx = src.index!.array;
  const S = 5;
  const lists: number[][] = Array.from({ length: S }, () => []);
  for (let i = 0; i < idx.length; i += 3) {
    const x = pos.getX(idx[i]);
    const z = pos.getZ(idx[i]);
    lists[Math.floor(((Math.atan2(x, -z) / TAU + 1 + 0.5 / S) % 1) * S)].push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const v = new THREE.Vector3();
  for (const l of lists) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', pos);
    g.setAttribute('normal', src.attributes.normal);
    g.setAttribute('color', src.attributes.color);
    g.setIndex(l);
    const box = new THREE.Box3();
    for (const i of l) box.expandByPoint(v.fromBufferAttribute(pos, i));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    g.boundingBox = box;
    const mesh = new THREE.Mesh(g, material);
    mesh.name = 'mountains';
    mesh.castShadow = mesh.receiveShadow = false;
    root.add(mesh);
  }
  return root;
}

// ------------------------------------------------------------------ forest

/** Vertex-painted trees: white is snow (and thaws), the higher up the more it sways. */
function forestMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, envMapIntensity: 0.7 });
  m.name = 'far-forest';
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = materialTime;
    s.uniforms.uSnowMelt = snowShared.uSnowMelt;
    s.uniforms.uSnowAlbedo = snowShared.uSnowAlbedo;
    s.uniforms.uSnowDeep = snowShared.uSnowDeep;
    s.uniforms.uSnowNoise = { value: getNoiseTexture() };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vTreeAt;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec3 treeAt = vec3(0.0);
#ifdef USE_INSTANCING
  treeAt = instanceMatrix[3].xyz;
#endif
float treeK = max(transformed.y, 0.0) * 0.11;
float treeP = treeAt.x * 0.07 + treeAt.z * 0.05;
transformed.x += treeK * treeK * (0.10 * sin(uTime * 0.9 + treeP * 6.0) + 0.05 * sin(uTime * 2.3 + treeAt.x) + 0.08 * sin(uTime * 0.23 + treeP));
transformed.z += treeK * treeK * 0.08 * sin(uTime * 0.7 + treeP * 5.0 + 1.7);
vTreeAt = treeAt * 0.37 + transformed;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTreeAt;\nuniform float uSnowMelt;\nuniform vec3 uSnowAlbedo;\nuniform vec3 uSnowDeep;\nuniform sampler2D uSnowNoise;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
float treeSnow = smoothstep(0.16, 0.34, min(vColor.r, vColor.g));
{
  float n = texture2D(uSnowNoise, vTreeAt.xz * 0.11 + vTreeAt.y * vec2(0.07, 0.13)).b;
  float gone = smoothstep(n - 0.12, n + 0.12, uSnowMelt * 1.25 - 0.12);
  vec3 needles = mix(vec3(0.02, 0.11, 0.055), vec3(0.07, 0.24, 0.09), n) * (0.6 + 0.6 * vColor.g);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * uSnowAlbedo * 1.3, needles, gone), treeSnow);
  treeSnow *= 1.0 - gone;
}`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uSnowDeep * uSnowAlbedo * (0.14 * treeSnow + 0.02);');
  };
  m.customProgramCacheKey = () => 'far-forest';
  return m;
}

/** Trees by the armful: `spots` are [x, y, z, scale, stretch, yaw, tint]. */
type Spot = [number, number, number, number, number, number, number];

function stand(geometry: THREE.BufferGeometry, material: THREE.Material, spots: Spot[], name: string): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  mesh.name = name;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  spots.forEach(([x, y, z, s, k, yaw, tint], i) => {
    q.setFromEuler(e.set(0.05 * Math.sin(yaw * 7), yaw, 0.05 * Math.cos(yaw * 5)));
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * k, s)));
    mesh.setColorAt(i, c.setRGB(tint, tint * (0.98 + 0.05 * Math.sin(yaw * 3)), tint));
  });
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

function buildForest(o: FarOptions, keep: readonly [number, number, number][], eyes: [number, number, number][]): THREE.Group {
  const root = new THREE.Group();
  root.name = 'pines';
  const rng = createRng(o.seed * 131 + 7);
  const material = forestMaterial();
  const geo = (node: string) => {
    const g = parts('far_trees', node)[0].geometry;
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  };
  const near: Record<string, Spot[]> = { spruce: [], fir: [], spire: [], young: [], bent: [], dead: [], stump: [] };
  const FAR = ['spruce_far', 'fir_far', 'spire_far'];
  const SECT = 4;
  const far: Spot[][] = Array.from({ length: FAR.length * SECT }, () => []);
  const shade: Spot[] = [];
  const free = o.free ?? (() => true);
  const all: [number, number, number][] = [];
  const kept = (x: number, z: number) => keep.some((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 < p[2] ** 2);
  const clear = (x: number, z: number, d: number) => all.every((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 > (d + p[2]) ** 2 * 0.25);
  // drifts of forest with clearings between them; never quite the same density twice
  const wood = (x: number, z: number) =>
    0.5 + 0.28 * Math.sin(x * 0.047 + 1.3) * Math.cos(z * 0.053 - 0.6) + 0.2 * Math.sin(x * 0.021 - z * 0.026 + 2.1) + 0.12 * Math.sin(x * 0.11 + z * 0.09);
  const put = (x: number, y: number, z: number, shape: number, s: number) => {
    const k = Math.floor(((Math.atan2(x, -z) / TAU + 1 + 0.5 / SECT) % 1) * SECT);
    far[k * FAR.length + shape].push([x, y - 0.2, z, s, rng.range(0.88, 1.2), rng.range(0, TAU), rng.range(0.82, 1.08)]);
  };
  // inside the town's square
  for (let guard = 0, n = 0; n < 335 && guard < 9000; guard++) {
    const a = rng.range(0, TAU);
    const r = 60 + Math.pow(rng(), 0.72) * 122;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.max(Math.abs(x), Math.abs(z)) > EDGE - 1 || (Math.abs(x) < 15 && z < -64)) continue;
    if (z > 40 && rng() < 0.5) continue; // behind the camera's back
    if (kept(x, z)) continue;
    if (rng() > smooth(0.42, 0.62, wood(x, z)) * (r < 84 ? 0.4 : 1)) continue;
    const closeUp = r < 90;
    if (!free(x, z, closeUp ? 2.6 : 2) || !clear(x, z, closeUp ? 5 : 4)) continue;
    const y = o.heightAt(x, z);
    const s = rng.range(0.72, 1.12) + 0.5 * smooth(84, 130, r) * rng();
    all.push([x, z, 4 * s]);
    n++;
    if (closeUp) {
      const pick = rng();
      const kind = pick < 0.3 ? 'spruce' : pick < 0.54 ? 'fir' : pick < 0.68 ? 'spire' : pick < 0.8 ? 'young' : pick < 0.87 ? 'bent' : pick < 0.93 ? 'dead' : 'stump';
      near[kind].push([x, y - 0.12, z, s * 0.92, rng.range(0.92, 1.12), rng.range(0, TAU), rng.range(0.88, 1.08)]);
      // somebody lives under every seventh one
      if (kind !== 'stump' && kind !== 'dead' && n % 7 === 0) eyes.push([x, y, z]);
      if (kind !== 'stump') shade.push([x, y, z, s * (kind === 'young' ? 0.42 : kind === 'dead' ? 0.4 : 0.95), 1, rng.range(0, TAU), 1]);
    } else {
      const shape = rng() < 0.45 ? 0 : rng() < 0.6 ? 1 : 2;
      put(x, y, z, shape, s);
      shade.push([x, y, z, s * 0.98, 1, rng.range(0, TAU), 1]);
    }
  }
  // and on up the foothills, where the mountain script found ground for them
  let list: number[] = [];
  model('far_mountains', 'range').traverse((n) => {
    if (Array.isArray(n.userData.trees)) list = n.userData.trees as number[];
  });
  for (let i = 0; i + 2 < list.length; i += 3) {
    const [x, y0, z] = [list[i], list[i + 1], list[i + 2]];
    // both cameras look north: the woods behind them are thinner
    if (kept(x, z) || rng() < (z > 40 ? 0.7 : z > -40 ? 0.5 : 0.2)) continue;
    const e = Math.max(Math.abs(x), Math.abs(z));
    const g = o.heightAt(x, z);
    put(x, g + (y0 - g) * smooth(EDGE, EDGE + 38, e) - 0.3, z, rng() < 0.5 ? 0 : rng() < 0.5 ? 1 : 2, rng.range(1.0, 1.7));
  }
  for (const [k, spots] of Object.entries(near)) if (spots.length) root.add(stand(geo(k), material, spots, 'pines'));
  far.forEach((spots, i) => {
    if (spots.length) root.add(stand(geo(FAR[i % FAR.length]), material, spots, 'pines'));
  });
  // one plain shape throws all their shadows
  const cone: number[] = [];
  for (const [y0, y1, r] of [
    [0.6, 4.4, 2.3],
    [3.0, 6.8, 1.75],
    [5.4, 9.2, 1.15],
  ])
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const b = ((i + 1) / 6) * TAU;
      cone.push(Math.cos(a) * r, y0, Math.sin(a) * r, 0, y1, 0, Math.cos(b) * r, y0, Math.sin(b) * r);
    }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(cone, 3));
  const proxy = shadowOnly(stand(pg, material, shade, 'pines-shadow'));
  root.add(proxy);
  return root;
}

// ------------------------------------------------------------------ what people have put up out there

const S = 'far_sights';
/** x, z, scale. All of them look towards the town. */
const LIGHTHOUSE = [-97, -112, 1.3] as const;
const WATERFALL = [-52, -122, 1.15] as const;
const CABINS: readonly (readonly [number, number, number])[] = [
  [-124, -70, 1.25], [-107, -84, 1.1], [32, -133, 1.2], [118, -78, 1.25], [131, -58, 1.15], [112, 62, 1.2], [-116, 52, 1.2],
];
/** Bottom and top station of the lift. */
const LIFT = { from: [66, -90], to: [104, -196], pylons: 5 } as const;
const HUT = { x: 44, z: 70, yaw: 0.25 } as const;
const PIER = { x: 28.6, z: 55.6 } as const;

/** Circles no tree may stand in. */
function clearings(): [number, number, number][] {
  const out: [number, number, number][] = [[LIGHTHOUSE[0], LIGHTHOUSE[1], 11], [LIGHTHOUSE[0] * 0.9, LIGHTHOUSE[1] * 0.9, 9], [WATERFALL[0], WATERFALL[1], 15], [WATERFALL[0] * 0.86, WATERFALL[1] * 0.86, 11]];
  for (const [x, z] of CABINS) out.push([x, z, 7], [x * 0.93, z * 0.93, 7]);
  for (let i = 0; i <= 20; i++) out.push([LIFT.from[0] + ((LIFT.to[0] - LIFT.from[0]) * i) / 20, LIFT.from[1] + ((LIFT.to[1] - LIFT.from[1]) * i) / 20, i === 0 ? 8 : 5.5]);
  return out;
}

/** A thin dark box along a list of points. */
function wire(pts: THREE.Vector3[], r: number, color: number): THREE.BufferGeometry {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), pts.length * 2, r, 3, false).toNonIndexed();
  const c = new THREE.Color(color);
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < col.length; i += 3) c.toArray(col, i);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}

function buildSights(o: FarOptions, range: THREE.Group, eyes: [number, number, number][]): Far {
  const pup = new Puppets('sights');
  const root = new THREE.Group();
  root.name = 'sights';
  root.add(pup.root);
  const vents: Vent[] = [];
  const rng = createRng(o.seed * 977 + 3);
  // the ground out there: the town's own heights, or the nearest corners of the range
  const pos = (range.children[0] as THREE.Mesh).geometry.attributes.position;
  const ground = (x: number, z: number) => {
    if (Math.max(Math.abs(x), Math.abs(z)) < EDGE - 2) return o.heightAt(x, z);
    let w = 0;
    let h = 0;
    for (let i = 0; i < pos.count; i++) {
      const d = (pos.getX(i) - x) ** 2 + (pos.getZ(i) - z) ** 2;
      if (d > 81) continue;
      const k = 1 / (d + 0.3) ** 2;
      w += k;
      h += k * pos.getY(i);
    }
    return w ? h / w : o.heightAt(x, z);
  };
  const home = (x: number, z: number) => Math.atan2(-x, -z);
  const stand_ = (node: string, x: number, z: number, scale: number, yaw = home(x, z), cast = false, sink = 0.2) => {
    const b = pup.bone(undefined, x, ground(x, z) - sink, z, yaw);
    b.scale.setScalar(scale);
    pup.put(S, node, b, cast);
    return b;
  };
  const vent = (bone: THREE.Object3D, node: string, v: Omit<Vent, 'at'>) => {
    const [p] = tuples(S, node, 'smoke', 3);
    const a = new THREE.Object3D();
    a.position.copy(fromBlender(p[0], p[1], p[2]));
    bone.add(a);
    vents.push({ at: a, ...v });
  };

  // ---------------------------------------------------------------- the lighthouse, and its beam
  const light = stand_('lighthouse', LIGHTHOUSE[0], LIGHTHOUSE[1], LIGHTHOUSE[2], undefined, false, 0.6);
  vent(light, 'lighthouse', { size: 1.4, rise: 1.3, rate: 1.4, warm: 0.4 });
  const lampAt = fromBlender(...(tuples(S, 'lighthouse', 'lamp', 3)[0] as [number, number, number]));
  const turn = new THREE.Group();
  turn.position.copy(lampAt);
  light.add(turn);
  const beam = createLightCone({ color: 0xffe8b0, length: 74, radius: 7.5, startRadius: 0.5, intensity: 0.5, falloff: 1.5 });
  // the shader takes a power of (1 - v): keep v well under 1 (edge pixels overshoot) or the open end comes out as black specks
  const along_ = beam.geometry.attributes.uv;
  for (let i = 0; i < along_.count; i++) along_.setY(i, along_.getY(i) * 0.95);
  beam.rotation.set(0.07, 0, Math.PI / 2 - 0.05);
  turn.add(beam);
  const flare = createGlowSprite({ color: 0xffe0a0, size: 9, intensity: 1.0 });
  flare.position.copy(lampAt);
  light.add(flare);

  // ---------------------------------------------------------------- cabins, waterfall
  for (const [x, z, k] of CABINS) vent(stand_('cabin', x, z, k, home(x, z) + rng.range(-0.35, 0.35)), 'cabin', { size: 1.7, rise: 1.4, rate: 1.2, warm: 0.35 });
  stand_('waterfall', WATERFALL[0], WATERFALL[1], WATERFALL[2], home(WATERFALL[0], WATERFALL[1]) + 0.08, false, 3.2);

  // ---------------------------------------------------------------- the ski lift
  const [ax, az] = LIFT.from;
  const [bx, bz] = LIFT.to;
  const along = Math.atan2(bx - ax, bz - az);
  const K = 1.15;
  const wheels: THREE.Bone[] = [];
  const line: THREE.Vector3[] = [];
  const last = LIFT.pylons + 1;
  for (let i = 0; i <= last; i++) {
    const f = i / last;
    const x = ax + (bx - ax) * f;
    const z = az + (bz - az) * f;
    if (i === 0 || i === last) {
      const st = stand_('station', x, z, K, along + (i ? 0 : Math.PI), false, 0.3);
      const w = pup.bone(st, 0, 3.9, 1.2);
      pup.put(S, 'wheel', w, false);
      wheels.push(w);
      line.push(new THREE.Vector3(x, st.position.y + 3.95 * K, z));
    } else {
      const p = stand_('pylon', x, z, K, along);
      line.push(new THREE.Vector3(x, p.position.y + 8.25 * K, z));
    }
  }
  // the rope hangs a little between the pylons
  const rope: THREE.Vector3[] = [];
  for (let i = 0; i < line.length - 1; i++)
    for (let k = 0; k < 4; k++) {
      const f = k / 4;
      rope.push(line[i].clone().lerp(line[i + 1], f).setY(line[i].y + (line[i + 1].y - line[i].y) * f - 4 * f * (1 - f) * 1.1));
    }
  rope.push(line[line.length - 1]);
  const nx = Math.cos(along) * 1.7 * K;
  const nz = -Math.sin(along) * 1.7 * K;
  const still = pup.bone();
  for (const s of [-1, 1]) pup.geometry(wire(rope.map((p) => new THREE.Vector3(p.x + nx * s, p.y, p.z + nz * s)), 0.07, 0x3c4458), surface('plain')!, still, false);
  const cars: THREE.Bone[] = [];
  for (let i = 0; i < 9; i++) {
    const b = pup.bone();
    pup.geometry(tinted(parts(S, 'gondola'), [0xd8323c, 0xf0b030, 0x2f9ab8, 0x3a9a5a][i % 4]), surface('plain')!, b, false);
    for (const p of parts(S, 'gondola')) if (p.material.name !== 'T_plain') pup.geometry(p.geometry, p.material, b, false);
    b.scale.setScalar(K * 1.05);
    cars.push(b);
  }

  // ---------------------------------------------------------------- on the lake
  const lake = buildIce(o.seed);
  root.add(lake);
  const hut = pup.bone(undefined, HUT.x, LAKE.level, HUT.z, HUT.yaw);
  hut.scale.setScalar(1.25);
  pup.put(S, 'hut', hut);
  vent(hut, 'hut', { size: 0.9, rise: 1.2, rate: 1.4, warm: 0.4 });
  const hole = fromBlender(...(tuples(S, 'hut', 'hole', 3)[0] as [number, number, number]));
  const seal = pup.bone(hut, hole.x, -1.4, hole.z);
  pup.put(S, 'seal', seal, false);
  const pier = pup.bone(undefined, PIER.x, 0, PIER.z, Math.atan2(LAKE.x - PIER.x, LAKE.z - PIER.z));
  pup.put(S, 'pier', pier);
  const c = Math.cos(LAKE.rot);
  const s = Math.sin(LAKE.rot);
  for (let i = 0; i < 13; i++) {
    const th = (i / 13) * TAU + rng.range(-0.15, 0.15);
    const rr = rng.range(1.17, 1.27) * (1 + 0.13 * Math.sin(3 * th + 1) + 0.07 * Math.sin(5 * th + 2.2));
    const u = Math.cos(th) * rr * LAKE.a;
    const v = Math.sin(th) * rr * LAKE.b;
    const x = LAKE.x + u * c - v * s;
    const z = LAKE.z + u * s + v * c;
    if (Math.hypot(x - PIER.x, z - PIER.z) < 6 || (o.free && Math.hypot(x, z) < 57)) continue;
    stand_(i % 3 ? 'shards_a' : 'shards_b', x, z, rng.range(0.5, 1.05), rng.range(0, TAU), false);
  }

  // ---------------------------------------------------------------- eyes
  const ball = new THREE.IcosahedronGeometry(0.13, 0);
  ball.deleteAttribute('uv');
  const pairs = eyes.slice(0, 9).map(([x, y, z], i) => {
    const b = pup.bone(undefined, x, y + 0.75, z, home(x, z));
    for (const sx of [-0.24, 0.24]) {
      const g = ball.clone().translate(sx, 0, 1.5);
      const k = new THREE.Color([0xffc83a, 0x9dff6a, 0xff7a3a][i % 3]).multiplyScalar(0.6);
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let j = 0; j < col.length; j += 3) k.toArray(col, j);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      pup.geometry(g, surface('glow8')!, b, false);
    }
    return b;
  });

  pup.build();
  // ---------------------------------------------------------------- the clock
  const p0 = new THREE.Vector3();
  const curve = new THREE.CatmullRomCurve3(rope, false, 'centripetal');
  const LEN = curve.getLength();
  return {
    root,
    vents,
    update(_dt, t) {
      turn.rotation.y = -t * 0.55;
      flare.material.opacity = 0.7 + 0.3 * Math.sin(t * 3.1);
      // up on one side, round the wheel, down on the other
      cars.forEach((b, i) => {
        const u = ((t * 2.6) / (2 * LEN) + i / cars.length) % 1;
        const up = u < 0.5;
        const f = up ? u * 2 : 2 - u * 2;
        curve.getPointAt(Math.min(1, Math.max(0, f)), p0);
        // near the ends they swing over to the other side
        const e = Math.min(1, Math.min(f, 1 - f) * 26);
        const side = (up ? 1 : -1) * Math.sin((e * Math.PI) / 2);
        b.position.set(p0.x + nx * side, p0.y, p0.z + nz * side);
        b.rotation.set(0.05 * Math.sin(t * 1.1 + i), along, 0.07 * Math.sin(t * 0.9 + i * 2.1));
      });
      wheels.forEach((w) => (w.rotation.y = -t * 1.3));
      // the seal checks the market every eleven seconds or so
      const k = (t % 11) / 11;
      const out = smooth(0.1, 0.16, k) * (1 - smooth(0.52, 0.56, k));
      seal.position.y = -1.6 + 1.75 * out + 0.05 * Math.sin(t * 2) * out;
      seal.rotation.y = 0.9 * Math.sin(t * 0.9) * out;
      pairs.forEach((b, i) => {
        const q = (t * 0.23 + i * 0.37) % 1;
        const awake = Math.sin(t * 0.13 + i * 1.9) > -0.35 ? 1 : 0;
        b.scale.set(1, awake * (q > 0.94 || (q > 0.86 && q < 0.89) ? 0.05 : 1), 1);
        b.rotation.y = home(b.position.x, b.position.z) + 0.25 * Math.sin(t * 0.31 + i);
      });
    },
  };
}

/** The painted part of a model in another colour (the light paint stays light). */
function tinted(from: { geometry: THREE.BufferGeometry; material: THREE.Material }[], color: number): THREE.BufferGeometry {
  const src = from.find((p) => p.material.name === 'T_plain')!.geometry;
  const g = src.clone();
  const C = g.attributes.color;
  const c = new THREE.Color(color);
  for (let i = 0; i < C.count; i++) {
    const [r, gr, b] = [C.getX(i), C.getY(i), C.getZ(i)];
    // the lower half of the cabin was painted a flat grey of 0.72
    if (Math.abs(r - 0.72) < 0.02 && Math.abs(gr - 0.72) < 0.02 && Math.abs(b - 0.72) < 0.02) C.setXYZ(i, c.r, c.g, c.b);
  }
  return g;
}

// ------------------------------------------------------------------ the ice

function buildIce(seed: number): THREE.Mesh {
  const N = 1024;
  const r = createRng(seed + 505);
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d')!;
  const bg = g.createRadialGradient(N / 2, N / 2, 20, N / 2, N / 2, N * 0.52);
  bg.addColorStop(0, '#1f4f74');
  bg.addColorStop(0.55, '#3d7698');
  bg.addColorStop(1, '#a9cbe0');
  g.fillStyle = bg;
  g.fillRect(0, 0, N, N);
  const cloud = (x: number, y: number, rad: number, a: number, rgb = '226,242,255') => {
    const f = g.createRadialGradient(x, y, 0, x, y, rad);
    f.addColorStop(0, `rgba(${rgb},${a})`);
    f.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = f;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  for (let i = 0; i < 90; i++) cloud(r() * N, r() * N, 30 + r() * 130, 0.05 + r() * 0.1, r() < 0.4 ? '14,52,92' : '190,226,246');
  // cracks: a few long ones that fork, white on top and a blurred ghost of them deeper down
  const crack = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    const pts: [number, number][] = [[x, y]];
    for (let j = 0; j < len; j++) {
      a += (r() - 0.5) * 0.75;
      const st = 12 + r() * 22;
      x += Math.cos(a) * st;
      y += Math.sin(a) * st;
      pts.push([x, y]);
      if (depth < 3 && r() < 0.17) crack(x, y, a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.8), len * 0.5, w * 0.6, depth + 1);
    }
    for (const [dx, lw, col] of [[5, w * 5, 'rgba(180,225,250,0.13)'], [2.5, w * 2.2, 'rgba(205,238,255,0.22)'], [0, w, 'rgba(244,251,255,0.85)']] as const) {
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.beginPath();
      pts.forEach((p, j) => (j ? g.lineTo(p[0] + dx, p[1] + dx) : g.moveTo(p[0] + dx, p[1] + dx)));
      g.stroke();
    }
  };
  g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 6; i++) crack(N * (0.2 + 0.6 * r()), N * (0.2 + 0.6 * r()), r() * TAU, 22, 2.6, 0);
  // somebody practised figures of eight here
  g.strokeStyle = 'rgba(235,247,255,0.4)';
  g.lineWidth = 1.6;
  for (let i = 0; i < 9; i++)
    for (const k of [-1, 1]) {
      const q = 26 + r() * 34;
      g.beginPath();
      g.ellipse(N * 0.36 + k * q, N * 0.4 + r() * 60, q, q * 0.72, 0.4, r(), r() + TAU * 0.92);
      g.stroke();
    }
  // snow blown over it, thicker towards the rim
  for (let i = 0; i < 330; i++) {
    const a = r() * TAU;
    const d = N * (0.1 + 0.42 * Math.sqrt(r()));
    cloud(N / 2 + Math.cos(a) * d, N / 2 + Math.sin(a) * d, 18 + r() * 60, 0.1 + 0.55 * Math.max(0, d / N - 0.12), '240,247,255');
  }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const n = 64;
  const c = Math.cos(LAKE.rot);
  const s = Math.sin(LAKE.rot);
  const pos: number[] = [0, 0, 0];
  const uv: number[] = [0.5, 0.5];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * TAU;
    const rr = 1.13 * (1 + 0.13 * Math.sin(3 * th + 1) + 0.07 * Math.sin(5 * th + 2.2));
    const u = Math.cos(th) * rr * LAKE.a;
    const v = Math.sin(th) * rr * LAKE.b;
    pos.push(u * c - v * s, 0, u * s + v * c);
    uv.push(0.5 + (Math.cos(th) * rr) / 2.7, 0.5 + (Math.sin(th) * rr) / 2.7);
    idx.push(0, 1 + ((i + 1) % n), 1 + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.16, metalness: 0, envMapIntensity: 1.5 });
  mat.name = 'far-ice';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnowMelt = snowShared.uSnowMelt;
    sh.uniforms.uSnowDeep = snowShared.uSnowDeep;
    sh.uniforms.uSnowNoise = { value: getNoiseTexture() };
    sh.uniforms.uTime = materialTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIce;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIce = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vIce;\nuniform float uSnowMelt;\nuniform vec3 uSnowDeep;\nuniform float uTime;\nuniform sampler2D uSnowNoise;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
// in summer it opens up; the floe under the hut stays, nobody asks how
float iceN = texture2D(uSnowNoise, vIce.xz * 0.021).r * 0.6 + texture2D(uSnowNoise, vIce.xz * 0.06).g * 0.4;
float iceHut = smoothstep(9.0, 5.0, length(vIce.xz - vec2(${(HUT.x - LAKE.x).toFixed(1)}, ${(HUT.z - LAKE.z).toFixed(1)})));
float iceLine = uSnowMelt * 0.95 - iceHut;
float iceOpen = smoothstep(iceN - 0.015, iceN + 0.015, iceLine);
float iceRim = smoothstep(iceN - 0.07, iceN - 0.02, iceLine) * (1.0 - iceOpen);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 1.0), iceRim * 0.8);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.17, 0.25), iceOpen);
float iceWhite = smoothstep(0.35, 0.85, diffuseColor.r);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.75, iceWhite);')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec2 q = vIce.xz * 0.11;
  vec2 w = vec2(texture2D(uSnowNoise, q + uTime * 0.012).b, texture2D(uSnowNoise, q.yx - uTime * 0.01).b) - 0.5;
  normal = normalize(normal + (viewMatrix * vec4(w.x, 0.0, w.y, 0.0)).xyz * (0.03 + 0.22 * iceOpen));
}`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uSnowDeep * diffuseColor.rgb * 0.22 * (1.0 - iceOpen);');
  };
  mat.customProgramCacheKey = () => 'far-ice';
  const ice = new THREE.Mesh(geo, mat);
  ice.position.set(LAKE.x, LAKE.level, LAKE.z);
  ice.receiveShadow = true;
  ice.name = 'ice';
  return ice;
}

// ------------------------------------------------------------------ all of it

export function createFar(o: FarOptions): Far {
  const root = new THREE.Group();
  root.name = 'far';
  const range = buildRange(o.heightAt);
  const eyes: [number, number, number][] = [];
  root.add(range, buildForest(o, clearings(), eyes));
  const sights = buildSights(o, range, eyes);
  root.add(sights.root);
  return { root, vents: sights.vents, update: sights.update };
}
