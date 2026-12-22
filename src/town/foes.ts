/** Trouble in the town: the Humbug, the saucers, and people who "just have a quick question". */
import * as THREE from 'three';
import { createAlien, createElf, createHumbug, createMrsClaus, createUfo } from '../assets/cast';
import { createVisitor, type VisitorKind } from '../assets/tycoon';
import type { Animated } from '../core/model';
import { createReindeer } from '../assets/hero';
import { TOWN, catchReindeer, drawVisitor, earn, humbugGrab, loseElf, loseReindeer, type GameState, type PendingEvent, type TownState } from '../sim';
import type { PlayKit } from '../workshop';
import type { Agent } from '../workshop/crowd';
import type { Sfx } from '../audio';
import type { TownFx } from './fx';
import type { Hud, Label } from './hud';
import type { LineKey } from './lines';

export interface Host {
  kit: PlayKit;
  s: GameState;
  fx: TownFx;
  hud: Hud;
  /** Santa. */
  pos: THREE.Vector3;
  spot: { bench: THREE.Vector3; sleigh: THREE.Vector3 };
  route(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[];
  say(k: LineKey): void;
  sfx(n: Sfx, o?: { volume?: number; semis?: number }): void;
  popAt(p: THREE.Vector3, text: string, tone?: string): void;
  place(l: Label, p: THREE.Vector3, show: boolean): void;
  viewChanged(): void;
  offer(p: PendingEvent, from: Visitor): void;
}

export interface Foe {
  readonly kind: 'humbug' | 'ufo' | 'stray';
  /** What snowballs home in on. */
  aim: THREE.Vector3;
  /** False once he can no longer be hit. */
  live: boolean;
  /** The HUD line while he is around. */
  goal: string;
  urgent: boolean;
  hit(): void;
  /** Saved in the middle of it: write the state so that it starts over after a reload. */
  undo(w: TownState): void;
  /** False when gone for good. */
  update(dt: number, t: number): boolean;
  dispose(): void;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Walks a polyline on the ground. */
class Feet {
  path: THREE.Vector3[] = [];
  i = 1;
  yaw = 0;
  constructor(
    readonly root: THREE.Object3D,
    readonly pos: THREE.Vector3,
    private heightAt: (x: number, z: number) => number,
    private train: PlayKit['train'],
  ) {}
  go(path: THREE.Vector3[]) {
    this.path = path;
    this.i = 1;
  }
  get arrived() {
    return this.i >= this.path.length;
  }
  step(dt: number, speed: number) {
    let left = speed * dt;
    while (left > 0 && this.i < this.path.length) {
      const p = this.path[this.i];
      const dx = p.x - this.pos.x;
      const dz = p.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-3) this.yaw += wrap(Math.atan2(dx, dz) - this.yaw) * Math.min(1, dt * 11);
      if (d > left) {
        this.pos.x += (dx / d) * left;
        this.pos.z += (dz / d) * left;
        left = 0;
      } else {
        this.pos.set(p.x, 0, p.z);
        this.i++;
        left -= d;
      }
    }
    this.place();
  }
  private aside = new THREE.Vector2();
  place() {
    // nobody argues with the train
    const off = this.train?.push(this.pos.x, this.pos.z, 0.8);
    this.aside.x += ((off?.x ?? 0) - this.aside.x) * (off ? 0.3 : 0.08);
    this.aside.y += ((off?.z ?? 0) - this.aside.y) * (off ? 0.3 : 0.08);
    const x = this.pos.x + this.aside.x;
    const z = this.pos.z + this.aside.y;
    this.root.position.set(x, this.heightAt(x, z), z);
    this.root.rotation.y = this.yaw;
  }
}

/** Ways in: the gaps between the outer plots, and never from behind the camera. */
function wayIn(): THREE.Vector3 {
  const a = [0.12, 0.88, -0.12, -0.88, 0.38, 0.62][Math.floor(Math.random() * 6)] * Math.PI;
  return new THREE.Vector3(Math.cos(a) * 70, 0, Math.sin(a) * 70);
}

export class Humbug implements Foe {
  readonly kind = 'humbug' as const;
  aim = new THREE.Vector3();
  live = true;
  urgent = false;
  goal = 'The Humbug is after your gifts! Hit him!';
  private rig = createHumbug() as Animated<any>;
  private feet: Feet;
  private phase: 'in' | 'grab' | 'flee' | 'dizzy' = 'in';
  private timer = 0;
  private loot = 0;
  /** One hit does it in years 1 and 2, then two, then three. Running into him always does. */
  private hp: number;
  private stun = 0;
  private from: 'bench' | 'sleigh';
  private label: Label;

