/**
 * The year's decorations: every month the elves put something else out, and take last month's away.
 * Built by art/life_season_q*.py (helpers in art/life_seasonlib.py).
 *
 * To keep the files small each month is ONE mesh: its groups stand in a row, 14 m apart, the parts that
 * move in cells of their own, and `meta` on the node says what is where. Paint and baked occlusion are
 * packed into the UVs (r + 256 g, b + 256 * occlusion) and there are no normals; `monthData` cuts the
 * row apart and works both out again. At rest a month costs one draw per material plus its movers.
 */
import * as THREE from 'three';
import type { Animated, ShowcaseItem } from '../../core/model';
import { hasModel, model, surface } from '../../models';
import { FIRST_CASH, PAD_AT, PARKED, START, WORKSHOP_UPGRADE_AT } from '../../sim/townmap';
import { plotPosition } from '../../workshop/layout';
import { footprint, type FootPiece } from './footprint';
import { blockers, DECOR, LAMPS, RESERVED, TAU, type Circle } from './shared';
import type { LifeHost, LifePart, LifeState } from './types';

const NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] as const;
const FILE = (m: number) => `life_season_q${Math.floor(m / 3) + 1}`;

export const SEASON_MODELS: readonly string[] = ['life_season_q1', 'life_season_q2', 'life_season_q3', 'life_season_q4'];

// ------------------------------------------------------------------ where things stand

interface Spot {
  /** Node name in the month's model. */
  n: string;
  x: number;
  z: number;
  /** 0 = its front looks at the camera (+Z). */
  yaw: number;
  /** Radius it keeps clear, and the circle the animals walk round. */
  r: number;
}

/**
 * Free ground, as the town stands today (the strips beside the front street are full of the town's own
 * clutter): F and G sit between two streets just outside the plaza and C beside the front street, all three
 * on screen from the start; H, I, J are one screen to the side of the van and the sleigh; the rest lie
 * behind the plaza and are only used in December. The town's snow drifts (land seed 1, the same every game) lie on H, J and N
 * and leave I clear, so the third joke of a month stands at I. [x, z, yaw, the largest radius that fits]
 */
const SITE = {
  F: [18.2, 18.2, -0.3, 3.0],
  G: [-18.2, 18.2, 0.3, 3.0],
  C: [8.0, 42.0, -0.2, 2.8],
  H: [-31, 27, 0.35, 4.3],
  I: [-38.5, 13.5, 0.4, 4.2],
  J: [38.5, 13.5, -0.4, 4.2],
  M: [-31, -27, 0.3, 4.3],
  N: [31, -27, -0.3, 4.3],
  S: [-9, -42, 0.15, 2.8],
  T: [8.5, -42, -0.15, 2.7],
} as const;
type SiteName = keyof typeof SITE;

/** Every place a decoration can ever stand: whoever scatters things over the town should keep off these. */
export const SEASON_SITES: readonly Circle[] = Object.values(SITE).map((s) => ({ x: s[0], z: s[1], r: s[3] }));

const at = (n: string, site: SiteName, r = 2.6): Spot => ({ n, x: SITE[site][0], z: SITE[site][1], yaw: SITE[site][2], r: Math.min(r, SITE[site][3]) });

const PLAN: Spot[][] = [
  [at('jan_snowman', 'C', 2.4), at('jan_trees', 'G', 2.8), at('jan_returns', 'F', 2.8), at('jan_gym', 'H'), at('jan_bottles', 'I')],
  [at('feb_table', 'C'), at('feb_chocs', 'G'), at('feb_arch', 'F', 2.9), at('feb_cupid', 'H'), at('feb_sorry', 'I', 2.8)],
  [at('mar_hen', 'C'), at('mar_paint', 'G'), at('mar_eggs', 'F'), at('mar_hunt', 'I'), at('mar_spring', 'J', 2.2)],
  [at('apr_taxes', 'F', 3), at('apr_shrine', 'G', 2.9), at('apr_shred', 'I', 3)],
  [at('may_scale', 'F', 2.4), at('may_gym', 'G', 3), at('may_mill', 'I', 3.2)],
  [at('jun_beach', 'F', 3), at('jun_guard', 'G', 2.8), at('jun_towels', 'I', 3.9)],
  [at('jul_grill', 'F', 3), at('jul_flamingo', 'G', 2.9), at('jul_ice', 'I', 3.9)],
  [at('aug_sale', 'F'), at('aug_tube', 'G', 3), at('aug_till', 'I', 2.7)],
  [at('sep_books', 'F', 3), at('sep_class', 'G', 2.7), at('sep_bus', 'I', 3.9)],
  [at('oct_bones', 'F', 3), at('oct_pumpkins', 'G'), at('oct_graves', 'I', 3.5)],
  [at('nov_turkey', 'F', 3), at('nov_board', 'G', 2.5), at('nov_table', 'I', 3.8)],
  [at('dec_gifts', 'F', 2.8), at('dec_neon', 'G', 2.8), at('dec_tree', 'C', 2.5), at('dec_deer', 'I', 3.7), at('dec_tree', 'M', 2.5), at('dec_tree', 'S', 2.5)],
];

