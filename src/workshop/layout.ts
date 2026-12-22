/**
 * Where everything lives in the town, and how elves get from A to B.
 *
 * Plots come from the North Pole base: 12 slots round the plaza, 30 degrees apart, even indices on
 * the inner ring (35 m), odd on the outer ring (63 m). Plot i sits at angle i * 30 deg measured from
 * +X towards +Z. The planning camera looks from +Z (the gate) towards -Z (the runway).
 *
 * Walking network: a ring of nodes round the plaza edge, the ring road (49 m), and the odd spokes
 * that run between the inner buildings. Doors hook onto the nearest node they can see.
 */
import * as THREE from 'three';
import type { BuildingKind, ElfRole } from '../core/types';

export const PLOT_R_INNER = 35;
export const PLOT_R_OUTER = 63;
export const PLAZA_WALK_R = 20;
export const RING_R = 49;
export const GATE = new THREE.Vector3(0, 0, 86);

export interface HomeSpec {
  plot: number;
  /** Building yaw (door faces +Z rotated by this). */
  yaw: number;
  name: string;
}

/**
 * Fixed home plot per building kind. Workshop and mailroom flank the tree at the back of the
 * plaza (doors facing the plaza and the camera), stable at the back by the runway, backroom tucked
 * away on the far outer ring, the lounge and barracks in front where the crowd scenes play.
 */
export const HOMES: Record<BuildingKind, HomeSpec> = {
  workshop: { plot: 8, yaw: 0.32, name: 'Workshop' },
  mailroom: { plot: 10, yaw: -0.32, name: 'Mailroom' },
  lab: { plot: 0, yaw: -0.38, name: 'Lab' },
  vault: { plot: 6, yaw: 0.38, name: 'Vault' },
  lounge: { plot: 2, yaw: -0.12, name: 'Lounge' },
  barracks: { plot: 4, yaw: 0.12, name: 'Barracks' },
  stable: { plot: 9, yaw: 0, name: 'Stable' },
  backroom: { plot: 7, yaw: 0.55, name: 'Backroom' },
};

/** Where each role clocks in. Falls back to the workshop, then the plaza. */
export const WORKPLACE: Record<ElfRole, BuildingKind> = {
  crafter: 'workshop',
  quant: 'lab',
  snitch: 'mailroom',
  handler: 'stable',
  fixer: 'backroom',
  accountant: 'vault',
};

export function plotPosition(i: number): THREE.Vector3 {
  const a = (i / 12) * Math.PI * 2;
  const r = i % 2 === 0 ? PLOT_R_INNER : PLOT_R_OUTER;
  return new THREE.Vector3(Math.round(Math.cos(a) * r * 10) / 10, 0, Math.round(Math.sin(a) * r * 10) / 10);
}

/** Reindeer paddock next to the stable (centre, half sizes). */
export const PADDOCK = { x: 19, z: -64, hw: 7.5, hd: 6 };

// ------------------------------------------------------------------ obstacles

export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

function segHitsCircle(ax: number, az: number, bx: number, bz: number, o: Obstacle): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const L2 = dx * dx + dz * dz || 1e-6;
  const t = Math.min(1, Math.max(0, ((o.x - ax) * dx + (o.z - az) * dz) / L2));
  const px = ax + dx * t - o.x;
  const pz = az + dz * t - o.z;
  return o.r > 0 && px * px + pz * pz < o.r * o.r;
}

/**
 * Small solid things that stand so close together that nobody fits between them, as one circle each.
 * A lone post is left out: walkers slip round those without a plan.
 */