  constructor(private g: Host) {
    this.hp = Math.min(3, Math.ceil(g.s.year / 2));
    const w = g.s.town!;
    this.from = w.bench >= 4 || w.sleigh === 0 ? 'bench' : 'sleigh';
    const start = wayIn();
    this.rig.root.scale.setScalar(g.kit.charScale);
    g.kit.world.add(this.rig.root);
    this.feet = new Feet(this.rig.root, start, g.kit.heightAt, g.kit.train);
    const spot = g.spot[this.from];
    this.feet.go(g.route(start, spot));
    this.label = g.hud.label('count bad');
    g.say('humbugSeen');
    g.sfx('alarm', { volume: 0.5 });
  }

  hit() {
    if (!this.live) return;
    const { g } = this;
    if (--this.hp > 0) {
      // he has been to the gym since last Christmas
      this.stun = 0.55;
      g.sfx('hit', { semis: 3 });
      g.fx.burst(this.aim, 14, [0xffffff, 0xdfe9f5], { speed: 6, up: 6 });
      return;
    }
    this.live = false;
    this.phase = 'dizzy';
    this.timer = 1.5;
    g.sfx('hit');
    g.fx.burst(this.aim, 26, [0xffffff, 0xdfe9f5, 0x7dff8a], { speed: 8, up: 9 });
    const back = this.loot;
    for (let i = 0; i < back; i++)
      g.fx.fly('gift', this.aim, g.spot[this.from].clone().setY(2.5), { dur: 0.75, arc: 9, color: i, delay: i * 0.05, size: 0.95 });
    g.s.town![this.from] += back;
    this.loot = 0;
    earn(g.s, TOWN.humbugReward);
    g.popAt(this.aim, `+$${TOWN.humbugReward}`, 'good');
    g.sfx('cash');
    g.say('humbugHit');
  }

  undo(w: TownState) {
    w[this.from] += this.loot;
    w.schedule.unshift({ t: w.t, kind: 'humbug' });
  }

  update(dt: number, t: number) {
    const { g, feet } = this;
    this.stun -= dt;
    let pose = 'sneak';
    if (this.phase === 'in') {
      feet.step(dt, this.stun > 0 ? 2 : 8.6);
      if (feet.arrived) {
        this.phase = 'grab';
        this.timer = 1.25;
        this.urgent = true;
      }
    } else if (this.phase === 'grab') {
      pose = 'rage';
      this.timer -= dt;
      if (this.timer <= 0) {
        this.loot = humbugGrab(g.s, this.from);
        this.phase = 'flee';
        this.goal = this.loot ? `He's got ${this.loot} gifts! Get him!` : 'Get him!';
        feet.go(g.route(feet.pos, wayIn()));
        if (this.loot) {
          g.hud.redFlash();
          g.sfx('miss');
        }
      }
    } else if (this.phase === 'flee') {
      pose = 'steal';
      feet.step(dt, this.stun > 0 ? 2.5 : 10.6 + 0.4 * g.s.year);
      if (feet.arrived) {
        if (this.loot) {
          g.hud.shout('He got away', `${this.loot} gifts gone`, 'bad');
          g.say('humbugAway');
        }
        return false;
      }
    } else {
      pose = 'dizzy';
      this.timer -= dt;
      if (this.timer <= 0) {
        g.fx.burst(this.aim, 22, [0x7dff8a, 0x2f7a5a, 0xffffff], { speed: 6, up: 6, size: 0.4 });
        g.sfx('splat', { volume: 0.6 });
        return false;
      }
    }
    if (this.live && Math.hypot(feet.pos.x - g.pos.x, feet.pos.z - g.pos.z) < 3.1) {
      this.hp = 1;
      this.hit();
    }
    feet.place();
    this.rig.update(dt, t, { pose });
    this.aim.set(feet.pos.x, this.rig.root.position.y + 2.4, feet.pos.z);
    this.label.set(this.loot ? `-${this.loot}` : '');
    g.place(this.label, this.aim.clone().setY(this.aim.y + 3), this.loot > 0);
    return true;
  }

