/**
 * Models made in Blender (art/*.py -> public/models/*.glb, see docs/ART.md).
 *
 * Everything is loaded up front with `loadModels([...])`; after that the getters are synchronous,
 * so `createSanta()` and friends stay plain functions. Each asset kit exports `MODELS: string[]`
 * with the files it needs and the page awaits them before it builds the scene.
 */
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { isCaster } from './caster';
import { surface, texturesReady } from './materials';

export { CASTER_LAYER, casterMesh, dropSmallCasters, isCaster, mergeCasters, mergeRigCaster } from './caster';
export { bakedTexture, materialTime, surface, texturesReady, tickMaterials } from './materials';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const ready = new Map<string, THREE.Group>();
const loading = new Map<string, Promise<void>>();

function adopt(name: string, scene: THREE.Group): void {
  scene.name = name;
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (m.name.startsWith('T_')) {
      const s = surface(m.name.slice(2));
      if (s) mesh.material = s;
      else console.error(`model ${name}: no shared surface ${m.name}`);
      if (!mesh.geometry.attributes.color) {
        const n = mesh.geometry.attributes.position.count;
        mesh.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
      }
    } else if (m.map) m.map.anisotropy = 4;
    const used = mesh.material as THREE.Material;
    const solid = !used.transparent && !used.userData.noShadow;
    mesh.castShadow = solid;
    mesh.receiveShadow = solid;
  });
  scene.updateMatrixWorld(true);
  ready.set(name, scene);
}

/** The built site ships its models zipped (vite.config.ts): half the download, whatever the host does or does not compress. */
async function bytes(name: string): Promise<ArrayBuffer> {
  const r = await fetch(`${import.meta.env.BASE_URL}models/${name}.${import.meta.env.PROD ? 'glz' : 'glb'}`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const raw = await r.arrayBuffer();
  const [a, b] = new Uint8Array(raw, 0, 2);
  // a host may have unzipped it for us
  if (a !== 0x1f || b !== 0x8b) return raw;
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function fetchModel(name: string): Promise<void> {
  for (let tries = 0; ; tries++) {
    try {
      const g = await loader.parseAsync(await bytes(name), '');
      return adopt(name, g.scene);
    } catch (e) {
      if (tries >= 2) throw new Error(`model "${name}" did not load`, { cause: e });
      await new Promise((r) => setTimeout(r, 400 * (tries + 1)));
    }
  }
}

/** Load a set of models. Safe to call again with the same names. `progress` gets 0..1. */
export async function loadModels(names: readonly string[], progress?: (k: number) => void): Promise<void> {
  const list = [...new Set(names)];
  let done = 0;
  await Promise.all(
    list.map((n) => {
      let p = loading.get(n);
      if (!p) {
        p = fetchModel(n);
        loading.set(n, p);
        // a dropped connection is not the end: the next caller may try again
        p.catch(() => loading.delete(n));
      }
      return p.then(() => progress?.(++done / list.length));
    }),
  );
  await texturesReady();
}

export const hasModel = (name: string) => ready.has(name);

function source(name: string): THREE.Group {
  const g = ready.get(name);
  if (!g) throw new Error(`model "${name}" is not loaded: add it to the kit's MODELS list`);
  return g;
}

/** A fresh copy of a static model. Geometry and materials are shared. */
export function model(name: string, node?: string): THREE.Group {
  const src = source(name);
  if (!node) return src.clone(true);
  const n = src.getObjectByName(node);
  if (!n) throw new Error(`model "${name}" has no node "${node}"`);
  const g = new THREE.Group();
  g.add(n.clone(true));
  return g;
}

/** Names of the top-level nodes of a model. */
export const nodes = (name: string) => source(name).children.map((c) => c.name);

export interface Rigged {
  root: THREE.Group;
  bones: Record<string, THREE.Bone>;
  meshes: THREE.SkinnedMesh[];
  /** Bone positions at rest, relative to their parents. */
  rest: Record<string, THREE.Vector3>;
}

/** A fresh copy of a skinned model. Every bone rests with no rotation (see `armature` in art/lib/kit.py). */
export function rigged(name: string): Rigged {
  const root = cloneSkinned(source(name)) as THREE.Group;
  const out: Rigged = { root, bones: {}, meshes: [], rest: {} };
  root.traverse((o) => {
    const b = o as THREE.Bone;
    if (b.isBone) {
      out.bones[b.name] = b;
      out.rest[b.name] = b.position.clone();
    }
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) {
      m.frustumCulled = false;
      out.meshes.push(m);
    }
  });
  return out;
}

export interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/** Plain float attributes with the node's own transform applied: safe to merge, bend or instance. */
function flat(mesh: THREE.Mesh, rel: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(mesh.geometry.attributes)) {
    const size = k === 'color' ? 3 : a.itemSize;
    const arr = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < size; j++) arr[i * size + j] = (a as THREE.BufferAttribute).getComponent(i, j);
    g.setAttribute(k, new THREE.BufferAttribute(arr, size));
  }
  if (mesh.geometry.index) g.setIndex(mesh.geometry.index.clone());
  g.applyMatrix4(rel);
  return g;
}

const partCache = new Map<string, Part[]>();
/** One geometry per material of a model (or of one node), ready for merging or instancing. Shared: do not edit. */
export function parts(name: string, node?: string): Part[] {
  const key = node ? `${name}/${node}` : name;
  const hit = partCache.get(key);
  if (hit) return hit;
  const src = source(name);
  const from = node ? src.getObjectByName(node) : src;
  if (!from) throw new Error(`model "${name}" has no node "${node}"`);
  const inv = from.matrixWorld.clone().invert();
  const out: Part[] = [];
  from.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !isCaster(m)) out.push({ geometry: flat(m, inv.clone().multiply(m.matrixWorld)), material: m.material as THREE.Material });
  });
  partCache.set(key, out);
  return out;
}

/** Many copies of a model, one draw call per material. */
export function instances(name: string, matrices: readonly THREE.Matrix4[], opts: { node?: string; shadows?: boolean; tints?: readonly THREE.Color[] } = {}): THREE.Group {
  const g = new THREE.Group();
  g.name = `${name} x${matrices.length}`;
  for (const p of parts(name, opts.node)) {
    const m = new THREE.InstancedMesh(p.geometry, p.material, matrices.length);
    matrices.forEach((x, i) => m.setMatrixAt(i, x));
    if (opts.tints) opts.tints.forEach((c, i) => m.setColorAt(i, c));
    const solid = !p.material.transparent && !p.material.userData.noShadow;
    m.castShadow = solid && opts.shadows !== false;
    m.receiveShadow = solid;
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}

/** Turn a building's lights on or off: T_window and the glows go dark. Works on any copy made here. */
export function setLit(root: THREE.Object3D, on: boolean): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const name = (m.userData.litName ??= (m.material as THREE.Material).name) as string;
    if (!/^T_(window|glow|bulb)/.test(name)) return;
    m.material = (on ? surface(name.slice(2)) : surface('window_off'))!;
  });
}
