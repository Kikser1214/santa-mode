/**
 * Trenchtown on paper: roads, river, railway, blocks and what stands on every lot. Pure numbers, no
 * meshes, deterministic per seed, so it can be tested without a browser.
 *
 * The town is a 9 x 9 grid that somebody leaned on: the corners are pushed about, two avenues cut
 * through it diagonally towards downtown, a river and a railway take the middle of one row and one
 * column. Lots are then laid along every street from the measurements of the prefabs.
 */
import { createRng, type Rng } from '../core/rng';

export const CITY_BLOCKS = 9;
export const CITY_HALF = 450;
const N = CITY_BLOCKS + 1;

export type District = 'downtown' | 'townhouse' | 'suburb' | 'mansion' | 'trailer' | 'park';

/** What the plan needs to know about a building model (a CityPrefab has all of it). */
export interface LotModel {
  name: string;
  kind: 'house' | 'tower' | 'landmark';
  style: string;
  footprint: { w: number; d: number };
  lot: { x0: number; z0: number; x1: number; z1: number };
  height: number;
  peak: number;
}

export interface RoadNode {
  x: number;
  z: number;
  /** Indices of the edges that meet here. */
  edges: number[];
}
export interface RoadEdge {
  a: number;
  b: number;
  kind: 'street' | 'avenue' | 'lane';
  /** Half the carriageway and the width of the pavement next to it, metres. */
  half: number;
  walk: number;
  len: number;
  /** Unit direction a to b. */
  dx: number;
  dz: number;
}
export interface Placed {
  model: number;
  x: number;
  z: number;
  rot: number;
  district: District;
}
export type SpotKind =
  | 'tree' | 'bush' | 'hedge' | 'lamp' | 'bench' | 'snowman' | 'hydrant' | 'mailbox' | 'dumpster' | 'billboard' | 'parked' | 'crossing' | 'manhole' | 'bridge';
export interface Spot {
  kind: SpotKind;
  x: number;
  z: number;
  rot: number;
  /** Size factor (trees), length in metres (hedges, bridges). */
  s: number;
  y?: number;
}
export interface Park {
  x: number;
  z: number;
  r: number;
  pond: { x: number; z: number; rx: number; rz: number } | null;
  /** Footpaths as polylines. */
  paths: [number, number][][];
}
export interface Plan {
  nodes: RoadNode[];
  edges: RoadEdge[];
  placed: Placed[];
  spots: Spot[];
  parks: Park[];
  districts: District[];
  /** Centre line of the frozen river: z at x. Half its width. */
  riverZ(x: number): number;
  riverHalf: number;
  /** Centre line of the railway: x at z. */
  railX(z: number): number;
}

const OCC = 2;
const OCC_HALF = 640;
const OCC_N = (OCC_HALF * 2) / OCC;

/** Which ground is taken: 2 m cells. */
class Taken {
  private g = new Uint8Array(OCC_N * OCC_N);
  private i(x: number, z: number) {
    const a = Math.floor((x + OCC_HALF) / OCC);
    const b = Math.floor((z + OCC_HALF) / OCC);
    return a < 0 || b < 0 || a >= OCC_N || b >= OCC_N ? -1 : a * OCC_N + b;
  }
  at(x: number, z: number) {
    const k = this.i(x, z);
    return k < 0 || this.g[k] !== 0;
  }
  disc(x: number, z: number, r: number): boolean {
    for (let a = -r; a <= r; a += OCC) for (let b = -r; b <= r; b += OCC) if (a * a + b * b <= r * r + 1 && this.at(x + a, z + b)) return true;
    return false;
  }
  fillDisc(x: number, z: number, r: number) {
    for (let a = -r; a <= r; a += OCC)
      for (let b = -r; b <= r; b += OCC) {
        const k = a * a + b * b <= r * r ? this.i(x + a, z + b) : -1;
        if (k >= 0) this.g[k] = 1;
      }
  }
  /** Visit a turned rectangle given in local metres. Returns true when `test` hits something taken. */
  rect(x: number, z: number, rot: number, l: LotModel['lot'], mark: boolean, shrink: number): boolean {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const x0 = l.x0 + shrink, x1 = l.x1 - shrink, z0 = l.z0 + shrink, z1 = l.z1 - shrink;
    const nx = Math.max(1, Math.ceil((x1 - x0) / 1.7));
    const nz = Math.max(1, Math.ceil((z1 - z0) / 1.7));
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const lx = x0 + ((x1 - x0) * i) / nx;
        const lz = z0 + ((z1 - z0) * j) / nz;
        const k = this.i(x + lx * c + lz * s, z - lx * s + lz * c);
        if (k < 0) {
          if (!mark) return true;
        } else if (mark) this.g[k] = 1;
        else if (this.g[k]) return true;
      }
    return false;
  }
}

