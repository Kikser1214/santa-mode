/**
 * The North Pole Express Freight: a toy steam train that circles the town and never stops (unless somebody calls `hold`).
 *
 * The line runs just outside the ring road, swings out behind the Backroom and passes between the stable and the runway.
 * `trackLine()` gives its centre line before anything is built, so the land keeps clear of it. Models: art/train_set.py.
 */
import * as THREE from 'three';
import type { Vent } from '../../core/model';
import { surface } from '../../models';
import { createGlowSprite, createLightPools } from '../../render';
import { Puppets, fromBlender, tuples } from './far';

/** Files in public/models this part needs. */
export const TRAIN_MODELS = ['train_set'] as const;

const F = 'train_set';
const GAUGE = 0.78; // half
const RAIL = 0.17; // rail tops above the bed
const pol = (deg: number, r: number): [number, number] => [Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r];

/** The loop, from +X towards +Z. */
const LOOP: [number, number][] = [
  pol(-8, 53.2), pol(6, 53.2), pol(18, 53), pol(30, 52.8), pol(42, 53), pol(55, 53.2), pol(68, 53.2), pol(80, 53), pol(90, 52.9), pol(100, 53), pol(112, 53.2),
  pol(125, 53.2), pol(138, 53), pol(150, 52.8), pol(162, 53), pol(173, 53.8), pol(182, 57), pol(191, 63.5), pol(200, 71.5), pol(210, 77.5), pol(221, 80),
  [-49, -66.5], [-36, -74.2], [-20, -75.2], [0, -75.2], [16, -75.2], [27, -73.4], [34.5, -66], [38, -55.8], [39.6, -47],
  pol(-43, 56), pol(-37.5, 53.2), pol(-30, 52.8), pol(-19, 53),
];

