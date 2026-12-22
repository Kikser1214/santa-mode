/**
 * The four plots that never get a building (1, 3, 5, 11) are open all year: a skating rink, a Christmas market, a railway
 * halt and a ferris wheel. What stands still goes into the town's batch; what moves shares one skinned mesh (`Movers`).
 * Models: art/place_*.py. Positions of the moving parts are written there.
 */
import * as THREE from 'three';
import type { Vent } from '../../core/model';
import { hasModel } from '../../models';
import { createLightPools } from '../../render';
import { at, extras, fromBlender, Movers, tuples } from './world';
import { TAU, type Land } from './world-land';

/** Files in public/models this part needs. */
export const PLACE_MODELS = ['place_rink', 'place_market', 'place_halt', 'place_wheel'] as const;

/** What the places want to know about the train (base.train). */
export interface PassingTrain {
  position: THREE.Vector3;
  speed: number;
  hold(seconds: number): void;
}

type Tick = (dt: number, t: number) => void;

/** How far each place is turned (0 = its front looks at the gate and the camera). */
const YAW = { rink: 0, market: -0.42, halt: Math.PI * (2 / 3), wheel: -0.4 };

interface Ctx {
  land: Land;
  movers: Movers;
  vents: Vent[];
  root: THREE.Group;
  train(): PassingTrain | null;
}

/** Put the still part of a place on its plot and return the group its moving parts hang in. `inward`: metres nearer to the town. */
function stand(c: Ctx, file: string, node: string, plot: number, yaw: number, inward = 0): THREE.Group {
  const o = c.land.plots[plot];
  const p = o.clone().multiplyScalar(1 - inward / o.length());
  c.land.batch.put(file, node, at(p.x, 0, p.z, yaw));
  const g = new THREE.Group();
  g.name = node;
  g.position.set(p.x, 0, p.z);
  g.rotation.y = yaw;
  c.root.add(g);
  // things to walk round: [x, y, radius] in the model
  for (const [x, y, r] of tuples(extras(file, node).solid, 3)) {
    const q = fromBlender(x, y, 0).applyMatrix4(at(p.x, 0, p.z, yaw));
    c.land.claim(q.x, q.z, r, true);
  }
  return g;
}

/** Steam from the points written in the model: [x, y, z, size, rise] each (Blender axes). */
function steam(c: Ctx, g: THREE.Object3D, file: string, node: string, warm = 0.2, rate = 1.1): void {
  for (const [x, y, z, size, rise] of tuples(extras(file, node).steam, 5)) {
    const o = new THREE.Object3D();
    o.position.copy(fromBlender(x, y, z));
    g.add(o);
    c.vents.push({ at: o, size, rise, rate, warm });
  }
}

/** 0..1..0 bump, `x` in turns. */
const wave = (x: number) => 0.5 - 0.5 * Math.cos(x * TAU);

// ------------------------------------------------------------------ plot 3: the rink