  dispose() {
    this.rig.root.removeFromParent();
    this.label.remove();
  }
}

const UFO_H = 11.5;
/** Elves a saucer already has its eye on: two saucers want two elves. */
const marked = new WeakSet<Agent>();

export class Saucer implements Foe {
  readonly kind = 'ufo' as const;
  aim = new THREE.Vector3();
  live = true;
  urgent = false;
  goal = 'Saucer! Knock it down before it takes the elf!';
  private rig = createUfo() as Animated<any>;
  private phase: 'in' | 'beam' | 'away' | 'down' = 'in';
  private t0 = 0;
  private hp = 3;
  private dmg = 0;
  private from: THREE.Vector3;
  private pos: THREE.Vector3;
  private label: Label;
  readonly hold: number;

  constructor(
    private g: Host,
    private elf: Agent,
  ) {
    marked.add(elf);
    const a = Math.random() * Math.PI * 2;
    this.from = new THREE.Vector3(Math.cos(a) * 95, 58, Math.sin(a) * 95);
    this.pos = this.from.clone();
    this.hold = Math.max(4.5, 8.2 - 0.6 * g.s.year);
    this.rig.root.scale.setScalar(1.25);
    g.kit.world.add(this.rig.root);
    this.label = g.hud.label('count');
    g.say('ufoSeen');
    g.sfx('ufo-beam', { volume: 0.7 });
  }

  static target(g: Host): Agent | null {
    const c = g.kit.crowd.agents.filter((a) => !a.leaving && a.lift === undefined && a.role === 'crafter' && !marked.has(a));
    // the one nearest to Santa: a fight he can see beats one he only hears about
    c.sort((a, b) => a.pos.distanceTo(g.pos) - b.pos.distanceTo(g.pos));
    return c.length > 1 ? c[0] : null;
  }

  hit() {
    if (!this.live) return;
    this.hp--;
    this.dmg = 1;
    this.g.fx.burst(this.aim, 16, [0xffffff, 0xdfe9f5, 0x7dff5a], { speed: 9, up: 5 });
    this.g.sfx('hit', { semis: (3 - this.hp) * 3 });
    if (this.hp > 0) return;
    this.live = false;
    this.phase = 'down';
    this.t0 = 0;
    const { g } = this;
    g.sfx('ufo-down');
    earn(g.s, TOWN.ufoReward);
    g.popAt(this.aim, `+$${TOWN.ufoReward}`, 'good');
    g.say('ufoDown');
  }

  undo(w: TownState) {
    w.schedule.unshift({ t: w.t, kind: 'ufo' });
  }

  update(dt: number, t: number) {
    const { g, elf } = this;
    this.t0 += dt;
    this.dmg = Math.max(0, this.dmg - dt * 3);
    const over = new THREE.Vector3(elf.pos.x, UFO_H, elf.pos.z);
    if (this.phase === 'in') {
      const k = Math.min(1, this.t0 / 2);
      this.pos.lerpVectors(this.from, over, 1 - Math.pow(1 - k, 3));
      if (k >= 1) {
        this.phase = 'beam';
        this.t0 = 0;
        this.urgent = true;
        elf.lift = 0;
        g.sfx('ufo-beam');
      }
    } else if (this.phase === 'beam') {
      this.pos.set(over.x + Math.sin(t * 2.1) * 0.5, UFO_H + Math.sin(t * 3) * 0.35, over.z);
      const k = Math.min(1, this.t0 / this.hold);
      elf.lift = k * k * (UFO_H - 4.5) + 0.8 * Math.min(1, this.t0 * 2);
      if (k >= 1) {
        this.phase = 'away';
        this.live = false;
        this.t0 = 0;
        this.from.copy(this.pos);
        g.kit.crowd.take(elf);
        if (loseElf(g.s)) {
          g.hud.shout('Abducted', 'One elf down', 'green');
          g.hud.redFlash();
          g.say('ufoAway');
          g.viewChanged();
        }
      }
    } else if (this.phase === 'away') {
      const k = this.t0 / 1.3;
      this.pos.set(this.from.x + k * k * 40, this.from.y + k * k * 70, this.from.z - k * k * 60);
      if (k >= 1) return false;
    } else {
      // coming down, and so is the elf
      if (elf.lift !== undefined) {
        elf.lift -= dt * 13;
        if (elf.lift <= 0) elf.lift = undefined;
      }
      this.pos.x += dt * 9;
      this.pos.y -= dt * (5 + this.t0 * 16);
      this.rig.root.rotation.z = -this.t0 * 1.1;
      this.rig.root.rotation.y += dt * 9;
      if (this.pos.y < 1.2) {
        g.fx.burst(this.pos.clone().setY(1), 60, [0x7dff5a, 0x8a94b8, 0xffffff, 0xffb14d], { speed: 14, up: 15, size: 0.55, life: 1.4 });
        g.kit.puff(this.pos.x, this.pos.z, 7);
        g.sfx('crash');
        elf.lift = undefined;
        return false;
      }
    }
    this.rig.root.position.copy(this.pos);
    this.rig.update(dt, t, { beam: this.phase === 'beam', hurt: Math.max((3 - this.hp) / 3, this.dmg * 0.6) });
    this.aim.copy(this.pos);
    this.label.set('♥'.repeat(Math.max(0, this.hp)));
    g.place(this.label, this.pos.clone().setY(this.pos.y + 4), this.live);
    return true;
  }

