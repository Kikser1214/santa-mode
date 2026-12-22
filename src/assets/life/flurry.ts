/** Snow thrown up by paws, bellies and noses: every animal shares this one instanced mesh (one draw, no shadows). */
import * as THREE from 'three';
import { surface } from '../../models';
import { dice, TAU } from './shared';

const MAX = 140;

export interface Flurry {
  mesh: THREE.InstancedMesh;
  /** One clod: from (x, y, z) with velocity (vx, vy, vz) in m/s, `size` metres across. */
  throw(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number): void;
  /** `n` clods in a cone around a direction. */
  spray(x: number, y: number, z: number, dx: number, dz: number, n: number, power: number, size: number): void;
  update(dt: number): void;
}

export function createFlurry(): Flurry {
  const geo = new THREE.IcosahedronGeometry(0.5, 0);
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(0.92), 3));
  const mesh = new THREE.InstancedMesh(geo, surface('plain')!, MAX);
  mesh.name = 'life-flurry';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  const p = new Float32Array(MAX * 3);
  const v = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX);
  const size = new Float32Array(MAX);
  const floor = new Float32Array(MAX);
  const m = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX; i++) mesh.setMatrixAt(i, m);
  const rnd = dice(4711);
  let next = 0;
  let alive = 0;
  const self: Flurry = {
    mesh,
    throw(x, y, z, vx, vy, vz, s) {
      const i = next;
      next = (next + 1) % MAX;
      p[i * 3] = x;
      p[i * 3 + 1] = y;
      p[i * 3 + 2] = z;
      v[i * 3] = vx;
      v[i * 3 + 1] = vy;
      v[i * 3 + 2] = vz;
      life[i] = 1;
      size[i] = s;
      floor[i] = y - 0.3;
      alive = 1;
    },
    spray(x, y, z, dx, dz, n, power, s) {
      for (let k = 0; k < n; k++) {
        const a = rnd() * TAU;
        const r = rnd() * power * 0.5;
        self.throw(x + Math.cos(a) * 0.15, y + rnd() * 0.15, z + Math.sin(a) * 0.15, dx * power * (0.5 + rnd() * 0.7) + Math.cos(a) * r, power * (0.4 + rnd() * 0.6), dz * power * (0.5 + rnd() * 0.7) + Math.sin(a) * r, s * (0.5 + rnd()));
      }
    },
    update(dt) {
      if (!alive) return;
      alive = 0;
      for (let i = 0; i < MAX; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt * 1.5;
        v[i * 3 + 1] -= 15 * dt;
        for (let k = 0; k < 3; k++) p[i * 3 + k] += v[i * 3 + k] * dt;
        if (p[i * 3 + 1] < floor[i]) life[i] = 0;
        const s = life[i] > 0 ? size[i] * Math.min(1, life[i] * 2.5) : 0;
        m.makeRotationY(i * 1.7 + life[i] * 6).scale(SCALE.set(s, s * 0.8, s));
        m.setPosition(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
        mesh.setMatrixAt(i, m);
        if (life[i] > 0) alive++;
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
  return self;
}
const SCALE = new THREE.Vector3();