function rink(c: Ctx): Tick {
  const F = 'place_rink';
  const g = stand(c, F, 'rink', 3, YAW.rink);
  const CZ = 1.3; // centre of the ice, towards the gate
  const deer = c.movers.add(g, F, 'deer');
  const dancer = c.movers.add(g, F, 'dancer');
  const sh = fromBlender(...(tuples(extras(F, 'dancer_arm').at, 3)[0] as [number, number, number])).sub(dancer.position);
  const arms = [1, -1].map((s) => c.movers.add(dancer, F, 'dancer_arm', { at: new THREE.Vector3(sh.x * s, sh.y, sh.z) }));
  const penguin = c.movers.add(g, F, 'penguin');
  const legs = [-0.3, 0.3].map((x) => {
    const l = c.movers.add(g, F, 'leg');
    l.position.x += x;
    return l;
  });
  const legY = legs[0].position.y;
  // coloured spots wandering over the ice
  const lights = createLightPools([0xff3d81, 0x3df2ff, 0xffc46b, 0x35e07a].map((color, i) => ({ x: Math.cos((i / 4) * TAU) * 3.1, y: 0.1, z: Math.sin((i / 4) * TAU) * 2.5, radius: 3.1, color, intensity: 0.85 })));
  const spots = new THREE.Group();
  spots.position.set(0, 0, CZ);
  spots.add(lights);
  g.add(spots);

  return (_dt, t) => {
    spots.rotation.y = t * 0.35;
    // the deer drifts wherever it is going to drift, turning slowly, front end first now and then
    const a = t * 0.31;
    deer.position.x = Math.cos(a) * 2.2 - 2.0;
    deer.position.z = CZ - 0.3 + Math.sin(a * 2) * 1.7;
    deer.rotation.set(Math.sin(t * 2.1) * 0.07, t * 0.62 + Math.sin(t * 0.7) * 0.8, Math.sin(t * 1.7) * 0.08);
    // the dancer: long glides on a figure of eight, and every nine seconds a pirouette that is far too fast
    const cyc = (t % 9) / 9;
    const spin = Math.min(1, Math.max(0, Math.min((cyc - 0.55) * 9, (0.97 - cyc) * 9)));
    const b = t * 0.42 + 2.2;
    dancer.position.x = 1.2 + Math.cos(b) * 2.6;
    dancer.position.z = CZ - 1.6 + Math.sin(b * 2) * 1.0;
    dancer.rotation.y = -b + Math.max(0, cyc - 0.55) * Math.max(0, cyc - 0.55) * 380 * (1 - Math.max(0, cyc - 0.9) * 10);
    dancer.rotation.z = (1 - spin) * Math.sin(b * 2) * 0.16;
    arms.forEach((m, i) => (m.rotation.z = (i ? -1 : 1) * (1.35 + spin * 1.55 + Math.sin(t * 3) * 0.06)));
    // the penguin does laps on its stomach and cannot steer
    const u = t * 0.85;
    const ex = 5.55;
    const ez = 4.3;
    const sq = 1 / Math.pow(Math.pow(Math.abs(Math.cos(u)), 4) + Math.pow(Math.abs(Math.sin(u)), 4), 0.25);
    const px = Math.cos(u) * ex * sq * 0.98;
    const pz = Math.sin(u) * ez * sq * 0.98;
    const dx = px - (penguin.userData.x ?? px - 0.01);
    const dz = pz - (penguin.userData.z ?? pz);
    penguin.userData.x = px;
    penguin.userData.z = pz;
    penguin.position.set(px, penguin.position.y, CZ + pz);
    if (dx || dz) penguin.rotation.y = Math.atan2(dx, dz) + Math.sin(t * 5) * 0.12;
    // legs: a burst of kicking, then a rest to think
    const kick = Math.pow(wave(t / 6), 2);
    legs.forEach((l, i) => {
      l.rotation.x = Math.sin(t * 11 + i * Math.PI) * 0.55 * kick + 0.12;
      l.rotation.z = (i ? -1 : 1) * (0.16 + 0.1 * Math.sin(t * 1.3 + i));
      l.rotation.y = 0.5 * Math.sin(t * 0.5);
      l.position.y = legY - 0.12 + 0.12 * kick;
    });
  };
}

// ------------------------------------------------------------------ plot 1: the market

/** Three drinkers at the standing tables: x, z in the model, facing, tint of the coat. */
const DRINKERS: [number, number, number, number][] = [
  [-4.75, 2.6, 1.9, 0xffffff],
  [-2.55, 3.5, -1.9, 0xffb0a0],
  [4.35, 3.9, -2.0, 0xa8c8ff],
];

