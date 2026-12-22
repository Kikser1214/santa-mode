/**
 * World kit: what the land (base.ts, decor.ts, world-*.ts) is put together from.
 * Models come from art/world_*.py and art/pine.py; this file merges and instances them so a whole
 * town of clutter is a dozen draw calls.
 */
import * as THREE from 'three';
import { casterMesh, isCaster, mergeCasters, materialTime, model, parts } from '../../models';
import { createLightPools, lampShared } from '../../render';

export const PI = Math.PI;
export const TAU = Math.PI * 2;

/** Files in public/models the land needs. */
export const WORLD_MODELS = ['world_props', 'world_plots', 'world_tree', 'world_decor'] as const;

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Position + yaw + scale as a matrix. */
export function at(x: number, y: number, z: number, yaw = 0, s = 1, sy = s): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(s, sy, s));
}
const UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ extras written by the Blender scripts

const extraCache = new Map<string, Record<string, unknown>>();
/** Custom properties of a model node (art/lib/world.py `prop(..., pools=, smoke=, ...)`). Blender axes. */
export function extras(name: string, node: string): Record<string, unknown> {
  const key = `${name}/${node}`;
  let hit = extraCache.get(key);
  if (!hit) {
    hit = {};
    model(name, node).traverse((o) => Object.assign(hit!, o.userData));
    extraCache.set(key, hit);
  }
  return hit;
}
/** Groups of `n` numbers from a flat extras array. */
export function tuples(v: unknown, n: number): number[][] {
  const a = Array.isArray(v) ? (v as number[]) : [];
  const out: number[][] = [];
  for (let i = 0; i + n <= a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}
/** Blender (x, y, z) -> game. */
export const fromBlender = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

// ------------------------------------------------------------------ merged static geometry

interface Item {
  geo: THREE.BufferGeometry;
  m: THREE.Matrix4;
  tint?: THREE.Color;
}
interface Bucket {
  material: THREE.Material;
  layer: string;
  cast: boolean;
  items: Item[];
}
export interface PutOptions {
  /** Multiplies the vertex colours. */
  tint?: THREE.Color;
  /** Casts a shadow (default true). Flat things on the ground should not. */
  cast?: boolean;
  /** Meshes of one layer can be found again by name: `<layer>:<material>`. Default 'static'. */
  layer?: string;
}
export interface Pool {
  x: number;
  y?: number;
  z: number;
  radius: number;
  color: number;
  intensity: number;
}
export interface SmokeSpot {
  at: THREE.Vector3;
  size: number;
  rise: number;
}

/** Collects copies of model nodes and bakes them into one mesh per material. */
export class Batch {
  private buckets = new Map<string, Bucket>();
  readonly pools: Pool[] = [];
  readonly smoke: SmokeSpot[] = [];

  /** A copy of a model node at matrix `m`. Its pools of light and smoke spots come along. */
  put(name: string, node: string, m: THREE.Matrix4, o: PutOptions = {}): this {
    for (const p of parts(name, node)) this.geometry(p.geometry, p.material, m, o);
    const ex = extras(name, node);
    const s = m.getMaxScaleOnAxis();
    for (const [x, y, r, k, c] of tuples(ex.pools, 5)) {
      const p = fromBlender(x, y, 0).applyMatrix4(m);
      this.pools.push({ x: p.x, y: p.y, z: p.z, radius: r * s, color: c, intensity: k });
    }
    for (const [x, y, z, size, rise] of tuples(ex.smoke, 5)) this.smoke.push({ at: fromBlender(x, y, z).applyMatrix4(m), size: size * s, rise: rise * s });
    return this;
  }

  geometry(geo: THREE.BufferGeometry, material: THREE.Material, m: THREE.Matrix4, o: PutOptions = {}): this {
    const solid = !material.transparent && !material.userData.noShadow;
    const cast = solid && o.cast !== false;
    const layer = o.layer ?? 'static';
    const key = `${layer}|${material.uuid}|${cast ? 1 : 0}`;
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, (b = { material, layer, cast, items: [] }));
    b.items.push({ geo, m, tint: o.tint });
    return this;
  }

  /** One mesh per material (and per layer, and per casts / does not cast). */
  build(name: string): THREE.Group {
    const root = new THREE.Group();
    root.name = name;
    for (const b of this.buckets.values()) {
      const mesh = new THREE.Mesh(mergeItems(b.items).geo, b.material);
      mesh.name = `${b.layer}:${b.material.name}`;
      mesh.castShadow = b.cast;
      mesh.userData.cast = b.cast;
      mesh.receiveShadow = !b.material.transparent && !b.material.userData.noShadow;
      mesh.frustumCulled = false;
      root.add(mesh);
    }
    mergeCasters(root); // one shadow for all of it
    if (this.pools.length) {
      const pools = createLightPools(this.pools.map((p) => ({ x: p.x, y: p.y, z: p.z, radius: p.radius, color: p.color, intensity: p.intensity * 1.6 })));
      pools.onBeforeRender = () => (pools.material as THREE.MeshBasicMaterial).color.setScalar(lampShared.level);
      root.add(pools);
    }
    return root;
  }
}

