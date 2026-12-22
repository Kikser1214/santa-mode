/**
 * Many skinned meshes, one draw. The sleigh team is a sleigh and up to nine animals, each with its own skeleton;
 * here their bones are lined up in one long skeleton and their geometry is joined, so the whole team is one mesh per
 * material and one shadow body (layer CASTER_LAYER, see src/models/caster.ts). Every bone still moves on its own:
 * nothing about the poses changes.
 *
 * The joined geometry is built once for the longest team. A shorter team draws the front part of it.
 */
import * as THREE from 'three';
import { CASTER_LAYER, casterMesh } from '../../models';

/** What a skinned mesh needs to throw a shadow. */
export const SHADOW_ATTRS = ['position', 'skinIndex', 'skinWeight'] as const;
export const PAINT_ATTRS = ['position', 'normal', 'color', 'skinIndex', 'skinWeight'] as const;
export const ATLAS_ATTRS = ['position', 'normal', 'color', 'uv', 'skinIndex', 'skinWeight'] as const;

/** One source mesh and the number its first bone gets in the joined skeleton. */
export interface Piece {
  mesh: THREE.SkinnedMesh;
  bone: number;
}
export interface Fused {
  geo: THREE.BufferGeometry;
  /** Index count after each piece: draw up to `ends[i]` to stop there. */
  ends: number[];
}

const kept = new Map<string, Fused>();

/** Join the pieces in order. Built once per `key`. */
export function fuse(key: string, attrs: readonly string[], pieces: () => Piece[]): Fused {
  const hit = kept.get(key);
  if (hit) return hit;
  const list = pieces();
  const verts = list.reduce((n, p) => n + p.mesh.geometry.attributes.position.count, 0);
  const geo = new THREE.BufferGeometry();
  for (const name of attrs) {
    const size = list[0].mesh.geometry.attributes[name].itemSize;
    const bones = name === 'skinIndex';
    const arr = bones ? new Uint16Array(verts * size) : new Float32Array(verts * size);
    let o = 0;
    for (const { mesh, bone } of list) {
      const a = mesh.geometry.attributes[name] as THREE.BufferAttribute;
      const add = bones ? bone : 0;
      for (let i = 0; i < a.count; i++) for (let j = 0; j < size; j++) arr[o++] = a.getComponent(i, j) + add;
    }
    geo.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  const total = list.reduce((n, p) => n + p.mesh.geometry.index!.count, 0);
  const idx = verts > 65535 ? new Uint32Array(total) : new Uint16Array(total);
  const ends: number[] = [];
  let base = 0, k = 0;
  for (const { mesh } of list) {
    const ix = mesh.geometry.index!;
    for (let i = 0; i < ix.count; i++) idx[k++] = ix.getX(i) + base;
    base += mesh.geometry.attributes.position.count;
    ends.push(k);
  }
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const out = { geo, ends };
  kept.set(key, out);
  return out;
}

/** The same buffers, drawn only up to `count` indices. */
export function front(geo: THREE.BufferGeometry, count: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a);
  g.setIndex(geo.index);
  g.setDrawRange(0, count);
  return g;
}

/** Line several skeletons up into one. Bones keep their parents, their names and their motion. */
export function lineUp(skeletons: readonly THREE.Skeleton[]): THREE.Skeleton {
  return new THREE.Skeleton(skeletons.flatMap((s) => s.bones), skeletons.flatMap((s) => s.boneInverses));
}

const IDENTITY = new THREE.Matrix4();

/** A visible joined mesh. It throws no shadow: `shadowBody` does that for everything at once. */
export function skinned(name: string, geo: THREE.BufferGeometry, material: THREE.Material, skeleton: THREE.Skeleton, box: THREE.Box3, receive = true): THREE.SkinnedMesh {
  const m = new THREE.SkinnedMesh(geo, material);
  m.name = name;
  m.bind(skeleton, IDENTITY);
  m.frustumCulled = false;
  // given, not measured: the joined buffers hold more animals than this skeleton may have
  m.boundingBox = box;
  m.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  m.castShadow = false;
  m.receiveShadow = receive;
  return m;
}

/** A joined body that only the sun sees. */
export function shadowBody(geo: THREE.BufferGeometry, skeleton: THREE.Skeleton, box: THREE.Box3, doubleSided = false): THREE.SkinnedMesh {
  const like = casterMesh(geo, doubleSided);
  const m = skinned(like.name, geo, like.material as THREE.Material, skeleton, box, false);
  m.userData.caster = true;
  m.layers.set(CASTER_LAYER);
  m.castShadow = true;
  return m;
}