function market(c: Ctx): Tick {
  const F = 'place_market';
  const g = stand(c, F, 'market', 1, YAW.market);
  steam(c, g, F, 'market');
  const rotor = c.movers.add(g, F, 'rotor');
  const tiers = ['tier0', 'tier1'].map((n) => c.movers.add(g, F, n));
  const ladle = c.movers.add(g, F, 'ladle');
  const sellers = ['seller', 'seller2'].map((n) => c.movers.add(g, F, n));
  const base = sellers.map((s) => ({ y: s.position.y, yaw: s.rotation.y }));
  const drinkers = DRINKERS.map(([x, z, yaw, tint]) => {
    const body = c.movers.add(g, F, 'drinker', { at: new THREE.Vector3(x, 0, z), yaw, tint: new THREE.Color(tint) });
    return { body, arm: c.movers.add(body, F, 'drinker_arm', { tint: new THREE.Color(tint) }) };
  });
  return (_dt, t) => {
    rotor.rotation.y = -t * 1.5;
    tiers[0].rotation.y = -t * 0.5;
    tiers[1].rotation.y = -t * 0.5 + 0.6;
    ladle.rotation.y = t * 1.9;
    sellers.forEach((s, i) => {
      s.position.y = base[i].y + Math.abs(Math.sin(t * 2.3 + i * 1.3)) * 0.07;
      s.rotation.y = base[i].yaw + Math.sin(t * 0.8 + i * 2) * 0.3;
    });
    drinkers.forEach(({ body, arm }, i) => {
      // mug up, long swallow, mug down; the third one leans a little more every round
      const u = (t * 0.16 + i * 0.37) % 1;
      const up = THREE.MathUtils.smoothstep(u, 0.1, 0.22) * (1 - THREE.MathUtils.smoothstep(u, 0.5, 0.62));
      arm.rotation.x = -0.7 - up * 1.65;
      arm.rotation.z = -up * 0.35;
      body.rotation.x = -up * 0.16;
      body.rotation.z = Math.sin(t * (0.9 + i * 0.2) + i) * (0.03 + i * 0.055);
    });
  };
}

// ------------------------------------------------------------------ plot 5: the halt

function halt(c: Ctx): Tick {
  const F = 'place_halt';
  const g = stand(c, F, 'halt', 5, YAW.halt, 2.7); // up to the track
  steam(c, g, F, 'halt', 0.4, 1.5);
  const arm = c.movers.add(g, F, 'arm');
  const red = c.movers.add(g, F, 'lens_r');
  const green = c.movers.add(g, F, 'lens_g');
  const hands = ['hand_m', 'hand_h'].map((n) => c.movers.add(g, F, n));
  const commuter = c.movers.add(g, F, 'commuter');
  const cy = commuter.rotation.y;
  const master = c.movers.add(g, F, 'master');
  const my = master.position.y;
  const flag = c.movers.add(master, F, 'flag');
  const here = c.land.plots[5];
  let clear = 0; // 0 = stop, 1 = go
  let last = 0;
  return (dt, t) => {
    const train = c.train();
    let near = false;
    if (train) {
      const d = Math.hypot(train.position.x - here.x, train.position.z - here.z);
      near = d < 34;
      // it stops once the engine is past the middle; nobody gets on, nobody gets off
      if (d < 14 && last >= 0 && d > last) {
        train.hold(6);
        last = -1;
      } else if (last >= 0 || d > 40) last = d;
    } else near = t % 26 > 19; // no train on the line: the signal lives in hope
    clear += ((near ? 1 : 0) - clear) * Math.min(1, dt * 5);
    arm.rotation.z = clear * 0.78;
    red.scale.setScalar(Math.max(0.001, 1 - clear));
    green.scale.setScalar(Math.max(0.001, clear));
    hands[0].rotation.z = t * 0.9; // backwards, on purpose
    hands[1].rotation.z = -t * 0.075;
    // the commuter checks the watch, then the line, then the watch
    const look = THREE.MathUtils.smoothstep(Math.sin(t * 0.55), 0.2, 0.7);
    commuter.rotation.y = cy + look * 1.1;
    commuter.rotation.z = Math.sin(t * 1.1) * 0.03;
    master.position.y = my + (near ? Math.abs(Math.sin(t * 6)) * 0.12 : 0);
    master.rotation.z = Math.sin(t * (near ? 6 : 1.4)) * (near ? 0.1 : 0.04);
    flag.rotation.z = 0.35 + clear * (1.7 + Math.sin(t * 7) * 0.45);
    flag.rotation.x = -clear * 0.3;
  };
}

