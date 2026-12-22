/** Draws the vents (`Vent` in src/core/model.ts) of any number of assets with one `createSmoke`. */
import * as THREE from 'three';
import type { Vent } from '../core/model';
import { createSmoke, type Smoke, type SmokeEmitter } from './smoke';

export interface Vents {
  readonly smoke: Smoke;
  /** Start drawing these. Call the returned function to stop (the puffs in the air fade by themselves). */
  add(vents: readonly Vent[] | undefined): () => void;
  update(dt: number, camera?: THREE.Camera): void;
  dispose(): void;
}

export function createVents(max = 500): Vents {
  const smoke = createSmoke(max);
  const live: { v: Vent; e: SmokeEmitter; on: boolean }[] = [];
  const at = new THREE.Vector3();
  const shown = (o: THREE.Object3D) => {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  return {
    smoke,
    add(vents) {
      const mine = (vents ?? []).map((v) => {
        const l = {
          v,
          on: false,
          e: smoke.emitter({ position: new THREE.Vector3(), rate: 0, size: v.size ?? 1.6, rise: v.rise ?? 1.5, color: v.color ?? 0xdfe6f2, warm: v.warm ?? 0.25 }),
        };
        live.push(l);
        return l;
      });
      return () => {
        for (const l of mine) {
          l.e.stop();
          const i = live.indexOf(l);
          if (i >= 0) live.splice(i, 1);
        }
      };
    },
    update(dt, camera) {
      for (const l of live) {
        const on = l.v.on !== false && shown(l.v.at);
        if (on !== l.on) {
          l.on = on;
          l.e.set({ rate: on ? (l.v.rate ?? 2) : 0 });
        }
        if (on) l.e.position.copy(l.v.at.getWorldPosition(at));
      }
      smoke.update(dt, camera);
    },
    dispose: () => smoke.dispose(),
  };
}
