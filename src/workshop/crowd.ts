/**
 * The elves: a readable crowd that stands for the whole headcount. Each elf is a small agent with
 * a path and a pose; a "brain" (the scene) tells it where to go next. Far and off-screen elves
 * animate at a lower rate to keep the cost flat however long the planning screens stay up.
 */
import * as THREE from 'three';
import type { Animated } from '../core/model';
import { createRng, type Rng } from '../core/rng';
import { ELF_ROLES, type ElfRole } from '../core/types';
import { createElf } from '../assets/cast';
import type { Emote } from './emotes';

export type ElfPose = 'idle' | 'walk' | 'work' | 'strike' | 'cheer';

export interface Goal {
  /** Where to stand. */
  pos: THREE.Vector3;
  /** Facing when arrived (radians, 0 = +Z). */
  yaw: number;
  pose: ElfPose;
  /** Seconds to stay; Infinity = until re-planned. */
  stay: number;
  /** Walk speed multiplier (raid = run). */
  hurry?: number;
}

export interface Agent {
  id: number;
  role: ElfRole;
  model: Animated<{ pose: ElfPose }>;
  pos: THREE.Vector3;
  yaw: number;
  path: THREE.Vector3[];
  pathI: number;
  goal: Goal | null;
  timer: number;
  speed: number;
  pose: ElfPose;
  /** Animation accumulator for low-rate updates. */
  animDt: number;
  /** Walking off to the gate to be removed. */
  leaving: boolean;
  /** Index among agents (stable slot number for crowd formations). */
  slot: number;
  rng: Rng;
  /** Someone else moves this elf (a saucer's beam): height above the ground, metres. */
  lift?: number;
  /** Jumping out of Santa's way: sideways offset, and how long until it is over. */
  dodge?: { x: number; z: number; t: number };
  /** Stepping aside for the train. */
  aside?: { x: number; z: number };
  /** Showing Santa a face, seconds left; and how long until he will bother again. */
  greet: number;
  rest: number;
  /** Seconds of plain joy (something was built). */
  joy: number;
  /** Metres since the last footprint; the sign says which foot. */
  gait: number;
  foot: 1 | -1;
}

/** What crosses the mind of each trade while it works. */
const THOUGHTS: Record<ElfRole, Emote[]> = {
  crafter: ['note', 'coffee', 'sleep', 'idea'],
  quant: ['money', 'idea', 'coffee'],
  snitch: ['alert', 'idea', 'money'],
  handler: ['heart', 'note', 'coffee'],
  fixer: ['money', 'angry', 'sleep'],
  accountant: ['money', 'coffee', 'sleep'],
};

export interface CrowdBrain {
  /** Pick the next goal for an agent that finished its current one (or needs a new plan). */
  next(a: Agent): Goal;
  route(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[];
  heightAt(x: number, z: number): number;
  spawnPoint(): THREE.Vector3;
}

const tmp = new THREE.Vector3();
const frustum = new THREE.Frustum();
const projView = new THREE.Matrix4();
const sphere = new THREE.Sphere(new THREE.Vector3(), 2);

/** Representative headcount: at most `cap` elves, each role keeps at least one if it has any. */
export function representative(counts: Partial<Record<ElfRole, number>>, cap: number): Record<ElfRole, number> {
  const out = Object.fromEntries(ELF_ROLES.map((r) => [r, 0])) as Record<ElfRole, number>;
  const total = ELF_ROLES.reduce((s, r) => s + Math.max(0, Math.floor(counts[r] ?? 0)), 0);
  if (total <= cap) {
    for (const r of ELF_ROLES) out[r] = Math.max(0, Math.floor(counts[r] ?? 0));
    return out;
  }
  const exact = ELF_ROLES.map((r) => ((counts[r] ?? 0) * cap) / total);
  let used = 0;
  ELF_ROLES.forEach((r, i) => {
    out[r] = (counts[r] ?? 0) > 0 ? Math.max(1, Math.floor(exact[i])) : 0;
    used += out[r];
  });
  // hand out what is left by largest remainder
  const order = ELF_ROLES.map((r, i) => ({ r, f: exact[i] - Math.floor(exact[i]) })).sort((a, b) => b.f - a.f);
  for (let k = 0; used < cap && k < order.length * 2; k++) {
    const r = order[k % order.length].r;
    if ((counts[r] ?? 0) > out[r]) {
      out[r]++;
      used++;
    }
  }
  return out;
}

export class Crowd {
  readonly root = new THREE.Group();
  agents: Agent[] = [];
  private nextId = 1;
  private frame = 0;
  private think = 1;
  /** Santa on foot: heads turn, and nobody wants to be run over. */
  hero: { pos: THREE.Vector3; speed: number; vel: THREE.Vector2 } | null = null;
  /** An elf has something on his mind (the scene draws it over his head). */
  onEmote: ((a: Agent, e: Emote) => void) | null = null;
  /** The way off the track for somebody at (x, z), or null when no train is there. */
  keepOff: ((x: number, z: number) => { x: number; z: number } | null) | null = null;
  /** A boot came down (left and right in turn). */
  onStep: ((x: number, z: number, yaw: number) => void) | null = null;
  /** Elves cast shadows (only on the high tier: they are tiny on screen and cost two cascades each). */
  shadows = true;

