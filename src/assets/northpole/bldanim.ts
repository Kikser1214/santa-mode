/**
 * Plays the moving parts of a Blender-built prop. art/lib/bld.py `moving()` writes what each part
 * does into its custom properties (glTF extras -> userData), in Blender axes:
 *
 *   spin    axis, speed (rad/s)                      gears, fans, vault doors, carousels
 *   swing   axis, amp (rad), speed, phase            signs on chains, doors, flags, tilting mugs
 *   bob     axis (direction), amp (m), speed, phase  lids, pistons, floats
 *   pulse   amp, speed, phase                        scale breathing: domes, hearts, bubbles in place
 *   slide   to [dx,dy,dz], period, phase, count, pop, hop, turn, tints
 *                                                    parcels on a belt, bubbles, letters in a tube:
 *                                                    `count` copies (instanced) loop from the pivot to pivot + to
 *   blink   period, duty, phase                      lamps that take turns
 *   flicker rate                                     dying neon
 *                                                    any kind: hide = 1 makes the part vanish while off (lightning, lasers, bubbles)
 *                                                    instead of leaving dark glass
 *
 * `speed` scales with how hard the place is working (the `k` passed to tick).
 */
import * as THREE from 'three';
import { setLit } from '../../models';

type Data = Record<string, unknown>;
const num = (d: Data, k: string, v: number) => (typeof d[k] === 'number' ? (d[k] as number) : v);
/** A Blender direction as a three.js one. */
const vec = (d: Data, k: string, x: number, y: number, z: number) => {
  const a = d[k] as number[] | undefined;
  return a && a.length >= 3 ? new THREE.Vector3(a[0], a[2], -a[1]) : new THREE.Vector3(x, y, z);
};
const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export interface Motion {
  /** t = scene time, dt = step (0 when frozen), k = 0..1 how hard it is working. */
  tick(t: number, dt: number, k?: number): void;
  /** Lights on or off (windows, glow, bulbs), moving lamps included. */
  lit(on: boolean): void;
  /** Number of moving parts found. */
  count: number;
}

export function animate(root: THREE.Object3D): Motion {
  const plays: ((c: number, t: number) => void)[] = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  let on = true;
  /** Bumped whenever the lights are switched as a whole, so lamps with a rhythm of their own start over. */
  let gen = 0;

  /** Parts with `hide` that have no rhythm of their own: there only while the lights are on. */
  const gone: THREE.Object3D[] = [];
  const found: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (typeof o.userData.anim === 'string') found.push(o);
  });
  for (const o of found) {
    const d = o.userData as Data;
    const kind = d.anim as string;
    const speed = num(d, 'speed', 1), amp = num(d, 'amp', 0.2), phase = num(d, 'phase', 0);
    const base = o.position.clone();
    const hide = num(d, 'hide', 0) > 0;
    if (hide && kind !== 'slide') gone.push(o);
    if (kind === 'spin') {
      const axis = vec(d, 'axis', 0, 1, 0).normalize();
      plays.push((c) => o.quaternion.setFromAxisAngle(axis, c * speed + phase));
    } else if (kind === 'swing') {
      const axis = vec(d, 'axis', 0, 0, 1).normalize();
      const rest = num(d, 'rest', 0);
      plays.push((c) => o.quaternion.setFromAxisAngle(axis, rest + amp * Math.sin(c * speed + phase)));
    } else if (kind === 'bob') {
      const axis = vec(d, 'axis', 0, 1, 0);
      plays.push((c) => o.position.copy(base).addScaledVector(axis, amp * Math.sin(c * speed + phase)));
    } else if (kind === 'pulse') {
      plays.push((c) => o.scale.setScalar(1 + amp * Math.sin(c * speed + phase)));
    } else if (kind === 'blink') {
      const period = num(d, 'period', 1), duty = num(d, 'duty', 0.5);
      let was: boolean | null = null, seen = -1;
      plays.push((c) => {
        const lit = on && ((((c / period + phase) % 1) + 1) % 1) < duty;
        if (lit !== was || seen !== gen) setLit(o, (was = lit));
        if (hide) o.visible = lit;
        seen = gen;
      });
    } else if (kind === 'flicker') {
      const rate = num(d, 'rate', 9);
      let was: boolean | null = null, seen = -1;
      plays.push((_c, t) => {
        // mostly on; now and then it stutters, and sometimes gives up for a moment
        const n = Math.floor(t * rate);
        const stutter = Math.sin(t * 0.9 + phase) > 0.55 && hash(n + phase * 13) > 0.45;
        const dead = Math.sin(t * 0.31 + phase * 2) > 0.985;
        const lit = on && !stutter && !dead;
        if (lit !== was || seen !== gen) setLit(o, (was = lit));
        if (hide) o.visible = lit;
        seen = gen;
      });
    } else if (kind === 'slide') {
      const to = vec(d, 'to', 0, 1, 0);
      const period = num(d, 'period', 4), count = Math.max(1, Math.round(num(d, 'count', 1)));
      const pop = num(d, 'pop', 0.12), hop = num(d, 'hop', 0), turn = num(d, 'turn', 0), sway = num(d, 'sway', 0);
      const tints = (d.tints as number[] | undefined) ?? [];
      // copies ride as instances: one draw per material however many there are
      const meshes: THREE.Mesh[] = [];
      o.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) meshes.push(c as THREE.Mesh);
      });
      const parent = o.parent ?? root;
      const inst = meshes.map((mesh) => {
        const im = new THREE.InstancedMesh(mesh.geometry, mesh.material as THREE.Material, count);
        im.name = o.name + '-copies';
        im.frustumCulled = false;
        im.castShadow = mesh.castShadow;
        im.layers.mask = mesh.layers.mask;
        if (tints.length) for (let i = 0; i < count; i++) im.setColorAt(i, new THREE.Color(tints[i % tints.length]));
        parent.add(im);
        if (hide) gone.push(im);
        return im;
      });
      o.visible = false;
      const up = new THREE.Vector3(0, 1, 0);
      plays.push((c) => {
        for (let i = 0; i < count; i++) {
          const k = (((c / period + phase + i / count) % 1) + 1) % 1;
          const size = pop > 0 ? smooth(0, pop, k) * (1 - smooth(1 - pop, 1, k)) : 1;
          p.copy(base).addScaledVector(to, k);
          p.y += hop * Math.sin(k * Math.PI);
          if (sway) p.x += sway * Math.sin(k * 9 + i * 2.4);
          q.setFromAxisAngle(up, turn * k + i * 1.7 * (turn ? 1 : 0));
          s.setScalar(Math.max(0.0001, size));
          m4.compose(p, q, s);
          for (const im of inst) im.setMatrixAt(i, m4);
        }
        for (const im of inst) im.instanceMatrix.needsUpdate = true;
      });
    }
  }

  let clock = 0;
  const motion: Motion = {
    count: found.length,
    tick(t, dt, k = 1) {
      clock = dt > 0 ? clock + dt * k : t * k;
      for (const play of plays) play(clock, t);
    },
    lit(v) {
      on = v;
      gen++;
      setLit(root, v);
      for (const o of gone) o.visible = v;
    },
  };
  motion.tick(0, 0, 1);
  return motion;
}