/** Confetti for the months that party, snow for the rest. */
const BURST: number[][] = [
  [0xff4f9a, 0xffd43a, 0x5cbcf5, 0xffffff],
  [0xff4f9a, 0xff8fbf, 0xd8232f, 0xffffff],
  [0xffd43a, 0x8fd14a, 0xff8fbf, 0x5cbcf5],
  [0xffd43a, 0x8fd14a, 0xff8fbf, 0xffffff],
  [0xff4f9a, 0xffd43a, 0x8fd14a, 0x5cbcf5],
  [0xffffff, 0x5cbcf5, 0xffd43a, 0xeaf2ff],
  [0xffffff, 0x5cbcf5, 0xffd43a, 0xeaf2ff],
  [0xffffff, 0x5cbcf5, 0xffd43a, 0xeaf2ff],
  [0xf47c1c, 0xffd43a, 0xa56a3c, 0xffffff],
  [0xf47c1c, 0x8748d0, 0x8fd14a, 0xffffff],
  [0xd8232f, 0xffd43a, 0xffffff, 0xeaf2ff],
  [0xd8232f, 0x1f9a52, 0xffd43a, 0xffffff],
];

// ------------------------------------------------------------------ is a spot free? (checked in dev for every group)

const PADS: (readonly [number, number])[] = [...Object.values(PAD_AT), WORKSHOP_UPGRADE_AT, START, FIRST_CASH];

/** Why a decoration of radius r may not stand at (x, z), or null if it may. */
export function blocked(host: LifeHost | null, x: number, z: number, r: number): string | null {
  const rad = Math.hypot(x, z);
  if (rad < 20.5 + r) return 'on the plaza';
  if (Math.abs(rad - 49) < 3.4 + r) return 'on the ring road';
  for (let k = 0; k < 12; k++) {
    const c = Math.cos((k / 12) * TAU);
    const s = Math.sin((k / 12) * TAU);
    const t = Math.min(k % 2 ? 54 : 49, Math.max(16, x * c + z * s));
    if (Math.hypot(x - c * t, z - s * t) < 3.4 + r) return `on path ${k}`;
  }
  if (Math.abs(x) < 3.4 + r && Math.abs(z) > 60) return 'on the gate road or the runway';
  for (let i = 0; i < 12; i++) {
    const p = plotPosition(i);
    const d = Math.max(Math.abs(x - p.x), Math.abs(z - p.z));
    if (d < 10.5 || d < 8.9 + r) return `on plot ${i}`;
  }
  for (const p of PADS) if (Math.hypot(x - p[0], z - p[1]) < Math.max(4.5, 3 + r)) return `on the pad at ${p[0]}, ${p[1]}`;
  for (const p of PARKED) if (Math.hypot(x - p.x, z - p.z) < p.r + 1.5 + r) return 'too close to the van, the sleigh or the bench';
  for (const c of RESERVED) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return 'on reserved ground';
  for (const p of LAMPS) if (Math.hypot(x - p[0], z - p[1]) < 0.9 + r) return 'on a lamp post';
  for (const c of DECOR) if (Math.hypot(x - c[0], z - c[1]) < c[2] + r) return `on the fixed decor at ${c[0]}, ${c[1]}`;
  if (host && !host.free(x, z, r)) return 'something solid is there';
  return null;
}

// ------------------------------------------------------------------ cutting a month's mesh apart

interface MoverDef {
  c: number;
  at: [number, number, number];
  anim: string;
  ax?: string;
  amp?: number;
  speed?: number;
  phase?: number;
  amp2?: number;
  speed2?: number;
  lo?: number;
  rise?: number;
  period?: number;
  sh?: number;
}
interface GroupDef {
  n: string;
  c: number;
  m: MoverDef[];
}
interface Piece {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
}
interface MonthData {
  groups: Map<string, GroupDef>;
  cells: Piece[][];
}