  constructor(
    private brain: CrowdBrain,
    readonly scale: number,
  ) {
    this.root.name = 'elves';
  }

  /** Match the on-screen elves to the wanted count per role. `instant` places them without arriving. */
  sync(want: Record<ElfRole, number>, instant: boolean): void {
    for (const role of ELF_ROLES) {
      const mine = this.agents.filter((a) => a.role === role && !a.leaving);
      const n = want[role] ?? 0;
      if (mine.length < n) for (let i = mine.length; i < n; i++) this.add(role, i, instant);
      else if (mine.length > n) {
        for (const a of mine.slice(n)) {
          if (instant) this.remove(a);
          else this.leave(a);
        }
      }
    }
    this.agents.forEach((a, i) => (a.slot = i));
  }

  private add(role: ElfRole, index: number, instant: boolean): void {
    const id = this.nextId++;
    const rng = createRng(id * 7919 + ELF_ROLES.indexOf(role) * 131);
    // a handful of looks per role (templates are cached per role+seed in the cast kit)
    const seed = ELF_ROLES.indexOf(role) * 10 + 1 + (index % 5);
    const model = createElf({ role, seed }) as Animated<{ pose: ElfPose }>;
    const s = this.scale * rng.range(0.92, 1.08);
    model.root.scale.setScalar(s);
    if (!this.shadows) model.root.traverse((o) => (o.castShadow = false));
    const a: Agent = {
      id,
      role,
      model,
      pos: new THREE.Vector3(),
      yaw: 0,
      path: [],
      pathI: 0,
      goal: null,
      timer: 0,
      speed: rng.range(2.1, 2.7) * (this.scale / 1.6),
      pose: 'idle',
      animDt: 0,
      leaving: false,
      slot: this.agents.length,
      rng,
      greet: 0,
      rest: rng.range(0, 6),
      joy: 0,
      gait: 0,
      foot: 1,
    };
    this.agents.push(a);
    this.root.add(model.root);
    if (instant) {
      const g = this.brain.next(a);
      // start somewhere along the way to the first goal, or already there
      if (rng.chance(0.55)) {
        a.pos.copy(g.pos);
        this.arrive(a, g);
        a.timer = rng.range(0, Math.min(g.stay, 12));
      } else {
        const from = this.brain.next(a).pos;
        a.pos.copy(from);
        this.go(a, g);
        // skip ahead a random distance
        let skip = rng.range(0, 30);
        while (skip > 0 && a.pathI < a.path.length) {
          const p = a.path[a.pathI];
          const d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z);
          if (d > skip) {
            a.pos.x += ((p.x - a.pos.x) / d) * skip;
            a.pos.z += ((p.z - a.pos.z) / d) * skip;
            skip = 0;
          } else {
            a.pos.copy(p);
            a.pathI++;
            skip -= d;
          }
        }
      }
    } else {
      a.pos.copy(this.brain.spawnPoint());
      a.pos.x += rng.range(-2, 2);
      this.go(a, this.brain.next(a));
    }
    this.place(a);
  }

