/**
 * The Night's city: the plan (plan.ts) dressed with the city kit's prefabs. Every model exists once and is
 * drawn as instances (field.ts), so about a thousand buildings cost some dozens of draw calls and nothing
 * is merged at the start. Collisions, roof heights and lines of sight come from a box index as before.
 *
 * The town is asleep when the round begins. `wake()` is the big idea: a delivery lights the house, the light
 * runs on to its neighbours and down the street, and the more gifts are down the farther it carries, until the
 * whole town is up. Coal goes sour instead. All of it is instance colour, never a material.
 */
import * as THREE from 'three';
import { createRng, type Rng } from '../core/rng';
import { cityPrefabs, createHouse, createPropInstances, createTower, updateCity, type Building, type CityPrefab, type HouseStyle } from '../assets/city';
import { hasModel, surface, type Part } from '../models';
import { Species, boil, coarse, dealPanes, measure, type DrawPart, type View } from './field';
import { createGround, createRails, hillAt, type Ground } from './ground';
import { CITY_HALF, planCity, type District, type LotModel, type Plan, type SpotKind } from './plan';
import { propDefs, treeDefs } from './props';
import { UP, clamp } from './util';

export { CITY_HALF };
export type { District };
export type BuildingStyle = HouseStyle | 'tower' | 'landmark' | 'shop';

export interface CityBuilding {
  index: number;
  style: BuildingStyle;
  district: District;
  /** World-space bounding box. */
  min: THREE.Vector3;
  max: THREE.Vector3;
  center: THREE.Vector3;
  /** World-space chimney openings. */
  chimneys: THREE.Vector3[];
  /** Flat, free roof: turrets can sit here. */
  flatRoof: boolean;
  /** Roof deck height (towers) or top (houses). */
  roof: number;
  rot: number;
  /** Name of the model. */
  model: string;
  /** Where steam comes out: heated pools, kitchens, a ship's funnel. World space. */
  vents: { at: THREE.Vector3; size: number; rate: number; warm: number }[];
}

export interface City {
  root: THREE.Group;
  buildings: CityBuilding[];
  half: number;
  maxHeight: number;
  /** Top of whatever stands at (x, z); 0 for open ground. */
  heightAt(x: number, z: number): number;
  /** Buildings whose box comes within r of (x, z). */
  near(x: number, z: number, r: number): CityBuilding[];
  /** True when the straight segment a-b passes through a building. */
  blocked(a: THREE.Vector3, b: THREE.Vector3): boolean;
  /** `dawn` 0..1: towards sunrise people get up by themselves. */
  update(dt: number, t: number, dawn?: number): void;
  stats: { buildings: number; houses: number; towers: number; species: number; props: number; buildMs: number };

  plan: Plan;
  /** Choose what is drawn for this camera. After the camera has moved, before the picture is taken. */
  pack(view: View): void;
  /** A delivery has landed here. `share` 0..1: how much of the round is done; the light carries that far, first of all along `dir`. */
  wake(b: CityBuilding, coal: boolean, share: number, dir: THREE.Vector3): void;
  /** Every house still dark joins in, in one wave from here. */
  wakeAll(from: THREE.Vector3): void;
  /** 0..1 how much of the town is up. */
  awake(): number;
  /** The wave has just reached a house (sparkles, sounds). `first`: it is the house that got the gift. */
  onPop: ((b: CityBuilding, coal: boolean, first: boolean) => void) | null;
  /** Trees by place, for snow that is blown off them. */
  treeNear(x: number, z: number, r: number): { x: number; z: number; h: number } | null;
  dispose(): void;
}

const CELL = 25;
const GRID_HALF = 600;
const GRID_N = Math.ceil((GRID_HALF * 2) / CELL);

/** How many different models of one style a town uses: more would only cost draw calls. */
const VARIANTS: Record<string, number> = { cottage: 4, townhouse: 4, mansion: 2, trailer: 2, penthouse: 2, tower: 4, shop: 3 };