const SRGB = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
/** kit.ao(): shadows drift to a cold blue instead of black. Same numbers as AO_TINT in art/life_seasonlib.py. */
const AO_TINT = [0.36, 0.4, 0.62];
const AO_LEVELS = 63;

/** Area-weighted normals, shared by every vertex at the same place: bevelled edges come out soft, big faces flat. */
function normalsFor(pos: Float32Array, index: Uint16Array | Uint32Array): Float32Array {
  const nv = pos.length / 3;
  // 1. what each vertex thinks on its own
  const own = new Float32Array(nv * 3);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3;
    const b = index[t + 1] * 3;
    const c = index[t + 2] * 3;
    const ux = pos[b] - pos[a];
    const uy = pos[b + 1] - pos[a + 1];
    const uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a];
    const vy = pos[c + 1] - pos[a + 1];
    const vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (let k = 0; k < 3; k++) {
      const w = index[t + k] * 3;
      own[w] += nx;
      own[w + 1] += ny;
      own[w + 2] += nz;
    }
  }
  // 2. vertices on the same spot agree with each other, unless they face away from each other
  //    (the two sides of an awning: summed, those would cancel to nothing and shade black)
  const next = new Int32Array(nv).fill(-1);
  const head = new Map<number, number>();
  for (let v = 0; v < nv; v++) {
    const key = ((Math.round(pos[v * 3] * 500) + 16384) * 32768 + Math.round(pos[v * 3 + 1] * 500) + 16384) * 32768 + Math.round(pos[v * 3 + 2] * 500) + 16384;
    const h = head.get(key);
    if (h !== undefined) next[v] = h;
    head.set(key, v);
  }
  const first = new Int32Array(nv);
  head.forEach((h) => {
    for (let v = h; v >= 0; v = next[v]) first[v] = h;
  });
  const out = new Float32Array(nv * 3);
  for (let v = 0; v < nv; v++) {
    const ax = own[v * 3];
    const ay = own[v * 3 + 1];
    const az = own[v * 3 + 2];
    const al = Math.hypot(ax, ay, az);
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (let u = first[v]; u >= 0; u = next[u]) {
      const bx = own[u * 3];
      const by = own[u * 3 + 1];
      const bz = own[u * 3 + 2];
      if (u !== v && ax * bx + ay * by + az * bz < 0.1 * al * Math.hypot(bx, by, bz)) continue;
      sx += bx;
      sy += by;
      sz += bz;
    }
    const l = Math.hypot(sx, sy, sz);
    if (l > 1e-9) {
      out[v * 3] = sx / l;
      out[v * 3 + 1] = sy / l;
      out[v * 3 + 2] = sz / l;
    } else out[v * 3 + 1] = 1;
  }
  return out;
}

const monthCache = new Map<number, MonthData | null>();

function monthData(m: number): MonthData | null {
  const hit = monthCache.get(m);
  if (hit !== undefined) return hit;
  let data: MonthData | null = null;
  if (PLAN[m].length && hasModel(FILE(m))) {
    try {
      data = cut(model(FILE(m), NAMES[m]).children[0]);
    } catch (e) {
      console.error(`seasons: ${NAMES[m]} did not load`, e);
    }
  }
  monthCache.set(m, data);
  return data;
}

