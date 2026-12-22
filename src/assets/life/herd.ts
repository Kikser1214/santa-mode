/** Many different animals in one skinned mesh: one skeleton with a branch for every head of cattle, one draw. */
import * as THREE from 'three';
import { rigged } from '../../models';

export interface Animal {
  /** Place, heading and size in the world. */
  root: THREE.Bone;
  /** Bones by name without the species' prefix: body, head, wingL... */
  b: Record<string, THREE.Bone>;
  rest: Record<string, THREE.Vector3>;
}

const V = new THREE.Vector3();
const SIZES: Record<string, number> = { position: 3, normal: 3, tangent: 4, uv: 2, color: 3 };
const KEYS = Object.keys(SIZES);

/** list: for every animal the meshes it is made of. Bones of a mesh start with its species' letter ("p_head" -> "head"). */
export function createHerd(file: string, list: readonly (readonly string[])[]): { mesh: THREE.SkinnedMesh; animals: Animal[] } {
  const rig = rigged(file);
  rig.root.updateMatrixWorld(true);
  const src = new Map(rig.meshes.map((m) => [m.name, m]));
  const place = new Map<string, THREE.Vector3>();
  for (const n in rig.bones) place.set(n, new THREE.Vector3().setFromMatrixPosition(rig.bones[n].matrixWorld));

  const bones: THREE.Bone[] = [];
  const inverses: THREE.Matrix4[] = [];
  const animals: Animal[] = [];
  const attrs: Record<string, { size: number; data: number[] }> = {};
  const sIndex: number[] = [];
  const sWeight: number[] = [];
  const index: number[] = [];
  const holder = new THREE.Group();
  let base = 0;

  for (const names of list) {
    const animal: Animal = { root: new THREE.Bone(), b: {}, rest: {} };
    holder.add(animal.root);
    const slot = new Map<string, number>();
    const need = (o: THREE.Object3D): THREE.Bone => {
      const short = o.name.slice(2);
      if (animal.b[short]) return animal.b[short];
      const n = new THREE.Bone();
      const parent = o.parent && (o.parent as THREE.Bone).isBone && o.parent.name !== 'root' ? need(o.parent) : animal.root;
      const p = place.get(o.name)!;
      n.position.copy(p);
      if (parent !== animal.root) n.position.sub(place.get(o.parent!.name)!);
      parent.add(n);
      animal.b[short] = n;
      animal.rest[short] = n.position.clone();
      slot.set(o.name, bones.length);
      bones.push(n);
      inverses.push(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
      return n;
    };
    for (const name of names) {
      const m = src.get(name);
      if (!m) throw new Error(`${file} has no animal part "${name}"`);
      const g = m.geometry;
      const si = g.attributes.skinIndex;
      const sw = g.attributes.skinWeight;
      const n = g.attributes.position.count;
      const map = m.skeleton.bones.map(() => 0);
      const used = new Set<number>();
      for (let v = 0; v < n; v++) for (let k = 0; k < 4; k++) if (sw.getComponent(v, k) > 0) used.add(si.getComponent(v, k));
      used.forEach((i) => {
        need(m.skeleton.bones[i]);
        map[i] = slot.get(m.skeleton.bones[i].name)!;
      });
      for (const key of KEYS) {
        const a = g.attributes[key];
        const out = (attrs[key] ??= { size: SIZES[key], data: [] });
        const size = out.size;
        if (!a) {
          // a part that was exported without paint is plain white
          for (let v = 0; v < n * size; v++) out.data.push(1);
          continue;
        }
        for (let v = 0; v < n; v++) {
          if (key === 'position') {
            m.getVertexPosition(v, V);
            out.data.push(V.x, V.y, V.z);
          } else for (let k = 0; k < size; k++) out.data.push(a.getComponent(v, k));
        }
      }
      for (let v = 0; v < n; v++)
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(v, k);
          sIndex.push(w > 0 ? map[si.getComponent(v, k)] : 0);
          sWeight.push(w);
        }
      const I = g.index!;
      for (let i = 0; i < I.count; i++) index.push(I.getX(i) + base);
      base += n;
    }
    animals.push(animal);
  }
  const geo = new THREE.BufferGeometry();
  for (const k in attrs) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(attrs[k].data), attrs[k].size));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(sIndex), 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(sWeight), 4));
  geo.setIndex(index);
  const mesh = new THREE.SkinnedMesh(geo, rig.meshes[0].material as THREE.Material);
  mesh.name = 'herd';
  mesh.add(holder);
  mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, animals };
}