  private leave(a: Agent): void {
    a.leaving = true;
    this.go(a, { pos: this.brain.spawnPoint(), yaw: 0, pose: 'idle', stay: 0 });
  }

  /** This very elf is gone (a saucer took him). */
  take(a: Agent): void {
    if (this.agents.includes(a)) this.remove(a);
  }

  private remove(a: Agent): void {
    this.root.remove(a.model.root);
    this.agents.splice(this.agents.indexOf(a), 1);
  }

  /** Send an agent towards a goal along the walk network. */
  go(a: Agent, g: Goal): void {
    a.goal = g;
    a.path = this.brain.route(a.pos, g.pos);
    a.pathI = 1;
    a.pose = 'walk';
  }

  private arrive(a: Agent, g: Goal): void {
    a.path = [];
    a.pose = g.pose;
    a.timer = g.stay;
    a.goal = g;
  }

  /** Everyone drops what they are doing and re-plans (mood change). */
  replan(): void {
    for (const a of this.agents) if (!a.leaving) this.go(a, this.brain.next(a));
  }

  private place(a: Agent): void {
    let { x, z } = a.pos;
    let hop = 0;
    if (a.dodge) {
      const k = Math.sin(Math.min(1, a.dodge.t / 0.9) * Math.PI);
      x += a.dodge.x * k;
      z += a.dodge.z * k;
      hop = Math.abs(Math.sin((a.dodge.t / 0.9) * Math.PI * 2)) * 0.9;
    }
    const off = this.keepOff?.(x, z);
    if (off || a.aside) {
      const w = (a.aside ??= { x: 0, z: 0 });
      const k = off ? 0.3 : 0.06;
      w.x += ((off?.x ?? 0) * 1.15 - w.x) * k;
      w.z += ((off?.z ?? 0) * 1.15 - w.z) * k;
      if (!off && Math.hypot(w.x, w.z) < 0.03) a.aside = undefined;
      x += w.x;
      z += w.z;
    }
    a.model.root.position.set(x, this.brain.heightAt(x, z) + hop, z);
    a.model.root.rotation.y = a.yaw;
  }

  /** Something good happened there: whoever is near stops and cheers. */
  cheer(at: { x: number; z: number }, r: number, seconds: number): void {
    for (const a of this.agents) {
      if (a.leaving || Math.hypot(a.pos.x - at.x, a.pos.z - at.z) > r) continue;
      a.joy = seconds * a.rng.range(0.6, 1.1);
      if (a.rng.chance(0.5)) this.onEmote?.(a, a.rng.chance(0.6) ? 'heart' : 'note');
    }
  }