// ------------------------------------------------------------------ plot 11: the wheel

const WHEEL_R = 5.1;
const CARS = [0xd8283c, 0x2f6fd0, 0xf2c21a, 0x2f8f5b, 0xe0559a, 0x1fb6a0, 0xf08a24, 0x8a5ad0];

function wheel(c: Ctx): Tick {
  const F = 'place_wheel';
  const g = stand(c, F, 'wheel_base', 11, YAW.wheel);
  const hub = c.movers.add(g, F, 'wheel');
  const cars = CARS.map((color, i) => {
    const car = c.movers.add(g, F, 'car', { tint: new THREE.Color(color) });
    const who = i % 4 === 1 ? 'happy' : i % 4 === 3 ? 'sick' : '';
    const guest = who ? c.movers.add(car, F, who, { yaw: who === 'sick' ? 0.5 : -0.2 }) : null;
    return { car, guest, sick: who === 'sick' };
  });
  const operator = c.movers.add(g, F, 'operator');
  const oy = operator.rotation.y;
  const lever = c.movers.add(g, F, 'lever');
  let turn = 0;
  let speed = 0.24;
  return (dt, t) => {
    // he keeps nudging the lever: calm, calm, far too fast, calm
    const k = t % 34;
    const want = k > 24 && k < 31 ? 0.95 : 0.24;
    const d = Math.min(0.1, dt);
    const push = want - speed;
    speed += push * Math.min(1, d * 0.9);
    turn += speed * d;
    hub.rotation.z = -turn;
    cars.forEach(({ car, guest, sick }, i) => {
      const a = (i / CARS.length) * TAU - turn;
      car.position.set(hub.position.x + Math.cos(a) * WHEEL_R, hub.position.y + Math.sin(a) * WHEEL_R, hub.position.z);
      car.rotation.z = Math.sin(t * 1.7 + i * 2.1) * (0.05 + speed * 0.16) - push * 0.25;
      if (guest) guest.rotation.z = Math.sin(t * (sick ? 1.3 : 5) + i) * (sick ? 0.08 : 0.12);
    });
    lever.rotation.z = -0.5 + ((speed - 0.24) / 0.7) * 1.1;
    operator.rotation.y = oy + Math.sin(t * 0.6) * 0.35;
    operator.position.y = 0.42 + Math.abs(Math.sin(t * 7)) * 0.1 * Math.min(1, Math.max(0, speed - 0.4) * 3);
  };
}

// ------------------------------------------------------------------ entry

/**
 * Build the places that are loaded. Call it before the town's batch is built: the still parts go into it, circles to walk
 * round into `land.solids`, steam into `land.vents`. `train` is asked every frame (null until there is one).
 */
export function createPlaces(land: Land, train: () => PassingTrain | null): { root: THREE.Group; update: Tick } {
  const root = new THREE.Group();
  root.name = 'places';
  const c: Ctx = { land, movers: new Movers(), vents: land.vents, root, train };
  const ticks: Tick[] = [];
  if (hasModel('place_rink')) ticks.push(rink(c));
  if (hasModel('place_market')) ticks.push(market(c));
  if (hasModel('place_halt')) ticks.push(halt(c));
  if (hasModel('place_wheel')) ticks.push(wheel(c));
  if (ticks.length) root.add(c.movers.build('movers'));
  return {
    root,
    update(dt, t) {
      for (const f of ticks) f(dt, t);
    },
  };
}
