/**
 * The sleigh: an old lacquered, tuned thing (art/hero_sleigh.py -> hero_sleigh.glb). Deep red
 * clear-coated tub with gold leaf, a star on the tail board, fairy lights, tail lights, twin
 * exhausts, a novelty plate, stickers, fuzzy dice, brass lanterns and a sack that will not close.
 * About 3.2 m long, front at +Z, origin on the ground under its centre.
 *
 * Bones: root, lanternL, lanternR, sack, sackTop, dice.
 */
import * as THREE from 'three';
import type { Animated } from '../../core/model';
import { rigged } from '../../models';
import { heroEnv } from './kit';
import { Lag, anchorOn, gild, lift, meshOf } from './rig';

export interface SleighExtras {
  /** -1..1 sideways swing applied to lanterns and sack (from banking). */
  swing: number;
  /** -1..1 fore/aft swing (from pitch and acceleration). */
  surge: number;
  /** 0..1 how much everything rattles (speed). */
  rattle: number;
}
export type SleighRig = Animated<void> & { extras: SleighExtras; anchors: Record<string, THREE.Object3D>; meshes: THREE.SkinnedMesh[] };

/** Half width of the body (centre of the side panels) and floor height. */
const HW = 0.64;
const SACK_Z = -0.86;
const FLOOR = 0.42;
/** Centre of the bench seat along Z. */
export const SEAT_Z = -0.1;

let tuned = false;
/** The lacquer always has something warm to reflect, whatever the scene's sky is doing. */
function tune(hull: THREE.Mesh | null): void {
  if (tuned || !hull) return;
  tuned = true;
  const m = hull.material as THREE.MeshPhysicalMaterial;
  m.envMap = heroEnv();
  m.envMapIntensity = 0.7;
  m.clearcoat = 0.7;
  m.clearcoatRoughness = 0.22;
  lift(m, 0.14);
  m.needsUpdate = true;
}

export function createSleighRig(): SleighRig {
  const r = rigged('hero_sleigh');
  const root = new THREE.Group();
  root.name = 'sleigh';
  root.add(r.root);
  tune(meshOf(r, 'hull'));
  gild(r);

  const anchors = {
    seat: anchorOn(r, 'root', 0, FLOOR + 0.03, SEAT_Z, 'seat'),
    sack: anchorOn(r, 'sackTop', 0, 1.7, SACK_Z - 0.06, 'sack'),
    lanternL: anchorOn(r, 'lanternL', 0.76, 1.3, 1.34),
    lanternR: anchorOn(r, 'lanternR', -0.76, 1.3, 1.34),
    lantern: anchorOn(r, 'root', 0, 1.4, 1.36, 'lantern'),
    drop: anchorOn(r, 'root', 0, 0.1, -0.8, 'drop'),
    hitchL: anchorOn(r, 'root', HW, 0.72, 1.36, 'hitchL'),
    hitchR: anchorOn(r, 'root', -HW, 0.72, 1.36, 'hitchR'),
    runnerL: anchorOn(r, 'root', 0.62, 0.2, -1.6, 'runnerL'),
    runnerR: anchorOn(r, 'root', -0.62, 0.2, -1.6, 'runnerR'),
  };
  const { lanternL: lL, lanternR: lR, sack, sackTop, dice } = r.bones;
  const topRest = r.rest.sackTop.clone();
  const extras: SleighExtras = { swing: 0, surge: 0, rattle: 0 };
  // the dice have a mind of their own: they lag behind every bank and surge
  const diceX = new Lag(40, 2.2, 1.2), diceZ = new Lag(40, 2.2, 1.2);
  let lastT = -1;

  function update(dtIn: number, t: number): void {
    const dt = lastT < 0 ? 0 : Math.max(0, dtIn);
    lastT = t;
    const rt = extras.rattle;
    const sw = extras.swing, su = extras.surge;
    lL.rotation.set(0.05 * Math.sin(t * 2.1) + 0.5 * su + rt * 0.12 * Math.sin(t * 7.3), 0, 0.06 * Math.sin(t * 1.7) + 0.55 * sw + rt * 0.1 * Math.sin(t * 6.1));
    lR.rotation.set(0.05 * Math.sin(t * 2.3 + 1) + 0.5 * su + rt * 0.12 * Math.sin(t * 6.9 + 2), 0, 0.06 * Math.sin(t * 1.9 + 2) + 0.55 * sw + rt * 0.1 * Math.sin(t * 6.5 + 1));
    const j = rt * Math.sin(t * 9.1);
    sack.scale.set(1 + 0.012 * j, 1 - 0.02 * j, 1 + 0.012 * j);
    sackTop.rotation.set(0.1 * su + rt * 0.035 * Math.sin(t * 8.3) + 0.012 * Math.sin(t * 1.3), 0, 0.14 * sw + rt * 0.03 * Math.sin(t * 7.1 + 1));
    sackTop.position.y = topRest.y + rt * 0.012 * Math.sin(t * 9.1 + 0.6);
    if (dice) {
      const dx = dt > 0 ? diceX.step(dt, -40 * 0.5 * su) : 0.5 * su;
      const dz = dt > 0 ? diceZ.step(dt, -40 * 0.7 * sw) : 0.7 * sw;
      dice.rotation.set(dx + 0.07 * Math.sin(t * 2.6) + rt * 0.16 * Math.sin(t * 5.3), 0.2 * Math.sin(t * 0.9), dz + 0.06 * Math.sin(t * 2.2 + 1) + rt * 0.14 * Math.sin(t * 4.7 + 2));
    }
  }
  update(0, 0);
  lastT = -1;
  root.updateMatrixWorld(true);
  return { root, update, anchors, extras, meshes: r.meshes };
}