export function clusters(list: readonly Obstacle[], gap = 1.1, alone = 1.1): Obstacle[] {
  const group = list.map((_, i) => i);
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i])));
  for (let i = 0; i < list.length; i++)
    for (let j = 0; j < i; j++) if (Math.hypot(list[i].x - list[j].x, list[i].z - list[j].z) < list[i].r + list[j].r + gap) group[find(i)] = find(j);
  const sets = new Map<number, Obstacle[]>();
  list.forEach((o, i) => sets.set(find(i), [...(sets.get(find(i)) ?? []), o]));
  const out: Obstacle[] = [];
  for (const set of sets.values()) {
    const x = (Math.min(...set.map((o) => o.x - o.r)) + Math.max(...set.map((o) => o.x + o.r))) / 2;
    const z = (Math.min(...set.map((o) => o.z - o.r)) + Math.max(...set.map((o) => o.z + o.r))) / 2;
    const r = Math.max(...set.map((o) => Math.hypot(o.x - x, o.z - z) + o.r));
    if (r > alone) out.push({ x, z, r: r + 0.5 });
  }
  return out;
}

// ------------------------------------------------------------------ walk graph

interface Node {
  p: THREE.Vector3;
  edges: { to: number; w: number }[];
}

export class WalkGraph {
  private nodes: Node[] = [];
  private cache = new Map<string, number[]>();
  obstacles: Obstacle[] = [];
  private parked: Obstacle[] = [];
  /** Nodes laid out by hand; the ones after these belong to parked things. */
  private fixed = 0;

