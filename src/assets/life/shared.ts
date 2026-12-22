/**
 * What the two halves of the kit tell each other. The town builds wildlife and seasons separately,
 * so this module is the only place they meet.
 */
import { PAD_AT, WORKSHOP_UPGRADE_AT } from '../../sim/townmap';

export interface Circle {
  x: number;
  z: number;
  r: number;
}

/** Things the elves have put out right now. Seasons rewrites it when a group pops in or out; animals walk round them. */
export const blockers: Circle[] = [];

/** Ground the animals keep all year (the seal's ice hole): never decorate here. */
export const RESERVED: readonly Circle[] = [{ x: 31.5, z: 27.5, r: 8.5 }];

/** Every pad Santa may want to stand on. */
export const PADS: readonly (readonly [number, number])[] = [...Object.values(PAD_AT), WORKSHOP_UPGRADE_AT];

export const TAU = Math.PI * 2;
const D = Math.PI / 180;
/** Street lamps, as src/assets/northpole/world-town.ts stands them (it does not export them). */
export const LAMPS: [number, number][] = [];
for (let k = 0; k < 4; k++) {
  for (const s of [-1, 1]) LAMPS.push([Math.cos((k * 90 + s * 14.6) * D) * 17.5, Math.sin((k * 90 + s * 14.6) * D) * 17.5]);
  LAMPS.push([Math.cos((k * 90 + 45) * D) * 17.5, Math.sin((k * 90 + 45) * D) * 17.5]);
}
for (const z of [31, 45.3]) LAMPS.push([-4.3, z], [4.3, z]);
for (let k = 0; k < 10; k++) {
  const a = ((k + 0.5) / 10) * TAU + 0.12;
  const r = k % 2 ? 52.75 : 45.25;
  LAMPS.push([Math.cos(a) * r, Math.sin(a) * r]);
}
/**
 * What stands there all year: the set pieces of the town scene (candy canes, crate stacks, the pole sign,
 * picket barrels) and the clutter of world-town.ts inside the ring road, each with the radius it takes.
 */
export const DECOR: readonly (readonly [number, number, number])[] = [
  [-25.5, 21, 1.6], [26, -8, 1.6], [-33, -17, 2.4], [27, -43, 2.4], [6.5, 13.5, 2.2], [-12, 15, 1.6], [12.5, 14, 1.6], [0, 21.5, 1.6],
  [6.5, 29.2, 1.4], [7.3, 33.4, 1.3], [4.7, 36.9, 0.9], [5, 31.2, 0.6], [7.9, 36.6, 1.3], [-7.3, 27, 1.9], [-5.1, 30.4, 0.9], [-6.9, 31.6, 0.8],
  [-7.9, 29.9, 1.1], [-4.7, 33.2, 0.8], [-6.6, 35.3, 1.6], [-8.2, 33.4, 1.4], [19.4, -9.2, 0.65], [21.8, -5.4, 0.6], [22.6, -7.2, 0.6],
  [22.4, 19.6, 1.2], [24.6, 21.2, 1.3], [-23.6, 19.4, 1.2], [-26.5, -6.2, 1.7], [-24.4, -7.8, 0.8], [6.8, -24.6, 1.4], [8.2, -27.4, 0.7],
  [26.4, -21, 1.1], [27.9, -19.4, 1.2], [5.6, -45.2, 1.2], [-41.5, -8.5, 1.9], [-40.5, -4.8, 1.6], [-38.2, 22.5, 0.9], [-40.3, 23.6, 1.4],
  [41.2, -9.4, 2.0], [45.2, 5.8, 0.9],
];

/** Metres from (x, z) to the middle of the nearest pad. */
export function padDistance(x: number, z: number): number {
  let d = Infinity;
  for (let i = 0; i < PADS.length; i++) d = Math.min(d, Math.hypot(x - PADS[i][0], z - PADS[i][1]));
  return d;
}

/** Sounds and footprints belong to the scene. It may set these; nothing happens while they are null. */
export const lifeSignals: {
  /** The dog barks. volume 0..1. */
  bark: ((volume: number) => void) | null;
  /** Same arguments as `Trails.stamp`. */
  print: ((x: number, z: number, yaw: number, w: number, l: number, depth?: number) => void) | null;
} = { bark: null, print: null };

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A small seeded generator, so the same town always has the same animals. */
export function dice(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
