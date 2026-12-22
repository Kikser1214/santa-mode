/**
 * The dog's body: poses, gaits, legs that stay planted (inverse kinematics), tail, ears and tongue that lag
 * behind. Knows nothing about the town: `dog.ts` decides what he does and calls `update`.
 * Model and skeleton: art/life_dog.py. Bones rest with no rotation; +X rotation tips the nose down.
 */
import * as THREE from 'three';
import { rigged } from '../../models';
import { clamp, damp, smoothstep, TAU } from './shared';

/** One number per thing a pose can say. */
const K = {
  hy: 0, hz: 1, pitch: 2, roll: 3, cp: 4, cy: 5, np: 6, ny: 7, hp: 8, hey: 9, hr: 10, jaw: 11, tongue: 12, lid: 13, ear: 14, tail: 15, wag: 16, wagHz: 17,
  flx: 18, fly: 19, flz: 20, frx: 21, fry: 22, frz: 23, hlx: 24, hly: 25, hlz: 26, hrx: 27, hry: 28, hrz: 29, hock: 30, tailY: 31, toe: 32,
} as const;
type Key = keyof typeof K;
const N = 33;
type Pose = Partial<Record<Key, number>>;

const make = (o: Pose): Float32Array => {
  const a = new Float32Array(N);
  a[K.wagHz] = 2;
  for (const k in o) a[K[k as Key]] = o[k as Key]!;
  return a;
};

/** Offsets from standing square. Metres and radians, life size. */
export const POSES = {
  stand: make({ jaw: 0.24, tongue: 1, wag: 0.3, wagHz: 2 }),
  alert: make({ jaw: 0.02, tongue: 0, wag: 0.05, wagHz: 5, ear: 0.25, np: -0.12, cp: -0.05, tail: 0.15 }),
  sit: make({
    hy: -0.3, hz: 0.02, pitch: -0.74, cp: 0.12, np: 0.36, hp: 0.12, jaw: 0.26, tongue: 1, wag: 0.4, wagHz: 1.8, flz: -0.03, frz: -0.03,
    hlz: 0.26, hrz: 0.26, hlx: 0.05, hrx: -0.05, hock: 1.12, tail: -0.35,
  }),
  lie: make({
    hy: -0.36, pitch: 0.02, cp: 0.0, np: -0.05, jaw: 0.24, tongue: 1, wag: 0.25, wagHz: 1.4, flz: 0.27, frz: 0.25, fly: -0.02, fry: -0.02, flx: 0.02, frx: -0.02,
    hlz: 0.2, hrz: 0.2, hlx: 0.06, hrx: -0.06, hock: 1.2, tail: -0.9,
  }),
  sleep: make({
    hy: -0.385, pitch: 0.03, roll: 0.16, cp: 0.05, cy: 0.42, np: 0.75, ny: 0.35, hp: -0.5, hey: 0.2, hr: 0.28, jaw: 0.0, tongue: 0.55, lid: 1, wag: 0, ear: -0.25,
    flz: 0.22, frz: 0.25, fly: -0.02, fry: -0.02, flx: 0.05, frx: 0.06, hlz: 0.22, hrz: 0.2, hlx: 0.08, hrx: 0.02, hock: 1.25, tail: -1.5, tailY: 0.9,
  }),
  bow: make({ hy: 0.01, pitch: 0.42, cp: 0.1, np: -0.62, hp: -0.1, jaw: 0.42, tongue: 1, wag: 0.75, wagHz: 5, ear: 0.2, flz: 0.24, frz: 0.24, tail: 0.1 }),
  dig: make({ hy: 0.0, pitch: 0.36, cp: 0.2, np: 0.35, hp: 0.1, jaw: 0.1, tongue: 0.3, wag: 0.6, wagHz: 5.5, flz: 0.07, frz: 0.07, tail: 0.3, ear: 0.1 }),
  sniff: make({ pitch: 0.12, cp: 0.22, np: 0.95, hp: 0.1, jaw: 0, tongue: 0, wag: 0.2, wagHz: 3, tail: 0.1 }),
  bark: make({ pitch: -0.05, cp: -0.12, np: -0.3, hp: -0.05, jaw: 0.1, tongue: 0, wag: 0.12, wagHz: 7, ear: 0.35, tail: 0.35, hlz: -0.05, hrz: -0.05, flz: 0.03, frz: 0.03 }),
  scratch: make({
    hy: -0.3, hz: 0.02, pitch: -0.7, roll: -0.2, cp: 0.2, cy: 0.18, np: 0.5, ny: 0.35, hp: 0.15, hr: 0.5, jaw: 0.3, tongue: 1, lid: 0.55, wag: 0.05,
    flz: -0.03, frz: -0.03, frx: -0.03, hlz: 0.42, hly: 0.42, hlx: 0.1, hrz: 0.26, hrx: -0.05, hock: 0.9, tail: -0.5, ear: -0.1,
  }),
  leg: make({ hy: 0.0, roll: -0.3, cp: 0, cy: 0.1, np: -0.18, ny: 0.35, hr: 0.1, jaw: 0.05, tongue: 0, lid: 0.45, wag: 0, hlx: 0.24, hly: 0.33, hlz: 0.1, hock: 0.9, tail: 0.3, ear: -0.2 }),
  shake: make({ hy: -0.03, pitch: 0.04, np: 0.35, jaw: 0.12, tongue: 0.6, lid: 0.85, wag: 0.2, ear: -0.1, flx: 0.05, frx: -0.05, hlx: 0.05, hrx: -0.05 }),
  dizzy: make({ hy: -0.28, hz: 0.02, pitch: -0.68, cp: 0.12, np: 0.45, jaw: 0.4, tongue: 1, lid: 0.35, wag: 0, flz: -0.02, frz: -0.02, flx: 0.05, frx: -0.05, hlz: 0.26, hrz: 0.26, hlx: 0.07, hrx: -0.07, hock: 1.12, tail: -0.7, ear: -0.35 }),
  trot: make({ jaw: 0.32, tongue: 1, wag: 0.22, wagHz: 2.2, np: 0.05, tail: 0 }),
  gallop: make({ hy: -0.03, jaw: 0.5, tongue: 1, wag: 0.06, wagHz: 3, np: 0.32, hp: -0.12, cp: -0.02, ear: -0.75, tail: -0.62 }),
} satisfies Record<string, Float32Array>;
export type DogPose = keyof typeof POSES;