  constructor() {
    const add = (x: number, z: number) => {
      this.nodes.push({ p: new THREE.Vector3(x, 0, z), edges: [] });
      return this.nodes.length - 1;
    };
    const link = (a: number, b: number) => {
      const w = this.nodes[a].p.distanceTo(this.nodes[b].p);
      this.nodes[a].edges.push({ to: b, w });
      this.nodes[b].edges.push({ to: a, w });
    };
    const TAU = Math.PI * 2;
    // plaza edge ring, 12 nodes
    const plaza: number[] = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      plaza.push(add(Math.cos(a) * PLAZA_WALK_R, Math.sin(a) * PLAZA_WALK_R));
    }
    for (let k = 0; k < 12; k++) link(plaza[k], plaza[(k + 1) % 12]);
    // ring road, 24 nodes
    const ring: number[] = [];
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU;
      ring.push(add(Math.cos(a) * RING_R, Math.sin(a) * RING_R));
    }
    for (let k = 0; k < 24; k++) link(ring[k], ring[(k + 1) % 24]);
    // odd spokes (between inner buildings): plaza edge -> middle -> ring road -> outer plot front
    for (let k = 1; k < 12; k += 2) {
      const a = (k / 12) * TAU;
      const mid = add(Math.cos(a) * 34, Math.sin(a) * 34);
      link(plaza[k], mid);
      link(mid, ring[k * 2]);
    }
    // the front road to the gate (outer plot 3 sits on it, so it bends round)
    const gate = add(GATE.x, GATE.z - 2);
    const gateA = add(10.5, 58);
    const gateB = add(10.5, 74);
    link(ring[6], gateA);
    link(ring[5], gateA);
    link(gateA, gateB);
    link(gateB, gate);
  }

  /** Buildings and the tree. Called again whenever something is built. */
  invalidate(obstacles: Obstacle[]): void {
    this.obstacles = [...obstacles, ...this.parked];
    this.cache.clear();
    if (this.parked.length) this.detours();
  }

  /** Things parked on the paths for good (van, sleigh, bench): walkers go round them. */
  avoid(more: Obstacle[]): void {
    const standing = this.obstacles.filter((o) => !this.parked.includes(o));
    this.parked = more;
    this.nodes.length = this.fixed || this.nodes.length;
    this.fixed = this.nodes.length;
    // way points all round each of them, and round the outer buildings: behind those there is no road
    const outer = Object.values(HOMES).filter((h) => h.plot % 2 === 1).map((h) => ({ x: plotPosition(h.plot).x, z: plotPosition(h.plot).z, r: 7.2 }));
    for (const o of [...more, ...outer])
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        this.nodes.push({ p: new THREE.Vector3(o.x + Math.cos(a) * (o.r + 1.4), 0, o.z + Math.sin(a) * (o.r + 1.4)), edges: [] });
      }
    this.invalidate(standing);
  }

  /** Close the stretches that run through a parked thing and hook its way points to all they can see. */
  private detours(): void {
    const buried = (p: THREE.Vector3) => this.obstacles.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < o.r);
    const open = this.nodes.map((n) => !buried(n.p));
    this.nodes.forEach((n, i) => {
      n.edges = i < this.fixed ? n.edges.filter((e) => e.to < this.fixed) : [];
      for (const e of n.edges) {
        const to = this.nodes[e.to].p;
        e.w = this.parked.some((o) => segHitsCircle(n.p.x, n.p.z, to.x, to.z, o)) ? Infinity : n.p.distanceTo(to);
      }
    });
    for (let i = this.fixed; i < this.nodes.length; i++)
      for (let j = 0; j < i; j++) {
        if (!open[i] || !open[j]) continue;
        const w = this.nodes[i].p.distanceTo(this.nodes[j].p);
        if (w > 24 || !this.clear(this.nodes[i].p, this.nodes[j].p)) continue;
        this.nodes[i].edges.push({ to: j, w });
        this.nodes[j].edges.push({ to: i, w });
      }
  }

  clear(a: THREE.Vector3, b: THREE.Vector3): boolean {
    for (const o of this.obstacles) {
      if (!segHitsCircle(a.x, a.z, b.x, b.z, o)) continue;
      // a point standing inside an obstacle (a door step) may step out of it, but not cross it
      const inner = Math.min(Math.hypot(a.x - o.x, a.z - o.z), Math.hypot(b.x - o.x, b.z - o.z));
      if (inner >= o.r || segHitsCircle(a.x, a.z, b.x, b.z, { x: o.x, z: o.z, r: inner - 0.5 })) return false;
    }
    return true;
  }

  /** Nearest node reachable in a straight, unobstructed line (falls back to nearest). */
  private access(p: THREE.Vector3): number {
    let best = -1;
    let bestD = Infinity;
    let any = 0;
    let anyD = Infinity;
    this.nodes.forEach((n, i) => {
      // buried under something parked: no way out of there
      if (!n.edges.some((e) => e.w < Infinity)) return;
      const d = Math.hypot(n.p.x - p.x, n.p.z - p.z);
      if (d < anyD) {
        anyD = d;
        any = i;
      }
      if (d < bestD && this.clear(p, n.p)) {
        bestD = d;
        best = i;
      }
    });
    return best >= 0 ? best : any;
  }

  private shortest(a: number, b: number): number[] {
    const key = a + '>' + b;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const n = this.nodes.length;
    const dist = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const done = new Uint8Array(n);
    dist[a] = 0;
    for (;;) {
      let u = -1;
      let ud = Infinity;
      for (let i = 0; i < n; i++) if (!done[i] && dist[i] < ud) ((ud = dist[i]), (u = i));
      if (u < 0 || u === b) break;
      done[u] = 1;
      for (const e of this.nodes[u].edges) {
        const nd = ud + e.w;
        if (nd < dist[e.to]) {
          dist[e.to] = nd;
          prev[e.to] = u;
        }
      }
    }
    const out: number[] = [];
    for (let v = b; v >= 0; v = prev[v]) out.unshift(v);
    if (out[0] !== a) out.unshift(a);
    this.cache.set(key, out);
    return out;
  }

  /** A walkable polyline from `from` to `to` (both included). */
  route(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
    if (from.distanceTo(to) < 26 && this.clear(from, to)) return [from.clone(), to.clone()];
    const a = this.access(from);
    const b = this.access(to);
    const ids = this.shortest(a, b);
    const pts = [from.clone(), ...ids.map((i) => this.nodes[i].p.clone()), to.clone()];
    // string-pull: skip nodes we can see past
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !(pts[i].distanceTo(pts[j]) < 30 && this.clear(pts[i], pts[j]))) j--;
      out.push(pts[j]);
      i = j;
    }
    return out;
  }
}
