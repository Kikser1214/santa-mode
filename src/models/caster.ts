/**
 * A shadow has no colour, so a model made of eight materials does not need eight draws in the shadow map.
 * `mergeCasters` joins the pieces of every multi-material node into one body that only the shadow camera sees
 * (it lives on its own layer: in the picture it costs nothing at all, not even a draw call).
 */
import * as THREE from 'three';

/** The key light's shadow camera sees layers 0 and 1; the picture camera sees only 0. */
export const CASTER_LAYER = 1;

const one = new THREE.MeshBasicMaterial({ name: 'caster' });
const two = new THREE.MeshBasicMaterial({ name: 'caster', side: THREE.DoubleSide });

export const isCaster = (o: THREE.Object3D) => o.userData.caster === true;

/** An invisible mesh that throws a shadow. */
export function casterMesh(geo: THREE.BufferGeometry, doubleSided = false): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, doubleSided ? two : one);
  mesh.name = 'caster';
  mesh.userData.caster = true;
  mesh.layers.set(CASTER_LAYER);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

const REST = new THREE.Matrix4();
const still = (m: THREE.Mesh) => m.position.lengthSq() === 0 && m.scale.x === 1 && m.scale.y === 1 && m.scale.z === 1 && Math.abs(m.quaternion.w) === 1 && (m.matrixAutoUpdate || m.matrix.equals(REST));

/** A piece that can never move on its own: one material of a node, or one material of a merged batch. */
function piece(o: THREE.Object3D, parent: THREE.Object3D): o is THREE.Mesh {
  const m = o as THREE.Mesh;
  if (!m.isMesh || !m.castShadow || !m.visible || m.children.length || isCaster(m)) return false;
  if ((m as THREE.SkinnedMesh).isSkinnedMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || m.customDepthMaterial) return false;
  if (Array.isArray(m.material) || m.material.alphaTest > 0 || m.geometry.drawRange.count !== Infinity) return false;
  if (!m.name.startsWith('static:') && !(parent.name && /^_\d+$/.test(m.name.slice(parent.name.length)) && m.name.startsWith(parent.name))) return false;
  return still(m);
}

const joined = new WeakMap<THREE.BufferGeometry, Map<number, THREE.BufferGeometry>>();
/** Copies of a model share their geometry, so they share the shadow body too. */
function join(list: THREE.Mesh[]): THREE.BufferGeometry {
  const first = list[0].geometry;
  const kept = joined.get(first) ?? new Map<number, THREE.BufferGeometry>();
  joined.set(first, kept);
  const hit = kept.get(list.length);
  if (hit) return hit;
  let nv = 0;
  let ni = 0;
  for (const m of list) {
    nv += m.geometry.attributes.position.count;
    ni += m.geometry.index?.count ?? m.geometry.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0;
  let k = 0;
  for (const m of list) {
    const p = m.geometry.attributes.position;
    const ix = m.geometry.index;
    if (ix) for (let i = 0; i < ix.count; i++) idx[k++] = ix.getX(i) + v;
    else for (let i = 0; i < p.count; i++) idx[k++] = i + v;
    for (let i = 0; i < p.count; i++, v++) {
      pos[v * 3] = p.getX(i);
      pos[v * 3 + 1] = p.getY(i);
      pos[v * 3 + 2] = p.getZ(i);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  kept.set(list.length, geo);
  return geo;
}

/** Give every multi-material node under `root` (itself included) one shadow body: `mergeCasters(model('bld_vault', 'vault_1'))`. Safe to call twice. */
export function mergeCasters<T extends THREE.Object3D>(root: T): T {
  const groups: [THREE.Object3D, THREE.Mesh[]][] = [];
  root.traverse((o) => {
    if (o.children.length < 2) return;
    const list = o.children.filter((c): c is THREE.Mesh => piece(c, o));
    if (list.length > 1) groups.push([o, list]);
  });
  for (const [o, list] of groups) {
    const both = list.some((m) => (m.material as THREE.Material).side === THREE.DoubleSide);
    o.add(casterMesh(join(list), both));
    for (const m of list) m.castShadow = false;
  }
  return root;
}

/** The same for a rigged model of several materials on one skeleton: one body bends and throws the shadow for all of them. */
export function mergeRigCaster(meshes: readonly THREE.SkinnedMesh[]): void {
  const list = meshes.filter((m) => m.castShadow && m.visible && !isCaster(m) && !Array.isArray(m.material) && m.material.alphaTest === 0);
  const [first] = list;
  if (list.length < 2 || !first.parent) return;
  if (!list.every((m) => m.parent === first.parent && m.skeleton.bones.length === first.skeleton.bones.length && m.bindMatrix.equals(first.bindMatrix) && still(m))) return;
  const geo = join(list).clone();
  const n = geo.attributes.position.count;
  const index = new Uint16Array(n * 4);
  const weight = new Float32Array(n * 4);
  let v = 0;
  for (const m of list) {
    const I = m.geometry.attributes.skinIndex as THREE.BufferAttribute;
    const W = m.geometry.attributes.skinWeight as THREE.BufferAttribute;
    for (let i = 0; i < I.count; i++, v++)
      for (let k = 0; k < 4; k++) {
        index[v * 4 + k] = I.getComponent(i, k);
        weight[v * 4 + k] = W.getComponent(i, k);
      }
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  const mesh = new THREE.SkinnedMesh(geo, list.some((m) => (m.material as THREE.Material).side === THREE.DoubleSide) ? two : one);
  mesh.name = 'caster';
  mesh.userData.caster = true;
  mesh.layers.set(CASTER_LAYER);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  first.parent.add(mesh);
  mesh.bind(first.skeleton, first.bindMatrix);
  for (const m of list) m.castShadow = false;
}

/** Bells, gears and flags: a shadow smaller than `r` metres is a smudge nobody sees, and it costs two draws. */
export function dropSmallCasters(root: THREE.Object3D, r = 0.8): void {
  root.updateMatrixWorld(true);
  const top = root.matrixWorld.getMaxScaleOnAxis();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.castShadow || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    if ((m.geometry.boundingSphere!.radius * m.matrixWorld.getMaxScaleOnAxis()) / top < r) m.castShadow = false;
  });
}