let curve: { pts: [number, number][]; step: number; length: number } | null = null;
/** The centre line at equal steps of about half a metre. */
function line(): { pts: [number, number][]; step: number; length: number } {
  if (curve) return curve;
  const c = new THREE.CatmullRomCurve3(LOOP.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  c.arcLengthDivisions = 2400;
  const length = c.getLength();
  const n = Math.round(length / 0.5);
  const pts = c.getSpacedPoints(n).slice(0, n).map((p) => [p.x, p.z] as [number, number]);
  return (curve = { pts, step: length / n, length });
}

/** A point every 2 m along the track, for the ground under it and for whatever has to keep clear. */
export function trackLine(): [number, number][] {
  return line().pts.filter((_, i) => i % 4 === 0);
}

export interface TrainLine {
  root: THREE.Group;
  update(dt: number, t: number): void;
  vents: Vent[];
  /** The middle of the engine. */
  position: THREE.Vector3;
  /** Radians, 0 = heading +Z. */
  yaw: number;
  /** Cruising speed, m/s. Set it as you like. */
  speed: number;
  /** How fast it is going right now. */
  readonly pace: number;
  /** Brake, stand for a while, go on. */
  hold(seconds: number): void;
  /** If a round thing at (x, z) is in the way of any car: the shortest push that gets it off the track, else null. */
  push(x: number, z: number, r: number): { x: number; z: number } | null;
  /** Posts beside the track nobody should walk through. */
  solids: { x: number; z: number; r: number }[];
}

interface Car {
  bone: THREE.Bone;
  /** Distance behind the middle of the engine. */
  back: number;
  half: number;
  yaw: number;
}

export function createTrain(o: { heightAt(x: number, z: number): number }): TrainLine {
  const { pts, step, length } = line();
  const n = pts.length;
  // the bed irons out the drifts, but is never under the snow
  const raw = pts.map(([x, z]) => Math.max(0, o.heightAt(x, z)));
  const mean = (a: number[], w: number) =>
    a.map((_, i) => {
      let s = 0;
      for (let k = -w; k <= w; k++) s += a[(i + k + n) % n];
      return s / (2 * w + 1);
    });
  const top = raw.map((_, i) => Math.max(...Array.from({ length: 9 }, (_, k) => raw[(i + k - 4 + n) % n])));
  const ys = mean(mean(top, 6), 4).map((y) => y + 0.08);
  const at = (s: number, out: THREE.Vector3) => {
    const u = (((s % length) + length) % length) / step;
    const i = Math.floor(u) % n;
    const k = (i + 1) % n;
    const f = u - Math.floor(u);
    return out.set(pts[i][0] + (pts[k][0] - pts[i][0]) * f, ys[i] + (ys[k] - ys[i]) * f, pts[i][1] + (pts[k][1] - pts[i][1]) * f);
  };
  /** Where on the line a point is nearest. */
  const nearest = (x: number, z: number) => {
    let b = 0;
    for (let i = 1; i < n; i++) if (Math.hypot(pts[i][0] - x, pts[i][1] - z) < Math.hypot(pts[b][0] - x, pts[b][1] - z)) b = i;
    return b * step;
  };

  const root = new THREE.Group();
  root.name = 'railway';
  root.add(trackMesh(pts, ys));

  // ---------------------------------------------------------------- the train
  const pup = new Puppets('train');
  const cars: Car[] = [];
  const wheels: { bone: THREE.Bone; r: number }[] = [];
  const vents: Vent[] = [];
  const vent = (bone: THREE.Object3D, p: number[], v: Omit<Vent, 'at'>) => {
    const a = new THREE.Object3D();
    a.position.copy(fromBlender(p[0], p[1], p[2]));
    bone.add(a);
    const out: Vent = { at: a, ...v };
    vents.push(out);
    return out;
  };
  const rSmall = tuples(F, 'wheel_small', 'r', 1)[0][0];
  const rDrive = tuples(F, 'wheel_drive', 'r', 1)[0][0];
  let back = 0;
  let prev = 0;
  for (const name of ['engine', 'tender', 'gifts', 'tub', 'caboose']) {
    const half = tuples(F, name, 'len', 1)[0][0] / 2;
    if (cars.length) back += prev + half + 0.12;
    prev = half;
    const bone = pup.bone();
    pup.put(F, name, bone, false);
    for (const g of silhouette(name)) pup.shade(g, bone);
    for (const [y] of tuples(F, name, 'axles', 1)) {
      const b = pup.bone(bone, 0, rSmall, -y);
      pup.put(F, 'wheel_small', b, false);
      wheels.push({ bone: b, r: rSmall });
    }
    for (const [y] of tuples(F, name, 'drive', 1)) {
      const b = pup.bone(bone, 0, rDrive, -y);
      pup.put(F, 'wheel_drive', b, false);
      wheels.push({ bone: b, r: rDrive });
    }
    cars.push({ bone, back, half, yaw: 0 });
  }
  const [engine, , , tub, caboose] = cars;
  const rods = pup.bone(engine.bone);
  pup.put(F, 'rods', rods, false);
  const rodZ = -tuples(F, 'engine', 'drive', 1)[1][0];
  const actor = (node: string, on: Car) => {
    const p = tuples(F, node, 'at', 3)[0];
    const v = fromBlender(p[0], p[1], p[2]);
    const b = pup.bone(on.bone, v.x, v.y, v.z, tuples(F, node, 'yaw', 1)[0]?.[0] ?? 0);
    pup.put(F, node, b, false);
    return b;
  };
  const bathers = [actor('bather_a', tub), actor('bather_b', tub)];
  const sleeper = actor('sleeper', caboose);
  const chimney = vent(engine.bone, tuples(F, 'engine', 'smoke', 3)[0], { size: 2.1, rise: 2.4, rate: 7, color: 0xe6ebf5, warm: 0.4 });
  const steam = vent(engine.bone, [1.3, -2.2, 0.6], { size: 1.0, rise: 0.5, rate: 2.5, color: 0xffffff, warm: 0 });
  const [soak, stove] = tuples(F, 'tub', 'steam', 3);
  vent(tub.bone, soak, { size: 1.5, rise: 0.8, rate: 2.2, color: 0xf2fbff, warm: 0.2 });
  vent(tub.bone, stove, { size: 0.7, rise: 1.2, rate: 1.4, warm: 0.4 });
  vent(caboose.bone, tuples(F, 'caboose', 'smoke', 3)[0], { size: 0.9, rise: 1.2, rate: 1.6, warm: 0.4 });

  // ---------------------------------------------------------------- beside the track
  const solids: { x: number; z: number; r: number }[] = [];
  const post = (node: string, x: number, z: number, yaw: number, scale = 1) => {
    const b = pup.bone(undefined, x, o.heightAt(x, z), z, yaw);
    b.scale.setScalar(scale);
    pup.put(F, node, b);
    solids.push({ x, z, r: 0.5 });
    return b;
  };
  // level crossings: where the road from the gate comes in, and between the stable and the runway
  const crossings = [
    { s: nearest(0, 53), posts: [[-4.9, 51.1], [4.9, 51.1]] },
    { s: nearest(0, -75), posts: [[-8.6, -72.9]] },
  ].map((c) => ({
    s: c.s,
    lamps: c.posts.map(([x, z]) => {
      const b = post('crossing', x, z, -x * 0.03, 1.15);
      return tuples(F, 'blinker', 'at', 3).map((p) => {
        const v = fromBlender(p[0], p[1], p[2]);
        const l = pup.bone(b, v.x, v.y, v.z);
        pup.put(F, 'blinker', l, false);
        return l;
      });
    }),
  }));
  const sig = pol(51, 55.4);
  const signalAt = nearest(sig[0], sig[1]);
  const mast = post('signal', sig[0], sig[1], -0.15);
  const armAt = fromBlender(...(tuples(F, 'signal_arm', 'at', 3)[0] as [number, number, number]));
  const arm = pup.bone(mast, armAt.x, armAt.y, armAt.z);
  pup.put(F, 'signal_arm', arm, false);
  const lever = pol(121, 55);
  post('points', lever[0], lever[1], 0.6, 1.15);

  root.add(pup.build());
  // light thrown on the snow ahead and beside the windows, and the lamp itself
  const pools = createLightPools([
    { x: 0, z: 7.4, radius: 3.2, stretch: 1.7, color: 0xffd890, intensity: 1.0 },
    { x: 0, z: 0, radius: 3.4, stretch: 1.3, color: 0xff9a4a, intensity: 0.45 },
  ]);
  pools.name = 'train-light';
  root.add(pools);
  const lamp = createGlowSprite({ color: 0xffdf9a, size: 3.2, intensity: 1.1 });
  const lampAt = fromBlender(...(tuples(F, 'engine', 'lamp', 3)[0] as [number, number, number]));
  lampAt.z += 0.15;
  lamp.position.copy(lampAt);
  engine.bone.add(lamp);

  // ---------------------------------------------------------------- the clock
  let s = length * 0.18;
  let wait = 0;
  let pace = 5.5;
  let roll = 0;
  let armK = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const line_: TrainLine = {
    root,
    vents,
    solids,
    position: new THREE.Vector3(),
    yaw: 0,
    speed: 5.5,
    get pace() {
      return pace;
    },
    hold(seconds) {
      wait = Math.max(wait, seconds);
    },
    push(x, z, r) {
      for (const c of cars) {
        const sn = Math.sin(c.yaw);
        const cs = Math.cos(c.yaw);
        const dx = x - c.bone.position.x;
        const dz = z - c.bone.position.z;
        const along = dx * sn + dz * cs;
        const side = dx * cs - dz * sn;
        if (Math.abs(along) > c.half + r || Math.abs(side) > 1.25 + r) continue;
        const k = (side < 0 ? -1 : 1) * (1.25 + r - Math.abs(side));
        return { x: cs * k, z: -sn * k };
      }
      return null;
    },
    update(dt, t) {
      wait = Math.max(0, wait - dt);
      pace += ((wait > 0 ? 0 : line_.speed) - pace) * Math.min(1, dt * (wait > 0 ? 2.4 : 0.9));
      s = (s + pace * dt) % length;
      roll += pace * dt;
      cars.forEach((c, i) => {
        at(s - c.back + c.half * 0.62, a);
        at(s - c.back - c.half * 0.62, b);
        c.yaw = Math.atan2(a.x - b.x, a.z - b.z);
        const pitch = -Math.atan2(a.y - b.y, Math.hypot(a.x - b.x, a.z - b.z));
        c.bone.position.addVectors(a, b).multiplyScalar(0.5);
        c.bone.position.y += RAIL;
        const go = Math.min(1, pace / 4);
        c.bone.rotation.set(pitch + 0.006 * go * Math.sin(roll * 2.1 + i * 2), c.yaw, 0.022 * go * Math.sin(roll * 1.15 + i * 1.7));
      });
      for (const w of wheels) w.bone.rotation.x = roll / w.r;
      const th = roll / rDrive;
      rods.position.set(0, rDrive + Math.cos(th) * 0.27, rodZ + Math.sin(th) * 0.27);
      // everybody on board
      bathers.forEach((e, i) => {
        e.position.y = fromBlenderY[i] + 0.05 * Math.sin(t * 1.3 + i * 2.2);
        e.rotation.y = (i ? 0.6 : -0.5) + 0.35 * Math.sin(t * 0.6 + i * 1.4);
        e.rotation.z = 0.1 * Math.sin(t * 1.1 + i);
      });
      const breath = Math.sin(t * 1.5);
      sleeper.scale.set(1 - 0.02 * breath, 1 + 0.09 * breath, 1);
      // chuffs come with the wheels, not with the clock
      const chuff = Math.max(0, Math.sin(th * 2));
      chimney.rate = 3 + 5 * Math.min(1, pace / 4) + 2 * chuff;
      steam.on = pace < 1.2 || Math.sin(roll * 0.13) > 0.7;
      line_.position.copy(engine.bone.position);
      line_.yaw = engine.yaw;
      pools.position.copy(engine.bone.position).setY(engine.bone.position.y - RAIL + 0.06);
      pools.rotation.y = engine.yaw;
      lamp.material.opacity = 0.9 + 0.1 * Math.sin(t * 17);
      // crossings blink from well before the engine until the caboose is through
      const total = caboose.back + caboose.half;
      const near = (at_: number, before: number) => {
        const d = (((at_ - s) % length) + length) % length;
        return d < before || length - d < total + 3;
      };
      for (const c of crossings) {
        const on = near(c.s, 34);
        const flip = Math.sin(t * 7) > 0;
        for (const pair of c.lamps) pair.forEach((l, i) => l.scale.setScalar(on && (i === 0) === flip ? 1 : 0.001));
      }
      armK += ((near(signalAt, 30) ? 1 : 0) - armK) * Math.min(1, dt * 4);
      arm.rotation.z = 0.75 * armK + 0.02 * Math.sin(t * 9) * armK;
    },
  };
  const fromBlenderY = bathers.map((e) => e.position.y);
  line_.update(0, 0);
  return line_;
}

/** What each car's shadow is made of: a few boxes and barrels instead of eighteen thousand triangles. */
function silhouette(name: string): THREE.BufferGeometry[] {
  const box = (w: number, h: number, d: number, y: number, z = 0) => new THREE.BoxGeometry(w, h, d).translate(0, y, z);
  const barrel = (r: number, h: number, y: number, z: number, r2 = r) => new THREE.CylinderGeometry(r2, r, h, 10).translate(0, y, z);
  if (name === 'engine')
    return [
      box(2.3, 0.5, 5.6, 1.15), new THREE.CylinderGeometry(0.92, 0.92, 3.4, 10).rotateX(Math.PI / 2).translate(0, 2.16, 0.9), barrel(0.26, 1.2, 3.4, 2.02, 0.5),
      box(2.2, 1.2, 1.8, 1.8, -1.78), box(2.4, 0.3, 2.3, 3.4, -1.75), box(2.1, 0.9, 0.2, 2.7, -0.95), box(1.7, 0.7, 0.5, 0.65, 3.0),
    ];
  if (name === 'tender') return [box(2.2, 1.6, 3.2, 1.4), box(1.3, 0.6, 2, 2.4)];
  if (name === 'gifts') return [box(2.25, 1.4, 3.8, 1.3), box(1.7, 0.8, 3.2, 2.2), box(0.8, 0.8, 1.2, 2.9)];
  if (name === 'tub') return [box(2.3, 0.4, 3.9, 0.85), barrel(1.08, 1, 1.5, 0), box(0.09, 0.7, 1.2, 2.45, -1.5).translate(0.95, 0, 0), barrel(0.1, 2.2, 2.1, -1.55).translate(-0.75, 0, 0)];
  return [box(2.3, 0.4, 4.5, 0.85), box(2.1, 1.8, 3.3, 1.9, -0.1), box(2.5, 0.25, 4.3, 2.9), box(1.7, 0.8, 1.6, 3.3, -0.75)];
}

/** Cinder bed with snow on its shoulders, sleepers and two rails: one mesh. */
function trackMesh(pts: [number, number][], ys: number[]): THREE.Mesh {
  const n = pts.length;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const rand = (i: number) => {
    const v = Math.sin(i * 127.1) * 43758.5453;
    return v - Math.floor(v);
  };
  const side = (i: number): [number, number] => {
    const a = pts[(i + n - 1) % n];
    const b = pts[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  const c = new THREE.Color();
  // a ribbon along the line: offsets and heights across it, a colour for each; `hard` splits the edges
  const ribbon = (every: number, across: [number, number][], colour: (k: number, j: number) => THREE.Color, hard: boolean) => {
    const rows = Math.floor(n / every);
    const strips = hard ? across.slice(1).map((_, j) => [j, j + 1]) : [across.map((_, j) => j)];
    for (const st of strips) {
      const base = pos.length / 3;
      for (let k = 0; k <= rows; k++) {
        const i = (k * every) % n;
        const [sx, sz] = side(i);
        for (const j of st) {
          pos.push(pts[i][0] + sx * across[j][0], ys[i] + across[j][1], pts[i][1] + sz * across[j][0]);
          colour(k % rows, j).toArray(col, col.length);
        }
      }
      const w = st.length;
      for (let k = 0; k < rows; k++)
        for (let j = 0; j < w - 1; j++) {
          const q = base + k * w + j;
          idx.push(q, q + 1, q + w, q + 1, q + w + 1, q + w);
        }
    }
  };
  const snow = new THREE.Color(0xa9bbdc);
  const cinder = new THREE.Color(0x565f7a);
  ribbon(4, [[2.0, -0.5], [1.55, -0.02], [1.2, 0.02], [0, 0.03], [-1.2, 0.02], [-1.55, -0.02], [-2.0, -0.5]], (k, j) => c.copy(j < 2 || j > 4 ? snow : cinder).lerp(snow, j === 3 ? 0.15 : 0.1 + 0.55 * rand(k * 7 + j)), false);
  const steel = new THREE.Color(0xaab6cc);
  const rust = new THREE.Color(0x5e5a70);
  for (const s of [-GAUGE, GAUGE]) ribbon(4, [[s + 0.06, 0.03], [s + 0.05, RAIL], [s - 0.05, RAIL], [s - 0.06, 0.03]], (_, j) => (j === 0 || j === 3 ? rust : steel), true);
  // sleepers: low, a bit crooked, some of them newer than others
  const count = Math.round(n / 2.4);
  for (let k = 0; k < count; k++) {
    const i = Math.floor((k / count) * n);
    const [sx, sz] = side(i);
    const tw = (rand(k) - 0.5) * 0.09;
    const [ax, az] = [sx + sz * tw, sz - sx * tw];
    const [fx, fz] = [az, -ax];
    const L = 1.18 + 0.12 * rand(k + 40);
    const y = ys[i];
    c.set(0x7c5238).lerp(new THREE.Color(rand(k + 9) > 0.8 ? 0xb98656 : 0x584658), rand(k + 3) * 0.7);
    const P = (u: number, h: number, v: number) => [pts[i][0] + ax * u * L + fx * v * 0.17, y + h, pts[i][1] + az * u * L + fz * v * 0.17];
    const quad = (q: number[][], m: number) => {
      const b = pos.length / 3;
      for (const p of q) {
        pos.push(...p);
        col.push(c.r * m, c.g * m, c.b * m);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    quad([P(-1, 0.1, -1), P(-1, 0.1, 1), P(1, 0.1, 1), P(1, 0.1, -1)], 1);
    quad([P(-1, 0, 1), P(1, 0, 1), P(1, 0.1, 1), P(-1, 0.1, 1)], 0.6);
    quad([P(1, 0, -1), P(-1, 0, -1), P(-1, 0.1, -1), P(1, 0.1, -1)], 0.6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // whichever way round a strip came out, it faces the sky
  const N = g.attributes.normal;
  for (let i = 0; i < idx.length; i += 3) if (N.getY(idx[i]) + N.getY(idx[i + 1]) + N.getY(idx[i + 2]) < -0.3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, surface('plain')!);
  mesh.name = 'track';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
