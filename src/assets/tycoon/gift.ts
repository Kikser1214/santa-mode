/**
 * The gift box the town stacks, carries and heaps: two geometries for InstancedMesh.
 * `body` is the wrapped box (colour it per instance), `ribbon` is the bands and bow (one gold
 * material). Unit footprint 1 x 0.8 x 1 sitting on y = 0; the bow stands above the box, so in a
 * stack only the top gift shows it. Both carry a `color` attribute (creases and contact shadow,
 * near white): a material with `vertexColors: true` shows it, any other ignores it.
 */
import * as THREE from 'three';
import { parts } from '../../models';

let _geo: { body: THREE.BufferGeometry; ribbon: THREE.BufferGeometry } | null = null;

/** From art/bld_gift.py: a plump wrapped box with creased paper (baked into its vertex colours) and a fat bow. */
export function giftGeometries(): { body: THREE.BufferGeometry; ribbon: THREE.BufferGeometry } {
  if (_geo) return _geo;
  const body = parts('bld_gift', 'gift_body')[0].geometry;
  const ribbon = parts('bld_gift', 'gift_ribbon')[0].geometry;
  for (const g of [body, ribbon]) {
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
  _geo = { body, ribbon };
  return _geo;
}

/** Wrapping-paper colours that read from far away (sRGB hex). */
export const GIFT_COLORS = [0xd81e3a, 0x1f8a55, 0x2b55b8, 0xf4f1ea, 0xff3d81, 0x3dc8e0, 0x7b45b8, 0xff8a2a] as const;

let _bodyMat: THREE.MeshStandardMaterial | null = null;
let _ribbonMat: THREE.MeshStandardMaterial | null = null;
/** Materials the kit's own props use for instanced gifts (the game is free to use its own). */
export function giftMaterials(): { body: THREE.MeshStandardMaterial; ribbon: THREE.MeshStandardMaterial } {
  _bodyMat ??= new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, vertexColors: true, emissive: 0x1a1a22 });
  _ribbonMat ??= new THREE.MeshStandardMaterial({ color: 0xf6c24a, roughness: 0.35, metalness: 0.4, vertexColors: true, emissive: 0x6a4608 });
  return { body: _bodyMat, ribbon: _ribbonMat };
}

export interface GiftSpot {
  x: number;
  y: number;
  z: number;
  /** Yaw. */
  ry?: number;
  /** Tumble. */
  rx?: number;
  rz?: number;
  /** Uniform scale of the unit box (0.5 = a gift half a metre wide). */
  s: number;
  color: number;
}

/** A fixed set of instanced gifts (2 draw calls). `setCount` shows only the first n. */
export function giftInstances(spots: GiftSpot[]): { group: THREE.Group; setCount(n: number): void } {
  const { body, ribbon } = giftGeometries();
  const mats = giftMaterials();
  const a = new THREE.InstancedMesh(body, mats.body, spots.length);
  const b = new THREE.InstancedMesh(ribbon, mats.ribbon, spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  spots.forEach((sp, i) => {
    q.setFromEuler(e.set(sp.rx ?? 0, sp.ry ?? 0, sp.rz ?? 0, 'YXZ'));
    m.compose(new THREE.Vector3(sp.x, sp.y, sp.z), q, new THREE.Vector3(sp.s, sp.s, sp.s));
    a.setMatrixAt(i, m);
    b.setMatrixAt(i, m);
    a.setColorAt(i, c.set(sp.color));
  });
  for (const mesh of [a, b]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.needsUpdate = true;
  }
  if (a.instanceColor) a.instanceColor.needsUpdate = true;
  const group = new THREE.Group();
  group.name = 'gifts';
  group.add(a, b);
  return {
    group,
    setCount(n: number) {
      const k = Math.max(0, Math.min(spots.length, Math.round(n)));
      a.count = k;
      b.count = k;
      group.visible = k > 0;
    },
  };
}