/**
 * The kit's towers stand 37 to 62 m to the deck and up to 84 m to the spire; the flight was balanced round
 * 22 to 58. Drawn (and collided with) at this size they are the obstacles the round was tuned for.
 */
const TOWER_SCALE = 0.76;
/** Small houses leave the light on their doorstep to the glow map: one draw less each. */
const POOLLESS = new Set(['cottage', 'townhouse', 'trailer']);

interface Model extends LotModel {
  scale: number;
  chimneys: THREE.Vector3[];
  flatRoof: boolean;
  near: DrawPart[];
  far: DrawPart[];
  shadow: THREE.BufferGeometry | null;
  prefab: CityPrefab | null;
  /** Tall things beside the footprint (a mast, a wheel, a lighthouse): local x0, z0, x1, z1, top. */
  juts: [number, number, number, number, number][];
}

/** Lower than this nobody flies. */
const FLY = 13.5;
/**
 * What rises beside the footprint box high enough to be flown into, as narrow columns. Only what comes up from
 * below flying height counts: a crane's arm high overhead must not turn into a wall down to the street.
 */
function jutsOf(p: CityPrefab, s: number): Model['juts'] {
  const STEP = 3;
  const cells = new Map<number, { x: number; z: number; lo: number; hi: number }>();
  const hw = p.footprint.w / 2 + 0.6, hd = p.footprint.d / 2 + 0.6;
  const eat = (g: THREE.BufferGeometry) => {
    const a = g.attributes.position;
    const ix = g.index;
    const n = ix ? ix.count : a.count;
    for (let t = 0; t < n; t += 3) {
      const i = ix ? ix.getX(t) : t, j = ix ? ix.getX(t + 1) : t + 1, k = ix ? ix.getX(t + 2) : t + 2;
      if (Math.max(a.getY(i), a.getY(j), a.getY(k)) * s < FLY - 4) continue;
      for (let u = 0; u <= 6; u++)
        for (let v = 0; v <= 6 - u; v++) {
          const A = u / 6, B = v / 6, C = 1 - A - B;
          const x = a.getX(i) * A + a.getX(j) * B + a.getX(k) * C, z = a.getZ(i) * A + a.getZ(j) * B + a.getZ(k) * C;
          const y = (a.getY(i) * A + a.getY(j) * B + a.getY(k) * C) * s;
          if (y < FLY - 4 || (Math.abs(x) < hw && Math.abs(z) < hd)) continue;
          const cx = Math.round(x / STEP), cz = Math.round(z / STEP);
          const key = (cx + 100) * 200 + cz + 100;
          const c = cells.get(key);
          if (!c) cells.set(key, { x: cx, z: cz, lo: y, hi: y });
          else {
            c.lo = Math.min(c.lo, y);
            c.hi = Math.max(c.hi, y);
          }
        }
    }
  };
  for (const q of p.far) if (q.material.name !== 'C_spill') eat(q.geometry);
  for (const m of p.moving) for (const q of m.parts) if (q.material.name !== 'C_spill') eat(q.geometry);
  const out: Model['juts'] = [];
  const tall = [...cells.values()].filter((c) => c.lo < FLY && c.hi > FLY + 3.5).sort((a, b) => a.x - b.x || a.z - b.z);
  for (const c of tall) {
    const l = out[out.length - 1];
    const x0 = (c.x - 0.5) * STEP * s, z0 = (c.z - 0.5) * STEP * s, z1 = z0 + STEP * s;
    if (l && l[0] === x0 && Math.abs(l[3] - z0) < 0.01) {
      l[3] = z1;
      l[4] = Math.max(l[4], c.hi);
    } else out.push([x0, z0, x0 + STEP * s, z1, c.hi]);
  }
  return out;
}

