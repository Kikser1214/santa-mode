/**
 * Hero assets: Santa, reindeer, the sleigh, the full flying rig and the falling payloads.
 * Sculpted in Blender by art/hero_*.py; the code here poses them and hangs them together.
 */
import * as THREE from 'three';
import type { Animated, ShowcaseItem } from '../../core/model';
import { createPayload } from './gift';
import { createReindeerRig, type ReindeerState } from './reindeer';
import { createSantaRig, type SantaState } from './santa';
import { createSleighRig } from './sleigh';
import { createSleighTeamRig, type SleighTeamState } from './team';

/** Files in public/models this kit needs (art/*.py). Pages load them before they build anything. */
export const MODELS: readonly string[] = ['hero_santa', 'hero_sleigh', 'hero_deer', 'hero_gift'];

export type { ReindeerState, SantaState, SleighTeamState };
export { GIFT_VARIANTS } from './gift';
export { heroEnv, uberMaterial } from './kit';

/** Santa, about 1.85 m tall. `bad` = the Bad Santa look. */
export function createSanta(opts: { bad?: boolean } = {}): Animated<SantaState> {
  return createSantaRig(opts);
}

export function createReindeer(opts: { rudolph?: boolean; light?: boolean } = {}): Animated<ReindeerState> {
  return createReindeerRig(opts);
}

/** The sleigh alone, no riders. About 3.2 m long, front at +Z. */
export function createSleigh(): Animated<void> {
  return createSleighRig();
}

/**
 * The whole flying rig: sleigh + seated Santa + sack + harness + reindeer in pairs ahead (+Z),
 * Rudolph leading. Origin under the sleigh's centre. This is what the player flies.
 * Anchors: `drop` (where gifts fall from), `fpCamera` (Santa's eyes, looking +Z),
 * `sack` (the gift sack), `lantern` (a light source spot at the front of the sleigh).
 */
export function createSleighTeam(opts: { reindeer?: number; bad?: boolean; lights?: boolean } = {}): Animated<SleighTeamState> {
  return createSleighTeamRig(opts);
}

/** A falling payload. Origin at its centre, about 0.6 m across. `seed` varies the gift's colours. */
export function createGift(opts: { kind?: 'gift' | 'coal' | 'bag'; seed?: number } = {}): THREE.Group {
  return createPayload(opts);
}

/**
 * Showcase-only helper: `&cam=x,y,z,tx,ty,tz[,fov]` puts the viewer camera at an exact spot
 * (model space) so close-ups and the in-game cameras can be checked. Inactive without the param.
 */
function debugCam(item: ShowcaseItem): ShowcaseItem {
  const raw = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('cam');
  const n = raw ? raw.split(',').map(Number) : [];
  return {
    ...item,
    create() {
      const made = item.create();
      const model: Animated<any> = 'root' in made ? (made as Animated<any>) : { root: made as THREE.Group, update() {} };
      if (typeof window !== 'undefined') (window as any).__heroModel = model;
      if (!raw) return model;
      let hooked = false;
      const pos = new THREE.Vector3(), target = new THREE.Vector3();
      return {
        root: model.root,
        anchors: model.anchors,
        update(dt: number, t: number, s: unknown) {
          model.update(dt, t, s);
          if (hooked) return;
          let o: THREE.Object3D | null = model.root;
          while (o && !(o as THREE.Scene).isScene) o = o.parent;
          if (!o) return;
          hooked = true;
          (o as THREE.Scene).onBeforeRender = (_r, _s, camera) => {
            const cam = camera as THREE.PerspectiveCamera;
            const anchor = model.anchors?.[raw];
            if (anchor) {
              // cam=<anchor name>: look along the anchor's +Z from its position
              anchor.updateWorldMatrix(true, false);
              pos.setFromMatrixPosition(anchor.matrixWorld);
              target.set(0, 0, 10).applyMatrix4(anchor.matrixWorld);
            } else {
              pos.set(n[0], n[1], n[2]);
              target.set(n[3], n[4], n[5]);
              if (n[6] && cam.fov !== n[6]) {
                cam.fov = n[6];
                cam.updateProjectionMatrix();
              }
            }
            cam.position.copy(pos);
            cam.lookAt(target);
            cam.updateMatrixWorld();
          };
        },
      };
    },
  };
}

const row = (kind: 'gift' | 'coal' | 'bag', n: number) => () => {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const p = createGift({ kind, seed: i });
    p.position.set((i - (n - 1) / 2) * 0.8, 0.3, 0);
    p.rotation.y = i * 0.5;
    g.add(p);
  }
  return g;
};
const TEAM = { cruise: { speed: 0.7, bank: 0, pitch: 0, boost: false }, boost: { speed: 1, bank: 0.5, pitch: 0.2, boost: true }, bankLeft: { speed: 0.8, bank: -1, pitch: -0.3, boost: false } };
const SANTA = {
  idle: { pose: 'idle' }, walk: { pose: 'walk' }, sit: { pose: 'sit' }, wave: { pose: 'wave' }, throw: { pose: 'throw' },
  run: { pose: 'run' }, carry: { pose: 'carry' }, carryRun: { pose: 'carryRun' },
};
const items: ShowcaseItem[] = [
  { name: 'santa', create: () => createSanta(), states: SANTA },
  { name: 'santa-bad', create: () => createSanta({ bad: true }), states: SANTA },
  { name: 'reindeer', create: () => createReindeerRig({ look: 'a' }), states: { walk: { gait: 'gallop', speed: 0.15 }, stand: { gait: 'stand', speed: 0 }, gallop: { gait: 'gallop', speed: 1 } } },
  { name: 'reindeer-lights', create: () => createReindeerRig({ look: 'b' }), states: { stand: { gait: 'stand', speed: 0 }, gallop: { gait: 'gallop', speed: 1 } } },
  { name: 'reindeer-sock', create: () => createReindeerRig({ look: 'c' }), states: { stand: { gait: 'stand', speed: 0 }, walk: { gait: 'gallop', speed: 0.15 } } },
  { name: 'rudolph', create: () => createReindeer({ rudolph: true }), states: { gallop: { gait: 'gallop', speed: 1 }, stand: { gait: 'stand', speed: 0 } } },
  { name: 'sleigh', create: () => createSleigh() },
  { name: 'team', create: () => createSleighTeam({ reindeer: 5 }), states: TEAM },
  { name: 'team-bad', create: () => createSleighTeam({ reindeer: 4, bad: true }), states: TEAM },
  { name: 'gift', create: () => createGift() },
  { name: 'gifts', create: row('gift', 8), note: 'all eight wrap variants' },
  { name: 'coal', create: () => createGift({ kind: 'coal' }) },
  { name: 'bag', create: () => createGift({ kind: 'bag' }) },
  { name: 'payloads', create: () => { const g = new THREE.Group(); const a = row('gift', 2)(); const c = createGift({ kind: 'coal' }); c.position.set(1.2, 0.3, 0); const m = createGift({ kind: 'bag' }); m.position.set(-1.2, 0.3, 0); g.add(a, c, m); return g; } },
];

export const showcase: ShowcaseItem[] = items.map(debugCam);