export function planCity(seed: number, models: readonly LotModel[]): Plan {
  const rng = createRng(seed).fork('city');
  const taken = new Taken();
  const placed: Placed[] = [];
  const spots: Spot[] = [];
  const parks: Park[] = [];
  const put = (kind: SpotKind, x: number, z: number, rot = 0, s = 1, y?: number) => spots.push({ kind, x, z, rot, s, y });

  // ---------------------------------------------------------------- the leaning grid
  const lines = (r: Rng) => {
    const gaps = Array.from({ length: CITY_BLOCKS }, () => r.range(0.8, 1.2));
    const sum = gaps.reduce((a, b) => a + b, 0);
    const out = [-CITY_HALF];
    for (const g of gaps) out.push(out[out.length - 1] + (g / sum) * CITY_HALF * 2);
    return out;
  };
  const xs = lines(rng.fork('xs'));
  const zs = lines(rng.fork('zs'));
  const nodes: RoadNode[] = [];
  const id = (i: number, j: number) => i * N + j;
  {
    const r = rng.fork('corners');
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const rim = i === 0 || j === 0 || i === N - 1 || j === N - 1;
        const k = rim ? 5 : 12;
        nodes.push({ x: xs[i] + r.range(-k, k), z: zs[j] + r.range(-k, k), edges: [] });
      }
  }
  const mids: { x: number; z: number }[] = [];
  for (let i = 0; i < CITY_BLOCKS; i++)
    for (let j = 0; j < CITY_BLOCKS; j++) {
      const c = [nodes[id(i, j)], nodes[id(i + 1, j)], nodes[id(i, j + 1)], nodes[id(i + 1, j + 1)]];
      mids.push({ x: c.reduce((a, n) => a + n.x, 0) / 4, z: c.reduce((a, n) => a + n.z, 0) / 4 });
    }
  const mid = (i: number, j: number) => mids[i * CITY_BLOCKS + j];

  // ---------------------------------------------------------------- river and railway
  const shape = rng.fork('water');
  const riverRow = shape.chance(0.5) ? 1 : 6;
  const railCol = shape.chance(0.5) ? 1 : 7;
  const phase = shape.range(0, 6.28);
  /** Halfway between two neighbouring streets, at any point along them. */
  const between = (v: number, k: number, along: 'x' | 'z') => {
    const line = (q: number) => {
      const g = (m: number) => nodes[along === 'x' ? id(m, q) : id(q, m)];
      let m = 0;
      while (m < N - 2 && g(m + 1)[along] < v) m++;
      const a = g(m), b = g(m + 1);
      const f = Math.max(0, Math.min(1, (v - a[along]) / (b[along] - a[along])));
      const e = f * f * (3 - 2 * f);
      return along === 'x' ? a.z + (b.z - a.z) * e : a.x + (b.x - a.x) * e;
    };
    return (line(k) + line(k + 1)) / 2;
  };
  const riverZ = (x: number) => between(x, riverRow, 'x') + Math.sin(x / 74 + phase) * 9 + Math.sin(x / 31 + phase * 2) * 2.5;
  const riverHalf = 12;
  const railX = (z: number) => between(z, railCol, 'z') + Math.sin(z / 150 + phase) * 6;

  // ---------------------------------------------------------------- who lives where
  const districts: District[] = [];
  /** Blocks a diagonal avenue cuts in two. */
  const diagonal = (i: number, j: number) => i + j === 8 && (i <= 2 || i >= 6);
  {
    const r = rng.fork('districts');
    for (let i = 0; i < CITY_BLOCKS; i++)
      for (let j = 0; j < CITY_BLOCKS; j++) {
        const cj = j - 4;
        const ring = Math.max(Math.abs(i - 4), Math.abs(cj));
        let d: District;
        if (ring <= 1) d = 'downtown';
        else if (ring === 2) d = r.chance(0.12) ? 'park' : 'townhouse';
        else if (ring === 3) d = cj <= -2 && r.chance(0.55) ? 'mansion' : r.chance(0.1) ? 'park' : 'suburb';
        else if (cj === -4) d = r.chance(0.85) ? 'mansion' : 'park';
        else if (cj === 4) d = r.chance(0.7) ? 'trailer' : 'suburb';
        else d = r.chance(0.16) ? 'park' : 'suburb';
        // no pond on the tracks, no footpath through the river or across an avenue
        if (d === 'park' && (i === railCol || j === riverRow || diagonal(i, j))) d = 'suburb';
        districts.push(d);
      }
  }
  const districtOf = (i: number, j: number): District => (i < 0 || j < 0 || i >= CITY_BLOCKS || j >= CITY_BLOCKS ? 'suburb' : districts[i * CITY_BLOCKS + j]);

  // ---------------------------------------------------------------- roads
  const edges: RoadEdge[] = [];
  const link = (a: number, b: number, kind: RoadEdge['kind']) => {
    const A = nodes[a], B = nodes[b];
    const len = Math.hypot(B.x - A.x, B.z - A.z);
    const half = kind === 'avenue' ? 5.6 : kind === 'street' ? 3.8 : 2.4;
    nodes[a].edges.push(edges.length);
    nodes[b].edges.push(edges.length);
    edges.push({ a, b, kind, half, walk: kind === 'avenue' ? 3 : kind === 'street' ? 2.3 : 0.8, len, dx: (B.x - A.x) / len, dz: (B.z - A.z) / len });
  };
  {
    const r = rng.fork('roads');
    // back lanes: a block of small houses gets one through its middle
    const cut = new Map<string, number>();
    const lanes: [number, number][] = [];
    const split = (a: number, b: number) => {
      const key = `${a}-${b}`;
      let m = cut.get(key);
      if (m === undefined) {
        m = nodes.length;
        nodes.push({ x: (nodes[a].x + nodes[b].x) / 2, z: (nodes[a].z + nodes[b].z) / 2, edges: [] });
        cut.set(key, m);
      }
      return m;
    };
    for (let i = 0; i < CITY_BLOCKS; i++)
      for (let j = 0; j < CITY_BLOCKS; j++) {
        const d = districtOf(i, j);
        const free = !diagonal(i, j) && j !== riverRow && i !== railCol;
        const p = d === 'suburb' ? 0.75 : d === 'trailer' ? 1 : d === 'townhouse' ? 0.5 : 0;
        if (!free || !r.chance(p)) continue;
        if (r.chance(0.5)) lanes.push([split(id(i, j), id(i, j + 1)), split(id(i + 1, j), id(i + 1, j + 1))]);
        else lanes.push([split(id(i, j), id(i + 1, j)), split(id(i, j + 1), id(i + 1, j + 1))]);
      }
    const street = (a: number, b: number, kind: RoadEdge['kind']) => {
      const m = cut.get(`${a}-${b}`);
      if (m === undefined) link(a, b, kind);
      else {
        link(a, m, kind);
        link(m, b, kind);
      }
    };
    /** A street between two blocks of the same quiet kind may be missing: bigger, odder blocks. */
    const drop = (a: District, b: District, key: string) => a === b && (a === 'park' || a === 'mansion') && !cut.has(key) && r.chance(0.6);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        if (i < N - 1 && !drop(districtOf(i, j - 1), districtOf(i, j), `${id(i, j)}-${id(i + 1, j)}`)) street(id(i, j), id(i + 1, j), j === 3 || j === 6 ? 'avenue' : 'street');
        if (j < N - 1 && !drop(districtOf(i - 1, j), districtOf(i, j), `${id(i, j)}-${id(i, j + 1)}`)) street(id(i, j), id(i, j + 1), i === 3 || i === 6 ? 'avenue' : 'street');
      }
    for (const [a, b] of lanes) link(a, b, 'lane');
    for (const [i, j] of [[0, 9], [1, 8], [2, 7], [6, 3], [7, 2], [8, 1]]) link(id(i, j), id(i + 1, j - 1), 'avenue');
  }
  for (const e of edges) {
    const A = nodes[e.a];
    for (let s = 0; s <= e.len; s += 1.5) taken.fillDisc(A.x + e.dx * s, A.z + e.dz * s, e.half + e.walk - 0.4);
  }
  for (let v = -OCC_HALF; v <= OCC_HALF; v += 2) {
    taken.fillDisc(v, riverZ(v), riverHalf + 4);
    taken.fillDisc(railX(v), v, 5);
  }
  // bridges where a road meets the water
  for (const e of edges) {
    const A = nodes[e.a];
    let from = -1;
    for (let s = 0; s <= e.len + 1; s += 1) {
      const x = A.x + e.dx * s, z = A.z + e.dz * s;
      const wet = s <= e.len && Math.abs(z - riverZ(x)) < riverHalf + 2;
      if (wet && from < 0) from = s;
      if (!wet && from >= 0) {
        const m = (from + s) / 2;
        put('bridge', A.x + e.dx * m, A.z + e.dz * m, Math.atan2(e.dx, e.dz), s - from, e.half);
        from = -1;
      }
    }
  }

  // ---------------------------------------------------------------- lots
  const by = (kind: string, style?: string) => models.map((m, i) => ({ m, i })).filter(({ m }) => m.kind === kind && (!style || m.style === style));
  const pools = {
    cottage: by('house', 'cottage'), townhouse: by('house', 'townhouse'), mansion: by('house', 'mansion'), trailer: by('house', 'trailer'),
    penthouse: by('house', 'penthouse'), tower: by('tower'), landmark: by('landmark'),
    /** Corner shops and whatever else the kit calls a house. */
    other: by('house').filter(({ m }) => !['cottage', 'townhouse', 'mansion', 'trailer', 'penthouse'].includes(m.style)),
  };
  type Pick = { m: LotModel; i: number };
  /** Stand a model at (x, z) when its whole lot is free. */
  const stand = (p: Pick, x: number, z: number, rot: number, district: District, shrink = 0.7) => {
    const l = p.m.lot;
    const c = Math.cos(rot), s = Math.sin(rot);
    for (const [lx, lz] of [[l.x0, l.z0], [l.x1, l.z0], [l.x0, l.z1], [l.x1, l.z1]]) {
      if (Math.abs(x + lx * c + lz * s) > CITY_HALF + 34 || Math.abs(z - lx * s + lz * c) > CITY_HALF + 34) return false;
    }
    if (taken.rect(x, z, rot, l, false, shrink)) return false;
    taken.rect(x, z, rot, l, true, 0);
    placed.push({ model: p.i, x, z, rot, district });
    return true;
  };
  /** The spot for a lot whose left end sits `at` metres along an edge, on side `side`, facing the road. */
  const frontage = (e: RoadEdge, side: 1 | -1, at: number, m: LotModel, setback: number) => {
    const A = nodes[e.a];
    // away from the road
    const nx = -e.dz * side, nz = e.dx * side;
    const rot = Math.atan2(-nx, -nz);
    // the model's own +x runs along the street, forwards on one side and backwards on the other
    const ux = Math.cos(rot), uz = -Math.sin(rot);
    const fwd = ux * e.dx + uz * e.dz > 0;
    const s = fwd ? at - m.lot.x0 : at + m.lot.x1;
    const off = e.half + e.walk + setback + m.lot.z1;
    return { x: A.x + e.dx * s + nx * off, z: A.z + e.dz * s + nz * off, rot };
  };
  const wide = (m: LotModel) => m.lot.x1 - m.lot.x0;

  // landmarks first: they are few, big, and belong where the round begins or passes
  {
    const r = rng.fork('landmarks');
    const list = [...pools.landmark].sort((a, b) => wide(b.m) * (b.m.lot.z1 - b.m.lot.z0) - wide(a.m) * (a.m.lot.z1 - a.m.lot.z0));
    const used: { x: number; z: number }[] = [];
    for (const p of list) {
      // a harbour wants water, a station wants tracks
      const near = p.m.style === 'harbour' ? (x: number, z: number) => Math.abs(z - riverZ(x)) : p.m.style === 'station' ? (x: number, z: number) => Math.abs(x - railX(z)) : null;
      // the quay may reach over the bank
      const slack = p.m.style === 'harbour' ? 4.5 : 0.7;
      let best: { x: number; z: number; rot: number; score: number } | null = null;
      for (let k = 0; k < (near ? 220 : 90); k++) {
        const e = edges[r.int(0, edges.length - 1)];
        if (e.kind === 'lane' || e.len < wide(p.m) + 8) continue;
        const f = frontage(e, r.chance(0.5) ? 1 : -1, r.range(6, Math.max(6.1, e.len - wide(p.m) - 6)), p.m, r.range(0.5, 3));
        const ring = Math.hypot(f.x, f.z);
        // out of downtown, inside the round, and not two of them in one street
        let score = -Math.abs(ring - 270) - Math.max(0, 175 - ring) * 3;
        if (near) score = score * 0.4 - Math.max(0, near(f.x, f.z) - 32) * 4;
        for (const u of used) score -= Math.max(0, 210 - Math.hypot(u.x - f.x, u.z - f.z)) * 1.5;
        if ((!best || score > best.score) && !taken.rect(f.x, f.z, f.rot, p.m.lot, false, slack)) best = { ...f, score };
      }
      if (best && stand(p, best.x, best.z, best.rot, 'park', slack)) used.push(best);
    }
  }

  // downtown: four plots to a block, as many towers as there ever were
  {
    const r = rng.fork('downtown');
    for (let i = 3; i <= 5; i++)
      for (let j = 3; j <= 5; j++) {
        const c = mid(i, j);
        for (const qx of [-1, 1])
          for (const qz of [-1, 1]) {
            const x = c.x + qx * 21, z = c.z + qz * 21;
            const rot = qz > 0 ? 0 : Math.PI;
            const roll = r();
            if (roll < 0.1) continue;
            const pool = roll < 0.34 && pools.penthouse.length ? pools.penthouse : pools.tower;
            if (!pool.length) continue;
            for (let t = 0; t < 4; t++) if (stand(r.pick(pool), x, z, rot, 'downtown', 1.2)) break;
          }
      }
  }

  // parks: a pond, paths, a clearing
  for (let i = 0; i < CITY_BLOCKS; i++)
    for (let j = 0; j < CITY_BLOCKS; j++) {
      if (districtOf(i, j) !== 'park') continue;
      const r = rng.fork(`park${i}-${j}`);
      const c = mid(i, j);
      const pond = r.chance(0.75) && j !== riverRow ? { x: c.x + r.range(-9, 9), z: c.z + r.range(-9, 9), rx: r.range(11, 17), rz: r.range(8, 12) } : null;
      const paths: [number, number][][] = [];
      const loop: [number, number][] = [];
      const R = r.range(24, 29);
      for (let k = 0; k <= 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        const w = 1 + 0.13 * Math.sin(a * 3 + i);
        loop.push([c.x + Math.cos(a) * R * w, c.z + Math.sin(a) * R * w]);
      }
      paths.push(loop);
      for (const q of [2, 7, 12, 17]) {
        const [px, pz] = loop[q];
        const k = 47 / Math.hypot(px - c.x, pz - c.z);
        paths.push([[px, pz], [c.x + (px - c.x) * k, c.z + (pz - c.z) * k]]);
      }
      parks.push({ x: c.x, z: c.z, r: 44, pond, paths });
      for (const p of paths) for (let k = 0; k < p.length - 1; k++) for (let f = 0; f <= 1; f += 0.2) taken.fillDisc(p[k][0] + (p[k + 1][0] - p[k][0]) * f, p[k][1] + (p[k + 1][1] - p[k][1]) * f, 2);
      if (pond) taken.fillDisc(pond.x, pond.z, Math.max(pond.rx, pond.rz) + 1);
      for (let k = 1; k < 20; k += 4) {
        const [px, pz] = loop[k];
        const a = Math.atan2(px - c.x, pz - c.z);
        put('bench', px + Math.sin(a) * 2.4, pz + Math.cos(a) * 2.4, a + Math.PI);
        put('lamp', px + Math.sin(a + 0.2) * 3, pz + Math.cos(a + 0.2) * 3, a + Math.PI);
      }
      for (let k = r.int(1, 3); k > 0; k--) put('snowman', c.x + r.range(-34, 34), c.z + r.range(-34, 34), r.range(0, 6.28));
    }

  // streets, one side at a time
  {
    const order = edges.map((_, i) => i).sort((a, b) => rank(edges[a]) - rank(edges[b]));
    function rank(e: RoadEdge) {
      return e.kind === 'avenue' ? 0 : e.kind === 'street' ? 1 : 2;
    }
    for (const ei of order) {
      const e = edges[ei];
      const r = rng.fork(`edge${ei}`);
      const A = nodes[e.a];
      for (const side of [1, -1] as const) {
        const px = A.x + e.dx * e.len * 0.5 - e.dz * side * 24;
        const pz = A.z + e.dz * e.len * 0.5 + e.dx * side * 24;
        const d = nearestDistrict(px, pz);
        if (d === 'park') continue;
        let at = r.range(5, 8);
        let last = -1;
        let misses = 0;
        while (at < e.len - 8 && misses < 40) {
          const pool = poolFor(d, r, at < 14 || at > e.len - 30);
          if (!pool.length) break;
          let p = r.pick(pool);
          if (p.i === last && pool.length > 1) p = r.pick(pool);
          const w = wide(p.m);
          if (at + w > e.len - 5) {
            at += 4;
            misses++;
            continue;
          }
          const empty = d === 'suburb' ? 0.1 : d === 'mansion' ? 0.12 : d === 'trailer' ? 0.12 : 0.04;
          if (r.chance(empty)) {
            at += r.range(9, 15);
            continue;
          }
          const f = frontage(e, side, at, p.m, d === 'townhouse' || d === 'downtown' ? r.range(0.2, 0.8) : r.range(0.5, 3));
          if (stand(p, f.x, f.z, f.rot, d)) {
            last = p.i;
            at += w + (p.m.style === 'townhouse' ? r.range(0.1, 0.8) : r.range(0.4, 2.2));
          } else {
            at += 3;
            misses++;
          }
        }
      }
    }
  }
  function poolFor(d: District, r: Rng, corner: boolean): Pick[] {
    if (pools.other.length && r.chance(corner && d !== 'mansion' ? 0.25 : d === 'townhouse' || d === 'downtown' ? 0.05 : 0)) return pools.other;
    const first = d === 'mansion' ? pools.mansion : d === 'trailer' ? pools.trailer : d === 'suburb' ? (r.chance(0.92) ? pools.cottage : pools.trailer) : pools.townhouse;
    return first.length ? first : pools.cottage;
  }
  function nearestDistrict(x: number, z: number): District {
    let best: District = 'suburb';
    let bd = 1e9;
    // the lines lean by a few metres only: the nearest middle is one of these nine
    const gi = Math.floor(((x + CITY_HALF) / (CITY_HALF * 2)) * CITY_BLOCKS), gj = Math.floor(((z + CITY_HALF) / (CITY_HALF * 2)) * CITY_BLOCKS);
    for (let i = Math.max(0, gi - 1); i <= Math.min(CITY_BLOCKS - 1, gi + 1); i++)
      for (let j = Math.max(0, gj - 1); j <= Math.min(CITY_BLOCKS - 1, gj + 1); j++) {
        const c = mid(i, j);
        const q = Math.max(Math.abs(c.x - x), Math.abs(c.z - z));
        if (q < bd) {
          bd = q;
          best = districtOf(i, j);
        }
      }
    // the outside of the ring road belongs to whoever lives inside it
    return bd > 62 ? 'suburb' : best;
  }

  // ---------------------------------------------------------------- street furniture
  {
    const r = rng.fork('furniture');
    for (const e of edges) {
      const A = nodes[e.a];
      const at = (s: number, off: number): [number, number] => [A.x + e.dx * s - e.dz * off, A.z + e.dz * s + e.dx * off];
      const yaw = Math.atan2(e.dx, e.dz);
      let side = r.chance(0.5) ? 1 : -1;
      const gap = e.kind === 'avenue' ? 21 : e.kind === 'street' ? 27 : 36;
      for (let s = 12; s < e.len - 9; s += gap) {
        side = -side;
        const [x, z] = at(s, side * (e.half + 0.7));
        if (Math.abs(z - riverZ(x)) > riverHalf + 3 && Math.abs(x - railX(z)) > 5) put('lamp', x, z, side > 0 ? yaw - Math.PI / 2 : yaw + Math.PI / 2);
      }
      if (e.kind === 'avenue')
        for (const sd of [1, -1])
          for (let s = 14; s < e.len - 12; s += 11.5) {
            const [x, z] = at(s + (sd > 0 ? 0 : 5), sd * (e.half + 2.1));
            if (Math.abs(z - riverZ(x)) > riverHalf + 4 && Math.abs(x - railX(z)) > 6) put('tree', x, z, r.range(0, 6.28), r.range(0.62, 0.8));
          }
      if (e.kind !== 'lane')
        for (const sd of [1, -1])
          for (let s = 15; s < e.len - 15; s += 6.6) {
            if (!r.chance(e.kind === 'avenue' ? 0.4 : 0.26)) continue;
            const [x, z] = at(s, sd * (e.half - 1.15));
            if (Math.abs(z - riverZ(x)) > riverHalf + 3 && Math.abs(x - railX(z)) > 7) put('parked', x, z, sd > 0 ? yaw : yaw + Math.PI);
          }
      if (e.kind !== 'lane' && r.chance(0.6)) {
        const [x, z] = at(r.range(14, Math.max(14.1, e.len - 14)), r.range(-1.2, 1.2));
        put('manhole', x, z);
      }
      if (r.chance(0.4)) {
        const [x, z] = at(r.range(10, Math.max(10.1, e.len - 10)), side * (e.half + 0.5));
        put(r.chance(0.5) ? 'hydrant' : 'mailbox', x, z, side > 0 ? yaw - Math.PI / 2 : yaw + Math.PI / 2);
      }
      // zebra crossings at both ends
      if (e.kind !== 'lane')
        for (const [n, s] of [[e.a, e.half + 6], [e.b, e.len - e.half - 6]] as const) {
          if (nodes[n].edges.filter((k) => edges[k].kind !== 'lane').length < 3) continue;
          const [x, z] = at(s, 0);
          put('crossing', x, z, yaw, e.half);
        }
    }
    // billboards shout over the diagonal avenues and the edge of downtown
    let boards = 0;
    for (const e of edges) {
      if (e.kind !== 'avenue' || boards >= 9 || !r.chance(0.35)) continue;
      const A = nodes[e.a];
      const s = r.range(18, Math.max(18.1, e.len - 18));
      const sd = r.chance(0.5) ? 1 : -1;
      const off = e.half + e.walk + 4;
      const x = A.x + e.dx * s - e.dz * sd * off, z = A.z + e.dz * s + e.dx * sd * off;
      if (taken.disc(x, z, 4)) continue;
      taken.fillDisc(x, z, 4);
      put('billboard', x, z, Math.atan2(-(-e.dz * sd), -(e.dx * sd)));
      boards++;
    }
  }

  // ---------------------------------------------------------------- gardens, yards and the woods
  {
    const r = rng.fork('green');
    // hedgerows between the back gardens: a line that keeps going while there is room
    for (let k = 0; k < 900; k++) {
      let x = r.range(-CITY_HALF, CITY_HALF), z = r.range(-CITY_HALF, CITY_HALF);
      if (Math.max(Math.abs(x), Math.abs(z)) < 150 || taken.disc(x, z, 2)) continue;
      const a = (r.chance(0.5) ? 0 : Math.PI / 2) + r.range(-0.12, 0.12);
      for (let n = 0; n < 7; n++) {
        if (taken.disc(x, z, 2)) break;
        put('hedge', x, z, a, 5);
        taken.fillDisc(x, z, 1.6);
        x += Math.sin(a) * 4.8;
        z += Math.cos(a) * 4.8;
      }
    }
    // trees: thick in parks and on estates, one or two behind every house, a few downtown
    const step = 6.5;
    for (let gx = -CITY_HALF - 30; gx < CITY_HALF + 30; gx += step)
      for (let gz = -CITY_HALF - 30; gz < CITY_HALF + 30; gz += step) {
        const x = gx + r.range(0, step), z = gz + r.range(0, step);
        const d = nearestDistrict(x, z);
        const p = d === 'park' ? 0.62 : d === 'mansion' ? 0.6 : d === 'suburb' ? 0.42 : d === 'trailer' ? 0.3 : d === 'townhouse' ? 0.3 : 0.12;
        if (!r.chance(p) || taken.disc(x, z, 1.7)) continue;
        taken.fillDisc(x, z, 1.5);
        if (r.chance(0.2)) put('bush', x, z, r.range(0, 6.28), r.range(0.8, 1.5));
        else put('tree', x, z, r.range(0, 6.28), d === 'park' || d === 'mansion' ? r.range(0.85, 1.55) : r.range(0.6, 1.15));
      }
    for (let k = 0; k < 60; k++) {
      const x = r.range(-CITY_HALF, CITY_HALF), z = r.range(-CITY_HALF, CITY_HALF);
      if (taken.disc(x, z, 2)) continue;
      put(r.chance(0.6) ? 'snowman' : 'dumpster', x, z, r.range(0, 6.28));
      taken.fillDisc(x, z, 2);
    }
    // the forest closes in behind the last street
    for (let k = 0; k < 1700; k++) {
      const a = r.range(0, Math.PI * 2);
      const q = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      const rad = (CITY_HALF + 30) * q + 290 * r() ** 1.6;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      if (Math.abs(z - riverZ(x)) < riverHalf + 5 || Math.abs(x - railX(z)) < 8) continue;
      put('tree', x, z, r.range(0, 6.28), r.range(1.1, 2.1));
    }
  }

  return { nodes, edges, placed, spots, parks, districts, riverZ, riverHalf, railX };
}
