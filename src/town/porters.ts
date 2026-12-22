/** The hauler elves: they really run gifts from the bench to the sleigh (the sim does the counting). */
import * as THREE from 'three';
import { createElf } from '../assets/cast';
import type { Animated } from '../core/model';
import type { PlayKit } from '../workshop';

interface Porter {
  rig: Animated<any>;
  pos: THREE.Vector3;
  yaw: number;
  path: THREE.Vector3[];
  i: number;
  loaded: boolean;
  wait: number;
}

export class Porters {
  private list: Porter[] = [];
  constructor(
    private kit: PlayKit,
    private bench: THREE.Vector3,
    private sleigh: THREE.Vector3,
  ) {}

  sync(n: number, at?: THREE.Vector3) {
    while (this.list.length > n) this.list.pop()!.rig.root.removeFromParent();
    while (this.list.length < n) {
      const k = this.list.length;
      const rig = createElf({ role: 'handler', seed: 41 + k }) as Animated<any>;
      rig.root.scale.setScalar(this.kit.charScale);
      this.kit.world.add(rig.root);
      const pos = (at ?? this.bench).clone().setY(0);
      this.list.push({ rig, pos, yaw: 0, path: this.kit.route(pos, this.bench), i: 1, loaded: false, wait: k * 0.8 });
    }
  }

  update(dt: number, t: number, working: boolean, gift: (p: THREE.Vector3, ry: number, size: number, color: number) => void) {
    this.list.forEach((p, k) => {
      let pose = 'idle';
      if (p.wait > 0) p.wait -= dt;
      else if (p.i < p.path.length) {
        pose = 'walk';
        const to = p.path[p.i];
        const dx = to.x - p.pos.x;
        const dz = to.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        const step = 8.5 * dt;
        if (d <= step) {
          p.pos.set(to.x, 0, to.z);
          p.i++;
        } else {
          p.pos.x += (dx / d) * step;
          p.pos.z += (dz / d) * step;
          const turn = Math.atan2(dx, dz) - p.yaw;
          p.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 10);
        }
      } else if (working || p.loaded) {
        // at one end: swap and turn round
        p.loaded = !p.loaded;
        const to = (p.loaded ? this.sleigh : this.bench).clone();
        to.x += (k - 1) * 1.6;
        p.path = this.kit.route(p.pos, to);
        p.i = 1;
        p.wait = 0.35;
      }
      const y = this.kit.heightAt(p.pos.x, p.pos.z);
      p.rig.root.position.set(p.pos.x, y, p.pos.z);
      p.rig.root.rotation.y = p.yaw;
      p.rig.update(dt, t, { pose });
      if (p.loaded) gift(new THREE.Vector3(p.pos.x, y + 2.85 + Math.abs(Math.sin(t * 9 + k)) * 0.15, p.pos.z), p.yaw, 1.15, k * 3 + 1);
    });
  }

  dispose() {
    for (const p of this.list) p.rig.root.removeFromParent();
    this.list = [];
  }
}
