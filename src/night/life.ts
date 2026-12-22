/**
 * Everybody who is up at this hour: traffic that stops at crossings, a snow plough, the night train, people
 * on the pavements, a dog, a drunk, kids who run out when a gift lands, birds, chimney smoke, steam, a
 * searchlight, and the idiots who cannot wait for New Year with their fireworks.
 *
 * None of it is solid and none of it touches the rules of the round: it has its own random numbers.
 */
import * as THREE from 'three';
import { createRng } from '../core/rng';
import { createLightCone, createSmoke, type SmokeEmitter } from '../render';
import { Fireworks } from '../workshop/fireworks';
import type { City, CityBuilding } from './city';
import { Species, type View } from './field';
import { hillAt } from './ground';
import { propDefs, trainDefs } from './props';
import type { RoadEdge } from './plan';
import { UP, clamp, damp, wrapAngle } from './util';

const CARS = 84;
const WALKERS = 96;
const KIDS = 10;
const FLOCK = 18;
const FLOCKS = 3;

interface Car {
  sp: Species;
  i: number;
  e: number;
  /** +1: a to b. */
  dir: 1 | -1;
  s: number;
  v: number;
  max: number;
  x: number;
  z: number;
  yaw: number;
  /** Where the railway crosses this edge, metres along it, or -1. */
}
interface Walker {
  i: number;
  e: number;
  side: 1 | -1;
  dir: 1 | -1;
  s: number;
  v: number;
  /** Seconds of waving left. */
  wave: number;
  drunk: boolean;
  dog: number;
  phase: number;
  size: number;
  /** Kids stand in a garden instead of walking a street. */
  kid: { x: number; z: number; ox: number; oz: number; t: number } | null;
}

export interface LifeState {
  pos: THREE.Vector3;
  fwd: THREE.Vector3;
  speed: number;
  dawn: number;
  flying: boolean;
}

export class Life {
  readonly root = new THREE.Group();
  readonly smoke = createSmoke(900);
  readonly fireworks = new Fireworks();
  private species: Species[] = [];
  private cars: Car[] = [];
  private walkers: Walker[] = [];
  private walk: Species;
  private waver: Species;
  private dogs: Species;
  private engine: Species;
  private coach: Species;
  private coachLen: number;
  private trainZ = -760;
  private trainDir: 1 | -1 = 1;
  private trainRest = 6;
  private funnel: SmokeEmitter;
  private funnelAt = new THREE.Vector3(0, -50, 0);
  private rng = createRng(1);
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private birds: THREE.InstancedMesh;
  private bird: { x: number; y: number; z: number; vx: number; vy: number; vz: number }[] = [];
  private flockT: number[] = [];
  private flap = { value: 0 };
  private birdCd = 2;
  private nextFlock = 0;
  private rocketIn = 4;
  private beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private railAt: number[];
  private homes: { b: CityBuilding; e: SmokeEmitter }[] = [];
  private lane = new Map<number, Car[]>();

