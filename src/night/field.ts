/**
 * Thousands of things, a few draw calls. A `Species` is one model in a near and a far version; all its
 * copies live in plain arrays, and every frame the ones in view are packed into InstancedMeshes, near or
 * far by distance (with hysteresis). Copies are sorted into 100 m chunks, so most of the town is thrown away
 * a chunk at a time.
 *
 * Every copy has a few light channels (window groups, bulbs, pools of light): the instance colours of the
 * light parts. That is how the town falls asleep and wakes up without touching a material.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surface, type Part } from '../models';

/** Windows come in three groups so they can pop on one after the other; `all` is their mean, for the far model. */
export type Channel = 'win0' | 'win1' | 'win2' | 'winAll' | 'bulb' | 'spill' | 'tint';
const SLOT: Record<Exclude<Channel, 'winAll'>, number> = { win0: 0, win1: 1, win2: 2, bulb: 3, spill: 4, tint: 5 };
const SLOTS = 6;

export interface DrawPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  channel?: Channel;
  /** Pieces that turn round their own spot (a ferris wheel): the matrix comes from `turn`. */
  receive?: boolean;
}

export interface SpeciesDef {
  name: string;
  near: DrawPart[];
  /** Empty: it is not drawn from afar. */
  far: DrawPart[];
  /** Cast shadows with this. */
  shadow?: THREE.BufferGeometry | null;
  /** Bounding sphere of one copy at scale 1. */
  radius: number;
  mid: number;
  /** Metres at which the near model takes over, and past which nothing is drawn. */
  nearAt: number;
  farAt: number;
}

const CHUNK = 100;
const HYST = 1.13;

class Layer {
  readonly matrix: THREE.InstancedBufferAttribute;
  readonly colors = new Map<Channel, THREE.InstancedBufferAttribute>();
  readonly meshes: THREE.InstancedMesh[] = [];
  n = 0;
  constructor(parts: DrawPart[], readonly cap: number, name: string, root: THREE.Object3D, cast = false) {
    this.matrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16).setUsage(THREE.DynamicDrawUsage);
    for (const p of parts) {
      const m = new THREE.InstancedMesh(p.geometry, p.material, 0);
      m.instanceMatrix = this.matrix;
      m.name = `${name}:${p.material.name}`;
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.castShadow = cast;
      m.receiveShadow = !cast && !p.channel?.match(/win|bulb|spill/) && !p.material.transparent && p.receive !== false;
      if (p.channel) {
        let c = this.colors.get(p.channel);
        if (!c) {
          c = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
          this.colors.set(p.channel, c);
        }
        m.instanceColor = c;
        if (p.material.transparent) m.renderOrder = 2;
      }
      m.visible = false;
      this.meshes.push(m);
      root.add(m);
    }
  }
  finish() {
    for (const m of this.meshes) {
      m.count = this.n;
      m.visible = this.n > 0;
    }
    if (!this.n) return;
    push(this.matrix, this.n * 16);
    for (const c of this.colors.values()) push(c, this.n * 3);
  }
}
function push(a: THREE.InstancedBufferAttribute, n: number) {
  a.clearUpdateRanges();
  a.addUpdateRange(0, n);
  a.needsUpdate = true;
}

