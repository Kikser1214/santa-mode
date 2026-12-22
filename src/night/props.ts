/**
 * Small things for the Night, in the shapes the instancer wants. The Blender models are used wherever they
 * are loaded (pines, benches, snowmen, bridges ...); what the kits do not have, or have only for close-ups, is
 * modelled here from soft primitives with occlusion painted into the vertices.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hasModel, parts, surface } from '../models';
import { additiveFog } from '../render';
import { boil, measure, type Channel, type DrawPart, type SpeciesDef } from './field';

type V = [number, number, number];
type Bucket = 'plain' | 'snow' | 'glow' | 'window' | 'spill' | 'paint';

let _spill: THREE.Material | null = null;
/** Additive pool of light; vertex colour is its colour and falloff, instance colour how bright it is. */
export function spillMat(): THREE.Material {
  if (_spill) return _spill;
  const m = additiveFog(
    new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
  );
  m.name = 'night-spill';
  m.userData.noShadow = true;
  return (_spill = m);
}
let _paint: THREE.Material | null = null;
function paintMat(): THREE.Material {
  if (_paint) return _paint;
  _paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.2, envMapIntensity: 1.3 });
  _paint.name = 'night-paint';
  return _paint;
}

/** A little pot of clay: throw shapes in, get at most one mesh per material out. */
export class Clay {
  private b: Record<Bucket, THREE.BufferGeometry[]> = { plain: [], snow: [], glow: [], window: [], spill: [], paint: [] };
  private c = new THREE.Color();

  /** `ao`: how much darker the underside and the foot are. */
  add(g: THREE.BufferGeometry, color: number, at: V = [0, 0, 0], o: { rot?: V; scale?: V; to?: Bucket; k?: number; ao?: number } = {}): this {
    const to = o.to ?? 'plain';
    if (o.scale) g.scale(...o.scale);
    if (o.rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.rot)));
    g.translate(...at);
    const p = g.attributes.position, n = g.attributes.normal;
    const col = new Float32Array(p.count * 3);
    this.c.set(color).multiplyScalar(o.k ?? 1);
    g.computeBoundingBox();
    const y0 = g.boundingBox!.min.y, h = Math.max(0.01, g.boundingBox!.max.y - y0);
    const ao = to === 'glow' || to === 'window' ? 0 : (o.ao ?? 0.45);
    for (let i = 0; i < p.count; i++) {
      const up = n.getY(i) * 0.5 + 0.5;
      const k = 1 - ao * (1 - up) * 0.7 - ao * (1 - Math.min(1, (p.getY(i) - y0) / h)) * 0.45;
      col[i * 3] = this.c.r * k;
      col[i * 3 + 1] = this.c.g * k;
      col[i * 3 + 2] = this.c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (to !== 'window') g.deleteAttribute('uv');
    this.b[to].push(g.index ? g : g.setIndex([...Array(p.count).keys()]));
    return this;
  }
  box(w: number, h: number, d: number, color: number, at: V, o: Parameters<Clay['add']>[3] & { r?: number; seg?: number } = {}) {
    const r = Math.min(o.r ?? 0.12, w / 2.01, h / 2.01, d / 2.01);
    return this.add(new RoundedBoxGeometry(w, h, d, o.seg ?? 1, r), color, [at[0], at[1] + h / 2, at[2]], o);
  }
  tube(r0: number, r1: number, h: number, color: number, at: V, o: Parameters<Clay['add']>[3] & { seg?: number; open?: boolean } = {}) {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, o.seg ?? 8, 1, o.open ?? false), color, [at[0], at[1] + (o.rot ? 0 : h / 2), at[2]], o);
  }
  ball(r: number, color: number, at: V, o: Parameters<Clay['add']>[3] & { seg?: number } = {}) {
    const s = o.seg ?? 8;
    return this.add(new THREE.SphereGeometry(r, s, Math.max(4, Math.round(s * 0.7))), color, at, o);
  }
  /** Soft oval of light on the ground, brightest in the middle. `sz` stretches it, `head` pushes the bright spot along z. */
  pool(r: number, color: number, at: V, k: number, sz = 1, head = 0, seg = 18) {
    const g = new THREE.BufferGeometry();
    const c = new THREE.Color(color).multiplyScalar(k);
    const pos: number[] = [at[0], at[1], at[2] + head * r * sz], col: number[] = [c.r, c.g, c.b], idx: number[] = [];
    for (const [q, f] of [[0.34, 0.5], [0.66, 0.16], [1, 0]])
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        pos.push(at[0] + Math.cos(a) * r * q, at[1], at[2] + (Math.sin(a) * q + head * (1 - q)) * r * sz);
        col.push(c.r * f, c.g * f, c.b * f);
      }
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      idx.push(0, 1 + j, 1 + i);
      for (const a of [1, 1 + seg]) idx.push(a + i, a + j, a + seg + i, a + j, a + seg + j, a + seg + i);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    this.b.spill.push(g);
    return this;
  }
  done(): DrawPart[] {
    const out: DrawPart[] = [];
    const M: Record<Bucket, [() => THREE.Material, Channel | undefined]> = {
      plain: [() => surface('plain')!, undefined], snow: [() => surface('snow')!, undefined], paint: [paintMat, 'tint'],
      window: [() => surface('window')!, 'win0'], glow: [() => surface('glow8')!, 'bulb'], spill: [spillMat, 'spill'],
    };
    for (const k of Object.keys(M) as Bucket[]) {
      const l = this.b[k];
      if (l.length) out.push({ geometry: l.length === 1 ? l[0] : mergeGeometries(l, false)!, material: M[k][0](), channel: M[k][1] });
    }
    return out;
  }
}