/** The kit's prefabs, plus the old procedural houses for every style it does not have yet. */
function catalogue(rng: Rng): Model[] {
  const out: Model[] = [];
  const kit = cityPrefabs().filter((p) => hasModel(p.file));
  const groups = new Map<string, CityPrefab[]>();
  for (const p of kit) {
    const g = p.kind === 'house' ? (p.style in VARIANTS ? p.style : 'shop') : p.kind;
    (groups.get(g) ?? groups.set(g, []).get(g)!).push(p);
  }
  for (const [g, list] of groups) {
    // every seed has its own handful
    const left = [...list];
    const n = g === 'landmark' ? left.length : Math.min(left.length, VARIANTS[g] ?? 3);
    for (let k = 0; k < n; k++) {
      const p = left.splice(rng.int(0, left.length - 1), 1)[0];
      const s = p.kind === 'tower' ? TOWER_SCALE : 1;
      out.push({
        name: p.name, kind: p.kind, style: p.style, scale: s, footprint: { w: p.footprint.w * s, d: p.footprint.d * s },
        lot: { x0: p.lot.x0 * s, z0: p.lot.z0 * s, x1: p.lot.x1 * s, z1: p.lot.z1 * s }, height: p.height * s, peak: p.peak * s, chimneys: p.chimneys, flatRoof: p.flatRoof,
        near: boil(p.kind === 'tower' || POOLLESS.has(p.style) ? p.near.filter((q) => q.material.name !== 'C_spill') : p.near, false, 2), far: boil(p.far, true), shadow: p.shadow, prefab: p, juts: p.kind === 'house' ? [] : jutsOf(p, s),
      });
    }
  }
  const old = (name: string, kind: LotModel['kind'], style: string, b: Building) => {
    const { near, far, shadow } = legacyParts(b.root);
    const f = b.footprint;
    out.push({
      name, kind, style, scale: 1, footprint: f, lot: { x0: -f.w / 2 - 0.8, x1: f.w / 2 + 0.8, z0: -f.d / 2 - 0.8, z1: f.d / 2 + 0.8 }, height: b.height, peak: b.peak ?? b.height,
      chimneys: b.chimneys, flatRoof: kind === 'tower', near, far, shadow, prefab: null, juts: [],
    });
  };
  for (const style of ['cottage', 'townhouse', 'mansion', 'trailer', 'penthouse'] as const) {
    if (groups.has(style)) continue;
    for (let k = 0; k < 2; k++) old(`${style}-old${k}`, 'house', style, createHouse({ seed: rng.int(1, 1e6), style, lit: true }));
  }
  if (!groups.has('tower')) for (let k = 0; k < 4; k++) old(`tower-old${k}`, 'tower', 'tower', createTower({ seed: rng.int(1, 1e6), floors: 7 + k * 3 }));
  return out;
}

let _oldGlow: THREE.Material | null = null;
/** The old kit's lamp material, taught to listen to the instance colour. */
function dimmable(m: THREE.Material): THREE.Material {
  if (_oldGlow) return _oldGlow;
  const c = m.clone();
  c.name = 'night-old-glow';
  c.onBeforeCompile = (s, r) => {
    m.onBeforeCompile(s, r);
    s.vertexShader = s.vertexShader.replace('vGlow = color * cTw;', 'vGlow = color * cTw;\n#ifdef USE_INSTANCING_COLOR\n  vGlow *= instanceColor;\n#endif');
  };
  c.customProgramCacheKey = () => 'night-old-glow';
  return (_oldGlow = c);
}

function legacyParts(root: THREE.Object3D): { near: DrawPart[]; far: DrawPart[]; shadow: THREE.BufferGeometry | null } {
  root.updateMatrixWorld(true);
  const near: DrawPart[] = [];
  const far: DrawPart[] = [];
  let shadow: THREE.BufferGeometry | null = null;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.Material;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    if (!mat.colorWrite) shadow = g;
    else if (mat.name === 'city-glow') {
      const lamp = dimmable(mat);
      far.push({ geometry: coarse(g, 0.2, true), material: lamp, channel: 'winAll' });
      if (g.index) dealPanes(g).forEach((q, i) => near.push({ geometry: q, material: lamp, channel: (['win0', 'win1', 'win2'] as const)[i] }));
      else near.push({ geometry: g, material: lamp, channel: 'win0' });
    } else {
      const part: DrawPart = { geometry: g, material: mat, channel: mat.name === 'city-spill' ? 'spill' : undefined };
      near.push(part);
      if (!mat.transparent) far.push({ ...part, geometry: coarse(g, 0.3) });
    }
  });
  return { near, far, shadow };
}