  constructor(private city: City, seed: number) {
    const r = (this.rng = createRng(seed).fork('life'));
    const plan = city.plan;
    const defs = propDefs();
    this.root.name = 'night-life';

    // ---- traffic
    const roads = plan.edges.map((e, i) => ({ e, i })).filter(({ e }) => e.kind !== 'lane' && e.len > 40);
    this.railAt = plan.edges.map((e) => {
      const a = plan.nodes[e.a];
      for (let s = 0; s < e.len; s += 2) {
        const x = a.x + e.dx * s, z = a.z + e.dz * s;
        if (Math.abs(x - plan.railX(z)) < 2) return s;
      }
      return -1;
    });
    const kinds = defs.car.map((d) => new Species(d, Math.ceil(CARS / defs.car.length) + 1, this.root));
    const paints = [0xd2232f, 0x3f78d0, 0xf1f3f8, 0x55607c, 0xf2b441, 0x2f8f62, 0x34b0a2, 0xe8763a].map((c) => new THREE.Color(c));
    for (let k = 0; k < CARS; k++) {
      const road = r.pick(roads);
      const sp = kinds[k % kinds.length];
      const i = sp.addMoving();
      const c = r.pick(paints);
      sp.setLight(i, 'tint', c.r, c.g, c.b);
      this.cars.push({ sp, i, e: road.i, dir: r.chance(0.5) ? 1 : -1, s: r.range(10, road.e.len - 10), v: 8, max: r.range(8, 12.5), x: NaN, z: 0, yaw: 0 });
    }
    const plough = new Species(defs.plough[0], 2, this.root);
    for (let k = 0; k < 2; k++) {
      const avenues = roads.filter(({ e }) => e.kind === 'avenue');
      const road = r.pick(avenues.length ? avenues : roads);
      this.cars.push({ sp: plough, i: plough.addMoving(), e: road.i, dir: 1, s: 12, v: 5, max: 6.5, x: NaN, z: 0, yaw: 0 });
    }
    // ---- people
    this.walk = new Species(defs.walker[0], WALKERS + KIDS, this.root);
    this.waver = new Species(defs.waver[0], WALKERS + KIDS, this.root);
    this.dogs = new Species(defs.dog[0], 8, this.root);
    const coats = [0xc2303a, 0x2f8f7a, 0xf2b441, 0x7b4a9a, 0x3f78d0, 0xe8763a, 0xd8dcea, 0xe57aa0].map((c) => new THREE.Color(c));
    const hide = this.m.makeScale(0, 0, 0);
    let dog = 0;
    for (let k = 0; k < WALKERS + KIDS; k++) {
      const kid = k >= WALKERS;
      const road = r.pick(roads);
      const i = this.walk.addMoving(hide);
      this.waver.addMoving(hide);
      const c = r.pick(coats);
      this.walk.setLight(i, 'tint', c.r, c.g, c.b);
      this.waver.setLight(i, 'tint', c.r, c.g, c.b);
      this.walkers.push({
        i, e: road.i, side: r.chance(0.5) ? 1 : -1, dir: r.chance(0.5) ? 1 : -1, s: r.range(4, road.e.len - 4), v: r.range(1, 1.7), wave: 0,
        drunk: !kid && k % 17 === 5, dog: !kid && k % 12 === 3 && dog < 8 ? this.dogs.addMoving(hide) : -1, phase: r.range(0, 6), size: kid ? r.range(0.62, 0.78) : r.range(0.95, 1.1),
        kid: kid ? { x: 0, z: 0, ox: 0, oz: 0, t: 99 } : null,
      });
      if (this.walkers[k].dog >= 0) dog++;
    }
    // ---- the night train
    const train = trainDefs();
    this.engine = new Species(train.engine, 1, this.root);
    this.coach = new Species(train.coach, 4, this.root);
    this.coachLen = train.length;
    this.engine.addMoving(hide);
    for (let k = 0; k < 4; k++) this.coach.addMoving(hide);

    this.species.push(...kinds, plough, this.walk, this.waver, this.dogs, this.engine, this.coach);
    for (const sp of this.species) sp.seal();

    // ---- smoke and steam
    this.smoke.range = 230;
    this.smoke.wind.set(1.6, 0, 0.6);
    const houses = city.buildings.filter((b) => b.chimneys.length);
    for (const b of houses) {
      if (!r.chance(b.style === 'mansion' ? 0.8 : 0.24)) continue;
      const e = this.smoke.emitter({ position: r.pick(b.chimneys).clone().setY(b.chimneys[0].y + 0.2), rate: 1.1, size: r.range(3.2, 4.8), rise: 2.1, life: 5.5, opacity: 0.95, color: new THREE.Color(1.15, 1.2, 1.4), warm: 0.25 });
      this.homes.push({ b, e });
    }
    for (const b of city.buildings) for (const v of b.vents) this.smoke.emitter({ position: v.at, rate: v.rate * 1.3, size: Math.max(3.2, v.size * 1.35), rise: 1.9, life: 4.2, opacity: 1, color: new THREE.Color(1.5, 1.65, 1.8), warm: v.warm, spread: v.size * 0.22 });
    for (const s of plan.spots) if (s.kind === 'manhole' && r.chance(0.5)) this.smoke.emitter({ position: new THREE.Vector3(s.x, 0.2, s.z), rate: 1.2, size: 2.6, rise: 1.2, life: 3.4, opacity: 0.6, warm: 0.55 });
    this.funnel = this.smoke.emitter({ position: this.funnelAt, rate: 0, size: 3.4, rise: 3.2, life: 4, opacity: 0.6, warm: 0.4 });
    this.root.add(this.smoke.mesh, this.fireworks.points);

    // ---- birds
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, -0.62, 0, -0.16, 0, 0, -0.08, 0, 0, 0.12, 0, 0, -0.08, 0.62, 0, -0.16, -0.05, 0.01, 0, 0.05, 0.01, 0, 0, 0.01, 0.32, -0.07, 0.01, -0.34, 0.07, 0.01, -0.34, 0, 0.01, 0.02], 3));
    const feather = new THREE.MeshBasicMaterial({ color: 0x39425e, side: THREE.DoubleSide });
    feather.onBeforeCompile = (s) => {
      s.uniforms.uFlap = this.flap;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFlap;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += abs(position.x) * sin(uFlap * 21.0 + float(gl_InstanceID) * 1.7) * 0.95;');
    };
    feather.customProgramCacheKey = () => 'night-bird';
    this.birds = new THREE.InstancedMesh(wing, feather, FLOCK * FLOCKS);
    this.birds.frustumCulled = false;
    for (let k = 0; k < FLOCK * FLOCKS; k++) {
      this.bird.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
      this.birds.setMatrixAt(k, hide);
    }
    for (let k = 0; k < FLOCKS; k++) this.flockT.push(99);
    this.root.add(this.birds);

    // ---- a searchlight that looks for nobody in particular
    this.beam = createLightCone({ length: 260, radius: 13, startRadius: 1.2, color: 0xbcd2ff, intensity: 0.34, falloff: 1.3 });
    const host = city.buildings.filter((b) => b.style === 'landmark')[0] ?? city.buildings.filter((b) => b.style === 'tower').sort((a, b) => b.roof - a.roof)[0] ?? city.buildings[0];
    if (host) this.beam.position.copy(host.center).setY(host.roof + 1);
    this.root.add(this.beam);
  }

  /** A gift has come down: kids run out into the garden and wave. */
  cheer(b: CityBuilding) {
    const free = this.walkers.filter((w) => w.kid && w.kid.t > 14);
    const sin = Math.sin(b.rot), cos = Math.cos(b.rot);
    const front = Math.min(b.max.z - b.min.z, b.max.x - b.min.x) / 2;
    free.slice(0, 4).forEach((w, k) => {
      const across = (k - 1.5) * 1.7 + this.rng.range(-0.4, 0.4), out = front + this.rng.range(2.2, 4.5);
      w.kid = { ox: b.center.x + sin * front, oz: b.center.z + cos * front, x: b.center.x + sin * out + cos * across, z: b.center.z + cos * out - sin * across, t: -0.5 - k * 0.22 };
    });
    for (const h of this.homes) if (h.b === b) h.e.burst(6);
  }

  /** New Year came early behind that roof. */
  celebrate(at: THREE.Vector3, n = 5) {
    this.fireworks.volley(at, n, 34, 0.9, { h: 34, size: 1.5 });
  }

  update(dt: number, t: number, s: LifeState) {
    this.traffic(dt, t);
    this.train(dt, s);
    this.people(dt, t, s);
    this.flocks(dt, s);
    this.beam.rotation.set(0.42 * Math.sin(t * 0.21) + Math.PI, 0, 0.5 * Math.cos(t * 0.17));
    this.beam.material.uniforms.uIntensity.value = 0.34 * clamp(1.6 - s.dawn * 1.7, 0, 1);
    // rockets go up where the player can see them, never in the way
    this.rocketIn -= dt;
    if (this.rocketIn < 0) {
      this.rocketIn = this.rng.range(6, 13);
      const a = Math.atan2(s.fwd.x, s.fwd.z) + this.rng.range(0.25, 0.75) * (this.rng.chance(0.5) ? 1 : -1);
      const d = this.rng.range(190, 300);
      this.p.set(s.pos.x + Math.sin(a) * d, 0, s.pos.z + Math.cos(a) * d);
      this.fireworks.volley(this.p, this.rng.int(1, 3), 14, 1.4, { h: 58, size: 1.4 });
    }
    this.fireworks.update(dt);
  }

  private traffic(dt: number, t: number) {
    const { nodes, edges } = this.city.plan;
    for (const l of this.lane.values()) l.length = 0;
    for (const c of this.cars) {
      const k = c.e * 2 + (c.dir > 0 ? 1 : 0);
      const l = this.lane.get(k);
      if (l) l.push(c);
      else this.lane.set(k, [c]);
    }
    for (const c of this.cars) {
      let e: RoadEdge = edges[c.e];
      const end = c.dir > 0 ? e.b : e.a;
      const left = e.len - c.s;
      let want = c.max;
      const n = nodes[end];
      if (n.edges.length > 2) {
        // lights: one street, then the other
        const alongX = Math.abs(e.dx) > Math.abs(e.dz);
        const green = (Math.floor(t / 6.5 + end * 0.37) % 2 === 0) === alongX;
        if (!green && left < 24 && left > 9) want = Math.min(want, Math.max(0, (left - 11) * 0.8));
      }
      const rail = this.railAt[c.e];
      if (rail >= 0 && this.trainRest <= 0) {
        const to = (c.dir > 0 ? rail : e.len - rail) - c.s;
        const z = nodes[e.a].z + e.dz * rail;
        if (to > 4 && to < 30 && Math.abs(z - this.trainZ) < 95) want = Math.min(want, Math.max(0, (to - 8) * 0.8));
      }
      for (const o of this.lane.get(c.e * 2 + (c.dir > 0 ? 1 : 0))!) {
        const gap = o.s - c.s;
        if (o !== c && gap > 0 && gap < 16) want = Math.min(want, Math.max(0, (gap - 7) * 0.9));
      }
      c.v = damp(c.v, want, want < c.v ? 4 : 1.2, dt);
      c.s += c.v * dt;
      if (c.s >= e.len) {
        const over = c.s - e.len;
        const out = n.edges.filter((k) => k !== c.e && edges[k].kind !== 'lane');
        const next = out.length ? out[Math.floor(this.rng.range(0, out.length))] : c.e;
        c.e = next;
        e = edges[next];
        c.dir = e.a === end ? 1 : -1;
        c.s = over;
      }
      const from = nodes[c.dir > 0 ? e.a : e.b];
      const dx = e.dx * c.dir, dz = e.dz * c.dir;
      const off = e.kind === 'avenue' ? e.half * 0.5 : e.half * 0.36;
      const x = from.x + dx * c.s - dz * off, z = from.z + dz * c.s + dx * off;
      const yaw = Math.atan2(dx, dz);
      if (Number.isNaN(c.x)) {
        c.x = x;
        c.z = z;
        c.yaw = yaw;
      }
      // rounding the corner: the car is pulled along behind the point it should be at
      const k = 1 - Math.exp(-5 * dt);
      const px = c.x, pz = c.z;
      c.x += (x - c.x) * k;
      c.z += (z - c.z) * k;
      const mx = c.x - px, mz = c.z - pz;
      const aim = Math.hypot(mx, mz) > 0.02 ? Math.atan2(mx, mz) : c.yaw;
      c.yaw = wrapAngle(c.yaw + wrapAngle(aim - c.yaw) * (1 - Math.exp(-7 * dt)));
      const hill = hillAt(c.x, c.z);
      c.sp.set(c.i, this.m.compose(this.p.set(c.x, 0.04 + hill, c.z), this.q.setFromAxisAngle(UP, c.yaw), this.s.setScalar(1)));
      if (c.sp.def.name === 'plough') {
        const blink = Math.sin(t * 9 + c.i * 2) > 0 ? 1.4 : 0.25;
        c.sp.setLight(c.i, 'spill', blink);
        c.sp.setLight(c.i, 'bulb', blink);
      }
    }
  }

  private train(dt: number, s: LifeState) {
    const { railX } = this.city.plan;
    if (this.trainRest > 0) {
      this.trainRest -= dt;
      this.funnel.set({ rate: 0 });
      if (this.trainRest <= 0) {
        // come in from the far end, so it passes in front of the player
        this.trainDir = s.pos.z > 0 ? 1 : -1;
        this.trainZ = -this.trainDir * 760;
      }
      return;
    }
    this.trainZ += this.trainDir * 21 * dt;
    if (Math.abs(this.trainZ) > 830 && Math.sign(this.trainZ) === this.trainDir) this.trainRest = 9;
    const put = (sp: Species, i: number, z: number) => {
      const a = railX(z - 3), b = railX(z + 3);
      const x = (a + b) / 2;
      const yaw = Math.atan2((b - a) * this.trainDir, 6 * this.trainDir);
      sp.set(i, this.m.compose(this.p.set(x, 0.28 + hillAt(x, z), z), this.q.setFromAxisAngle(UP, yaw), this.s.setScalar(1)));
      return x;
    };
    const x = put(this.engine, 0, this.trainZ);
    for (let k = 0; k < 4; k++) put(this.coach, k, this.trainZ - this.trainDir * (12.2 + k * this.coachLen));
    this.funnelAt.set(x, 4.8 + hillAt(x, this.trainZ), this.trainZ + this.trainDir * 3.4);
    this.funnel.set({ rate: 9 });
  }

  private people(dt: number, t: number, s: LifeState) {
    const { nodes, edges } = this.city.plan;
    for (const w of this.walkers) {
      let x: number, z: number, yaw: number, y = 0, lean = 0;
      if (w.kid) {
        const k = w.kid;
        k.t += dt;
        const on = k.t > 0 && k.t < 14;
        const out = clamp(k.t / 1.5, 0, 1), home = clamp((k.t - 12.4) / 1.5, 0, 1);
        const f = out * (1 - home);
        x = k.ox + (k.x - k.ox) * f;
        z = k.oz + (k.z - k.oz) * f;
        const still = f > 0.99;
        yaw = still ? Math.atan2(s.pos.x - x, s.pos.z - z) : Math.atan2((k.x - k.ox) * (home > 0 ? -1 : 1), (k.z - k.oz) * (home > 0 ? -1 : 1));
        y = Math.abs(Math.sin(t * (still ? 7 : 11) + w.phase)) * (still ? 0.45 : 0.16);
        this.place(w, x, y, z, yaw, 0, on, still, t);
        continue;
      }
      const e = edges[w.e];
      const far = Math.hypot(nodes[e.a].x + e.dx * w.s * w.dir - s.pos.x, nodes[e.a].z - s.pos.z);
      const from = nodes[w.dir > 0 ? e.a : e.b];
      const dx = e.dx * w.dir, dz = e.dz * w.dir;
      const off = (e.half + e.walk * 0.5 + 0.35) * w.side;
      x = from.x + dx * w.s - dz * off;
      z = from.z + dz * w.s + dx * off;
      const d = Math.hypot(x - s.pos.x, z - s.pos.z);
      if (d > 270 && far > 200) {
        // out of sight: walk on somewhere ahead of the sleigh
        const a = Math.atan2(s.fwd.x, s.fwd.z) + this.rng.range(-1, 1);
        const r = this.rng.range(150, 250);
        const near = this.edgeAt(s.pos.x + Math.sin(a) * r, s.pos.z + Math.cos(a) * r);
        if (near >= 0) {
          w.e = near;
          w.s = this.rng.range(8, Math.max(9, edges[near].len - 8));
          w.wave = 0;
        }
        this.place(w, x, 0, z, 0, 0, false, false, t);
        continue;
      }
      // the sleigh goes over: stop, turn round, both arms up
      if (d < 62 && w.wave <= 0 && !w.drunk && s.flying) w.wave = this.rng.range(2.6, 4.5);
      yaw = Math.atan2(dx, dz);
      const waving = w.wave > 0;
      if (waving) {
        w.wave -= dt;
        yaw = Math.atan2(s.pos.x - x, s.pos.z - z);
        y = Math.max(0, Math.sin(t * 8 + w.phase)) * 0.22;
      } else {
        w.s += w.v * dt * (w.drunk ? 0.55 : 1);
        y = Math.abs(Math.sin(t * 5 * w.v + w.phase)) * 0.06;
        lean = Math.sin(t * 5 * w.v + w.phase) * 0.05;
        if (w.drunk) {
          const sway = Math.sin(t * 0.9 + w.phase);
          x += -dz * sway * 1.5;
          z += dx * sway * 1.5;
          yaw += Math.cos(t * 0.9 + w.phase) * 0.8;
          lean = sway * 0.32;
        }
        if (w.s > e.len - 7 || w.s < 6) {
          w.dir = -w.dir as 1 | -1;
          w.s = e.len - w.s;
          w.side = -w.side as 1 | -1;
          w.s = clamp(w.s, 6.1, e.len - 7.1);
        }
      }
      this.place(w, x, y, z, yaw, lean, true, waving, t);
      if (w.dog >= 0) {
        const pull = Math.sin(t * 0.7 + w.phase) * 0.8;
        this.p.set(x + dx * (1.6 + pull * 0.4) - dz * pull * 0.6, Math.abs(Math.sin(t * 9)) * 0.07, z + dz * (1.6 + pull * 0.4) + dx * pull * 0.6);
        this.dogs.set(w.dog, this.m.compose(this.p, this.q.setFromAxisAngle(UP, Math.atan2(dx, dz) + pull * 0.4), this.s.setScalar(1)));
      }
    }
  }

  private place(w: Walker, x: number, y: number, z: number, yaw: number, lean: number, on: boolean, waving: boolean, t: number) {
    this.q.setFromAxisAngle(UP, yaw);
    if (lean || waving) this.q.multiply(this.q2.setFromAxisAngle(FWD, lean + (waving ? Math.sin(t * 8 + w.phase) * 0.12 : 0)));
    const zero = 0;
    this.p.set(x, y + 0.03, z);
    this.walk.set(w.i, this.m.compose(this.p, this.q, this.s.setScalar(on && !waving ? w.size : zero)));
    this.waver.set(w.i, this.m.compose(this.p, this.q, this.s.setScalar(on && waving ? w.size : zero)));
    if (!on && w.dog >= 0) this.dogs.set(w.dog, this.m.makeScale(0, 0, 0));
  }

  private edgeAt(x: number, z: number): number {
    const { nodes, edges } = this.city.plan;
    let best = -1, bd = 60;
    for (let k = 0; k < 8; k++) {
      const i = Math.floor(this.rng.range(0, edges.length));
      const e = edges[i], a = nodes[e.a];
      if (e.len < 30 || e.kind === 'lane') continue;
      const d = Math.hypot(a.x + (e.dx * e.len) / 2 - x, a.z + (e.dz * e.len) / 2 - z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0) return best;
    // no luck by chance: take the nearest one
    bd = 140;
    edges.forEach((e, i) => {
      const a = nodes[e.a];
      const d = Math.hypot(a.x + (e.dx * e.len) / 2 - x, a.z + (e.dz * e.len) / 2 - z);
      if (d < bd && e.kind !== 'lane' && e.len > 30) {
        bd = d;
        best = i;
      }
    });
    return best;
  }

  private flocks(dt: number, s: LifeState) {
    this.flap.value += dt;
    this.birdCd -= dt;
    if (this.birdCd <= 0 && s.flying) {
      const x = s.pos.x + s.fwd.x * 30, z = s.pos.z + s.fwd.z * 30;
      const h = this.city.heightAt(x, z) || (this.city.treeNear(x, z, 9)?.h ?? 0);
      if (h > 4 && s.pos.y - h < 21) {
        this.birdCd = this.rng.range(3.5, 7);
        const f = this.nextFlock++ % FLOCKS;
        this.flockT[f] = 0;
        const side = this.rng.chance(0.5) ? 1 : -1;
        for (let k = 0; k < FLOCK; k++) {
          const b = this.bird[f * FLOCK + k];
          b.x = x + this.rng.range(-3.5, 3.5);
          b.y = h * 0.9 + this.rng.range(-0.5, 0.6);
          b.z = z + this.rng.range(-3.5, 3.5);
          // up and out to the sides, away from the runners
          const w = (k % 3 ? side : -side) * this.rng.range(7, 15);
          b.vx = s.fwd.x * s.speed * 0.42 + s.fwd.z * w + this.rng.range(-3, 3);
          b.vz = s.fwd.z * s.speed * 0.42 - s.fwd.x * w + this.rng.range(-3, 3);
          b.vy = this.rng.range(4, 9);
        }
      } else this.birdCd = 0.15;
    }
    let any = false;
    for (let f = 0; f < FLOCKS; f++) {
      if (this.flockT[f] > 7) continue;
      any = true;
      this.flockT[f] += dt;
      const gone = this.flockT[f] > 7;
      for (let k = 0; k < FLOCK; k++) {
        const b = this.bird[f * FLOCK + k];
        b.vy += (2.2 - b.vy) * dt * 0.9;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        this.q.setFromAxisAngle(UP, Math.atan2(b.vx, b.vz));
        this.birds.setMatrixAt(f * FLOCK + k, this.m.compose(this.p.set(b.x, b.y, b.z), this.q, this.s.setScalar(gone ? 0 : 0.8)));
      }
    }
    if (any) this.birds.instanceMatrix.needsUpdate = true;
  }

  pack(v: View) {
    this.birds.visible = v.all || this.flockT.some((t) => t <= 7);
    if (v.all) this.fireworks.points.visible = true;
    for (const sp of this.species) sp.pack(v);
  }

  dispose() {
    for (const sp of this.species) sp.dispose();
    this.birds.dispose();
    this.smoke.dispose();
    this.fireworks.dispose();
  }
}

const FWD = new THREE.Vector3(0, 0, 1);
