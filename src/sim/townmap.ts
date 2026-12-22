/**
 * Where things stand in the playable town, in metres on the ground plane [x, z]. Camera looks from +Z.
 * Shared by the 3D layer (src/town/) and the balance bot, so walking distances are real in both.
 * Building plots come from src/workshop/layout.ts.
 */
import type { PadId } from './town';

export type P2 = readonly [number, number];

export const SANTA_SPEED = 14;
export const START: P2 = [0, 29];
export const FIRST_CASH: P2 = [-3, 19];
export const BENCH: P2 = [-17.6, -16.4];
export const BENCH_YAW = 0.32;
export const SLEIGH: P2 = [16.5, 5];
export const SLEIGH_YAW = -0.45;
export const VAN: P2 = [-18.5, 8];
export const VAN_YAW = 0.75;
/** The three things that stand in the way, as circles for the path-finder. */
export const PARKED = [
  { x: VAN[0], z: VAN[1], r: 5.4 },
  { x: SLEIGH[0], z: SLEIGH[1], r: 4.9 },
  { x: BENCH[0], z: BENCH[1], r: 3.5 },
];
/** How close Santa has to be to pick up, drop off or pay. */
export const REACH = { bench: 6.2, sleigh: 8.2, van: 8.2, pad: 3.6, cash: 3.4 };

export const PAD_AT: Record<PadId, P2> = {
  'build:workshop': [-11, -19],
  'build:mailroom': [13.9, -19.4],
  'build:stable': [0, -50],
  'build:lab': [30.7, 11.5],
  'build:vault': [-31, 11.5],
  'build:lounge': [16.1, 42.5],
  'build:barracks': [-16.1, 42.5],
  'build:backroom': [-47.8, -20.5],
  'hire:crafter': [-8.6, -19.6],
  'hire:handler': [-7, 41],
  'hire:snitch': [22, -16.5],
  reindeer: [9, -50],
  sack: [8.5, 21.5],
  sleigh: [23.5, 13],
  bribe: [-8.5, 20.5],
  candy: [0, 24],
};
/** Once the Workshop stands its pad moves aside for the elves' one. */
export const WORKSHOP_UPGRADE_AT: P2 = [-26, -14];

export function padAt(id: PadId, workshopLevel: number): P2 {
  return id === 'build:workshop' && workshopLevel > 0 ? WORKSHOP_UPGRADE_AT : PAD_AT[id];
}

/** Rough walking distance: straight, plus a detour when the big tree is in the way. */
export function walkDist(a: P2, b: P2): number {
  const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const k = d < 1e-6 ? 0 : Math.max(0, Math.min(1, -(a[0] * (b[0] - a[0]) + a[1] * (b[1] - a[1])) / (d * d)));
  const near = Math.hypot(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
  return near < 7.5 ? d + (7.5 - near) * 1.3 : d;
}