interface Limb {
  bones: THREE.Bone[];
  /** Joint in its parent's frame. */
  jx: number;
  jy: number;
  jz: number;
  l1: number;
  l2: number;
  l3: number;
  /** Rest angles of the segments in the YZ plane: 0 = straight down, + = forward. */
  r1: number;
  r2: number;
  r3: number;
  /** Foot joint at rest, model space. */
  fx: number;
  fy: number;
  fz: number;
  hind: boolean;
  /** Where the shoulder sits sideways inside the limb's own plane. */
  side: number;
}

export interface DogMotion {
  /** Metres per second in the dog's own size (world speed / scale). */
  speed: number;
  /** Radians per second. */
  turn: number;
  pose: DogPose;
  /** How fast the body moves into a new pose. */
  rate: number;
  /** Head turned toward something: yaw and pitch in the dog's own frame. */
  lookYaw: number;
  lookPitch: number;
  look: number;
  /** 0..1 how hard he digs, scratches, shakes; set by the brain. */
  busy: number;
  /** Counts up while barking; the jaw snaps once per whole number. */
  barkAt: number;
  toy: boolean;
}

export interface DogBody {
  root: THREE.Group;
  motion: DogMotion;
  update(dt: number, t: number): void;
  /** True for one frame when a paw lands: index 0..3 = front left, front right, hind left, hind right. */
  landed: boolean[];
  /** Model-space foot positions of this frame (x, y, z per leg). */
  feet: Float32Array;
}

const seg = (y: number, z: number) => Math.atan2(z, -y);