/** Bake items into one geometry. `starts[i]` / `counts[i]` are the index range of item i. */
export function mergeItems(items: Item[]): { geo: THREE.BufferGeometry; starts: number[]; counts: number[] } {
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  let nv = 0;
  let ni = 0;
  let uvs = false;
  for (const it of items) {
    nv += it.geo.attributes.position.count;
    ni += it.geo.index ? it.geo.index.count : it.geo.attributes.position.count;
    uvs ||= !!it.geo.attributes.uv;
  }
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  const col = new Float32Array(nv * 3);
  const uv = uvs ? new Float32Array(nv * 2) : null;
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const starts: number[] = [];
  const counts: number[] = [];
  let vo = 0;
  let io = 0;
  items.forEach((it, k) => {
    const g = it.geo;
    const P = g.attributes.position as THREE.BufferAttribute;
    const N = g.attributes.normal as THREE.BufferAttribute | undefined;
    const C = g.attributes.color as THREE.BufferAttribute | undefined;
    const U = g.attributes.uv as THREE.BufferAttribute | undefined;
    const n = P.count;
    nm.getNormalMatrix(it.m);
    const tr = it.tint?.r ?? 1;
    const tg = it.tint?.g ?? 1;
    const tb = it.tint?.b ?? 1;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(it.m);
      pos[(vo + i) * 3] = v.x;
      pos[(vo + i) * 3 + 1] = v.y;
      pos[(vo + i) * 3 + 2] = v.z;
      if (N) {
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        nor[(vo + i) * 3] = v.x;
        nor[(vo + i) * 3 + 1] = v.y;
        nor[(vo + i) * 3 + 2] = v.z;
      } else nor[(vo + i) * 3 + 1] = 1;
      col[(vo + i) * 3] = (C ? C.getX(i) : 1) * tr;
      col[(vo + i) * 3 + 1] = (C ? C.getY(i) : 1) * tg;
      col[(vo + i) * 3 + 2] = (C ? C.getZ(i) : 1) * tb;
      if (uv && U) {
        uv[(vo + i) * 2] = U.getX(i);
        uv[(vo + i) * 2 + 1] = U.getY(i);
      }
    }
    starts.push(io);
    if (g.index) {
      const a = g.index.array;
      for (let i = 0; i < a.length; i++) idx[io + i] = a[i] + vo;
      io += a.length;
    } else {
      for (let i = 0; i < n; i++) idx[io + i] = vo + i;
      io += n;
    }
    counts.push(io - starts[k]);
    vo += n;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return { geo, starts, counts };
}

/**
 * Things that stand still for good (crates, igloos, signs), each built by its own Batch: melt all their static pieces
 * into one Batch, so ten props cost what one does. Whatever moves or glows on its own stays where it is.
 */
export function fuseStatics(list: readonly THREE.Object3D[], into: THREE.Object3D, name = 'set-dressing'): THREE.Group {
  into.updateMatrixWorld(true);
  const inv = into.matrixWorld.clone().invert();
  const out = new Batch();
  for (const root of list) {
    const gone: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (isCaster(m) && m.parent?.children.some((c) => c.name.startsWith('static:'))) gone.push(m);
      else if (m.name.startsWith('static:')) {
        out.geometry(m.geometry, m.material as THREE.Material, inv.clone().multiply(m.matrixWorld), { cast: m.userData.cast !== false });
        gone.push(m);
      }
    });
    for (const m of gone) {
      m.removeFromParent();
      m.geometry.dispose();
    }
  }
  const group = out.build(name);
  into.add(group);
  return group;
}