const SNOW = 0xeef4fc;

function def(name: string, near: DrawPart[], far: DrawPart[], nearAt: number, farAt = nearAt, shadow: THREE.BufferGeometry | null = null): SpeciesDef {
  return { name, near, far, ...measure(near), nearAt, farAt, shadow };
}

/** A model from the shared files when it is there, otherwise the clay one. `far` copies are always clay. */
function pick(file: string, node: string): DrawPart[] | null {
  if (!hasModel(file)) return null;
  try {
    return boil(parts(file, node), true);
  } catch {
    return null;
  }
}

function clayTree(h: number, r: number, tiers: number, green: number, seg: number, shade = 0.6): DrawPart[] {
  const c = new Clay();
  c.tube(r * 0.14, r * 0.1, h * 0.22, 0x6a4a34, [0, 0, 0], { seg: 5, open: true });
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const y = h * (0.12 + t * 0.74), q = r * (1 - t * 0.72), th = (h / tiers) * 1.45;
    c.add(new THREE.ConeGeometry(q, th, seg, 1, true), green, [0, y + th / 2, 0], { ao: shade });
  }
  // frosted from the tip of every tier down: no hard stripes, half the triangles
  const out = c.done();
  const g = out[0].geometry, p = g.attributes.position, n = g.attributes.normal, col = g.attributes.color as THREE.BufferAttribute;
  const snow = new THREE.Color(SNOW).multiplyScalar(0.86), leaf = new THREE.Color(green);
  for (let i = 0; i < p.count; i++) {
    const q = Math.hypot(p.getX(i), p.getZ(i));
    if (n.getY(i) <= 0.05 || p.getY(i) < h * 0.1) continue;
    const k = q < r * 0.05 ? 0.62 : 0.02 + 0.2 * (p.getY(i) / h);
    col.setXYZ(i, leaf.r + (snow.r - leaf.r) * k, leaf.g + (snow.g - leaf.g) * k, leaf.b + (snow.b - leaf.b) * k);
  }
  return out;
}

export function treeDefs(): SpeciesDef[] {
  const cone = (r: number, h: number) => new THREE.ConeGeometry(r, h, 6, 1, true).translate(0, h / 2 + 0.6, 0);
  const out: SpeciesDef[] = [];
  for (const [node, h, r, green] of [['pine_a', 7.4, 2.5, 0x2f6b4c], ['pine_b', 6.4, 2.2, 0x357556], ['pine_c', 5.2, 1.9, 0x2c6350]] as const) {
    let near = pick('pine', node);
    let H: number = h, R: number = r;
    if (near) {
      const b = new THREE.Box3();
      for (const p of near) {
        p.geometry.computeBoundingBox();
        b.union(p.geometry.boundingBox!);
      }
      H = b.max.y;
      R = Math.max(b.max.x, b.max.z);
    }
    const far = clayTree(H, R * 0.96, 3, green, 6);
    near ??= clayTree(H, R, 5, green, 11);
    out.push(def(node, near, far, 55, 780, cone(R * 0.82, H * 0.9)));
  }
  return out;
}