export class Species {
  readonly mats: Float32Array;
  readonly light: Float32Array;
  /** Pushed up by whoever changes a light or a matrix, so the packer knows. */
  n = 0;
  private near: Layer;
  private far: Layer | null;
  private shade: Layer | null;
  private isNear: Uint8Array;
  private chunks = new Map<number, number[]>();
  private list: { x: number; z: number; r: number; items: number[] }[] = [];
  private scale: Float32Array;
  constructor(readonly def: SpeciesDef, readonly cap: number, root: THREE.Object3D) {
    this.mats = new Float32Array(cap * 16);
    this.light = new Float32Array(cap * SLOTS * 3).fill(1);
    this.isNear = new Uint8Array(cap);
    this.scale = new Float32Array(cap);
    this.near = new Layer(def.near, cap, def.name, root);
    this.far = def.far.length ? new Layer(def.far, cap, def.name + '~', root) : null;
    this.shade = def.shadow ? new Layer([{ geometry: def.shadow, material: shadowMat() }], cap, def.name + ' shadow', root, true) : null;
  }
  add(m: THREE.Matrix4, tint?: THREE.Color): number {
    const i = this.n++;
    this.set(i, m);
    if (tint) this.setLight(i, 'tint', tint.r, tint.g, tint.b);
    const e = m.elements;
    const key = Math.floor((e[12] + 2000) / CHUNK) * 64 + Math.floor((e[14] + 2000) / CHUNK);
    let c = this.chunks.get(key);
    if (!c) this.chunks.set(key, (c = []));
    c.push(i);
    return i;
  }
  /** Things that move sit in one chunk of their own that is never thrown away as a whole. */
  addMoving(m?: THREE.Matrix4): number {
    const i = this.n++;
    if (m) this.set(i, m);
    let c = this.chunks.get(-1);
    if (!c) this.chunks.set(-1, (c = []));
    c.push(i);
    return i;
  }
  set(i: number, m: THREE.Matrix4) {
    m.toArray(this.mats, i * 16);
    const e = m.elements;
    this.scale[i] = Math.hypot(e[4], e[5], e[6]);
  }
  setLight(i: number, ch: Exclude<Channel, 'winAll'>, r: number, g = r, b = r) {
    const o = (i * SLOTS + SLOT[ch]) * 3;
    this.light[o] = r;
    this.light[o + 1] = g;
    this.light[o + 2] = b;
  }
  seal() {
    this.list = [];
    for (const [key, items] of this.chunks) {
      if (key === -1) {
        this.list.push({ x: 0, z: 0, r: 1e6, items });
        continue;
      }
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const i of items) {
        const x = this.mats[i * 16 + 12], z = this.mats[i * 16 + 14];
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      }
      this.list.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2 + this.def.radius * 2, items });
    }
  }
  private write(l: Layer, i: number) {
    const k = l.n++;
    const src = i * 16, dst = k * 16;
    const a = l.matrix.array as Float32Array;
    for (let q = 0; q < 16; q++) a[dst + q] = this.mats[src + q];
    for (const [ch, attr] of l.colors) {
      const c = attr.array as Float32Array;
      const o = i * SLOTS * 3;
      const L = this.light;
      if (ch === 'winAll') for (let q = 0; q < 3; q++) c[k * 3 + q] = (L[o + q] + L[o + 3 + q] + L[o + 6 + q]) / 3;
      else for (let q = 0; q < 3; q++) c[k * 3 + q] = L[o + SLOT[ch] * 3 + q];
    }
  }
  pack(v: View) {
    const d = this.def;
    const near = this.near, far = this.far, shade = this.shade;
    near.n = 0;
    if (far) far.n = 0;
    if (shade) shade.n = 0;
    const nearAt = d.nearAt * v.detail;
    const max = far ? d.farAt : nearAt;
    for (const c of this.list) {
      const cd = Math.hypot(c.x - v.x, c.z - v.z) - c.r;
      if (cd > max && c.r < 1e5 && !v.all) continue;
      const seen = c.r > 1e5 || v.all || v.sees(c.x, 12, c.z, c.r + 12);
      const cast = shade !== null && (cd < v.shadows || c.r > 1e5);
      if (!seen && !cast) continue;
      for (const i of c.items) {
        const o = i * 16;
        const x = this.mats[o + 12], y = this.mats[o + 13], z = this.mats[o + 14];
        const s = this.scale[i];
        if (s < 1e-3) continue;
        const dist = Math.hypot(x - v.x, y - v.y, z - v.z);
        if (cast && dist < v.shadows) this.write(shade!, i);
        if (!seen || (dist > max && !v.all)) continue;
        const r = d.radius * s;
        if (!v.all && !v.sees(x, y + d.mid * s, z, r + dist * 0.055 + 1.5)) continue;
        const was = this.isNear[i];
        const now = dist < (was ? nearAt * HYST : nearAt) ? 1 : 0;
        this.isNear[i] = now;
        if (v.all) {
          // warming up: both versions once, so every shader and buffer is ready before the flight
          if (near.n < 1) this.write(near, i);
          if (far && far.n < 1) this.write(far, i);
          if (shade && shade.n < 1) this.write(shade, i);
        } else if (now) this.write(near, i);
        else if (far) this.write(far, i);
      }
    }
    near.finish();
    far?.finish();
    shade?.finish();
  }
  /** Where copy `i` stands. */
  at(i: number, out: THREE.Vector3) {
    return out.fromArray(this.mats, i * 16 + 12);
  }
  dispose() {
    for (const l of [this.near, this.far, this.shade]) for (const m of l?.meshes ?? []) m.dispose();
  }
}