  dispose() {
    this.elf.lift = undefined;
    marked.delete(this.elf);
    this.rig.root.removeFromParent();
    this.label.remove();
  }
}

/** From year 2: a reindeer bolts, tours the town and leaves. Run into him, or snow him into submission. */
export class Stray implements Foe {
  readonly kind = 'stray' as const;
  aim = new THREE.Vector3();
  live = true;
  urgent = false;
  goal = 'A reindeer got out! Run into him to catch him!';
  private rig = createReindeer({ light: false }) as Animated<any>;
  private hush = () => {};
  private feet: Feet;
  private stops: THREE.Vector3[];
  private rest = 0;
  private hp = 3;
  private home = 0;
  /** A head start: nobody catches him in the stable door. */
  private head = 1.6;
  private label: Label;

  constructor(private g: Host) {
    this.rig.root.scale.setScalar(g.kit.charScale * 0.85);
    g.kit.world.add(this.rig.root);
    this.hush = g.kit.steam(this.rig.vents);
    this.feet = new Feet(this.rig.root, new THREE.Vector3(12, 0, -52), g.kit.heightAt, g.kit.train);
    const tour = [[13, -12], [-9, 14], [12, 24], [-14, 28], [20, -12], [2, 22]].sort(() => Math.random() - 0.5).slice(0, 4);
    // he bolts away from Santa, not past him
    tour.sort((a, b) => Math.hypot(b[0] - g.pos.x, b[1] - g.pos.z) - Math.hypot(a[0] - g.pos.x, a[1] - g.pos.z));
    this.stops = [...tour.map(([x, z]) => new THREE.Vector3(x, 0, z)), wayIn()];
    this.feet.go(g.route(this.feet.pos, this.stops.shift()!));
    this.label = g.hud.label('bang');
    this.label.set('!');
    g.say('strayLoose');
    g.sfx('alarm', { volume: 0.35 });
    g.viewChanged();
  }

  undo(w: TownState) {
    w.schedule.unshift({ t: w.t, kind: 'stray' });
  }

  hit() {
    // one snowball stops him for a moment; pelting him while he stands there does nothing more
    if (!this.live || this.rest > 0) return;
    this.rest = 1.5;
    this.g.sfx('hit', { semis: 5 });
    this.g.fx.burst(this.aim, 14, [0xffffff, 0xdfe9f5], { speed: 6, up: 6 });
    if (--this.hp <= 0) this.caught();
  }

  private caught() {
    const { g } = this;
    this.live = false;
    this.home = 1.1;
    catchReindeer(g.s);
    g.popAt(this.aim, 'Got him! +Spirit', 'spirit');
    g.sfx('spirit');
    g.fx.burst(this.aim, 26, [0xffc83d, 0x7df4ff, 0xffffff], { speed: 8, up: 10 });
    g.say('strayCaught');
  }

  update(dt: number, t: number) {
    const { g, feet } = this;
    let running = false;
    if (!this.live) {
      this.home -= dt;
      if (this.home <= 0) {
        g.kit.puff(feet.pos.x, feet.pos.z, 3);
        return false;
      }
    } else {
      this.head -= dt;
      if (this.head <= 0 && Math.hypot(feet.pos.x - g.pos.x, feet.pos.z - g.pos.z) < 3.2) this.caught();
      else if (this.rest > 0) this.rest -= dt;
      else if (feet.arrived) {
        const next = this.stops.shift();
        if (!next) {
          if (loseReindeer(g.s)) {
            g.hud.shout('Gone', 'One reindeer less', 'bad');
            g.say('strayGone');
          }
          return false;
        }
        // the last leg is the way out of town
        this.urgent = this.stops.length === 0;
        if (this.urgent) this.goal = 'He is leaving town! Stop him!';
        this.rest = this.urgent ? 0 : 1.1;
        feet.go(g.route(feet.pos, next));
      } else {
        running = true;
        feet.step(dt, 11);
      }
    }
    feet.place();
    this.rig.update(dt, t, running ? { gait: 'gallop', speed: 1 } : { gait: 'stand', speed: 0 });
    this.aim.set(feet.pos.x, this.rig.root.position.y + 2.4, feet.pos.z);
    g.place(this.label, this.aim.clone().setY(this.aim.y + 3.4), this.live);
    return true;
  }