export function propDefs(): Record<string, SpeciesDef[]> {
  const lamp = (seg: number) => {
    const c = new Clay();
    if (seg > 4) c.tube(0.22, 0.13, 0.7, 0x35405a, [0, 0, 0], { seg });
    c.tube(0.09, 0.07, 4.3, 0x35405a, [0, 0.3, 0], { seg: Math.max(4, seg - 2), open: true });
    c.tube(0.06, 0.06, 0.9, 0x35405a, [0, 4.55, 0.4], { rot: [Math.PI / 2, 0, 0], seg: 4, open: true });
    c.tube(0.2, 0.3, 0.55, 0xffc070, [0, 3.95, 0.8], { to: 'glow', k: 0.62, seg });
    c.tube(0.4, 0.1, 0.24, 0x35405a, [0, 4.48, 0.8], { seg });
    c.ball(0.3, SNOW, [0, 4.72, 0.8], { scale: [1, 0.45, 1], seg, ao: 0.15 });
    c.pool(8.5, 0xffa24a, [0, 0.12, 1.2], 0.62, 1, 0, seg > 4 ? 18 : 8);
    return c.done();
  };
  const car = (kind: 0 | 1 | 2, near: boolean) => {
    const c = new Clay();
    const L = [4.3, 3.7, 4.7][kind], cab = [2.1, 1.9, 2.9][kind], cz = [-0.25, -0.2, -0.5][kind], H = kind === 2 ? 0.92 : 0.72;
    const seg = near ? 2 : 1;
    c.box(1.86, 0.72, L, 0xffffff, [0, 0.36, 0], { to: 'paint', r: 0.28, seg });
    c.box(1.6, H, cab, 0xffffff, [0, 0.98, cz], { to: 'paint', r: 0.3, seg });
    c.box(1.66, H * 0.55, cab - 0.45, 0x2b3854, [0, 1.12, cz], { r: 0.05 });
    c.box(1.3, H * 0.55, cab + 0.08, 0x2b3854, [0, 1.12, cz], { r: 0.05 });
    if (near) {
      for (const x of [-0.82, 0.82]) for (const z of [-L * 0.3, L * 0.3]) c.tube(0.36, 0.36, 0.26, 0x2a2c36, [x, 0.36, z], { rot: [0, 0, Math.PI / 2], seg: 10 });
      c.box(1.7, 0.16, 0.12, 0x9aa3b8, [0, 0.42, L / 2], { r: 0.04 }).box(1.7, 0.16, 0.12, 0x9aa3b8, [0, 0.42, -L / 2], { r: 0.04 });
    } else c.box(1.8, 0.4, L * 0.84, 0x2a2c36, [0, 0.04, 0], { r: 0.05 });
    return { c, L, H, cab, cz, seg };
  };
  const parked = ([0, 2] as const).map((k) => {
    const n = car(k, true), f = car(k, false);
    for (const q of [n, f]) {
      q.c.box(1.56, 0.26, q.cab - 0.1, SNOW, [0, 0.94 + q.H, q.cz], { to: q === n ? 'snow' : undefined, r: 0.13, seg: q.seg, ao: 0.2 });
      const hood = q.L / 2 - q.cz - q.cab / 2;
      q.c.box(1.7, 0.2, hood, SNOW, [0, 1.0, q.L / 2 - hood / 2], { to: q === n ? 'snow' : undefined, r: 0.1, seg: q.seg, ao: 0.2 });
    }
    return def(`parked${k}`, n.c.done(), f.c.done(), 52, 330);
  });
  const driving = ([0, 1, 2] as const).map((k) => {
    const n = car(k, true), f = car(k, false);
    for (const q of [n, f]) {
      for (const x of [-0.62, 0.62]) {
        q.c.box(0.36, 0.2, 0.1, 0xfff2cc, [x, 0.66, q.L / 2], { to: 'glow', k: 0.9, r: 0.04 });
        q.c.box(0.36, 0.16, 0.1, 0xff2a20, [x, 0.7, -q.L / 2], { to: 'glow', k: 0.55, r: 0.04 });
      }
      q.c.pool(3.1, 0xffe0a0, [0, 0.13, q.L / 2 + 6.4], 0.85, 2.3, -0.62);
      q.c.pool(1.9, 0xff2a18, [0, 0.13, -q.L / 2 - 1.1], 0.5);
    }
    if (k === 1) {
      // somebody drives home with a tree on the roof
      n.c.add(new THREE.ConeGeometry(0.62, 3.4, 8), 0x2f6b4c, [0, 1.98, -0.2], { rot: [-Math.PI / 2, 0, 0] });
    }
    return def(`car${k}`, n.c.done(), f.c.done(), 90, 430);
  });
  const plough = (() => {
    const c = new Clay();
    c.box(2.4, 1.3, 5.6, 0xf08a1c, [0, 0.7, -0.5], { r: 0.25, seg: 2 });
    c.box(2.3, 1.5, 1.9, 0xf6a53a, [0, 1.6, 1.3], { r: 0.3, seg: 2 });
    c.box(2.34, 0.8, 1.3, 0x2b3854, [0, 2.1, 1.45], { r: 0.06 });
    c.box(2.2, 0.9, 3, 0x8a93a8, [0, 1.9, -1.8], { r: 0.15 }).box(2, 0.5, 2.7, SNOW, [0, 2.6, -1.8], { r: 0.24, ao: 0.2 });
    c.add(new THREE.CylinderGeometry(1.2, 1.2, 3.7, 12, 1, true, -0.9, 1.8), 0xffc21f, [0.25, 1, 2.1], { rot: [0, 0.35, Math.PI / 2] });
    for (const x of [-1.05, 1.05]) for (const z of [-2.3, -1.2, 1.5]) c.tube(0.52, 0.52, 0.36, 0x2a2c36, [x, 0.52, z], { rot: [0, 0, Math.PI / 2], seg: 12 });
    c.ball(0.26, 0xffa010, [0, 3.25, 1.3], { to: 'glow', k: 1, seg: 8 });
    for (const x of [-0.8, 0.8]) c.box(0.42, 0.26, 0.1, 0xfff2cc, [x, 1.5, 2.28], { to: 'glow', k: 0.9 });
    c.pool(3.6, 0xffe0a0, [0, 0.13, 9.6], 0.9, 2.2, -0.6).pool(8, 0xff9010, [0, 0.14, 0], 0.55);
    const d = c.done();
    return def('plough', d, d, 200, 520);
  })();
  const person = (wave: boolean, far: boolean) => {
    const c = new Clay();
    const seg = far ? 5 : 8;
    c.tube(0.3, 0.2, 0.86, 0xffffff, [0, 0.55, 0], { to: 'paint', seg });
    c.ball(0.23, 0xffffff, [0, 1.36, 0], { to: 'paint', seg, scale: [1, 0.7, 0.9] });
    if (!far) for (const x of [-0.11, 0.11]) c.box(0.16, 0.62, 0.2, 0x2f3a55, [x, 0, x * 0.9], { r: 0.06 });
    else c.box(0.36, 0.6, 0.24, 0x2f3a55, [0, 0, 0], { r: 0.06 });
    c.ball(0.19, 0xf0b890, [0, 1.62, 0.02], { seg });
    c.tube(0.21, 0.06, 0.34, 0xffffff, [0, 1.68, -0.02], { to: 'paint', seg });
    c.ball(0.09, SNOW, [0, 2.05, -0.03], { seg: 5 });
    if (wave) for (const s of [-1, 1]) c.tube(0.08, 0.08, 0.72, 0xffffff, [s * 0.42, 1.66, 0], { to: 'paint', rot: [0, 0, -s * 0.5], seg: 5 });
    else for (const s of [-1, 1]) c.tube(0.08, 0.08, 0.66, 0xffffff, [s * 0.31, 1.08, 0.06], { to: 'paint', rot: [0.2, 0, s * 0.18], seg: 5 });
    return c.done();
  };
  const dog = new Clay()
    .box(0.26, 0.28, 0.72, 0xb8783c, [0, 0.3, 0], { r: 0.12 }).ball(0.17, 0xc88848, [0, 0.72, 0.42], { seg: 6 }).box(0.1, 0.1, 0.18, 0x3a3040, [0, 0.62, 0.56], { r: 0.04 })
    .box(0.24, 0.32, 0.12, 0x8a5a34, [0, 0, 0.26], { r: 0.05 }).box(0.24, 0.32, 0.12, 0x8a5a34, [0, 0, -0.28], { r: 0.05 }).tube(0.05, 0.03, 0.36, 0xc88848, [0, 0.72, -0.42], { rot: [-0.7, 0, 0], seg: 5 })
    .done();
  const hedge = new Clay()
    .box(0.95, 1.1, 5, 0x2f6b4c, [0, 0, 0], { r: 0.3, seg: 1, ao: 0.6 }).box(0.9, 0.34, 4.9, SNOW, [0.03, 0.95, 0], { r: 0.16, ao: 0.2 }).done();
  const bush = new Clay().ball(0.95, 0x2f6b4c, [0, 0.55, 0], { scale: [1, 0.85, 1], seg: 7, ao: 0.6 }).ball(0.82, SNOW, [0.04, 0.86, 0.02], { scale: [1, 0.66, 1], seg: 7, ao: 0.2 }).done();
  const bridge = (() => {
    // one metre long, one metre from the middle to the kerb: stretched to fit
    const c = new Clay();
    for (const s of [-1, 1]) {
      c.add(new THREE.BoxGeometry(0.12, 1.15, 1), 0x8f98ac, [s * 1.08, 0.5, 0]).add(new THREE.BoxGeometry(0.17, 0.16, 1.01), SNOW, [s * 1.08, 1.15, 0], { ao: 0.1 });
      c.add(new THREE.BoxGeometry(0.5, 0.3, 1), 0xb9c4da, [s * 1.3, 0.02, 0]);
    }
    return c.done();
  })();
  const vent = new Clay().tube(0.55, 0.55, 0.05, 0x3a3f50, [0, 0.03, 0], { seg: 12 }).pool(1.7, 0xffa040, [0, 0.14, 0], 0.18).done();
  const mail = new Clay().box(0.6, 1.15, 0.52, 0xd2232f, [0, 0.15, 0], { r: 0.16, seg: 2 }).box(0.5, 0.16, 0.44, SNOW, [0, 1.26, 0], { r: 0.08 }).box(0.4, 0.07, 0.06, 0x23242c, [0, 0.95, 0.26], { r: 0.02 }).done();
  const hydrant = new Clay().tube(0.19, 0.16, 0.7, 0xe0323c, [0, 0, 0], { seg: 8 }).ball(0.18, 0xe0323c, [0, 0.7, 0], { seg: 8 }).tube(0.07, 0.07, 0.5, 0xe0323c, [0, 0.46, 0], { rot: [0, 0, Math.PI / 2], seg: 6 }).ball(0.14, SNOW, [0, 0.84, 0], { seg: 6, scale: [1, 0.6, 1] }).done();
  const dumpster = new Clay()
    .box(2.1, 1.15, 1.25, 0x3f9a5c, [0, 0.15, 0], { r: 0.08 }).box(2.2, 0.12, 1.34, 0x2f7746, [0, 1.25, 0], { r: 0.04 }).box(1.9, 0.24, 1.1, SNOW, [0.05, 1.34, 0], { r: 0.12, ao: 0.2 })
    .ball(0.42, 0x3a3f50, [1.45, 0.32, 0.25], { seg: 7, scale: [1, 0.8, 1] }).done();
  const bench = pick('world_props', 'bench') ?? new Clay().box(1.8, 0.1, 0.5, 0x9a643c, [0, 0.45, 0], { r: 0.04 }).box(1.8, 0.5, 0.08, 0x9a643c, [0, 0.62, -0.28], { r: 0.04 }).box(1.7, 0.14, 0.46, SNOW, [0, 0.54, 0], { r: 0.07 }).done();
  const clayMan = () => new Clay()
    .ball(0.68, SNOW, [0, 0.56, 0], { seg: 10, ao: 0.3 }).ball(0.49, SNOW, [0, 1.36, 0], { seg: 10, ao: 0.3 }).ball(0.35, SNOW, [0, 1.98, 0], { seg: 10, ao: 0.3 })
    .tube(0.07, 0.01, 0.4, 0xff7a1a, [0, 1.98, 0.5], { rot: [Math.PI / 2, 0, 0], seg: 5 }).tube(0.36, 0.36, 0.06, 0x2f3a55, [0, 2.2, 0], { seg: 9 }).tube(0.24, 0.22, 0.4, 0x2f3a55, [0, 2.24, 0], { seg: 9 }).done();
  const men = ['snowman_dip', 'snowman_intern', 'snowman_rekt'].map((n) => pick('world_props', n)).filter((x): x is DrawPart[] => !!x);
  const kerb = 115;
  return {
    lamp: [def('lamp', lamp(8), lamp(4), 70, 620)],
    parked,
    car: driving,
    plough: [plough],
    walker: [def('walker', person(false, false), person(false, true), 60, 260)],
    waver: [def('waver', person(true, false), person(true, true), 60, 260)],
    dog: [def('dog', dog, [], 120)],
    hedge: [def('hedge', hedge, new Clay().add(new THREE.BoxGeometry(0.95, 1.05, 5), 0x2f6b4c, [0, 0.5, 0], { ao: 0.6 }).add(new THREE.BoxGeometry(0.98, 0.22, 5), SNOW, [0, 1.12, 0], { ao: 0.15 }).done(), 60, 420)],
    bush: [def('bush', bush, [], 240)],
    bridge: [{ ...def('bridge', bridge, bridge, 100, 600), radius: 24 }],
    manhole: [def('manhole', vent, [], 120)],
    mailbox: [def('mailbox', mail, [], kerb)],
    hydrant: [def('hydrant', hydrant, [], kerb)],
    dumpster: [def('dumpster', dumpster, [], 170)],
    bench: [def('bench', bench, [], kerb)],
    snowman: (men.length ? men.slice(0, 2) : [clayMan()]).map((m, i) => def(`snowman${i}`, m, clayMan(), 45, 200)),
  };
}