// ---------------------------------------------------------------- lights

type Mood = 'asleep' | 'waking' | 'awake';
interface Lamp {
  sp: Species;
  i: number;
  mood: Mood;
  /** Resting levels: three window groups, bulbs, pools of light. */
  rest: [number, number, number, number, number];
  /** Seconds until the wave arrives, then seconds since. */
  t: number;
  tint: [number, number, number];
  /** 0: lights end up off (coal). */
  power: number;
  first: boolean;
  coal: boolean;
  /** Only a scare: back to how it was (neighbours of a coal delivery). */
  scare: boolean;
  /** What it has put into the glow map so far. */
  glow: [number, number, number];
  busy: boolean;
  /** When on the dawn clock somebody gets up here. */
  rise: number;
}

const POP = [0.16, 0.4, 0.72];

export function buildCity(seed: number): City {
  const t0 = performance.now();
  const rng = createRng(seed).fork('dress');
  const root = new THREE.Group();
  root.name = 'night-city';
  const models = catalogue(rng.fork('models'));
  const plan = planCity(seed, models);

  const field: Species[] = [];
  const buildings: CityBuilding[] = [];
  const lamps: Lamp[] = [];
  /** Masts, wheels, lighthouses: solid like a building, but nothing lives there. */
  const juts: CityBuilding[] = [];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p3 = new THREE.Vector3();
  const s3 = new THREE.Vector3();
  const pose = (x: number, y: number, z: number, rot: number, sx = 1, sy = sx, sz = sx) => m4.compose(p3.set(x, y, z), q.setFromAxisAngle(UP, rot), s3.set(sx, sy, sz));

  // ---------------------------------------------------------------- buildings
  const count = new Array<number>(models.length).fill(0);
  for (const p of plan.placed) count[p.model]++;
  const species = models.map((m, i) => {
    if (!count[i]) return null;
    const size = measure(m.near);
    const sp = new Species({ name: m.name, near: m.near, far: m.far, shadow: m.shadow, ...size, nearAt: m.kind === 'house' ? 88 : 112, farAt: 740 }, count[i], root);
    field.push(sp);
    return sp;
  });
  const spinning: { g: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[] = [];
  {
    const r = rng.fork('lamps');
    for (const p of plan.placed) {
      const m = models[p.model];
      const sp = species[p.model]!;
      const i = sp.add(pose(p.x, 0, p.z, p.rot, m.scale));
      const c = Math.abs(Math.cos(p.rot)), s = Math.abs(Math.sin(p.rot));
      // a box cannot turn: on a slant take the middle between the inside and the outside one
      const k = 1 - 0.12 * Math.abs(Math.sin(2 * p.rot));
      const ex = ((m.footprint.w * c + m.footprint.d * s) / 2) * k;
      const ez = ((m.footprint.w * s + m.footprint.d * c) / 2) * k;
      const top = Math.max(m.peak, m.height);
      buildings.push({
        index: buildings.length,
        style: m.kind !== 'house' ? m.kind : m.style in VARIANTS ? (m.style as HouseStyle) : 'shop',
        district: p.district,
        min: new THREE.Vector3(p.x - ex, 0, p.z - ez),
        max: new THREE.Vector3(p.x + ex, top, p.z + ez),
        roof: m.height,
        center: new THREE.Vector3(p.x, 0, p.z),
        chimneys: m.kind === 'house' ? m.chimneys.map((v) => v.clone().applyMatrix4(m4)) : [],
        flatRoof: m.kind === 'tower' && m.flatRoof,
        rot: p.rot,
        model: m.name,
        vents: (m.prefab?.vents ?? []).map((v) => ({ ...v, at: v.at.clone().applyMatrix4(m4), size: v.size * m.scale })),
      });
      for (const [x0, z0, x1, z1, hi] of m.juts) {
        const at = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2).applyAxisAngle(UP, p.rot).add(p3.set(p.x, 0, p.z));
        const jx = (((x1 - x0) * c + (z1 - z0) * s) / 2) * k, jz = (((x1 - x0) * s + (z1 - z0) * c) / 2) * k;
        juts.push({ ...buildings[buildings.length - 1], min: new THREE.Vector3(at.x - jx, 0, at.z - jz), max: new THREE.Vector3(at.x + jx, hi, at.z + jz), center: at, roof: hi, chimneys: [], flatRoof: false, vents: [] });
      }
      for (const mv of m.prefab?.moving ?? []) {
        const g = new THREE.Group();
        g.position.copy(mv.pivot);
        for (const part of mv.parts) {
          const mesh = new THREE.Mesh(part.geometry, part.material);
          mesh.position.copy(mv.pivot).negate();
          mesh.receiveShadow = true;
          g.add(mesh);
        }
        const holder = new THREE.Group();
        holder.applyMatrix4(m4);
        holder.add(g);
        root.add(holder);
        spinning.push({ g, axis: mv.axis, speed: mv.speed });
      }
      const open = m.kind !== 'house' || !(m.style in VARIANTS);
      let rest: Lamp['rest'];
      if (m.kind === 'tower') rest = [r.range(0.25, 0.7), r.chance(0.5) ? r.range(0.1, 0.5) : 0, r.chance(0.3) ? 0.3 : 0, 0.75, 0.6];
      else if (open) rest = [0.85, r.chance(0.6) ? 0.7 : 0.1, 0.35, 0.7, 0.7];
      else {
        // most sleep, some have left a light on, a few cannot sleep at all
        const awake = r.chance(0.15);
        const bulb = r.range(0.18, 0.42);
        // even a sleeping house has a night light, a television, embers in the grate
        rest = [awake ? 0.95 : r.chance(0.32) ? r.range(0.3, 0.55) : r.range(0.08, 0.2), awake && r.chance(0.6) ? 0.8 : r.range(0.05, 0.13), 0.05, awake ? 0.55 : bulb, awake ? 0.5 : bulb * 0.7];
      }
      const lamp: Lamp = { sp, i, mood: 'asleep', rest, t: 0, tint: [1, 1, 1], power: 1, first: false, coal: false, scare: false, glow: [0, 0, 0], busy: false, rise: r.range(0.8, 1.04) };
      lamps.push(lamp);
    }
  }

  // ---------------------------------------------------------------- land and street furniture
  const ground: Ground = createGround(plan);
  root.add(ground.mesh, createRails(plan, surface('plain')!));
  const trees = treeDefs();
  const props = propDefs();
  const spots = new Map<SpotKind, typeof plan.spots>();
  for (const s of plan.spots) (spots.get(s.kind) ?? spots.set(s.kind, []).get(s.kind)!).push(s);
  const treeGrid = new Map<number, { x: number; z: number; h: number }[]>();
  let nProps = 0;
  {
    const r = rng.fork('props');
    const paints = [0xd2232f, 0x3f78d0, 0xf1f3f8, 0x3c465e, 0x9aa3b8, 0x2f8f62, 0xf2b441, 0x9a4ab4, 0x34b0a2, 0xe8763a].map((c) => new THREE.Color(c));
    for (const [kind, list] of spots) {
      if (kind === 'crossing') continue;
      if (kind === 'billboard') {
        const mats = list.map((s) => pose(s.x, 0, s.z, s.rot).clone());
        root.add(createPropInstances('billboard', mats, seed));
        continue;
      }
      const defs = kind === 'tree' ? trees : props[kind];
      if (!defs) continue;
      const deal = defs.map(() => [] as typeof list);
      for (const s of list) deal[r.int(0, defs.length - 1)].push(s);
      defs.forEach((d, k) => {
        if (!deal[k].length) return;
        const sp = new Species(d, deal[k].length, root);
        for (const s of deal[k]) {
          if (kind === 'bridge') pose(s.x, 0, s.z, s.rot, s.y ?? 4, 1, s.s);
          else if (kind === 'hedge') pose(s.x, 0, s.z, s.rot, r.range(0.85, 1.1), r.range(0.8, 1.2), 1);
          else if (kind === 'tree') {
            pose(s.x, hillAt(s.x, s.z), s.z, s.rot, s.s, s.s * r.range(0.88, 1.18), s.s);
            const key = Math.floor((s.x + 1000) / 20) * 128 + Math.floor((s.z + 1000) / 20);
            (treeGrid.get(key) ?? treeGrid.set(key, []).get(key)!).push({ x: s.x, z: s.z, h: d.mid * 2 * s.s });
          } else pose(s.x, 0, s.z, s.rot, kind === 'bush' ? s.s : 1);
          sp.add(m4, kind === 'parked' ? r.pick(paints) : undefined);
          nProps++;
        }
        field.push(sp);
      });
    }
  }
  for (const sp of field) sp.seal();

  // ---------------------------------------------------------------- spatial index
  const grid: number[][] = Array.from({ length: GRID_N * GRID_N }, () => []);
  const cellOf = (v: number) => Math.max(0, Math.min(GRID_N - 1, Math.floor((v + GRID_HALF) / CELL)));
  let maxHeight = 0;
  juts.forEach((b, k) => (b.index = buildings.length + k));
  const solid = [...buildings, ...juts];
  for (const cb of solid) {
    maxHeight = Math.max(maxHeight, cb.max.y);
    for (let gx = cellOf(cb.min.x); gx <= cellOf(cb.max.x); gx++)
      for (let gz = cellOf(cb.min.z); gz <= cellOf(cb.max.z); gz++) grid[gx * GRID_N + gz].push(cb.index);
  }
  const heightAt = (x: number, z: number) => {
    let h = 0;
    for (const i of grid[cellOf(x) * GRID_N + cellOf(z)]) {
      const b = solid[i];
      if (x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z && b.max.y > h) h = b.max.y;
    }
    return h;
  };
  // `seen` without a Set: a stamp per building
  const stamp = new Uint32Array(solid.length);
  let turn = 0;
  const near = (x: number, z: number, r: number) => {
    turn++;
    const out: CityBuilding[] = [];
    for (let gx = cellOf(x - r); gx <= cellOf(x + r); gx++)
      for (let gz = cellOf(z - r); gz <= cellOf(z + r); gz++)
        for (const i of grid[gx * GRID_N + gz]) {
          if (stamp[i] === turn) continue;
          stamp[i] = turn;
          const b = solid[i];
          if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
        }
    return out;
  };
  const ray = new THREE.Ray();
  const box = new THREE.Box3();
  const hit = new THREE.Vector3();
  const blocked = (a: THREE.Vector3, b: THREE.Vector3) => {
    const len = a.distanceTo(b);
    if (len < 1e-3) return false;
    ray.origin.copy(a);
    ray.direction.copy(b).sub(a).divideScalar(len);
    for (const cb of near((a.x + b.x) / 2, (a.z + b.z) / 2, len / 2 + 1)) {
      box.min.copy(cb.min);
      box.max.copy(cb.max);
      if (ray.intersectBox(box, hit) && hit.distanceTo(a) < len - 0.5) return true;
    }
    return false;
  };

  // ---------------------------------------------------------------- the lights
  const busy = new Set<number>();
  const houses = buildings.filter((b) => b.chimneys.length);
  let up = 0;
  const show = (k: number, w0: number, w1: number, w2: number, bulb: number, spill: number, lit: number) => {
    const L = lamps[k];
    const [r, g, b] = L.tint;
    L.sp.setLight(L.i, 'win0', w0 * r, w0 * g, w0 * b);
    L.sp.setLight(L.i, 'win1', w1 * r, w1 * g, w1 * b);
    L.sp.setLight(L.i, 'win2', w2 * r, w2 * g, w2 * b);
    L.sp.setLight(L.i, 'bulb', bulb * r, bulb * g, bulb * b);
    L.sp.setLight(L.i, 'spill', spill * r, spill * g, spill * b);
    // the snow around it
    const cb = buildings[k];
    const big = cb.style === 'mansion' || cb.style === 'landmark' ? 1.5 : 1;
    const want: [number, number, number] = [0.6 * lit * r, 0.32 * lit * g, 0.115 * lit * b];
    const d0 = want[0] - L.glow[0], d1 = want[1] - L.glow[1], d2 = want[2] - L.glow[2];
    if (Math.abs(d0) + Math.abs(d1) + Math.abs(d2) > 0.02 || (lit === 0 && L.glow[0] !== 0)) {
      ground.glow.dab(cb.center.x, cb.center.z, 27 * big, d0, d1, d2);
      L.glow = want;
    }
  };
  lamps.forEach((L, k) => {
    // shops, towers and insomniacs already warm the snow in front of them
    const lit = L.rest[0] > 0.6 || buildings[k].style === 'tower' ? 0.45 : 0;
    show(k, ...L.rest, lit);
  });

  const arouse = (k: number, delay: number, o: Partial<Lamp> = {}) => {
    const L = lamps[k];
    if (L.mood !== 'asleep' && !o.first) return;
    if (L.mood === 'asleep' && !o.scare && buildings[k].chimneys.length) up++;
    Object.assign(L, { mood: 'waking', t: -delay, tint: [1, 1, 1], power: 1, first: false, coal: false, scare: false }, o);
    L.busy = true;
    busy.add(k);
  };
  /** Something that jumps up, overshoots, and settles at 1. */
  const pop = (t: number) => (t <= 0 ? 0 : t < 0.07 ? (t / 0.07) * 1.9 : 1 + 0.9 * Math.exp(-(t - 0.07) * 5));
  const from = (rest: number, k: number) => rest + (Math.max(1.25, rest) - rest) * Math.min(1, k) + Math.max(0, k - 1);

  let popHook: City['onPop'] = null;
  let glowT = 0;
  const update = (dt: number, t: number, dawn = 0) => {
    updateCity(t);
    for (const s of spinning) s.g.rotation[s.axis] += s.speed * dt;
    for (const k of busy) {
      const L = lamps[k];
      const before = L.t;
      L.t += dt;
      if (L.t < 0) continue;
      if (before < 0 || (before === 0 && L.t > 0)) popHook?.(buildings[k], L.coal, L.first);
      const s = L.t;
      const R = L.rest;
      if (L.scare) {
        // the lights gulp, and think better of it
        const f = s < 0.9 ? (Math.sin(s * 47) * Math.sin(s * 31) > 0 ? 0.15 : 1.2) : 1;
        show(k, R[0] * f, R[1] * f, R[2] * f, R[3] * f, R[4] * f, 0);
        if (s > 0.9) {
          L.mood = 'asleep';
          L.scare = false;
          busy.delete(k);
        }
        continue;
      }
      if (L.coal) {
        // stutter, then sick
        const die = s < 1 ? (Math.sin(s * 53) * Math.sin(s * 37 + 1) > -0.1 ? 1.5 : 0) : 1;
        const buzz = s > 1 && Math.sin(t * 9 + k) * Math.sin(t * 23 + k * 2) > 0.72 ? 0.35 : 1;
        const v = die * buzz * (s > 1 ? L.power : 1);
        show(k, v, v * 0.8, v * 0.55, v * 1.25, v * 1.1, s > 1 ? L.power * 0.9 : die * 0.4);
        // a bad tube never stops buzzing
        if (s > 1.2 && L.power === 0) busy.delete(k);
        continue;
      }
      const late = L.first ? 1 : 0.7;
      const w = POP.map((q) => pop(s - q * late));
      const race = pop(s * 0.8) * (L.first ? 1.25 : 1);
      show(k, from(R[0], w[0]), from(R[1], w[1]), from(R[2], w[2]), from(R[3], race) * 1.05, from(R[4], race * 0.95), Math.min(1.5, (w[0] + w[1] + race) / 3));
      if (s > 2.6) {
        L.mood = 'awake';
        show(k, 1.3, 1.25, 1.2, 1.1, 1.05, 1);
        L.busy = false;
        busy.delete(k);
      }
    }
    // before sunrise the first kettles go on, gift or no gift
    if (dawn > 0.8) {
      for (let n = 0; n < 6; n++) {
        riser = (riser + 1) % lamps.length;
        const L = lamps[riser];
        if (L.mood !== 'asleep' || L.rise > dawn) continue;
        L.rise = 9;
        L.rest = [0.85, L.rest[1] > 0.3 ? L.rest[1] : 0.45, L.rest[2], L.rest[3], Math.max(L.rest[4], 0.35)];
        show(riser, ...L.rest, 0.3);
      }
    }
    glowT += dt;
    if (glowT > 0.05) {
      glowT = 0;
      ground.glow.flush();
    }
  };
  let riser = 0;

  const wake = (b: CityBuilding, coal: boolean, share: number, dir: THREE.Vector3) => {
    const c = b.center;
    if (coal) {
      const roll = (b.index * 7919) % 10;
      arouse(b.index, 0, { first: true, coal: true, power: roll < 2 ? 0 : 1, tint: roll < 6 ? [0.2, 1.5, 0.28] : [1.7, 0.1, 0.08] });
      for (const o of near(c.x, c.z, 24)) if (o !== b && o.chimneys.length) arouse(o.index, 0.25 + Math.hypot(o.center.x - c.x, o.center.z - c.z) / 60, { scare: true });
      return;
    }
    arouse(b.index, 0, { first: true });
    const asleep = houses.filter((o) => o !== b && lamps[o.index].mood === 'asleep').map((o) => {
      const dx = o.center.x - c.x, dz = o.center.z - c.z;
      const d = Math.hypot(dx, dz);
      return { o, d, k: d < 60 ? d : d * (1 - 0.6 * ((dx * dir.x + dz * dir.z) / d)) + 40 };
    });
    asleep.sort((x, y) => x.k - y.k);
    // the street wakes for certain; beyond it the light runs on until its share of the town is up
    const want = Math.round(houses.length * clamp(share, 0, 1));
    for (const { o, d, k } of asleep) {
      if (k > 60 && up >= want) break;
      // house by house at first, then it runs, faster than reindeer
      arouse(o.index, 0.2 + Math.min(d, 60) / 42 + Math.max(0, d - 60) / 260 + ((o.index * 37) % 10) * 0.035);
    }
    for (const o of near(c.x, c.z, 70)) if (!o.chimneys.length && o.index < buildings.length) arouse(o.index, 0.5 + Math.hypot(o.center.x - c.x, o.center.z - c.z) / 30);
  };

  let odd = 0;
  const city: City = {
    root,
    buildings,
    half: CITY_HALF,
    maxHeight,
    heightAt,
    near,
    blocked,
    update,
    plan,
    pack(view) {
      // houses stand still: half of the species are sorted per frame, the other half on the next
      odd ^= 1;
      for (let i = 0; i < field.length; i++) if (view.all || i % 2 === odd) field[i].pack(view);
    },
    wake,
    wakeAll(p) {
      buildings.forEach((b, k) => arouse(k, 0.15 + Math.hypot(b.center.x - p.x, b.center.z - p.z) / 210));
    },
    awake: () => up / Math.max(1, houses.length),
    get onPop() {
      return popHook;
    },
    set onPop(f) {
      popHook = f;
    },
    treeNear(x, z, r) {
      const gx = Math.floor((x + 1000) / 20), gz = Math.floor((z + 1000) / 20);
      for (let a = gx - 1; a <= gx + 1; a++)
        for (let b = gz - 1; b <= gz + 1; b++) for (const t of treeGrid.get(a * 128 + b) ?? []) if (Math.hypot(t.x - x, t.z - z) < r) return t;
      return null;
    },
    stats: {
      buildings: buildings.length,
      houses: houses.length,
      towers: buildings.filter((b) => b.style === 'tower').length,
      species: field.length,
      props: nProps,
      buildMs: 0,
    },
    dispose() {
      for (const sp of field) sp.dispose();
      ground.dispose();
    },
  };
  city.stats.buildMs = Math.round(performance.now() - t0);
  return city;
}

export type { Part };
