/**
 * Summer, all six weeks of it: grass, flowers, puddles and mud come up as the snow gives in, and the staff takes the
 * furniture out. Everything grows out of the ground and shrinks back into it, piece by piece, so nothing pops.
 * Models: art/world_summer.py. Two draws while it is up, none in winter.
 */
import * as THREE from 'three';
import { SEASON_SITES } from '../life/seasons';
import { hasModel } from '../../models';
import { Movers } from './world';
import { LAKE, RING_R, TAU, distSeg, lakeRho, onDrop, smooth, type Land } from './world-land';

/** Files in public/models this part needs. */
export const SUMMER_MODELS = ['world_summer'] as const;
const F = 'world_summer';

/** Ground the month's decorations use (SEASON_SITES and RESERVED in src/assets/life): x, z, radius. */
const KEEP: [number, number, number][] = [...SEASON_SITES.map((c): [number, number, number] => [c.x, c.z, c.r]), [31.5, 27.5, 8.5]];

interface Piece {
  bone: THREE.Bone;
  size: number;
  /** Comes up between these two moments of the thaw (0 winter .. 1 July). */
  from: number;
  to: number;
  /** Flat things spread, the others also rise. */
  flat: boolean;
}

export function buildSummer(land: Land): { group: THREE.Group; set(k: number): void; update(dt: number, t: number): void } {
  const group = new THREE.Group();
  group.name = 'summer';
  group.visible = false;
  if (!hasModel(F)) return { group, set: () => {}, update: () => {} };
  const rng = land.rng.fork('summer');
  const low = new Movers();
  const high = new Movers();
  const pieces: Piece[] = [];
  const mine: [number, number, number][] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const n = new THREE.Vector3();
  const q = new THREE.Quaternion();

  const open = (x: number, z: number, r: number) =>
    land.free(x, z, r) && !onDrop(x, z, r) && KEEP.every((c) => Math.hypot(x - c[0], z - c[1]) > c[2] + r) && mine.every((c) => Math.hypot(x - c[0], z - c[1]) > c[2] + r);
  const put = (set: Movers, node: string, x: number, z: number, yaw: number, size: number, from: number, to: number, flat: boolean, y = land.heightAt(x, z)) => {
    const bone = set.add(group, F, node, { at: new THREE.Vector3(x, y + (flat ? 0.02 : 0), z) });
    // lie on the slope
    const e = 0.9;
    if (y === land.heightAt(x, z)) n.set(land.heightAt(x - e, z) - land.heightAt(x + e, z), 2 * e, land.heightAt(x, z - e) - land.heightAt(x, z + e)).normalize();
    else n.copy(up);
    bone.quaternion.setFromUnitVectors(up, n).multiply(q.setFromAxisAngle(up, yaw));
    pieces.push({ bone, size, from, to, flat });
    return bone;
  };
  /** The open spot nearest to a wish. */
  const near = (x: number, z: number, r: number): [number, number] | null => {
    for (let d = 0; d < 14; d += 0.7)
      for (let i = 0; i < 16; i++) {
        const px = x + Math.cos((i / 16) * TAU) * d;
        const pz = z + Math.sin((i / 16) * TAU) * d;
        if (open(px, pz, r)) {
          mine.push([px, pz, r]);
          return [px, pz];
        }
      }
    return null;
  };

  // ---------------------------------------------------------------- the staff at leisure (the inner town is full: this is what is left)
  const beach = near(23.5, 57, 2.2);
  if (beach) {
    put(high, 'parasol', beach[0] - 0.9, beach[1] - 1.0, 0.4, 1.15, 0.62, 0.86, false);
    put(high, 'sunbather', beach[0], beach[1], 0.25, 1.1, 0.7, 0.95, false);
  }
  const sad = near(-6, 28, 1.5);
  if (sad) put(high, 'melted', sad[0], sad[1], 0.1, 1.0, 0.3, 0.65, false);
  const bbq = near(-12.5, 60, 2.1);
  if (bbq) put(high, 'grill', bbq[0] - 0.8, bbq[1], 0.05, 1.15, 0.66, 0.9, false);
  const second = near(-17, 62.5, 2.1);
  if (second) put(high, 'sunbather', second[0], second[1], 0.55, 1.1, 0.74, 0.98, false);
  // the lake: a boat by the pier and a bird that is not a bird
  const shore = (a: number, rho: number): [number, number] => {
    let d = 2;
    while (d < 30 && lakeRho(LAKE.x + Math.cos(a) * d, LAKE.z + Math.sin(a) * d) < rho) d += 0.25;
    return [LAKE.x + Math.cos(a) * d, LAKE.z + Math.sin(a) * d];
  };
  const [bx, bz] = shore(2.75, 0.72);
  const boat = put(high, 'boat', bx, bz, 0.5, 1.25, 0.5, 0.8, false, LAKE.level + 0.02);
  const [fx, fz] = shore(3.5, 0.66);
  const bird = put(high, 'flamingo', fx, fz, 0.6, 1.2, 0.66, 0.92, false, LAKE.level + 0.02);

  // ---------------------------------------------------------------- mud where everybody walks
  for (let i = 0; i < 26; i++) {
    const on = i % 2 ? land.segs[rng.int(0, 11)] : null;
    const a = rng.range(0, TAU);
    const f = rng.range(0.25, 0.95);
    const x = (on ? on[0] + (on[2] - on[0]) * f : Math.cos(a) * RING_R) + rng.range(-1.5, 1.5);
    const z = (on ? on[1] + (on[3] - on[1]) * f : Math.sin(a) * RING_R) + rng.range(-1.5, 1.5);
    const r = 1.6;
    if (Math.hypot(x, z) < 20 || mine.some((c) => Math.hypot(x - c[0], z - c[1]) < c[2] + r + 1)) continue;
    mine.push([x, z, r]);
    const from = rng.range(0.05, 0.4);
    put(low, rng.chance(0.3) ? 'puddle_b' : rng.chance(0.5) ? 'mud_a' : 'mud_b', x, z, rng.range(0, TAU), rng.range(0.85, 1.15), from, from + 0.3, true);
  }
  // ---------------------------------------------------------------- meltwater, then green, then colour
  const scatter = (count: number, nodes: string[], r: number, rMax: number, from: number, size: [number, number]) => {
    for (let i = 0, tries = 0; i < count && tries < count * 30; tries++) {
      const a = rng.range(0, TAU);
      const d = Math.sqrt(rng.range(19 * 19, rMax * rMax));
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d + 4;
      if (!open(x, z, r)) continue;
      mine.push([x, z, r * 0.8]);
      // the street edges thaw first
      const late = Math.min(0.3, Math.min(...land.segs.map((s) => distSeg(x, z, s))) * 0.03) + rng.range(0, 0.18);
      put(low, rng.pick(nodes), x, z, rng.range(0, TAU), rng.range(...size), from + late, from + late + 0.35, nodes[0].startsWith('puddle'));
      i++;
    }
  };
  scatter(12, ['puddle_a', 'puddle_b'], 1.9, 60, 0.04, [0.9, 1.35]);
  scatter(34, ['flowers_a', 'flowers_b', 'flowers_c'], 1.0, 58, 0.3, [1.1, 1.6]);
  scatter(62, ['grass_a', 'grass_b', 'grass_b', 'grass_c'], 1.0, 70, 0.1, [1.15, 1.9]);

  group.add(low.build('summer-ground', { cast: false }), high.build('summer-things'));
  const by = boat.position.y;
  const fy = bird.position.y;
  return {
    group,
    set(k) {
      group.visible = k > 0.03;
      for (const p of pieces) {
        const s = Math.max(0.0001, smooth(p.from, p.to, k) * p.size);
        // flat things keep their thickness, the rest grows
        p.bone.scale.set(s, p.flat ? Math.min(1, s * 2) : s, s);
      }
    },
    update(_dt, t) {
      if (!group.visible) return;
      boat.position.y = by + Math.sin(t * 1.1) * 0.05;
      boat.rotation.z = Math.sin(t * 0.9) * 0.05;
      bird.position.y = fy + Math.sin(t * 1.4 + 1) * 0.04;
      bird.rotation.y = t * 0.12;
    },
  };
}