/** The night train, for as long as the kit has none: an engine and a coach full of lit windows. */
export function trainDefs(): { engine: SpeciesDef; coach: SpeciesDef; length: number } {
  const wheels = (c: Clay, zs: number[]) => {
    for (const x of [-0.85, 0.85]) for (const z of zs) c.tube(0.45, 0.45, 0.2, 0x3a3f50, [x, 0.6, z], { rot: [0, 0, Math.PI / 2], seg: 10 });
  };
  const pane = (c: Clay, x: number, z: number) =>
    c.add(new THREE.PlaneGeometry(1.15, 1), 0xffb85c, [x, 2.55, z], { to: 'window', rot: [0, x > 0 ? Math.PI / 2 : -Math.PI / 2, 0], k: 1.25 });
  const coach = new Clay();
  coach.box(2.7, 0.5, 13, 0x3a4152, [0, 0.75, 0], { r: 0.1 }).box(2.8, 2.7, 13.2, 0xb8262f, [0, 1.15, 0], { r: 0.4, seg: 2 }).box(2.86, 0.5, 13, 0xf1e3c4, [0, 1.42, 0], { r: 0.1 });
  coach.box(2.5, 0.4, 13, SNOW, [0, 3.7, 0], { to: 'snow', r: 0.2, ao: 0.15 });
  for (const x of [-1.42, 1.42]) for (let k = -4; k <= 4; k++) pane(coach, x, k * 1.42);
  wheels(coach, [-5, -3.8, 3.8, 5]);
  coach.pool(3.6, 0xffb050, [0, 0.35, 0], 0.4, 2.2);
  const engine = new Clay();
  engine.box(2.6, 0.5, 9.4, 0x3a4152, [0, 0.75, 0], { r: 0.1 }).tube(1.15, 1.15, 5.6, 0x2f7a52, [0, 2.35, 1.6], { rot: [Math.PI / 2, 0, 0], seg: 16 });
  engine.box(2.7, 2.9, 2.8, 0xb8262f, [0, 1.15, -2.8], { r: 0.25, seg: 2 }).box(3, 0.3, 3.2, SNOW, [0, 4, -2.8], { to: 'snow', r: 0.14 });
  engine.tube(0.32, 0.5, 1.2, 0x3a3f50, [0, 3.3, 3.4], { seg: 12 }).ball(0.42, 0xf2b441, [0, 3.45, 1.4], { seg: 10 });
  engine.tube(1.22, 1.22, 0.2, 0xf2b441, [0, 2.35, 4.4], { rot: [Math.PI / 2, 0, 0], seg: 16 });
  // a wreath round the lamp
  engine.add(new THREE.TorusGeometry(0.62, 0.17, 6, 16), 0x2c6a48, [0, 2.4, 4.6]).ball(0.34, 0xfff0c8, [0, 2.4, 4.6], { to: 'glow', k: 1, seg: 8 });
  engine.box(2.6, 0.9, 0.7, 0xc2303a, [0, 0.3, 4.9], { r: 0.2 });
  wheels(engine, [-3.4, -1.4, 0.4, 2.2, 3.8]);
  engine.pool(4.4, 0xffe4b0, [0, 0.35, 15], 0.9, 2.6, -0.6);
  for (const x of [-1.37, 1.37]) pane(engine, x, -2.8);
  const e = engine.done(), k = coach.done();
  return { engine: def('engine', e, e, 300, 700), coach: def('coach', k, k, 300, 700), length: 14 };
}
