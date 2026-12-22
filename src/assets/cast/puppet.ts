/**
 * Puppets from Blender that share one file, one skeleton and one texture (art/lib/cast.py, class Puppet).
 *
 * `<base>` holds every piece of every character once (heads, hats, sleeves ...), `<base>_lod` the same pieces for
 * the town camera, `<node>_glow` what shines on one of them. The second UV is the number of a piece, and `pieces`
 * in the extras says who wears it, in which colour (0xRRGGBB, or a key such as "skin" that a seed fills in) and
 * whether only some seeds do (a beard, a cigarette, one of four picket signs).
 *
 * `puppet()` picks and paints once per look; every instance then shares the geometry and only owns its bones:
 * one draw for the body, one for whatever glows.
 */
import * as THREE from 'three';
import { rigged } from '../../models';
import { Rig } from './kit';

export type Tint = 'skin' | 'hair' | 'hat' | 'accent' | 'extra';

export interface Dress {
  /** Unique per look: geometry is cached under it. */
  key: string;
  /** Name of the big mesh, and of this one's glowing parts. */
  base: string;
  glow?: string;
  /** Which character of the file. */
  role: string;
  tints?: Partial<Record<Tint, number>>;
  /** Numbers of the optional pieces this one wears. */
  opts?: readonly number[];
  /** Height in metres, for culling. */
  height: number;
  /** Camera distance at which the light version takes over. */
  far?: number;
}

/** n: name, r: roles, t: tint per role, o: option number (0 = always worn). */
interface Piece {
  n: string;
  r: string[];
  t: Record<string, number | Tint>;
  o: number;
}

interface RolePart {
  geo: THREE.BufferGeometry;
  piece: Uint16Array;
}
const roleParts = new Map<string, RolePart>();
const table = (m: THREE.Mesh) => JSON.parse(m.userData.pieces as string) as Piece[];

/** Only the vertices this role can ever wear, with all of its options. */
function cutRole(id: string, mesh: THREE.Mesh, pieces: Piece[], role: string): RolePart {
  const hit = roleParts.get(id);
  if (hit) return hit;
  const src = mesh.geometry;
  const no = src.attributes.uv1 as THREE.BufferAttribute;
  const mine = pieces.map((p) => p.r.includes(role));
  const n = no.count;
  const map = new Int32Array(n).fill(-1);
  const from: number[] = [];
  const piece: number[] = [];
  for (let i = 0; i < n; i++) {
    const k = Math.round(no.getX(i));
    if (!mine[k]) continue;
    map[i] = from.length;
    from.push(i);
    piece.push(k);
  }
  const geo = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(src.attributes)) {
    if (name === 'uv1' || name === 'color') continue;
    const at = a as THREE.BufferAttribute;
    const size = at.itemSize;
    const arr = new (at.array.constructor as new (n: number) => THREE.TypedArray)(from.length * size);
    const old = at.array;
    const inter = a as unknown as THREE.InterleavedBufferAttribute;
    const stride = inter.isInterleavedBufferAttribute ? inter.data.stride : size;
    const off = inter.isInterleavedBufferAttribute ? inter.offset : 0;
    for (let i = 0; i < from.length; i++) for (let j = 0; j < size; j++) arr[i * size + j] = old[from[i] * stride + off + j];
    geo.setAttribute(name, new THREE.BufferAttribute(arr, size, at.normalized));
  }
  const idx = src.index!;
  const tri: number[] = [];
  for (let i = 0; i < idx.count; i++) {
    const v = map[idx.getX(i)];
    if (v >= 0) tri.push(v);
  }
  geo.setIndex(tri);
  const out = { geo, piece: Uint16Array.from(piece) };
  roleParts.set(id, out);
  return out;
}

const _c = new THREE.Color();

/** Same surface, own colours, and an index without the options this one does not wear. */
function dressUp(id: string, mesh: THREE.Mesh, d: Dress): THREE.BufferGeometry {
  const pieces = table(mesh);
  const { geo, piece } = cutRole(id + '|' + d.role, mesh, pieces, d.role);
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
  const rgb = pieces.map((p) => {
    const t = p.t[d.role];
    _c.set(t === undefined ? 0xffffff : typeof t === 'number' ? t : (d.tints?.[t] ?? 0xffffff));
    return [_c.r, _c.g, _c.b];
  });
  const col = new Uint16Array(piece.length * 4);
  for (let i = 0; i < piece.length; i++) {
    const c = rgb[piece[i]];
    col[i * 4] = c[0] * 65535;
    col[i * 4 + 1] = c[1] * 65535;
    col[i * 4 + 2] = c[2] * 65535;
    col[i * 4 + 3] = 65535;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  const worn = pieces.map((p) => !p.o || !!d.opts?.includes(p.o));
  const idx = geo.index!;
  const keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    if (worn[piece[idx.getX(i)]]) keep.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
  }
  g.setIndex(keep);
  return g;
}

interface Cut {
  near: THREE.BufferGeometry;
  far: THREE.BufferGeometry | null;
}
const cuts = new Map<string, Cut>();
const painted = new Map<THREE.Material, THREE.MeshStandardMaterial>();

/** The file's material, told to use the colours made above. */
function paintable(m: THREE.Material): THREE.MeshStandardMaterial {
  let p = painted.get(m);
  if (!p) {
    p = m as THREE.MeshStandardMaterial;
    p.vertexColors = true;
    painted.set(m, p);
  }
  return p;
}

export function puppet(file: string, d: Dress): Rig {
  const src = rigged(file);
  const find = (n: string) => src.meshes.find((m) => m.name === n);
  const body = find(d.base);
  if (!body) throw new Error(`puppet ${file}: no mesh "${d.base}"`);
  const far = find(d.base + '_lod');
  const glow = d.glow ? find(d.glow) : undefined;
  const id = file + '|' + d.key;
  let cut = cuts.get(id);
  if (!cut) {
    cut = { near: dressUp(file + '|near', body, d), far: far ? dressUp(file + '|far', far, d) : null };
    cuts.set(id, cut);
  }
  const { skeleton, bindMatrix } = body;
  const bound = new THREE.Sphere(new THREE.Vector3(0, d.height * 0.55, 0), d.height * 0.95);
  const make = (g: THREE.BufferGeometry, from: THREE.SkinnedMesh, name: string, m: THREE.Material | THREE.Material[]) => {
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.name = name;
    mesh.bind(skeleton, bindMatrix);
    mesh.boundingSphere = bound;
    mesh.castShadow = from.castShadow;
    return mesh;
  };
  // the other characters of the file stay out of this one
  for (const m of src.meshes) m.removeFromParent();
  src.meshes.length = 0;
  const mat = paintable(body.material as THREE.Material);
  const near = make(cut.near, body, 'body', mat);
  if (cut.far && far) {
    const lod = new THREE.LOD();
    lod.name = 'body-lod';
    lod.addLevel(near, 0);
    lod.addLevel(make(cut.far, far, 'body-far', mat), d.far ?? 24, 0.06);
    src.root.add(lod);
  } else src.root.add(near);
  if (glow) {
    const m = make(glow.geometry, glow, 'glow', glow.material);
    m.castShadow = false;
    src.root.add(m);
  }
  const rig = new Rig(src);
  for (const m of rig.meshes) m.frustumCulled = true;
  return rig;
}