/** What the camera sees this frame. */
export class View {
  x = 0;
  y = 0;
  z = 0;
  shadows = 120;
  /** 1 at medium; lower tiers bring the near models closer. */
  detail = 1;
  /** Draw one of everything (shader warm-up). */
  all = false;
  private p = new Float32Array(24);
  private frustum = new THREE.Frustum();
  private m = new THREE.Matrix4();
  set(cam: THREE.PerspectiveCamera) {
    cam.updateMatrixWorld();
    this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.m, cam.coordinateSystem, cam.reversedDepth);
    this.x = cam.position.x;
    this.y = cam.position.y;
    this.z = cam.position.z;
    this.frustum.planes.forEach((q, i) => this.p.set([q.normal.x, q.normal.y, q.normal.z, q.constant], i * 4));
  }
  sees(x: number, y: number, z: number, r: number) {
    const p = this.p;
    // the far plane does not matter: distance is checked before
    for (let i = 0; i < 24; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false;
    return true;
  }
}

let _shadow: THREE.MeshBasicMaterial | null = null;
/** Draws nothing in the picture, only into the shadow map. */
function shadowMat() {
  if (_shadow) return _shadow;
  _shadow = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false });
  _shadow.shadowSide = THREE.DoubleSide;
  _shadow.name = 'night-shadow';
  return _shadow;
}

// ---------------------------------------------------------------- boiling a model down to a few draws

const GLOW: Record<string, number> = { T_glow1: 1.5, T_glow3: 3, T_glow8: 8 };
const averages = new Map<string, THREE.Color>();
/** The mean colour of a tiled surface, so its far version can be plain paint. */
function average(m: THREE.Material): THREE.Color {
  let c = averages.get(m.name);
  if (c) return c;
  c = new THREE.Color(0.75, 0.75, 0.75);
  const std = m as THREE.MeshStandardMaterial;
  const img = std.map?.image as CanvasImageSource | undefined;
  if (img && typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 16;
    const x = cv.getContext('2d', { willReadFrequently: true })!;
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data;
    const one = new THREE.Color();
    c.setRGB(0, 0, 0);
    for (let i = 0; i < d.length; i += 4) c.add(one.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace));
    c.multiplyScalar(4 / d.length);
  }
  c.multiply(std.color ?? WHITE);
  averages.set(m.name, c);
  return c;
}
const WHITE = new THREE.Color(1, 1, 1);