function cut(node: THREE.Object3D): MonthData {
  const meta = JSON.parse(node.userData.meta as string) as { cell: number; cols: number; rows: number; groups: GroupDef[] };
  const ox = (meta.cols - 1) / 2;
  const oz = (meta.rows - 1) / 2;
  const cells: Piece[][] = [];
  node.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const P = mesh.geometry.attributes.position;
    const UV = mesh.geometry.attributes.uv;
    const I = mesh.geometry.index!;
    const nv = P.count;
    const cellOf = new Int16Array(nv);
    const local = new Int32Array(nv);
    const vcount: number[] = [];
    const tcount: number[] = [];
    for (let v = 0; v < nv; v++) {
      const c = Math.round(-P.getZ(v) / meta.cell + oz) * meta.cols + Math.round(P.getX(v) / meta.cell + ox);
      cellOf[v] = c;
      local[v] = vcount[c] ?? 0;
      vcount[c] = local[v] + 1;
    }
    for (let t = 0; t < I.count; t += 3) {
      const c = cellOf[I.getX(t)];
      tcount[c] = (tcount[c] ?? 0) + 1;
    }
    const pos: Float32Array[] = [];
    const col: Float32Array[] = [];
    const idx: (Uint16Array | Uint32Array)[] = [];
    const fill: number[] = [];
    vcount.forEach((n, c) => {
      pos[c] = new Float32Array(n * 3);
      col[c] = new Float32Array(n * 3);
      idx[c] = n > 65535 ? new Uint32Array((tcount[c] ?? 0) * 3) : new Uint16Array((tcount[c] ?? 0) * 3);
      fill[c] = 0;
    });
    for (let v = 0; v < nv; v++) {
      const c = cellOf[v];
      const at = local[v] * 3;
      pos[c][at] = P.getX(v) - ((c % meta.cols) - ox) * meta.cell;
      pos[c][at + 1] = P.getY(v);
      pos[c][at + 2] = P.getZ(v) + (Math.floor(c / meta.cols) - oz) * meta.cell;
      const u = Math.round(UV.getX(v));
      const w = Math.round(UV.getY(v));
      const k = Math.min(1, (w >> 8) / AO_LEVELS);
      const dark = 0.35 + 0.65 * k;
      col[c][at] = SRGB[u & 255] * (AO_TINT[0] + (1 - AO_TINT[0]) * k) * dark;
      col[c][at + 1] = SRGB[(u >> 8) & 255] * (AO_TINT[1] + (1 - AO_TINT[1]) * k) * dark;
      col[c][at + 2] = SRGB[w & 255] * (AO_TINT[2] + (1 - AO_TINT[2]) * k) * dark;
    }
    for (let t = 0; t < I.count; t += 3) {
      const c = cellOf[I.getX(t)];
      for (let k = 0; k < 3; k++) idx[c][fill[c]++] = local[I.getX(t + k)];
    }
    vcount.forEach((_, c) => {
      if (!tcount[c]) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos[c], 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normalsFor(pos[c], idx[c]), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col[c], 3));
      geo.setIndex(new THREE.BufferAttribute(idx[c], 1));
      geo.computeBoundingSphere();
      (cells[c] ??= []).push({ geo, mat: mesh.material as THREE.Material });
    });
  });
  return { groups: new Map(meta.groups.map((g) => [g.n, g])), cells };
}

// ------------------------------------------------------------------ one decoration

const ANIM_NAMES = ['sway', 'bob', 'spin', 'flick', 'pulse', 'grow', 'drift', 'steam', 'hop', 'nod', 'shake', 'orbit', 'peek', 'wave'] as const;
const Anim = { Sway: 0, Bob: 1, Spin: 2, Flick: 3, Pulse: 4, Grow: 5, Drift: 6, Steam: 7, Hop: 8, Nod: 9, Shake: 10, Orbit: 11, Peek: 12, Wave: 13 } as const;
/** Blender axis name -> ours (its Z is up, its Y points away from the camera). */
const AXIS: Record<string, 'x' | 'y' | 'z'> = { x: 'x', y: 'z', z: 'y' };

interface Mover {
  o: THREE.Object3D;
  kind: number;
  ax: 'x' | 'y' | 'z';
  amp: number;
  speed: number;
  phase: number;
  amp2: number;
  speed2: number;
  lo: number;
  rise: number;
  period: number;
  bx: number;
  by: number;
  bz: number;
}