  /** The boss is coming. Look up; if he is about to run you over, jump. */
  private notice(a: Agent, dt: number, mood: boolean): void {
    a.rest -= dt;
    if (a.dodge && (a.dodge.t += dt) >= 0.9) a.dodge = undefined;
    if (a.greet > 0) a.greet -= dt;
    const h = this.hero;
    if (!h || !mood) return;
    const dx = a.pos.x - h.pos.x;
    const dz = a.pos.z - h.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 9) return;
    if (h.speed > 6 && d < 4.4 && !a.dodge) {
      const ahead = (dx * h.vel.x + dz * h.vel.y) / (d * h.speed || 1);
      if (ahead > 0.55) {
        // to whichever side he is already on
        const side = Math.sign(dx * h.vel.y - dz * h.vel.x) || 1;
        const k = (2.1 * side) / h.speed;
        a.dodge = { x: h.vel.y * k, z: -h.vel.x * k, t: 0 };
        if (a.rest < 4) {
          a.rest = 9;
          this.onEmote?.(a, a.rng.chance(0.75) ? 'alert' : 'angry');
        }
        return;
      }
    }
    if (a.rest <= 0 && d < 7.5 && a.goal && a.pathI >= a.path.length && a.pose !== 'strike') {
      a.rest = a.rng.range(10, 22);
      a.greet = 1.5;
      if (a.rng.chance(0.6)) this.onEmote?.(a, a.rng.chance(0.7) ? 'heart' : 'note');
    }
  }

  update(dt: number, t: number, camera: THREE.Camera): void {
    this.frame++;
    projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projView);
    const camPos = camera.position;
    // now and then somebody near the camera has a thought
    if ((this.think -= dt) <= 0 && this.agents.length) {
      this.think = 2.6 / Math.min(4, 1 + this.agents.length / 8);
      const a = this.agents[Math.floor(Math.random() * this.agents.length)];
      if (!a.leaving && a.greet <= 0 && a.model.root.position.distanceTo(camPos) < 75) {
        const strike = a.pose === 'strike';
        if (strike || a.pose === 'work' || a.pose === 'idle') this.onEmote?.(a, strike ? 'angry' : a.pose === 'cheer' ? 'note' : THOUGHTS[a.role][Math.floor(Math.random() * THOUGHTS[a.role].length)]);
      }
    }
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i];
      // --- movement
      this.notice(a, dt, a.goal?.stay !== Infinity);
      if (a.joy > 0 && a.lift === undefined) {
        a.joy -= dt;
        this.place(a);
        a.model.update(dt, t, { pose: 'cheer' });
        continue;
      }
      if (a.lift !== undefined) {
        this.place(a);
        a.model.root.position.y += a.lift;
        a.yaw += dt * 5;
        a.model.update(dt, t, { pose: 'cheer' });
        continue;
      }
      if (a.path.length && a.pathI < a.path.length) {
        let step = a.speed * (a.goal?.hurry ?? 1) * dt;
        a.gait += step;
        if (a.gait > 1.15) {
          a.gait = 0;
          a.foot = a.foot === 1 ? -1 : 1;
          this.onStep?.(a.pos.x + Math.cos(a.yaw) * 0.32 * a.foot, a.pos.z - Math.sin(a.yaw) * 0.32 * a.foot, a.yaw);
        }
        while (step > 0 && a.pathI < a.path.length) {
          const p = a.path[a.pathI];
          const dx = p.x - a.pos.x;
          const dz = p.z - a.pos.z;
          const d = Math.hypot(dx, dz);
          if (d > 1e-3) turn(a, Math.atan2(dx, dz), dt * 8);
          if (d > step) {
            a.pos.x += (dx / d) * step;
            a.pos.z += (dz / d) * step;
            step = 0;
          } else {
            a.pos.x = p.x;
            a.pos.z = p.z;
            a.pathI++;
            step -= d;
          }
        }
        if (a.pathI >= a.path.length) {
          if (a.leaving) {
            this.remove(a);
            continue;
          }
          if (a.goal) this.arrive(a, a.goal);
        }
      } else if (a.goal) {
        turn(a, a.greet > 0 && this.hero ? Math.atan2(this.hero.pos.x - a.pos.x, this.hero.pos.z - a.pos.z) : a.goal.yaw, dt * (a.greet > 0 ? 9 : 3));
        a.timer -= dt;
        if (a.timer <= 0) this.go(a, this.brain.next(a));
      }
      this.place(a);
      // --- animation at a rate that depends on how much of the screen the elf covers
      a.animDt += dt;
      sphere.center.copy(a.model.root.position);
      sphere.radius = 1.5 * this.scale;
      let every = 1;
      if (!frustum.intersectsSphere(sphere)) every = 8;
      else {
        const d = tmp.copy(a.model.root.position).sub(camPos).length();
        every = d < 60 ? 1 : d < 110 ? 2 : 3;
      }
      if ((this.frame + a.id) % every === 0) {
        a.model.update(a.animDt, t, { pose: a.greet > 0 ? 'cheer' : a.pose });
        a.animDt = 0;
      }
    }
  }

  dispose(): void {
    for (const a of this.agents) this.root.remove(a.model.root);
    this.agents = [];
  }
}

function turn(a: Agent, target: number, k: number): void {
  let d = target - a.yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  a.yaw += d * Math.min(1, k);
}