/** Same attributes in the same layout: position, normal, colour (times `k`) and, when kept, uv. */
function plainGeo(g: THREE.BufferGeometry, k: THREE.Color | null, uv: boolean, replace = false): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const n = g.attributes.position.count;
  out.setAttribute('position', g.attributes.position);
  if (g.attributes.normal) out.setAttribute('normal', g.attributes.normal);
  else {
    out.setIndex(g.index);
    out.computeVertexNormals();
  }
  const src = g.attributes.color as THREE.BufferAttribute | undefined;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = (src && !replace ? src.getX(i) : 1) * (k ? k.r : 1);
    col[i * 3 + 1] = (src && !replace ? src.getY(i) : 1) * (k ? k.g : 1);
    col[i * 3 + 2] = (src && !replace ? src.getZ(i) : 1) * (k ? k.b : 1);
  }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uv) out.setAttribute('uv', g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  out.setIndex(g.index ?? new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
  return out;
}

/** Deal the panes of a window mesh out to two or three groups (connected pieces stay together). */
export function dealPanes(g: THREE.BufferGeometry, groups = 3): THREE.BufferGeometry[] {
  const pos = g.attributes.position;
  const idx = g.index!;
  const lists: number[][] = [[], [], []];
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    // both triangles of a pane share its middle, near enough to round to the same number
    const lo = (q: 'getX' | 'getY' | 'getZ') => Math.min(pos[q](a), pos[q](b), pos[q](c)) + Math.max(pos[q](a), pos[q](b), pos[q](c));
    const h = Math.sin(Math.round(lo('getX') * 2) * 12.99 + Math.round(lo('getY') * 2) * 78.23 + Math.round(lo('getZ') * 2) * 37.72) * 43758.55;
    lists[Math.min(groups - 1, Math.floor((h - Math.floor(h)) * groups))].push(a, b, c);
  }
  return lists.map((l) => {
    const o = new THREE.BufferGeometry();
    for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.attributes[k]);
    o.setIndex(l);
    return o;
  });
}

/**
 * Turn the parts of a prefab into as few draws as the eye allows.
 * near: textured surfaces keep their texture unless they are tiny; all plain things and all lamps are merged.
 * far:  everything solid becomes one painted mesh (textures averaged, snow included), plus windows and lights;
 *       the pools of light on the ground are left to the glow map.
 * `groups`: into how many sets the near windows are dealt (they switch on one set after the other).
 */
export function boil(parts: readonly Part[], far: boolean, groups: 2 | 3 = 3): DrawPart[] {
  const plain: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const spill: THREE.BufferGeometry[] = [];
  const out: DrawPart[] = [];
  const total = parts.reduce((a, p) => a + tris(p.geometry), 0);
  const c = new THREE.Color();
  for (const p of parts) {
    const n = p.material.name;
    if (n in GLOW) glow.push(plainGeo(p.geometry, c.setScalar(GLOW[n] / 8).clone(), false));
    else if (n === 'T_bulb') {
      if (far) glow.push(plainGeo(p.geometry, c.setScalar(0.62).clone(), false));
      else out.push({ ...p, channel: 'bulb' });
    } else if (n === 'T_window') {
      const g = plainGeo(p.geometry, null, true);
      if (far) out.push({ geometry: g, material: p.material, channel: 'winAll' });
      else dealPanes(g, groups).forEach((q, i) => q.index!.count && out.push({ geometry: q, material: p.material, channel: (['win0', 'win1', 'win2'] as const)[i] }));
    } else if (n === 'C_spill') {
      if (far) continue;
      spill.push(plainGeo(p.geometry, null, false));
    }
    else if (n === 'T_window_off') plain.push(plainGeo(p.geometry, c.set(0x2a3350).clone(), false, true));
    else if (n === 'T_plain') plain.push(plainGeo(p.geometry, null, false));
    else if (n === 'T_snow' && !far) out.push({ geometry: plainGeo(p.geometry, null, false), material: p.material });
    else if (n.startsWith('T_') && n !== 'T_gold' && (far || tris(p.geometry) < Math.max(110, total * 0.04))) plain.push(plainGeo(p.geometry, average(p.material), false));
    else if (n === 'C_paint') out.push({ ...p, channel: 'tint' });
    else out.push({ ...p });
    if (n === 'C_spill') out.push({ geometry: spill.pop()!, material: p.material, channel: 'spill' });
  }
  const merge = (l: THREE.BufferGeometry[]) => (l.length === 1 ? l[0] : mergeGeometries(l, false));
  if (plain.length) out.unshift({ geometry: merge(plain)!, material: surface('plain')! });
  if (glow.length) out.push({ geometry: merge(glow)!, material: surface('glow8')!, channel: 'bulb' });
  return out;
}
export const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/** Bounding sphere of a set of parts, as radius and height of the middle. */
export function measure(parts: readonly { geometry: THREE.BufferGeometry }[]): { radius: number; mid: number } {
  const b = new THREE.Box3();
  for (const p of parts) {
    p.geometry.computeBoundingBox();
    b.union(p.geometry.boundingBox!);
  }
  const mid = (b.min.y + b.max.y) / 2;
  const x = Math.max(-b.min.x, b.max.x), z = Math.max(-b.min.z, b.max.z);
  return { radius: Math.hypot(x, z, (b.max.y - b.min.y) / 2), mid };
}