/** Stands in for "any material" in a set's shadow body. */
const SHADE = new THREE.MeshBasicMaterial();

/**
 * Like Batch, but every piece belongs to a numbered set that can be shown or hidden afterwards
 * (the index buffer is rewritten: hiding a ruin or dressing the tree costs no extra draw call).
 */
export class Sets {
  private buckets = new Map<string, { material: THREE.Material; cast: boolean; items: Item[]; sets: number[] }>();
  private built: { geo: THREE.BufferGeometry; master: Uint16Array | Uint32Array; ranges: Map<number, [number, number][]> }[] = [];
  private shown = new Set<number>();
  readonly pools: (Pool & { set: number })[] = [];

  put(name: string, node: string, m: THREE.Matrix4, set: number, o: PutOptions = {}): this {
    for (const p of parts(name, node)) {
      const solid = !p.material.transparent && !p.material.userData.noShadow;
      const cast = solid && o.cast !== false;
      const key = `${p.material.uuid}|${cast ? 1 : 0}`;
      if (cast) {
        let c = this.buckets.get('shade');
        if (!c) this.buckets.set('shade', (c = { material: SHADE, cast, items: [], sets: [] }));
        c.items.push({ geo: p.geometry, m });
        c.sets.push(set);
      }
      let b = this.buckets.get(key);
      if (!b) this.buckets.set(key, (b = { material: p.material, cast, items: [], sets: [] }));
      b.items.push({ geo: p.geometry, m, tint: o.tint });
      b.sets.push(set);
    }
    this.shown.add(set);
    const s = m.getMaxScaleOnAxis();
    for (const [x, y, r, k, c] of tuples(extras(name, node).pools, 5)) {
      const q = fromBlender(x, y, 0).applyMatrix4(m);
      this.pools.push({ x: q.x, y: q.y, z: q.z, radius: r * s, color: c, intensity: k, set });
    }
    return this;
  }

  build(name: string): THREE.Group {
    const root = new THREE.Group();
    root.name = name;
    for (const b of this.buckets.values()) {
      const { geo, starts, counts } = mergeItems(b.items);
      const master = (geo.index!.array as Uint16Array | Uint32Array).slice();
      const ranges = new Map<number, [number, number][]>();
      b.sets.forEach((s, i) => {
        if (!ranges.has(s)) ranges.set(s, []);
        ranges.get(s)!.push([starts[i], counts[i]]);
      });
      this.built.push({ geo, master, ranges });
      if (b.material === SHADE) {
        for (const k of ['normal', 'color', 'uv']) geo.deleteAttribute(k);
        const shade = casterMesh(geo, true);
        shade.frustumCulled = false;
        root.add(shade);
        continue;
      }
      const mesh = new THREE.Mesh(geo, b.material);
      mesh.name = `${name}:${b.material.name}`;
      mesh.castShadow = false; // the set's shadow is one body of its own
      mesh.receiveShadow = !b.material.transparent && !b.material.userData.noShadow;
      mesh.frustumCulled = false;
      root.add(mesh);
    }
    return root;
  }

  /** Show or hide a set. Returns true if anything changed. */
  show(set: number, on: boolean): boolean {
    if (this.shown.has(set) === on) return false;
    if (on) this.shown.add(set);
    else this.shown.delete(set);
    for (const b of this.built) {
      const out = b.geo.index!.array as Uint16Array | Uint32Array;
      let n = 0;
      for (const [s, rs] of b.ranges) {
        if (!this.shown.has(s)) continue;
        for (const [st, ct] of rs) {
          out.set(b.master.subarray(st, st + ct), n);
          n += ct;
        }
      }
      b.geo.index!.needsUpdate = true;
      b.geo.setDrawRange(0, n);
    }
    return true;
  }
}