  dispose() {
    this.hush();
    this.rig.root.removeFromParent();
    this.label.remove();
    this.g.viewChanged();
  }
}

/** Some things you hear from the family. By event id. */
const CAST: Record<string, { make: () => Animated<any>; wait: string }> = {
  'baba-receipts': { make: createMrsClaus, wait: 'point' },
  'alien-flyover': { make: createAlien, wait: 'point' },
  ...Object.fromEntries(['union-vote', 'burnout', 'side-hustle', 'elf-coin', 'elf-viral', 'lab-accident', 'poacher', 'informant'].map((id) => [id, { make: () => createElf({ seed: 77 }), wait: 'cheer' }])),
};
const LOOKS: [RegExp, VisitorKind][] = [
  [/audit|consult|tax|inspect|bank/, 'suit'],
  [/kol|viral|podcast|collab|stream/, 'kol'],
  [/law|court|class|sue|subpoena|served|equity/, 'lawyer'],
];
/** Where they stand and wait: the front of the plaza, off the main paths. */
const WAIT_AT: [number, number][] = [[-2.5, 33.6], [6, 33], [25, 24], [-27, 27]];

export class Visitor {
  private rig: Animated<any>;
  private feet: Feet;
  private label: Label;
  private wait = 42;
  private waitPose: string;
  private phase: 'in' | 'wait' | 'out' = 'in';
  asked = false;
  /** Seconds he still gets the goal line for himself. */
  calling = 14;
  readonly pos = new THREE.Vector3(3, 0, 80);

  static arrive(g: Host): Visitor | null {
    const p = drawVisitor(g.s);
    return p ? new Visitor(g, p) : null;
  }

  private constructor(
    private g: Host,
    readonly offerCard: PendingEvent,
  ) {
    const txt = `${offerCard.cardId} ${offerCard.title}`.toLowerCase();
    const look = LOOKS.find(([re]) => re.test(txt))?.[1] ?? 'hoodie';
    const own = CAST[offerCard.cardId];
    this.rig = (own ? own.make() : createVisitor(look)) as Animated<any>;
    this.waitPose = own?.wait ?? 'wave';
    if (offerCard.cardId === 'baba-receipts') g.kit.baba(false);
    this.rig.root.scale.setScalar(g.kit.charScale);
    g.kit.world.add(this.rig.root);
    this.feet = new Feet(this.rig.root, this.pos, g.kit.heightAt, g.kit.train);
    const at = WAIT_AT[Math.floor(Math.random() * WAIT_AT.length)];
    this.feet.go(g.route(this.pos, new THREE.Vector3(at[0], 0, at[1])));
    this.label = g.hud.label('bang');
    this.label.set('!');
  }

  get waiting() {
    return this.phase === 'wait' && !this.asked;
  }

  leave() {
    this.phase = 'out';
    this.feet.go(this.g.route(this.pos, new THREE.Vector3(3, 0, 80)));
  }

  update(dt: number, t: number) {
    const { g, feet } = this;
    if (this.phase !== 'wait') feet.step(dt, this.phase === 'out' ? 9 : 10);
    if (this.phase === 'in' && feet.arrived) {
      this.phase = 'wait';
      g.sfx('event', { volume: 0.6 });
    }
    if (this.phase === 'wait') {
      feet.yaw += wrap(Math.atan2(g.pos.x - this.pos.x, g.pos.z - this.pos.z) - feet.yaw) * Math.min(1, dt * 4);
      feet.place();
      this.wait -= dt;
      if (!this.asked && Math.hypot(g.pos.x - this.pos.x, g.pos.z - this.pos.z) < 5.2) {
        this.asked = true;
        g.offer(this.offerCard, this);
      } else if (this.wait <= 0) this.leave();
    }
    if (this.phase === 'out' && feet.arrived) return false;
    this.rig.update(dt, t, { pose: this.phase === 'wait' ? this.waitPose : 'walk' });
    g.place(this.label, new THREE.Vector3(this.pos.x, this.rig.root.position.y + 5.6 + Math.abs(Math.sin(t * 4)) * 0.5, this.pos.z), !this.asked && this.phase !== 'out');
    return true;
  }

  dispose() {
    this.g.kit.baba(true);
    this.rig.root.removeFromParent();
    this.label.remove();
  }
}