/**
 * A cheap far version of a detailed model: corners are snapped to a grid and triangles that collapse are left out.
 * With `keep`, a small shape that would vanish (a light bulb) stays as one bigger diamond instead.
 */
export function coarse(g: THREE.BufferGeometry, cell: number, keep = false): THREE.BufferGeometry {
  const src = g.index ? g : g.clone().setIndex([...Array(g.attributes.position.count).keys()]);
  const pos = src.attributes.position as THREE.BufferAttribute;
  const idx = src.index!;
  const ids = new Map<string, number>();
  const at = new Int32Array(pos.count);
  const first: number[] = [];
  const snap = (v: number) => Math.round(v / cell);
  for (let i = 0; i < pos.count; i++) {
    const k = snap(pos.getX(i)) + ',' + snap(pos.getY(i)) + ',' + snap(pos.getZ(i));
    let id = ids.get(k);
    if (id === undefined) {
      ids.set(k, (id = first.length));
      first.push(i);
    }
    at[i] = id;
  }
  const out: number[] = [];
  const alive = new Uint8Array(first.length);
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
    if (at[a] === at[b] || at[b] === at[c] || at[a] === at[c]) continue;
    out.push(a, b, c);
    alive[at[a]] = alive[at[b]] = alive[at[c]] = 1;
  }
  const r = new THREE.BufferGeometry();
  const lone = keep ? first.filter((_, id) => !alive[id]) : [];
  const n = pos.count;
  for (const [name, a] of Object.entries(src.attributes) as [string, THREE.BufferAttribute][]) {
    if (!lone.length) {
      r.setAttribute(name, a);
      continue;
    }
    const size = a.itemSize;
    const Arr = a.array.constructor as new (n: number) => Float32Array;
    const l = new Arr((n + lone.length * 4) * size);
    for (let i = 0; i < n * size; i++) l[i] = a.array[i];
    lone.forEach((v, j) => {
      for (let q = 0; q < 4; q++) for (let s = 0; s < size; s++) l[(n + j * 4 + q) * size + s] = a.array[v * size + s];
    });
    r.setAttribute(name, new THREE.BufferAttribute(l, size, a.normalized));
  }
  if (lone.length) {
    const p = r.attributes.position as THREE.BufferAttribute;
    const s = cell * 0.55;
    lone.forEach((_, j) => {
      const v = n + j * 4;
      const x = p.getX(v), y = p.getY(v), z = p.getZ(v);
      p.setXYZ(v, x, y + s, z);
      p.setXYZ(v + 1, x + s, y - s * 0.5, z);
      p.setXYZ(v + 2, x - s * 0.5, y - s * 0.5, z + s * 0.87);
      p.setXYZ(v + 3, x - s * 0.5, y - s * 0.5, z - s * 0.87);
      out.push(v, v + 2, v + 1, v, v + 3, v + 2, v, v + 1, v + 3);
    });
  }
  r.setIndex(out);
  return r;
}