/**
 * Everything that moves in the land, as one skinned mesh per material: each piece hangs rigidly on a bone of its own, so
 * forty moving things cost the same two or three draws as one. Turn and move the bones; they are ordinary objects.
 */
export class Movers {
  private items = new Map<string, { material: THREE.Material; items: Item[]; bones: number[] }>();
  private bones: THREE.Bone[] = [];

  /** A bone in `parent` where the node's own `at` / `yaw` say (Blender axes), carrying a copy of the node. */
  add(parent: THREE.Object3D, name: string, node: string, o: { tint?: THREE.Color; at?: THREE.Vector3; yaw?: number } = {}): THREE.Bone {
    const bone = new THREE.Bone();
    bone.name = node;
    const ex = extras(name, node);
    const [x, y, z] = tuples(ex.at, 3)[0] ?? [0, 0, 0];
    bone.position.copy(o.at ?? fromBlender(x, y, z));
    bone.rotation.y = o.yaw ?? (Number(ex.yaw ?? 0) * PI) / 180;
    parent.add(bone);
    const i = this.bones.push(bone) - 1;
    for (const p of parts(name, node)) {
      let b = this.items.get(p.material.uuid);
      if (!b) this.items.set(p.material.uuid, (b = { material: p.material, items: [], bones: [] }));
      b.items.push({ geo: p.geometry, m: ID, tint: o.tint });
      b.bones.push(i);
    }
    return bone;
  }

  build(name: string, o: { cast?: boolean } = {}): THREE.Group {
    const root = new THREE.Group();
    root.name = name;
    const skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4()));
    for (const b of this.items.values()) {
      const { geo } = mergeItems(b.items);
      const n = geo.attributes.position.count;
      const index = new Uint16Array(n * 4);
      const weight = new Float32Array(n * 4);
      let v = 0;
      b.items.forEach((it, k) => {
        for (let i = it.geo.attributes.position.count; i > 0; i--, v++) {
          index[v * 4] = b.bones[k];
          weight[v * 4] = 1;
        }
      });
      geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
      geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
      // a copy of the shared surface: one used both with and without bones makes three.js look its program up on every draw
      const mat = b.material.clone();
      mat.name = b.material.name;
      mat.onBeforeCompile = b.material.onBeforeCompile;
      mat.customProgramCacheKey = b.material.customProgramCacheKey;
      const solid = !mat.transparent && !mat.userData.noShadow;
      const mesh = new THREE.SkinnedMesh(geo, mat);
      mesh.name = `${name}:${mat.name}`;
      mesh.castShadow = solid && o.cast !== false;
      mesh.receiveShadow = solid;
      mesh.frustumCulled = false;
      mesh.bind(skeleton, ID);
      root.add(mesh);
    }
    return root;
  }
}
const ID = new THREE.Matrix4();

// ------------------------------------------------------------------ lights that twinkle

/** An unlit vertex-coloured glow whose bulbs each twinkle on their own (own instance: its colour can be dimmed). */
export function twinkleMaterial(gain = 6): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.color.setScalar(gain);
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = materialTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying float vTwinkle;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 tw = vec4(0.0, 0.0, 0.0, 1.0);
          #ifdef USE_INSTANCING
            tw = instanceMatrix * tw;
          #else
            tw = vec4(transformed, 1.0);
          #endif
          vec3 cell = floor((modelMatrix * tw).xyz * 3.1);
          float ph = fract(sin(dot(cell, vec3(12.98, 78.23, 37.72))) * 43758.55);
          vTwinkle = 0.4 + 0.6 * smoothstep(-0.3, 0.5, sin(uTime * (1.2 + ph * 2.4) + ph * 40.0));
        }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTwinkle;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTwinkle;');
  };
  m.customProgramCacheKey = () => 'world-twinkle';
  m.userData.noShadow = true;
  return m;
}

/** Deterministic 0..1 from two numbers (layout jitter that never moves between runs). */
export function hash2(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