export function createDogBody(): DogBody {
  const rig = rigged('life_dog');
  const { bones, rest } = rig;
  const root = new THREE.Group();
  root.name = 'dog';
  root.add(rig.root);
  const b = (n: string) => bones[n];
  const hips = b('hips');
  const chest = b('chest');
  const neck = b('neck');
  const head = b('head');
  const tails = [b('tail1'), b('tail2'), b('tail3'), b('tail4')];
  head.scale.setScalar(1.13);

  const limb = (names: string[], hind: boolean): Limb => {
    const bs = names.map(b);
    const r = names.map((n) => rest[n]);
    // model-space rest position of the foot joint
    let fx = 0;
    let fy = 0;
    let fz = 0;
    for (let o: THREE.Object3D | null = bs[bs.length - 1]; o && (o as THREE.Bone).isBone; o = o.parent) {
      const p = rest[o.name];
      fx += p.x;
      fy += p.y;
      fz += p.z;
    }
    return {
      bones: bs, jx: r[0].x, jy: r[0].y, jz: r[0].z,
      l1: Math.hypot(r[1].y, r[1].z), l2: Math.hypot(r[2].y, r[2].z), l3: hind ? Math.hypot(r[3].y, r[3].z) : 0,
      r1: seg(r[1].y, r[1].z), r2: seg(r[2].y, r[2].z), r3: hind ? seg(r[3].y, r[3].z) : 0,
      fx, fy, fz, hind, side: r[1].x + r[2].x + (hind ? r[3].x : 0),
    };
  };
  const limbs = [limb(['armL', 'foreL', 'pawL'], false), limb(['armR', 'foreR', 'pawR'], false), limb(['thighL', 'shinL', 'hockL', 'footL'], true), limb(['thighR', 'shinR', 'hockR', 'footR'], true)];

  const cur = Float32Array.from(POSES.stand);
  const motion: DogMotion = { speed: 0, turn: 0, pose: 'stand', rate: 7, lookYaw: 0, lookPitch: 0, look: 0, busy: 0, barkAt: 0, toy: false };
  const landed = [false, false, false, false];
  const down = [true, true, true, true];
  const feet = new Float32Array(12);
  let phase = 0;
  let look = 0;
  let lookY = 0;
  let lookP = 0;
  let toy = 0;
  // things that lag: spring positions and velocities
  const ears = { l: 0, r: 0, vl: 0, vr: 0 };
  const tailLag = [0, 0, 0, 0];
  let bodyY = 0;
  let bodyV = 0;
  let wagPhase = 0;
  let blinkIn = 2;
  let blink = 0;
  let gait = 0;
  const mHips = new THREE.Matrix4();
  const mChest = new THREE.Matrix4();
  const inv = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const OFF = { walk: [0.25, 0.75, 0, 0.5], trot: [0.5, 1, 0, 0.5], gallop: [0.5, 0.63, 0, 0.12] };

  /** Bend a leg so its foot joint is at (x, y, z) in model space. `pitchSum` = rotation the parents already have. */
  function reach(L: Limb, parent: THREE.Matrix4, pitchSum: number, x: number, y: number, z: number, hock: number, toe: number): void {
    // the hind foot hangs on a third bone: aim the first two at the hock instead
    if (L.hind) {
      const a = L.r3 + hock;
      y += L.l3 * Math.cos(a);
      z -= L.l3 * Math.sin(a);
    }
    v.set(x, y, z).applyMatrix4(inv.copy(parent).invert());
    const dx = v.x - L.jx;
    const dy = v.y - L.jy;
    const dz = v.z - L.jz;
    const flat = Math.hypot(dx, dy);
    const swing = Math.atan2(dx, -dy) - Math.asin(clamp(L.side / Math.max(flat, 0.05), -0.9, 0.9));
    const yy = Math.sqrt(Math.max(1e-6, flat * flat - L.side * L.side)) * (dy > 0 ? -1 : 1);
    const d = clamp(Math.hypot(yy, dz), Math.abs(L.l1 - L.l2) + 0.01, L.l1 + L.l2 - 0.002);
    const aim = Math.atan2(dz, yy);
    const A = Math.acos(clamp((L.l1 * L.l1 + d * d - L.l2 * L.l2) / (2 * L.l1 * d), -1, 1));
    const a1 = L.hind ? aim + A : aim - A;
    const ky = Math.cos(a1) * L.l1;
    const kz = Math.sin(a1) * L.l1;
    const a2 = Math.atan2(Math.sin(aim) * d - kz, Math.cos(aim) * d - ky);
    const p1 = L.r1 - a1;
    const p2 = L.r2 - a2 - p1;
    const [b1, b2, b3, b4] = L.bones;
    b1.rotation.set(p1, 0, swing, 'ZXY');
    b2.rotation.x = p2;
    let sum = pitchSum + p1 + p2;
    if (L.hind) {
      const p3 = -hock - sum;
      b3.rotation.x = p3;
      sum += p3;
      b4.rotation.x = toe - sum;
    } else b3.rotation.x = toe - sum;
  }

  function update(dt: number, t: number): void {
    const m = motion;
    const sp = m.speed;
    const moving = smoothstep(0.08, 0.35, sp);
    const kTrot = smoothstep(0.7, 1.5, sp);
    const kGal = smoothstep(2.6, 3.9, sp);
    gait += (moving - gait) * damp(12, dt);

    // ---- the pose he is moving into
    const still = POSES[m.pose];
    const rate = damp(m.rate, dt);
    for (let i = 0; i < N; i++) {
      const run = POSES.trot[i] + (POSES.gallop[i] - POSES.trot[i]) * kGal;
      cur[i] += (still[i] + (run - still[i]) * moving - cur[i]) * rate;
    }
    const c = cur;

    // ---- where in the stride
    const A = 0.13 + 0.07 * kTrot + 0.1 * kGal;
    const D = 0.62 - 0.16 * kTrot - 0.17 * kGal;
    const lift = 0.05 + 0.05 * kTrot + 0.05 * kGal;
    phase = (phase + (sp / ((2 * A) / D)) * dt) % 1;
    const w = phase * TAU;
    const sway = gait * (1 - kTrot);
    const trot = gait * kTrot * (1 - kGal);
    const gal = gait * kGal;

    // ---- body
    const breath = Math.sin(t * (m.pose === 'sleep' ? 1.5 : sp > 2 ? 11 : 4.6));
    const pant = c[K.tongue] * (1 - gait) * (m.pose === 'sleep' ? 0.2 : 1);
    const bounce = trot * 0.022 * Math.cos(w * 2 + 0.6) + gal * 0.06 * Math.cos(w - 5.6) + sway * 0.006 * Math.sin(w * 2);
    const shakeA = m.pose === 'shake' ? m.busy : 0;
    const sh = Math.sin(t * 34) * shakeA;
    const sh2 = Math.sin(t * 34 - 1.1) * shakeA;
    const sh3 = Math.sin(t * 34 - 2.4) * shakeA;
    const barkF = m.pose === 'bark' ? m.barkAt % 1 : 1;
    const woof = m.pose === 'bark' && m.barkAt > 0 ? Math.exp(-barkF * 9) * smoothstep(0, 0.06, barkF) * 1.5 : 0;
    const dig = m.pose === 'dig' ? m.busy : 0;
    const scr = m.pose === 'scratch' ? m.busy : 0;
    const digW = t * 15;

    const y = c[K.hy] + bounce + 0.004 * breath + woof * 0.03 - Math.min(0.05, Math.abs(m.turn) * sp * 0.003);
    // the weight: he leans into turns and squats when the ground stops him
    const acc = (y - bodyY) / Math.max(dt, 1e-3);
    bodyY = y;
    bodyV += (acc - bodyV) * damp(20, dt);
    const lean = clamp(m.turn * sp * 0.028, -0.32, 0.32);
    hips.position.set(0, rest.hips.y + y, rest.hips.z + c[K.hz]);
    const hPitch = c[K.pitch] + gal * -0.2 * Math.cos(w) - woof * 0.07 + dig * 0.03 * Math.sin(digW * 2);
    hips.rotation.set(hPitch, sway * 0.06 * Math.sin(w) + trot * 0.03 * Math.sin(w), c[K.roll] - lean + sway * 0.05 * Math.cos(w) + sh3 * 0.3);
    const cPitch = c[K.cp] + gal * 0.34 * Math.cos(w) - woof * 0.06;
    chest.rotation.set(cPitch, c[K.cy] + clamp(m.turn * 0.09, -0.35, 0.35) - sway * 0.09 * Math.sin(w), sh2 * 0.42 - sh3 * 0.3 + dig * 0.06 * Math.sin(digW));
    const br = 1 + 0.018 * breath * (1 - gait) + 0.01 * pant * Math.sin(t * 17);
    chest.scale.set(br, br, 1);

    // ---- neck and head: look at things, keep the head steady while the body gallops
    const want = m.look * (m.pose === 'sleep' ? 0 : 1);
    look += (want - look) * damp(5, dt);
    lookY += (clamp(m.lookYaw, -1.5, 1.5) - lookY) * damp(6, dt);
    lookP += (clamp(m.lookPitch, -0.7, 0.9) - lookP) * damp(6, dt);
    const bodyPitch = hPitch + cPitch;
    const free = 1 - look;
    const nod = sway * 0.05 * Math.sin(w * 2) + scr * 0.05 * Math.sin(t * 30);
    neck.rotation.set(c[K.np] * (1 - look * 0.4) - gal * (hPitch + cPitch) * 0.6 - look * lookP * 0.45 + nod, c[K.ny] * free + look * lookY * 0.45 + clamp(m.turn * 0.1, -0.4, 0.4), 0);
    const idle = (1 - gait) * (m.pose === 'sleep' ? 0 : 1);
    head.rotation.set(
      c[K.hp] - look * lookP * 0.55 - look * bodyPitch * 0.25 - gal * bodyPitch * 0.3 - woof * 0.45 + pant * 0.02 * Math.sin(t * 17),
      c[K.hey] * free + look * lookY * 0.55 + idle * free * 0.25 * Math.sin(t * 0.63) * Math.sin(t * 0.27 + 1),
      c[K.hr] + sh * 0.75 + idle * 0.3 * smoothstep(0.55, 0.75, Math.sin(t * 0.41 + 2)) * (m.pose === 'sit' || m.pose === 'stand' ? 1 : 0) + (m.pose === 'dizzy' ? 0.3 * Math.sin(t * 4) : 0),
    );
    b('jaw').rotation.x = clamp(c[K.jaw] + pant * 0.07 * Math.sin(t * 17) + woof * 0.75 + gal * 0.06 * Math.sin(w), 0, 0.9) * (toy > 0.5 ? 0.35 : 1);
    const tg = b('tongue');
    const out = clamp(c[K.tongue], 0.02, 1.15) * (1 - 0.85 * toy);
    tg.scale.set(0.6 + 0.4 * out, 1, Math.max(0.05, out));
    tg.rotation.set(-0.12 + pant * 0.1 * Math.sin(t * 17 + 0.7) - gal * 0.35, gal * 0.45 + 0.1 * Math.sin(t * 2.2), 0);
    b('tongue2').rotation.set(gal * -0.9 + 0.12 * Math.sin(t * 17) * pant - bodyV * 0.35, 0, sh * 0.8 + 0.1 * Math.sin(t * 3));

    // ---- eyes
    blinkIn -= dt;
    if (blinkIn < 0) {
      blink = 1;
      blinkIn = 1.6 + ((t * 7.31) % 3.2);
    }
    blink = Math.max(0, blink - dt * 7);
    const lid = Math.max(c[K.lid], Math.sin(Math.min(1, blink) * Math.PI), 0.001);
    b('lidL').scale.set(1, Math.max(0.001, lid), lid < 0.05 ? 0.001 : 1);
    // the other one is always a little late, and never quite as open
    const lid2 = Math.max(lid, 0.12);
    b('lidR').scale.set(1, lid2, 1);

    // ---- ears: springs that remember every bounce
    const push = -bodyV * 0.5 + sh * 14;
    ears.vl += ((c[K.ear] - ears.l) * 190 - ears.vl * 13 + push * 26) * dt;
    ears.l = clamp(ears.l + ears.vl * dt, -1.1, 0.9);
    ears.vr += ((c[K.ear] * 0.7 - ears.r) * 90 - ears.vr * 7 + push * 34) * dt;
    ears.r = clamp(ears.r + ears.vr * dt, -1.1, 1.1);
    const twitch = 0.35 * smoothstep(0.93, 1, Math.sin(t * 1.7) * Math.sin(t * 0.9 + 1));
    b('earL').rotation.set(ears.l * 0.9 + twitch, 0, -sh * 0.5 + (ears.l < 0 ? ears.l * -0.12 : 0));
    b('earL2').rotation.set(ears.l * 0.35 + ears.vl * 0.008, 0, 0);
    b('earR').rotation.set(ears.r * 0.4, 0, -sh * 0.6 - Math.min(0, ears.r) * 0.3);
    b('earR2').rotation.set(-ears.r * 0.7, 0, sh * 0.8 - ears.r * 0.8);

    // ---- tail: a wag that travels out to the tip and lags in corners
    const wagHz = c[K.wagHz];
    wagPhase += dt * wagHz * TAU;
    const wag = c[K.wag];
    const turnLag = clamp(-m.turn * 0.12, -0.5, 0.5);
    for (let i = 0; i < 4; i++) {
      tailLag[i] += (turnLag * (0.4 + 0.3 * i) - tailLag[i]) * damp(9 - i * 1.5, dt);
      const s = Math.sin(wagPhase - i * 0.75);
      const o = tails[i];
      o.rotation.set(
        (i === 0 ? c[K.tail] : c[K.tail] * (c[K.tail] < 0 ? 0.42 : 0.15)) + gal * 0.16 * Math.sin(w - i * 0.8) + trot * 0.05 * Math.sin(w * 2 - i * 0.8) + 0.03 * Math.sin(t * 1.1 - i),
        wag * s * (i === 0 ? 0.35 : 0.2) + c[K.tailY] * (i === 0 ? 0.5 : 0.45) + tailLag[i],
        -wag * s * (i === 0 ? 0.95 : 0.35) + sh3 * 0.4,
      );
    }
    // a hard wag moves the whole rear end
    hips.rotation.y += wag * 0.16 * Math.sin(wagPhase + 0.5) * (1 - gait * 0.6);

    // ---- legs
    hips.updateMatrix();
    chest.updateMatrix();
    mHips.copy(hips.matrix);
    mChest.multiplyMatrices(mHips, chest.matrix);
    for (let i = 0; i < 4; i++) {
      const L = limbs[i];
      const k = 18 + i * 3;
      let fx = L.fx + c[k];
      let fy = L.fy + c[k + 1];
      let fz = L.fz + c[k + 2];
      let toe = 0;
      let hock = c[K.hock];
      if (gait > 0.01) {
        const off = OFF.walk[i] + (OFF.trot[i] - OFF.walk[i]) * kTrot + (OFF.gallop[i] - OFF.trot[i]) * kGal;
        const u = (phase - off + 2) % 1;
        let sz: number;
        let sy = 0;
        if (u < D) sz = A * (1 - (2 * u) / D);
        else {
          const q = (u - D) / (1 - D);
          sz = -A * Math.cos(q * Math.PI);
          sy = Math.sin(q * Math.PI) * lift * (L.hind ? 0.8 : 1);
          toe = Math.sin(q * Math.PI * (q < 0.5 ? 1 : 1)) * (q < 0.6 ? 0.9 : 0.35) * (0.5 + 0.5 * kTrot);
        }
        const g = gait;
        const reachZ = L.hind ? -0.02 * kGal : 0.05 * kGal;
        fz += (sz + reachZ) * g;
        fy += sy * g;
        fx *= 1 - 0.35 * kTrot * g;
        toe *= g;
        if (L.hind) hock += g * (0.25 * kGal * (sz / A) - 0.3 * smoothstep(0, -A, sz));
        landed[i] = u < D && !down[i];
        down[i] = u < D;
      } else {
        landed[i] = false;
        // digging: front paws take turns, throwing everything between the hind legs
        if (dig > 0 && !L.hind) {
          const q = digW + (i ? Math.PI : 0);
          fz += dig * 0.13 * Math.cos(q);
          fy += dig * (0.06 + 0.09 * Math.sin(q));
          toe = 0.5 * Math.sin(q);
        }
        if (scr > 0 && i === 2) {
          fz += scr * 0.05 * Math.sin(t * 30);
          fy += scr * 0.07 * Math.cos(t * 30);
        }
        if (woof > 0 && !L.hind) fy += woof * 0.05;
      }
      if (L.hind && i === 2 && (m.pose === 'scratch' || m.pose === 'leg')) toe -= 0.5;
      feet[i * 3] = fx;
      feet[i * 3 + 1] = fy;
      feet[i * 3 + 2] = fz;
      reach(L, L.hind ? mHips : mChest, L.hind ? hPitch : bodyPitch, fx, fy, fz, hock, toe);
    }

    toy += ((m.toy ? 1 : 0) - toy) * damp(14, dt);
    b('toy').scale.setScalar(Math.max(0.001, toy));
  }

  update(0.016, 0);
  return { root, motion, update, landed, feet };
}
