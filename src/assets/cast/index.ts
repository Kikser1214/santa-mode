/**
 * The cast: elves, Baba Mrazica, the Greys and their saucer, the Humbug, his snowball cannon
 * and the searchlight drone. Modelled in Blender (art/cast_*.py), acted here; puppet.ts dresses the ones that
 * share a file, kit.ts holds the pose tools. The visitors live in ../tycoon/visitors.ts, their model in this list.
 *
 * What each model draws by itself (do not add a second copy on top):
 * - UFO: tractor beam cone when `beam`, sparks + smoke + flickering rim when `hurt`.
 * - Drone: searchlight cone when `spotlight`, red/blue strobe always.
 * - Turret: recoil and muzzle puff when `fire`, blinking warning lamp always.
 */
import * as THREE from 'three';
import type { Animated, ShowcaseItem } from '../../core/model';
import { ELF_ROLES, type ElfRole } from '../../core/types';
import { createElfModel, type ElfState } from './elf';
import { createMrsClausModel, type PersonState } from './mrsclaus';
import { createAlienModel } from './alien';
import { createHumbugModel, type HumbugState } from './humbug';
import { createDroneModel, createTurretModel, createUfoModel, type DroneState, type TurretState, type UfoState } from './machines';

/** Files in public/models this kit needs (art/*.py). Pages load them before they build anything. */
export const MODELS: readonly string[] = [
  // elves and the Humbug (art/cast_elves.py, art/cast_humbug.py)
  'cast_elves', 'cast_humbug',
  // Baba Mrazica and the visitors (art/cast_baba.py, art/cast_visitors.py)
  'cast_baba', 'cast_visitors',
  // the Grey, the saucer, the snow cannon, the drone (art/cast_alien.py, cast_ufo.py, cast_turret.py, cast_drone.py)
  'cast_alien', 'cast_ufo', 'cast_turret', 'cast_drone',
];

export type { DroneState, ElfState, HumbugState, PersonState, TurretState, UfoState };

/**
 * A workshop elf, about 1.0 m tall. Role changes outfit and props; seed varies the face/colours.
 * Anchors: `head`, `hand` (right hand).
 */
export function createElf(opts: { role?: ElfRole; seed?: number } = {}): Animated<ElfState> {
  return createElfModel(opts);
}

/** Baba Mrazica (Mrs. Claus), the COO. About 1.7 m (plus the bun). Anchors: `head`, `hand`. */
export function createMrsClaus(): Animated<PersonState> {
  return createMrsClausModel();
}

/** Alien saucer, about 7 m across. Origin at its centre. Anchor `beam` under the hull. */
export function createUfo(opts: { seed?: number } = {}): Animated<UfoState> {
  return createUfoModel(opts);
}

/** A Grey on foot, about 1.2 m. Anchors: `head`, `hand`. */
export function createAlien(): Animated<PersonState> {
  return createAlienModel();
}

/** The Humbug: our original green, Christmas-hating villain. About 2.1 m. Anchors: `head`, `hand`. */
export function createHumbug(): Animated<HumbugState> {
  return createHumbugModel();
}

/** The Humbug's rooftop snowball cannon, about 2 m. Anchor `muzzle` rides the barrel tip. */
export function createTurret(): Animated<TurretState> {
  return createTurretModel();
}

/** Searchlight drone, about 1.5 m. Origin at its centre. Anchor `light` under it. */
export function createDrone(): Animated<DroneState> {
  return createDroneModel();
}

/* ------------------------------------------------------------------ showcase */

const PERSON_STATES = { idle: { pose: 'idle' }, walk: { pose: 'walk' }, point: { pose: 'point' }, rage: { pose: 'rage' } };
const ELF_STATES = { idle: { pose: 'idle' }, walk: { pose: 'walk' }, work: { pose: 'work' }, strike: { pose: 'strike' }, cheer: { pose: 'cheer' } };

/** All six roles side by side (showcase only). */
function elfLineup(seed0: number): Animated<ElfState> {
  const root = new THREE.Group();
  const elves = ELF_ROLES.map((role, i) => {
    const e = createElf({ role, seed: seed0 + i });
    e.root.position.x = (i - 2.5) * 0.62;
    root.add(e.root);
    return e;
  });
  return { root, update: (dt, t, s) => elves.forEach((e) => e.update(dt, t, s)) };
}

/** Showcase only: re-centre the viewer on a height (a face) by padding the bounds. */
function closeUp<S>(m: Animated<S>, y: number): Animated<S> {
  const root = new THREE.Group();
  root.add(m.root);
  const pad = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, y * 2, 0), new THREE.Vector3(0, 0, 0)]));
  pad.visible = false;
  root.add(pad);
  return { root, update: m.update, anchors: m.anchors };
}

/** Showcase only: drop the long light cone so the viewer frames the machine itself. */
function noCone<S>(m: Animated<S>): Animated<S> {
  m.root.getObjectByName('light-cone')?.removeFromParent();
  return m;
}

const UFO_STATES = { hunt: { beam: true, hurt: 0 }, cruise: { beam: false, hurt: 0 }, hurt: { beam: false, hurt: 0.8 } };
const TURRET_STATES = {
  aim: { aimYaw: 0.5, aimPitch: 0.6, fire: false },
  fire: { aimYaw: -0.6, aimPitch: 0.35, fire: true },
  rest: { aimYaw: 0, aimPitch: 0, fire: false },
};

export const showcase: ShowcaseItem[] = [
  { name: 'elf', create: () => createElf({ role: 'crafter', seed: 1 }), states: ELF_STATES },
  { name: 'elves', create: () => elfLineup(1), states: ELF_STATES, note: 'all six roles' },
  { name: 'elves-b', create: () => elfLineup(11), states: ELF_STATES, note: 'all six roles, other seeds' },
  ...ELF_ROLES.map((role, i) => ({ name: 'elf-' + role, create: () => createElf({ role, seed: 1 + i }), states: ELF_STATES })),
  { name: 'elf-face', create: () => closeUp(createElf({ role: 'accountant', seed: 3 }), 0.72), states: ELF_STATES },
  { name: 'mrs-claus', create: () => createMrsClaus(), states: PERSON_STATES },
  { name: 'mrs-claus-face', create: () => closeUp(createMrsClaus(), 1.5), states: PERSON_STATES },
  { name: 'ufo', create: () => createUfo(), states: UFO_STATES },
  { name: 'ufo-hull', create: () => noCone(createUfo()), states: { cruise: UFO_STATES.cruise, hurt: UFO_STATES.hurt }, note: 'no beam, so the viewer frames the saucer' },
  { name: 'alien', create: () => createAlien(), states: PERSON_STATES },
  { name: 'alien-face', create: () => closeUp(createAlien(), 0.95), states: PERSON_STATES },
  { name: 'humbug', create: () => createHumbug(), states: { ...PERSON_STATES, sneak: { pose: 'sneak' }, steal: { pose: 'steal' }, dizzy: { pose: 'dizzy' } } },
  { name: 'humbug-face', create: () => closeUp(createHumbug(), 1.72), states: PERSON_STATES },
  { name: 'turret', create: () => createTurret(), states: TURRET_STATES },
  { name: 'drone', create: () => createDrone(), states: { on: { spotlight: true }, off: { spotlight: false } } },
  { name: 'drone-body', create: () => noCone(createDrone()), states: { off: { spotlight: false } }, note: 'no cone, so the viewer frames the drone' },
];