interface Deco {
  spot: Spot;
  root: THREE.Group;
  /** The parts that do not move: hidden while the month's merged copy stands in for them. */
  body: THREE.Group;
  movers: Mover[];
  /** 0 away, 1 popping in, 2 out, 3 popping out. */
  state: number;
  /** Seconds into the pop; negative while it waits its turn. */
  t: number;
  block: Circle;
  /** What a body bumps into, in world metres. */
  solids: Circle[];
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function meshFor(p: Piece, shadow: boolean): THREE.Mesh {
  const mesh = new THREE.Mesh(p.geo, p.mat);
  const solid = !p.mat.transparent && !p.mat.userData.noShadow;
  // snow lies on something that already throws the same shadow
  mesh.castShadow = solid && shadow && p.mat.name !== 'T_snow';
  mesh.receiveShadow = solid;
  return mesh;
}

function buildDeco(data: MonthData, spot: Spot): Deco | null {
  const def = data.groups.get(spot.n);
  if (!def) {
    console.error(`seasons: no group "${spot.n}" in the model`);
    return null;
  }
  const root = new THREE.Group();
  root.name = spot.n;
  const body = new THREE.Group();
  for (const p of data.cells[def.c] ?? []) body.add(meshFor(p, true));
  root.add(body);
  const movers: Mover[] = [];
  def.m.forEach((m, i) => {
    const o = new THREE.Group();
    for (const p of data.cells[m.c] ?? []) o.add(meshFor(p, !!m.sh));
    o.position.set(m.at[0], m.at[1], m.at[2]);
    root.add(o);
    movers.push({
      o,
      kind: Math.max(0, ANIM_NAMES.indexOf(m.anim as (typeof ANIM_NAMES)[number])),
      ax: AXIS[m.ax ?? 'y'] ?? 'z',
      amp: m.amp ?? 0.2,
      speed: m.speed ?? 1.5,
      phase: m.phase ?? i * 1.7 + spot.x * 0.37 + spot.z * 0.21,
      amp2: m.amp2 ?? 0,
      speed2: m.speed2 ?? 0,
      lo: m.lo ?? 0.3,
      rise: m.rise ?? 1.5,
      period: m.period ?? 3,
      bx: m.at[0],
      by: m.at[1],
      bz: m.at[2],
    });
  });
  return { spot, root, body, movers, state: 0, t: 0, block: { x: spot.x, z: spot.z, r: spot.r }, solids: [] };
}

/** Ground plans, once per group: December's tree stands in three places. Moving parts count where they rest, if they throw a shadow. */
const plans = new Map<string, Circle[]>();
function solidsOf(data: MonthData, spot: Spot): Circle[] {
  let plan = plans.get(spot.n);
  if (!plan) {
    const def = data.groups.get(spot.n)!;
    const pieces: FootPiece[] = [...(data.cells[def.c] ?? [])];
    for (const m of def.m) if (m.sh && m.anim !== 'drift' && m.anim !== 'orbit') for (const p of data.cells[m.c] ?? []) pieces.push({ geo: p.geo, at: m.at });
    plans.set(spot.n, (plan = footprint(pieces)));
  }
  const c = Math.cos(spot.yaw);
  const s = Math.sin(spot.yaw);
  return plan.map((p) => ({ x: spot.x + p.x * c + p.z * s, z: spot.z - p.x * s + p.z * c, r: p.r }));
}

/** Everything that moves by itself. No allocation: plain numbers written into the nodes. */
function animate(movers: Mover[], t: number): void {
  for (let i = 0; i < movers.length; i++) {
    const m = movers[i];
    const o = m.o;
    const w = t * m.speed + m.phase;
    switch (m.kind) {
      case Anim.Sway:
        o.rotation[m.ax] = m.amp * (Math.sin(w) + 0.3 * Math.sin(w * 2.3 + 1.3));
        break;
      case Anim.Bob:
        o.position.y = m.by + m.amp * Math.sin(w);
        o.rotation.z = m.amp2 * Math.sin(w * 0.7 + 0.6);
        o.rotation.x = m.amp2 * 0.7 * Math.sin(w * 0.9 + 2.1);
        break;
      case Anim.Spin:
        o.rotation[m.ax] = w;
        break;
      case Anim.Flick: {
        const f = 1 + m.amp * (0.5 * Math.sin(w) + 0.3 * Math.sin(w * 2.7 + 1) + 0.2 * Math.sin(w * 5.3 + 2));
        o.scale.set(1.5 - 0.5 * f, f, 1.5 - 0.5 * f);
        o.rotation.z = 0.14 * Math.sin(w * 1.3);
        break;
      }
      case Anim.Pulse:
        o.scale.setScalar(1 + m.amp * Math.sin(w));
        break;
      case Anim.Grow:
        // blown out fast, held, then it curls back
        o.scale[m.ax] = m.lo + (1 - m.lo) * Math.sqrt(Math.max(0, Math.sin(w)));
        break;
      case Anim.Drift:
        o.position.x = m.bx + m.amp * Math.cos(w);
        o.position.z = m.bz + m.amp * 0.8 * Math.sin(w);
        o.position.y = m.by + 0.04 * Math.sin(t * 2.1 + m.phase);
        o.rotation.y = t * m.speed2 + m.phase;
        o.rotation.z = 0.06 * Math.sin(t * 1.7 + m.phase);
        break;
      case Anim.Steam: {
        const u = (t / m.period + m.phase) % 1;
        o.position.y = m.by + m.rise * u;
        o.position.x = m.bx + m.amp * Math.sin(u * 5 + m.phase * 9);
        o.scale.setScalar(Math.max(0.001, (0.4 + 0.9 * u) * Math.min(1, u * 6) * Math.sqrt(1 - u)));
        break;
      }
      case Anim.Hop:
        o.position.y = m.by + m.amp * Math.abs(Math.sin(w));
        o.rotation[m.ax] = t * m.speed2;
        break;
      case Anim.Nod:
        // chatters in bursts
        o.rotation[m.ax] = m.amp * (0.5 + 0.5 * Math.sin(w)) * smoothstep(0.0, 0.35, Math.sin(t * 0.8 + m.phase));
        break;
      case Anim.Shake:
        o.position.x = m.bx + m.amp * Math.sin(w);
        o.position.y = m.by + m.amp * 0.6 * Math.sin(w * 1.31 + 1);
        o.rotation.z = m.amp2 * Math.sin(w * 0.83);
        break;
      case Anim.Orbit:
        o.position.x = m.bx + m.amp * Math.cos(w);
        o.position.z = m.bz + m.amp * Math.sin(w);
        o.position.y = m.by + m.amp2 * Math.sin(w * 2.1);
        o.rotation.y = -w;
        break;
      case Anim.Peek: {
        const k = smoothstep(0.5, 0.9, Math.sin(w));
        o.position.y = m.by + m.amp * k;
        o.rotation[m.ax] = m.amp2 * k;
        break;
      }
      case Anim.Wave:
        o.rotation.z = m.amp * (Math.sin(w) + 0.5 * Math.sin(w * 2.7));
        o.rotation.x = m.amp * 0.6 * Math.sin(w * 1.7 + 1);
        o.scale.y = 1 + 0.08 * Math.sin(w * 3.1);
        break;
    }
  }
}

// ------------------------------------------------------------------ the burst when something pops

const BURST_MAX = 128;
const BURST_EACH = 14;

interface Bursts {
  mesh: THREE.InstancedMesh;
  spawn(x: number, y: number, z: number, r: number, colors: number[], n: number): void;
  update(dt: number): void;
}

function createBursts(): Bursts {
  const geo = new THREE.TetrahedronGeometry(0.16);
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
  const mesh = new THREE.InstancedMesh(geo, surface('plain')!, BURST_MAX);
  mesh.name = 'season-burst';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  const px = new Float32Array(BURST_MAX * 3);
  const vel = new Float32Array(BURST_MAX * 3);
  const life = new Float32Array(BURST_MAX);
  const span = new Float32Array(BURST_MAX);
  const size = new Float32Array(BURST_MAX);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const c = new THREE.Color();
  m.makeScale(0, 0, 0);
  for (let i = 0; i < BURST_MAX; i++) {
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.setRGB(1, 1, 1));
  }
  let next = 0;
  let alive = 0;
  let seed = 12345;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return {
    mesh,
    spawn(x, y, z, r, colors, n) {
      for (let k = 0; k < n; k++) {
        const i = next;
        next = (next + 1) % BURST_MAX;
        const a = rnd() * TAU;
        const d = r * (0.3 + 0.6 * rnd());
        px[i * 3] = x + Math.cos(a) * d;
        px[i * 3 + 1] = y + 0.3 + rnd() * 1.2;
        px[i * 3 + 2] = z + Math.sin(a) * d;
        const out = 2.5 + rnd() * 3.5;
        vel[i * 3] = Math.cos(a) * out;
        vel[i * 3 + 1] = 4 + rnd() * 5;
        vel[i * 3 + 2] = Math.sin(a) * out;
        span[i] = 0.7 + rnd() * 0.5;
        life[i] = span[i];
        size[i] = 0.8 + rnd() * 1.2;
        mesh.setColorAt(i, c.setHex(colors[(rnd() * colors.length) | 0]));
      }
      mesh.instanceColor!.needsUpdate = true;
      alive = BURST_MAX;
    },
    update(dt) {
      if (!alive) return;
      alive = 0;
      for (let i = 0; i < BURST_MAX; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        const k = Math.max(0, life[i] / span[i]);
        vel[i * 3 + 1] -= 14 * dt;
        const drag = Math.exp(-1.8 * dt);
        vel[i * 3] *= drag;
        vel[i * 3 + 2] *= drag;
        px[i * 3] += vel[i * 3] * dt;
        px[i * 3 + 1] += vel[i * 3 + 1] * dt;
        px[i * 3 + 2] += vel[i * 3 + 2] * dt;
        p.set(px[i * 3], px[i * 3 + 1], px[i * 3 + 2]);
        q.setFromEuler(e.set(life[i] * 9 + i, life[i] * 7, i));
        s.setScalar(life[i] > 0 ? size[i] * Math.min(1, k * 3) : 0);
        mesh.setMatrixAt(i, m.compose(p, q, s));
        if (life[i] > 0) alive++;
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// ------------------------------------------------------------------ a whole month as one mesh per material

function mergeMonth(decos: Deco[]): THREE.Group {
  const out = new THREE.Group();
  const byMat = new Map<THREE.Material, { geo: THREE.BufferGeometry; m: THREE.Matrix4 }[]>();
  for (const d of decos) {
    d.root.updateMatrixWorld(true);
    for (const o of d.body.children) {
      const mesh = o as THREE.Mesh;
      const mat = mesh.material as THREE.Material;
      if (!byMat.has(mat)) byMat.set(mat, []);
      byMat.get(mat)!.push({ geo: mesh.geometry, m: d.root.matrix });
    }
  }
  const v = new THREE.Vector3();
  const n3 = new THREE.Matrix3();
  for (const [mat, list] of byMat) {
    let nv = 0;
    let ni = 0;
    for (const g of list) {
      nv += g.geo.attributes.position.count;
      ni += g.geo.index!.count;
    }
    const pos = new Float32Array(nv * 3);
    const nor = new Float32Array(nv * 3);
    const col = new Float32Array(nv * 3);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v0 = 0;
    let i0 = 0;
    for (const g of list) {
      const P = g.geo.attributes.position;
      const N = g.geo.attributes.normal;
      n3.getNormalMatrix(g.m);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(g.m).toArray(pos, (v0 + i) * 3);
        v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize().toArray(nor, (v0 + i) * 3);
      }
      col.set(g.geo.attributes.color.array as Float32Array, v0 * 3);
      const I = g.geo.index!.array;
      for (let i = 0; i < I.length; i++) idx[i0 + i] = I[i] + v0;
      v0 += P.count;
      i0 += I.length;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    out.add(meshFor({ geo, mat }, true));
  }
  return out;
}

// ------------------------------------------------------------------ the part the town owns

const POP_IN = 0.55;
const POP_OUT = 0.32;

export function createSeasons(host: LifeHost): LifePart {
  const root = new THREE.Group();
  root.name = 'seasons';
  const sets: Deco[][] = [];
  const merged: (THREE.Group | null)[] = [];
  for (let m = 0; m < 12; m++) {
    const data = monthData(m);
    const decos: Deco[] = [];
    for (const spot of data ? PLAN[m] : []) {
      const d = buildDeco(data!, spot);
      if (!d) continue;
      const why = import.meta.env.DEV ? blocked(host, spot.x, spot.z, spot.r) : null;
      if (why) console.error(`seasons: ${spot.n} at ${spot.x}, ${spot.z} (r ${spot.r}) stands ${why}`);
      // on a slope: stand on the lowest ground under it, so nothing floats
      let y = host.heightAt(spot.x, spot.z);
      for (let k = 0; k < 4; k++) y = Math.min(y, host.heightAt(spot.x + Math.cos(k * 1.571) * spot.r * 0.6, spot.z + Math.sin(k * 1.571) * spot.r * 0.6));
      d.solids = solidsOf(data!, spot);
      d.root.position.set(spot.x, y - 0.02, spot.z);
      d.root.rotation.y = spot.yaw;
      d.root.visible = false;
      root.add(d.root);
      decos.push(d);
    }
    sets.push(decos);
    const g = decos.length ? mergeMonth(decos) : null;
    if (g) {
      g.visible = false;
      root.add(g);
    }
    merged.push(g);
  }
  const bursts = createBursts();
  root.add(bursts.mesh);

  let current = -1;

  let solids: readonly Circle[] = [];
  /** Solid from the moment it pops out of the ground until the moment it starts to go. */
  const standing = () => {
const up = (d: Deco) => d.state === 2 || (d.root.visible && (d.state === 1 ? d.t >= 0 : d.state === 3 && d.t < 0));
    solids = sets.flatMap((set) => set.filter(up).flatMap((d) => d.solids));
  };

  const show = (d: Deco) => {
    if (!blockers.includes(d.block)) blockers.push(d.block);
  };
  const hide = (d: Deco) => {
    const i = blockers.indexOf(d.block);
    if (i >= 0) blockers.splice(i, 1);
  };

  function update(dt: number, t: number, state: LifeState): void {
    const month = Math.min(11, Math.max(0, Math.floor(state.month)));
    if (month !== current) {
      const first = current < 0;
      if (!first) {
        const old = sets[current];
        const g = merged[current];
        if (g) g.visible = false;
        for (let i = 0; i < old.length; i++) {
          const d = old[i];
          if (d.state === 0) continue;
          d.body.visible = true;
          d.state = 3;
          d.t = -i * 0.09;
        }
      }
      const now = sets[month];
      for (let i = 0; i < now.length; i++) {
        const d = now[i];
        d.state = first ? 2 : 1;
        d.t = first ? 0 : -0.3 - i * 0.16;
        d.root.visible = first;
        d.root.scale.setScalar(1);
        d.body.visible = !first;
        show(d);
      }
      if (first && merged[month]) merged[month]!.visible = true;
      standing();
      current = month;
    }
    // pops: only the months that are coming or going have anything to do
    for (let m = 0; m < 12; m++) {
      const set = sets[m];
      let settled = m === current;
      for (let i = 0; i < set.length; i++) {
        const d = set[i];
        if (d.state === 1) {
          settled = false;
          const was = d.t;
          d.t += dt;
          if (d.t < 0) continue;
          if (was < 0) {
            d.root.visible = true;
            standing();
            bursts.spawn(d.spot.x, d.root.position.y, d.spot.z, d.spot.r, BURST[m], BURST_EACH);
          }
          const p = Math.min(1, d.t / POP_IN);
          // out of the ground with a stretch, overshoot, settle
          const e = 1 + 2.4 * Math.pow(p - 1, 3) + 1.4 * Math.pow(p - 1, 2);
          const stretch = Math.sin(p * Math.PI) * (1 - p);
          d.root.scale.set(e * (1 - 0.35 * stretch), Math.max(0.001, e * (1 + 0.6 * stretch)), e * (1 - 0.35 * stretch));
          if (p >= 1) {
            d.state = 2;
            d.root.scale.setScalar(1);
          }
        } else if (d.state === 3) {
          const was = d.t;
          d.t += dt;
          if (d.t < 0) continue;
          if (was < 0) {
            hide(d);
            standing();
            bursts.spawn(d.spot.x, d.root.position.y, d.spot.z, d.spot.r * 0.7, BURST[m], BURST_EACH >> 1);
          }
          const p = Math.min(1, d.t / POP_OUT);
          // a little swell, then gone
          const s = (1 + 0.5 * p) * (1 - p * p);
          d.root.scale.set(s, Math.max(0.001, (1 - p) * (1 - 0.5 * p)), s);
          if (p >= 1) {
            d.state = 0;
            d.root.visible = false;
          }
        } else if (d.state !== 2) settled = false;
      }
      // everything of this month is out and still: one mesh per material stands in for the bodies
      const g = merged[m];
      if (g && settled && !g.visible && set.length) {
        g.visible = true;
        for (let i = 0; i < set.length; i++) set[i].body.visible = false;
      }
    }
    const set = current >= 0 ? sets[current] : null;
    if (set) for (let i = 0; i < set.length; i++) if (set[i].state) animate(set[i].movers, t);
    bursts.update(dt);
  }

  return {
    root,
    get solids() {
      return solids;
    },
    update,
  };
}

// ------------------------------------------------------------------ showcase: one month's groups side by side

function monthShowcase(m: number): Animated {
  const root = new THREE.Group();
  const data = monthData(m);
  const decos: Deco[] = [];
  if (data) {
    // two rows, the back one in the gaps of the front one
    const spots = PLAN[m];
    const front = Math.ceil(spots.length / 2);
    spots.forEach((s, i) => {
      const d = buildDeco(data, s);
      if (!d) return;
      const back = i >= front;
      const k = back ? i - front : i;
      const n = back ? spots.length - front : front;
      d.root.position.set((k - (n - 1) / 2) * 6.2, 0, back ? -3 : 3);
      root.add(d.root);
      decos.push(d);
    });
  }
  return {
    root,
    update(_dt, t) {
      for (const d of decos) animate(d.movers, t);
    },
  };
}

export const seasonShowcase: ShowcaseItem[] = NAMES.map((name, m) => ({
  name,
  create: () => monthShowcase(m),
  note: 'what the elves put out this month',
}));
