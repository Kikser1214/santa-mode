/**
 * The lie of the land: where the plaza, the roads, the plots and the lake are, and how high the
 * ground is. Nothing here may change: the game's map (src/sim/townmap.ts) is laid out on it.
 */
import * as THREE from 'three';
import { createRng, type Rng } from '../../core/rng';
import type { Vent } from '../../core/model';
import { BENCH, BENCH_YAW, SLEIGH, SLEIGH_YAW, VAN, VAN_YAW } from '../../sim/townmap';
import type { Batch } from './world';

export const PI = Math.PI;
export const TAU = PI * 2;

/** Half-size of the terrain mesh. */
export const HALF = 150;
export const PLAZA_R = 17;
export const RING_R = 49;
export const INNER_R = 35;
export const OUTER_R = 63;
export const LAKE = { x: 40, z: 68, a: 19, b: 12.5, rot: (149.5 * PI) / 180, level: -0.3 };
/** Flat launch corridor at the back (the runway points down it, away from town). */
export const CORRIDOR = { x: 0, z: -102, hw: 8, hl: 33 };

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function plotPositions(): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const r = i % 2 === 0 ? INNER_R : OUTER_R;
    out.push(new THREE.Vector3(Math.round(Math.cos(a) * r * 10) / 10, 0, Math.round(Math.sin(a) * r * 10) / 10));
  }
  return out;
}

/** Path centre lines as [x0, z0, x1, z1]. */
export function pathSegments(plots: THREE.Vector3[]): number[][] {
  const segs: number[][] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const r1 = i % 2 === 0 ? RING_R : OUTER_R - 9;
    segs.push([Math.cos(a) * (PLAZA_R - 1), Math.sin(a) * (PLAZA_R - 1), Math.cos(a) * r1, Math.sin(a) * r1]);
  }
  // back plot to the runway, front plot to the gate, ring road to the lake pier
  segs.push([0, -OUTER_R, 0, CORRIDOR.z + CORRIDOR.hl]);
  segs.push([0, OUTER_R, 0, 92]);
  segs.push([Math.cos(1.04) * RING_R, Math.sin(1.04) * RING_R, 30.5, 57.5]);
  void plots;
  return segs;
}

export function distSeg(x: number, z: number, s: number[]): number {
  const dx = s[2] - s[0];
  const dz = s[3] - s[1];
  const t = Math.min(1, Math.max(0, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t);
}

/** Normalised lake radius: < 1 is ice. */
export function lakeRho(x: number, z: number): number {
  const dx = x - LAKE.x;
  const dz = z - LAKE.z;
  const c = Math.cos(LAKE.rot);
  const s = Math.sin(LAKE.rot);
  const u = (dx * c + dz * s) / LAKE.a;
  const v = (-dx * s + dz * c) / LAKE.b;
  const th = Math.atan2(v, u);
  return Math.hypot(u, v) / (1 + 0.13 * Math.sin(3 * th + 1) + 0.07 * Math.sin(5 * th + 2.2));
}

export function makeHeight(seed: number, plots: THREE.Vector3[], segs: number[][]) {
  const r = createRng(seed ^ 0x51ab);
  const ph = Array.from({ length: 10 }, () => r.range(0, TAU));
  const flatDist = (x: number, z: number): number => {
    const rad = Math.hypot(x, z);
    let d = rad - (PLAZA_R + 3);
    d = Math.min(d, Math.abs(rad - RING_R) - 3.2);
    for (const p of plots) d = Math.min(d, Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) - 10.5);
    for (const s of segs) d = Math.min(d, distSeg(x, z, s) - 3.2);
    d = Math.min(d, Math.max(Math.abs(x - CORRIDOR.x) - CORRIDOR.hw, Math.abs(z - CORRIDOR.z) - CORRIDOR.hl));
    return d;
  };
  const heightAt = (x: number, z: number): number => {
    const d = flatDist(x, z);
    if (d <= 0) return 0;
    const m = smooth(0, 7, d);
    const rad = Math.hypot(x, z);
    const n =
      0.5 * Math.sin(x * 0.11 + ph[0]) * Math.cos(z * 0.093 + ph[1]) +
      0.3 * Math.sin(x * 0.21 + z * 0.17 + ph[2]) +
      0.2 * Math.sin(x * 0.47 - z * 0.41 + ph[3]);
    let h = (0.62 + 0.5 * n) * 1.0;
    // hills beyond the town, with a pass at the back for the launch corridor
    const dth = Math.atan2(x, -z);
    const start = 86 + 62 * Math.exp(-((dth / 0.2) ** 2));
    const hill = smooth(start, start + 60, rad);
    h += hill * hill * 20 + hill * (2.2 * Math.sin(x * 0.045 + ph[4]) * Math.cos(z * 0.05 + ph[5]) + 1.2 * Math.sin(x * 0.09 + z * 0.07 + ph[6]));
    h *= m;
    const rho = lakeRho(x, z);
    if (rho < 1.3) h = h + (-1.0 - h) * smooth(1.3, 0.92, rho);
    return h;
  };
  return { heightAt, flatDist };
}

/** Building yaw on each plot (src/workshop/layout.ts HOMES): ruins stand the way the building will. Plots 1, 3, 5, 11 are never built on. */
export const PLOT_YAW: Record<number, number> = { 0: -0.38, 2: -0.12, 4: 0.12, 6: 0.38, 7: 0.55, 8: 0.32, 9: 0, 10: -0.32 };
export const PLACES = [1, 3, 5, 11] as const;

/** Where Santa stands to use the van, the sleigh and the bench (`spot` in src/town/index.ts): their pads must stay clear of snow too. */
const DROPS = ([[VAN, VAN_YAW, 6.9], [SLEIGH, SLEIGH_YAW, 5.9], [BENCH, BENCH_YAW, 4.4]] as const).map(([p, yaw, d]) => [p[0] + Math.sin(yaw) * d, p[1] + Math.cos(yaw) * d]);
export const onDrop = (x: number, z: number, r: number): boolean => DROPS.some((p) => Math.hypot(x - p[0], z - p[1]) < 3.7 + r);

export interface Circle {
  x: number;
  z: number;
  r: number;
}

/** What every part of the land is built on and into. */
export interface Land {
  seed: number;
  rng: Rng;
  plots: THREE.Vector3[];
  segs: number[][];
  heightAt(x: number, z: number): number;
  flatDist(x: number, z: number): number;
  /** True if a thing of radius r can stand here: off the streets, plots, pads, parked things, track and lake. */
  free(x: number, z: number, r: number): boolean;
  /** Take a spot, so nothing else is put there. `solid`: Santa should not walk through it. */
  claim(x: number, z: number, r: number, solid?: boolean): void;
  solids: Circle[];
  /** Everything that stands still (pass `cast: false` for flat or far things). */
  batch: Batch;
  /** Where smoke comes out: the scene draws it. */
  vents: Vent[];
  /** Called every frame. */
  tick: ((dt: number, t: number) => void)[];
}
