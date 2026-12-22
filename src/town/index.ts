/**
 * The playable town (docs/TOWN.md): you are Santa, you walk, you stand on things, things get built.
 * Owns a working copy of the GameState that the live rules in src/sim/town.ts mutate every frame;
 * the shell gets a clone every few seconds (autosave) and at the end of the year.
 */
import * as THREE from 'three';
import { createSanta } from '../assets/hero';
import { lifeSignals } from '../assets/life';
import { createCashPile } from '../assets/tycoon';
import type { Sfx } from '../audio';
import type { Animated } from '../core/model';
import {
  PAD_AT,
  WORKSHOP_UPGRADE_AT,
  BENCH, BENCH_YAW, FIRST_CASH, REACH, SANTA_SPEED, SLEIGH, SLEIGH_YAW, START, TOWN, TOWN_YEAR_SEC, VAN, VAN_YAW,
  answerVisitor, benchCap, carryCap, earn, grabGifts, nobodyWorks, ownHands, padAt, payPad, paydayIn, refreshVisitor, sellGift, sellPrice, sleighTarget, stashGift, tickTown, townPads, wageBill,
  type GameState, type Pad, type PadId, type PendingEvent, type TownEvent, type TownTrouble,
} from '../sim';
import type { Counter } from '../ui/counters';
import { h } from '../ui/dom';
import { visitorCard } from '../ui/event';
import type { PlayDriver, PlayKit, WorkshopScene } from '../workshop';
import { Humbug, Saucer, Stray, Visitor, type Foe, type Host } from './foes';
import { PadView, TownFx, createArrows, type PadTone } from './fx';
import { seeThrough } from './ghost';
import { Hud, type Label } from './hud';
import { line, type LineKey } from './lines';
import { Porters } from './porters';
import type { TownProps } from './props';
import { viewOf } from './view';

export interface TownOptions {
  scene: WorkshopScene;
  props: TownProps;
  /** Cloned: the play layer mutates its own copy. */
  state: GameState;
  /** Autosave point. */
  commit(s: GameState): void;
  /** The year is over (letters) or the run is (game over). */
  finish(s: GameState): void;
  sfx(n: Sfx, o?: { volume?: number; semis?: number }): void;
  menu(): void;
}

/** Said once per player, the first time it matters (docs/TOWN.md). At most nine words. */
const NEWS: { id: 'heat' | 'spirit' | 'payday' | 'target'; at: Counter; text(s: GameState): string }[] = [
  { id: 'payday', at: 'bags', text: () => 'Payday. Your elves want wages every month.' },
  { id: 'heat', at: 'heat', text: () => 'The van makes Heat. At 100 you are arrested.' },
  { id: 'spirit', at: 'spirit', text: () => 'Saved gifts make Spirit: magic for the Night.' },
  { id: 'target', at: 'gifts', text: (s) => `Pack ${sleighTarget(s).sure ? '' : 'about '}${sleighTarget(s).n} gifts before December.` },
];
const NEWS_KEY = 'santa-mode.told';

interface Goal {
  text: string;
  tone?: 'bad' | 'good';
  at: THREE.Vector3 | null;
  high?: number;
  /** The visitor's turn. */
  call?: boolean;
}

/** Thumb travel for a full step, px. */
const STICK = 48;
const V = (p: readonly [number, number], y = 0) => new THREE.Vector3(p[0], y, p[1]);
/** The spot in front of a prop, `d` metres out. */
const before = (p: readonly [number, number], yaw: number, d: number) => new THREE.Vector3(p[0] + Math.sin(yaw) * d, 0, p[1] + Math.cos(yaw) * d);
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const STEP = new THREE.Vector3();
const TREE_R = 6.9;
const BODY = 1.05;
/** Camera height angle, radians. */
const PITCH = 0.67;
/** Camera distance, metres. Close enough that a face is a face. */
const DIST = 36.5;
const EDGE = 82;
const GOAL_VERB: Partial<Record<string, string>> = {
  'hire:crafter': 'Hire another elf',
  'hire:handler': 'Hire a hauler. He carries for you',
  'hire:snitch': 'Hire a snitch',
  reindeer: 'Buy a reindeer',
  sack: 'Buy a bigger sack',
  sleigh: 'Pimp the sleigh',
  bribe: 'Bribe somebody. Heat is too high',
  candy: 'Strike! Buy them candy',
};
const SHOUT: Record<string, string> = {
  workshop: 'The Workshop is open',
  barracks: 'The elf house is up',
  stable: 'The Stable is up',
  mailroom: 'The Mailroom is up',
  lounge: 'The bar is open',
  backroom: 'The Back Room is... open',
  vault: 'The Vault is locked',
  lab: 'The Lab is humming',
};

export class TownPlay implements PlayDriver, Host {
  readonly kit: PlayKit;
  readonly s: GameState;
  readonly fx = new TownFx();
  readonly hud = new Hud();
  readonly pos = V(START);
  readonly focus = V(START);
  /** The Pole has one long day a year: dark in January, midnight sun in June, dark again by November. */
  dawn = 0;
  /** 0 = 1 January .. 12 = 31 December. */
  month = 0;
  readonly hero: { pos: THREE.Vector3; speed: number; vel: THREE.Vector2 };
  alarm: THREE.Vector3 | null = null;
  readonly spot: Host['spot'] & { van: THREE.Vector3 };
  /** Follows the gold arrow by itself (tests, screenshots). */
  auto = false;
  /** Runs the whole thing faster (tests). */
  rate = 1;

  private santa!: Animated<any>;
  private bad = false;
  private vel = new THREE.Vector2();
  private yaw = Math.PI;
  private path: THREE.Vector3[] = [];
  private pathI = 0;
  private stuck = 0;
  private keys = new Set<string>();
  private pointer: { x: number; y: number; t: number; held: boolean } | null = null;
  /** The thumb on the walking stick. */
  private stick: { id: number; x0: number; y0: number; x: number; y: number; t: number; far: number } | null = null;
  /** Size of the picture. Asking the page for it many times a frame makes it lay itself out every time. */
  private view = { w: 1, h: 1 };
  private solids: ReturnType<PlayKit['solids']> = [];
  /** Small things to slip round; nothing that stands where he has to stand. */
  private posts: { x: number; z: number; r: number }[] = [];
  private postsSeen: PlayKit['posts'] = [];
  /** How many of the solids are buildings; the rest are the things he deals with (van, sleigh, bench). */
  private houses = 0;
  /** What he is leaning on: outward normal, and which way round he goes. */
  private wall: { nx: number; nz: number; side: number; t: number; house: boolean } | null = null;
  private zoom = 1;
  private pitch = PITCH;
  private camFrom: { position: THREE.Vector3; target: THREE.Vector3 } | null;
  private camT = 0;
  private shake = 0;
  private look = V(START);
  private lean = new THREE.Vector2();
  private back = 0;

  private pads = new Map<PadId, { pad: Pad; view: PadView; at: THREE.Vector3 }>();
  private padClock = 0;
  private onPad: PadId | null = null;
  private dwell = 0;
  /** Just bought something here: no loose change goes into the next one until he has stepped off. */
  private sated: THREE.Vector3 | null = null;
  /** The pad that was paid off last. */
  private lastBought: PadId | null = null;
  /** The pad that has already said why it is not taking his money. */
  private toldNo: PadId | null = null;
  /** Santa is making gifts himself, because nobody else will. */
  private working = false;
  private enough = true;
  private coinClock = 0;
  private coinN = 0;
  private sellPad: PadView;
  private savePad: PadView;
  private arrows = createArrows();
  private cash: THREE.Object3D | null = null;

  private inFlight = 0;
  private hopClock = 0;
  private hops = 0;
  private lastHop = 0;
  private earnedPop = 0;
  private sway = new THREE.Vector2();
  private porters: Porters;

  private foes: Foe[] = [];
  private visitor: Visitor | null = null;
  private card: { el: HTMLElement; key(e: KeyboardEvent): boolean } | null = null;
  private balls: { pos: THREE.Vector3; foe: Foe | null; to: THREE.Vector3; t: number }[] = [];
  private throwT = -1;
  private pendingThrow: Foe | null | undefined;
  private cooldown = 0;
  private thrown = 0;

  /** What he has been told already, what is waiting to be said, and what is up now. */
  private told = new Set<string>();
  private due1st = new Set<string>();
  private telling: { id: string; t: number } | null = null;
  private was = { spirit: 0, heat: 0 };
  private played = 0;
  private hush = 0;

  private paused = false;
  private over = 0;
  private saveClock = 0;
  private idle = 0;
  private walked = 0;
  private stride = 0;
  private foot = 1;
  private raidT = 0;
  private benchRamp = 0;
  private viewDirty = true;
  private firstView = true;
  private signs: { van: Label; sleigh: Label; bench: Label; tip: Label };
  private off: (() => void)[] = [];
  private ray = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(private o: TownOptions) {
    this.kit = o.scene.kit;
    this.hero = { pos: this.pos, speed: 0, vel: this.vel };
    this.s = structuredClone(o.state);
    this.was = { spirit: this.s.spirit, heat: this.s.heat };
    try {
      this.told = new Set(JSON.parse(localStorage.getItem(NEWS_KEY) ?? '[]') as string[]);
    } catch {
      /* private mode: told again next time */
    }
    this.spot = { bench: before(BENCH, BENCH_YAW, 4.4), sleigh: before(SLEIGH, SLEIGH_YAW, 5.9), van: before(VAN, VAN_YAW, 6.9) };
    this.camFrom = this.kit.cameraPose();
    const { world } = this.kit;
    world.add(this.fx.root, ...this.arrows.root);
    this.makeSanta();
    this.porters = new Porters(this.kit, this.spot.bench.clone().add(new THREE.Vector3(3.2, 0, 1)), this.spot.sleigh.clone().add(new THREE.Vector3(-3.4, 0, 0.5)));
    this.sellPad = this.dropPad(this.spot.van);
    this.savePad = this.dropPad(this.spot.sleigh);
    this.signs = { van: this.hud.label('sign red'), sleigh: this.hud.label('sign gold'), bench: this.hud.label('count'), tip: this.hud.label('tip') };
    if (this.s.town!.guide === 0) {
      this.cash = createCashPile(2);
      this.cash.scale.setScalar(this.kit.charScale);
      this.cash.position.copy(this.groundAt(V(FIRST_CASH)));
      world.add(this.cash);
    }
    lifeSignals.bark = (volume) => this.sfx('bark', { volume });
    this.kit.fireworks.onBurst = () => this.sfx('firework', { volume: 0.55 });
    this.listen();
    this.viewChanged();
    this.syncSolids();
    this.opening();
  }

  private syncSolids() {
    const houses = this.kit.solids();
    this.houses = houses.length;
    this.solids = [...houses, ...this.o.props.solids()];
    const stand = [...Object.values(PAD_AT), WORKSHOP_UPGRADE_AT, [this.spot.bench.x, this.spot.bench.z], [this.spot.sleigh.x, this.spot.sleigh.z], [this.spot.van.x, this.spot.van.z]];
    this.postsSeen = this.kit.posts;
    this.posts = this.postsSeen.filter((o) => stand.every(([x, z]) => Math.hypot(o.x - x, o.z - z) > o.r + 2.4));
  }

  get el() {
    return this.hud.el;
  }

  private opening() {
    const w = this.s.town!;
    if (w.guide === 0) {
      this.hud.shout('You are Santa', 'And you are broke. Grab that cash!', '', 2600);
      this.hud.hint('move');
    } else if (w.t < 1 && this.s.year > 1) this.hud.shout(`Year ${this.s.year}`, 'Christmas is eleven months away. Move.', '', 2600);
  }

  // ---------------------------------------------------------------- input

  private listen() {
    const on = <T extends Event>(el: EventTarget, type: string, fn: (e: T) => void, opts?: AddEventListenerOptions) => {
      el.addEventListener(type, fn as EventListener, opts);
      this.off.push(() => el.removeEventListener(type, fn as EventListener, opts));
    };
    const { canvas, container } = this.kit;
    const measure = () => (this.view = { w: container.clientWidth || 1, h: container.clientHeight || 1 });
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(container);
    this.off.push(() => sizes.disconnect());
    canvas.style.touchAction = 'none';
    on<KeyboardEvent>(window, 'keyup', (e) => this.keys.delete(e.code));
    on(window, 'blur', () => {
      this.keys.clear();
      if (this.pointer) this.pointer.held = false;
      this.letGo();
    });
    on<PointerEvent>(canvas, 'pointerdown', (e) => {
      if (this.frozen || e.button > 0) return;
      if (e.pointerType !== 'mouse' && !this.stick && this.underThumb(e.clientX, e.clientY)) {
        this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), far: 0 };
        this.hud.stickTo(this.stick);
        return;
      }
      const over = this.hud.over(e.clientX, e.clientY);
      if (over) {
        // the line that says what is next is a button too; the counters are glass
        const at = over === 'goal' ? this.goal().at : this.behind(e.clientX, e.clientY);
        if (at) this.walkTo(this.snap(at));
        return;
      }
      this.pointer = { x: e.clientX, y: e.clientY, t: performance.now(), held: true };
      this.tap(e.clientX, e.clientY);
    });
    on<PointerEvent>(window, 'pointermove', (e) => {
      const s = this.stick;
      if (s && e.pointerId === s.id) {
        s.x = e.clientX;
        s.y = e.clientY;
        const d = Math.hypot(s.x - s.x0, s.y - s.y0);
        s.far = Math.max(s.far, d);
        // it follows a long drag, so turning round always answers at once
        if (d > STICK * 1.3) {
          const k = (d - STICK * 1.3) / d;
          s.x0 += (s.x - s.x0) * k;
          s.y0 += (s.y - s.y0) * k;
        }
        this.hud.stickTo(s);
        return;
      }
      if (this.pointer?.held) {
        this.pointer.x = e.clientX;
        this.pointer.y = e.clientY;
      }
    });
    const up = (e: PointerEvent) => {
      const s = this.stick;
      if (s && e.pointerId === s.id) {
        this.letGo();
        // a quick tap there is still a tap
        if (e.type === 'pointerup' && s.far < 12 && performance.now() - s.t < 240 && !this.frozen) this.tap(s.x, s.y);
        return;
      }
      if (!this.pointer) return;
      // a long hold steers; letting go stops him there
      if (performance.now() - this.pointer.t > 240) this.path = [];
      this.pointer = null;
    };
    on(window, 'pointerup', up);
    on(window, 'pointercancel', up);
    on<WheelEvent>(canvas, 'wheel', (e) => {
      this.zoom = Math.max(0.6, Math.min(1.7, this.zoom * Math.exp(e.deltaY * 0.0011)));
    }, { passive: true });
    on(this.hud.throwBtn, 'pointerdown', (e) => {
      e.preventDefault();
      this.throwBall();
    });
    on(this.hud.menuBtn, 'click', () => this.o.menu());
  }

  /** The corner that belongs to the left thumb. */
  private underThumb(x: number, y: number) {
    const r = this.kit.canvas.getBoundingClientRect();
    return x - r.left < Math.min(300, r.width * 0.46) && r.bottom - y < Math.min(300, r.height * 0.6);
  }
  private letGo() {
    if (!this.stick) return;
    this.stick = null;
    this.hud.stickTo(null);
  }

  /** Keydown, handed over by the shell. True when it was ours. */
  key(e: KeyboardEvent): boolean {
    if (this.card) return this.card.key(e);
    if (this.paused || e.ctrlKey || e.metaKey || e.altKey) return false;
    if (/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)) {
      this.keys.add(e.code);
      return true;
    }
    if (e.code === 'Space' || e.code === 'KeyF') {
      if (!e.repeat) this.throwBall();
      return true;
    }
    return false;
  }

  private get frozen() {
    return this.paused || !!this.card || this.over > 0;
  }

  setPaused(p: boolean) {
    this.paused = p;
    this.keys.clear();
    this.pointer = null;
    this.letGo();
  }

  private groundUnder(x: number, y: number): THREE.Vector3 | null {
    const r = this.kit.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.kit.stage.camera);
    const out = new THREE.Vector3();
    return this.ray.ray.intersectPlane(this.ground, out) ? out : null;
  }

  private tap(x: number, y: number) {
    const g = this.groundUnder(x, y);
    const near = this.foes.filter((f) => f.live).map((f) => ({ f, d: this.ray.ray.distanceToPoint(f.aim) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 4.6) {
      this.pointer = null;
      this.throwBall(near.f);
      return;
    }
    if (!g) return;
    const to = this.outside(this.snap(g));
    // clicking the pad he stands on means "another one"
    if (this.sated && flat(to, this.sated) < 1) this.sated = null;
    this.walkTo(to);
  }

  /** A click on the counters: is something worth walking to standing right behind them? */
  private behind(x: number, y: number): THREE.Vector3 | null {
    const g = this.groundUnder(x, y);
    if (g) {
      const p = this.snap(g);
      if (p !== g) return p;
    }
    const at = this.goal().at;
    if (!at) return null;
    const hid = [0, 3, 6].some((up) => {
      const q = this.screen(at.clone().setY(at.y + up));
      return this.hud.over(q.x, q.y) === 'hud';
    });
    return hid ? at : null;
  }

  /** A click on a building means its front. */
  private outside(p: THREE.Vector3): THREE.Vector3 {
    for (let i = 0; i < this.houses; i++) {
      const b = this.solids[i];
      const c = Math.cos(b.yaw);
      const s = Math.sin(b.yaw);
      const ox = p.x - b.x;
      const oz = p.z - b.z;
      if (Math.abs(ox * c - oz * s) < b.hw + BODY && Math.abs(ox * s + oz * c) < b.hd + BODY) return before([b.x, b.z], b.yaw, b.hd + 2.4);
    }
    return p;
  }

  /** A click near something means that something. */
  private snap(g: THREE.Vector3): THREE.Vector3 {
    let best = g;
    let bestD = 4.4;
    const consider = (p: THREE.Vector3, bonus = 0) => {
      const d = flat(p, g) - bonus;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    };
    for (const p of this.pads.values()) consider(p.at);
    consider(this.spot.van);
    consider(V(VAN), 1.5);
    consider(this.spot.sleigh);
    consider(V(SLEIGH), 1.5);
    if (this.s.buildings.workshop > 0) {
      consider(this.spot.bench);
      consider(V(BENCH), 1);
    }
    if (this.visitor?.waiting) consider(this.visitor.pos, 1);
    if (best.x === VAN[0] && best.z === VAN[1]) best = this.spot.van;
    if (best.x === SLEIGH[0] && best.z === SLEIGH[1]) best = this.spot.sleigh;
    if (best.x === BENCH[0] && best.z === BENCH[1]) best = this.spot.bench;
    return best;
  }

  walkTo(p: THREE.Vector3) {
    this.path = this.kit.route(this.pos.clone().setY(0), p.clone().setY(0));
    this.pathI = 1;
    this.stuck = 0;
  }

  // ---------------------------------------------------------------- host helpers

  route = (a: THREE.Vector3, b: THREE.Vector3) => this.kit.route(a.clone().setY(0), b.clone().setY(0));
  sfx = (n: Sfx, o?: { volume?: number; semis?: number }) => this.o.sfx(n, o);
  say(k: LineKey) {
    this.hud.say(line(k));
    this.idle = 0;
  }
  private groundAt(p: THREE.Vector3) {
    return new THREE.Vector3(p.x, this.kit.heightAt(p.x, p.z), p.z);
  }
  private screen(p: THREE.Vector3) {
    const v = p.clone().project(this.kit.stage.camera);
    const { w: W, h: H } = this.view;
    // behind the camera everything comes out mirrored
    const front = v.z < 1;
    const f = front ? 1 : -1;
    return { x: (v.x * f * 0.5 + 0.5) * W, y: (-v.y * f * 0.5 + 0.5) * H, on: front && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 };
  }
  popAt(p: THREE.Vector3, text: string, tone = '') {
    const q = this.screen(p);
    this.hud.pop(q.x, q.y, text, tone);
  }
  place(l: Label, p: THREE.Vector3, show: boolean) {
    const q = this.screen(p);
    l.at(q.x, q.y, show && q.on && !this.hud.covered(q.x, q.y, l === this.signs.bench ? 50 : 170));
  }
  viewChanged() {
    this.viewDirty = true;
  }
  offer(p: PendingEvent, from: Visitor) {
    const fresh = refreshVisitor(this.s, p);
    this.keys.clear();
    this.pointer = null;
    this.letGo();
    this.path = [];
    const layer = h('div', { class: 'tw-card' });
    const card = visitorCard(fresh, (i) => {
      const b = { bags: this.s.bags, spirit: this.s.spirit, heat: this.s.heat };
      answerVisitor(this.s, fresh, i);
      this.sfx('stamp-naughty');
      setTimeout(() => layer.remove(), 180);
      this.card = null;
      from.leave();
      this.viewChanged();
      const at = this.pos.clone().setY(this.pos.y + 6);
      const bags = Math.round(this.s.bags - b.bags);
      if (bags) this.popAt(at, `${bags > 0 ? '+' : '-'}$${Math.abs(bags)}`, bags > 0 ? 'good' : 'bad');
      if (bags > 0) this.sfx('cash');
      if (this.s.heat - b.heat > 2) this.sfx('heat');
      if (this.s.phase === 'gameover') this.end('gameover');
      else this.save();
    });
    this.card = card;
    layer.append(card.el);
    this.hud.el.append(layer);
    this.sfx('event');
  }

  /** Autosave. Trouble that is under way starts over when the game is loaded again. */
  private save() {
    const s = structuredClone(this.s);
    const w = s.town!;
    for (const f of this.foes) if (f.live) f.undo(w);
    const v = this.visitor;
    if (v && !v.asked) {
      s.yearStats.eventsSeen = s.yearStats.eventsSeen.filter((id) => id !== v.offerCard.cardId);
      w.schedule.unshift({ t: w.t, kind: 'visitor' });
    }
    this.o.commit(s);
  }

  private dropPad(at: THREE.Vector3) {
    const g = this.groundAt(at);
    const v = new PadView(g.x, g.y, g.z, 0.9);
    this.kit.world.add(v.root);
    return v;
  }

  private makeSanta() {
    this.bad = this.s.heat >= 60;
    this.santa?.root.removeFromParent();
    this.santa = createSanta({ bad: this.bad }) as Animated<any>;
    this.santa.root.scale.setScalar(this.kit.charScale);
    seeThrough(this.santa.root);
    this.kit.world.add(this.santa.root);
  }

  // ---------------------------------------------------------------- the frame

  update(real: number, t: number) {
    const dt = Math.min(real, 0.1);
    if (!this.frozen) for (let i = 0; i < this.rate; i++) this.step(Math.min(dt, 0.05), t);
    else if (this.over > 0 && !this.paused) {
      this.over -= dt;
      if (this.over <= 0) {
        this.over = -1;
        // not from inside the frame: the shell tears this town down
        setTimeout(() => this.o.finish(structuredClone(this.s)));
      }
    }
    this.news(dt);
    this.present(dt, t);
  }

  /**
   * One callout at a time, about five seconds, only in a quiet moment: not in the first twenty seconds, not in a
   * fight, not while somebody shouts or talks. Cut short by trouble, it comes back later.
   */
  private news(dt: number) {
    const { s, hud } = this;
    if (s.heat > this.was.heat + 0.01) this.due1st.add('heat');
    if (s.spirit > this.was.spirit + 0.01) this.due1st.add('spirit');
    this.was.heat = s.heat;
    this.was.spirit = s.spirit;
    if (this.paused) return;
    const loud = this.frozen || this.foes.length > 0 || hud.shouting;
    const now = this.telling;
    if (now) {
      now.t += dt;
      if (now.t < 5 && !loud) return;
      hud.untell();
      this.telling = null;
      this.hush = 7;
      if (now.t < 2.5) return;
      this.told.add(now.id);
      try {
        localStorage.setItem(NEWS_KEY, JSON.stringify([...this.told]));
      } catch {
        /* ignore */
      }
      return;
    }
    this.played += dt;
    this.hush -= dt;
    if (this.played < 22 || this.hush > 0 || loud || hud.speaking || hud.hinting) return;
    const w = s.town!;
    if (w.guide < 0 && w.sleigh > 0 && w.sleigh < sleighTarget(s).n) this.due1st.add('target');
    const next = NEWS.find((n) => this.due1st.has(n.id) && !this.told.has(n.id));
    if (!next) return;
    this.telling = { id: next.id, t: 0 };
    hud.tell(next.at, next.text(s));
  }

  private step(dt: number, t: number) {
    const { s } = this;
    this.move(dt);
    this.hands(dt);
    this.pay(dt);
    this.wrap(dt);
    for (const e of tickTown(s, dt)) this.on(e);
    this.combat(dt);
    for (let i = this.foes.length - 1; i >= 0; i--) {
      if (!this.foes[i].update(dt, t)) {
        this.foes[i].dispose();
        this.foes.splice(i, 1);
        if (!this.foes.length && this.hud.hinting === 'throw') this.hud.hint(null);
      }
    }
    if (this.visitor && !this.visitor.update(dt, t)) {
      this.visitor.dispose();
      this.visitor = null;
    }
    if (this.raidT > 0 && (this.raidT -= dt) <= 0) this.viewChanged();
    if ((this.saveClock += dt) > 5) {
      this.saveClock = 0;
      this.save();
    }
    this.idle += dt;
    if (this.idle > 26 && !this.hud.speaking) this.say(s.heat > 42 ? 'hot' : 'idle');
  }

  /** Nobody at the bench? Then he does it himself. */
  private wrap(dt: number) {
    const { s } = this;
    const g = s.town!.guide;
    const on = (g < 0 || g > 2) && nobodyWorks(s) && flat(this.pos, V(BENCH)) < REACH.bench;
    if (on && !this.working) this.say('own');
    this.working = on;
    if (!on) return;
    const n = ownHands(s, dt);
    if (n) this.on({ type: 'gift', n });
  }

  private on(e: TownEvent) {
    const { s, hud } = this;
    const head = this.pos.clone().setY(this.pos.y + 6);
    switch (e.type) {
      case 'gift': {
        const from = this.o.props.bench.chute();
        const n = Math.min(3, e.n);
        for (let i = 0; i < n; i++) {
          this.benchRamp++;
          this.fx.fly('gift', from, () => this.benchTop(), { dur: 0.42, arc: 1.6, color: s.town!.bench - i, size: 1, done: () => this.benchRamp-- });
        }
        break;
      }
      case 'month':
        this.sfx('month', { volume: 0.7 });
        if (e.bill > 0) this.due1st.add('payday');
        if (e.bill > 0) this.popAt(head, e.short ? "can't pay wages!" : `-$${Math.round(e.bill)} wages`, 'bad');
        if (e.interest > 0) setTimeout(() => this.popAt(head, `+$${e.interest} interest`, 'good'), 450);
        if (e.short) this.say('short');
        else if (e.month === 10) {
          hud.shout('November', 'Last month. Pack the sleigh!');
          this.say('late');
        } else if (e.bill > 0 && Math.random() < 0.35) this.say('paid');
        this.viewChanged();
        break;
      case 'strike':
        this.viewChanged();
        if (e.on) {
          hud.shout('Strike!', 'No wages, no wrapping. Buy them candy', 'bad');
          this.sfx('alarm');
          this.say('strike');
        } else hud.shout('Back to work', '', '', 1400);
        break;
      case 'raid':
        this.raidT = 7;
        this.viewChanged();
        hud.shout('Raid!', `They took $${e.bags} and ${e.gifts} gifts`, 'bad', 3000);
        hud.redFlash();
        this.shake = 1;
        this.sfx('alarm');
        this.say('raid');
        break;
      case 'trouble':
        if (e.kind === 'humbug') {
          const w = s.town!;
          if (w.bench + w.sleigh > 0) this.addFoe(new Humbug(this));
        } else if (e.kind === 'ufo') {
          const elf = Saucer.target(this);
          if (elf) this.addFoe(new Saucer(this, elf));
        } else if (e.kind === 'stray') {
          if (s.reindeer > 1) this.foes.push(new Stray(this));
        } else if (e.kind === 'boom') {
          hud.shout('Double price!', `The van pays $${sellPrice(s)} a gift. Quick!`, 'green', 2600);
          this.sfx('win', { volume: 0.7 });
          this.say('boom');
        } else if (!this.visitor) this.visitor = Visitor.arrive(this);
        break;
      case 'boomOver':
        this.popAt(head, 'van price back to normal', 'bad');
        break;
      case 'december':
        this.end('december');
        break;
      case 'gameover':
        this.end('gameover');
        break;
    }
  }

  private addFoe(f: Foe) {
    this.foes.push(f);
    // the dog knows first
    this.sfx('bark', { volume: 0.7 });
    if (this.thrown < 3) this.hud.hint('throw');
  }

  private rockets(at: THREE.Vector3, n: number, spread: number) {
    this.kit.fireworks.volley(new THREE.Vector3(at.x, this.kit.heightAt(at.x, at.z) + 0.5, at.z), n, spread, 0.5 + n * 0.12, { h: 8.5, size: 0.62 });
  }

  private end(why: 'december' | 'gameover') {
    if (this.over) return;
    this.over = 2.4;
    this.path = [];
    this.keys.clear();
    this.hud.hint(null);
    this.hud.setGoal('');
    if (why === 'december') {
      this.hud.shout('December!', 'The letters are here', '', 4000);
      this.rockets(this.pos, 16, 22);
      this.kit.crowd.cheer(this.pos, 90, 4);
      this.sfx('bell');
      this.say('december');
    } else {
      this.hud.shout('Indicted', 'They came for you, not the presents', 'bad', 4000);
      this.hud.redFlash();
      this.sfx('fail');
    }
  }

  // ---------------------------------------------------------------- walking

  private move(dt: number) {
    let dx = 0;
    let dz = 0;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) dx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) dx += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) dz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) dz += 1;
    const s = this.stick;
    if (s && Math.hypot(s.x - s.x0, s.y - s.y0) > STICK * 0.2) {
      dx = s.x - s.x0;
      dz = s.y - s.y0;
    }
    if (dx || dz) this.path = [];
    else if (this.pointer?.held && performance.now() - this.pointer.t > 240) {
      const g = this.groundUnder(this.pointer.x, this.pointer.y);
      if (g && flat(g, this.pos) > 1.3) {
        dx = g.x - this.pos.x;
        dz = g.z - this.pos.z;
        this.path = [];
      }
    }
    const steered = !!(dx || dz);
    if (!dx && !dz && this.auto) this.autopilot(dt);
    if (!dx && !dz && this.pathI < this.path.length) {
      const last = this.pathI === this.path.length - 1;
      const p = this.path[this.pathI];
      const d = flat(p, this.pos);
      if (d < (last ? 0.55 : 1.4)) this.pathI++;
      else {
        dx = p.x - this.pos.x;
        dz = p.z - this.pos.z;
        // walking into a wall: give up rather than moonwalk
        this.stuck = this.vel.length() < 3 ? this.stuck + dt : 0;
        if (this.stuck > 0.7) this.path = [];
      }
    }
    // by hand he may lean on the van, the sleigh and the bench: that is how he uses them
    if ((dx || dz) && this.wall && (this.wall.house || !steered)) {
      const r = this.roundWall(dx, dz);
      dx = r.x;
      dz = r.z;
    }
    const len = Math.hypot(dx, dz);
    const want = len > 0 ? SANTA_SPEED : 0;
    const a = 1 - Math.exp(-dt * (want ? 13 : 17));
    this.vel.x += ((len ? (dx / len) * want : 0) - this.vel.x) * a;
    this.vel.y += ((len ? (dz / len) * want : 0) - this.vel.y) * a;
    const bx = this.pos.x;
    const bz = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.y * dt;
    this.collide(dt);
    this.railway(dt);
    const moved = Math.hypot(this.pos.x - bx, this.pos.z - bz);
    // sliding along a wall is slower than running
    if (moved < this.vel.length() * dt * 0.6) this.vel.multiplyScalar(Math.max(0.2, moved / Math.max(1e-4, this.vel.length() * dt)));
    this.walked += moved;
    if (this.walked > 9 && this.walked - moved <= 9) this.hud.hint(null);
    if (this.vel.length() > 1) {
      const turn = Math.atan2(this.vel.x, this.vel.y) - this.yaw;
      this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 13);
    }
    this.pos.y = this.kit.heightAt(this.pos.x, this.pos.z);
    // every stride leaves its mark
    this.stride += moved;
    if (this.stride > 2.3) {
      this.stride = 0;
      this.foot = -this.foot;
      const side = this.foot * 0.55;
      STEP.set(this.pos.x + Math.cos(this.yaw) * side, this.pos.y, this.pos.z - Math.sin(this.yaw) * side);
      this.kit.trails.stamp(STEP.x, STEP.z, this.yaw, 0.95, 1.5, 1);
      // less snow to kick about in summer
      const thaw = Math.max(0, 1 - Math.abs(this.month - 6.6) / 2.6);
      if (this.vel.length() > 5) this.fx.kick(STEP, this.vel.x, this.vel.y, Math.round(5 - 4 * thaw), 1 - 0.4 * thaw);
    }
  }

  /** Pushing against something takes him round its nearest corner instead of nowhere. */
  private roundWall(dx: number, dz: number): { x: number; z: number } {
    const w = this.wall;
    const l = Math.hypot(dx, dz);
    if (!w || -(dx * w.nx + dz * w.nz) / l < 0.35) return { x: dx, z: dz };
    // where he already leans to wins over the nearest corner
    const along = (dx * -w.nz + dz * w.nx) / l;
    const side = Math.abs(along) > 0.3 ? Math.sign(along) : w.side;
    return { x: -w.nz * side - w.nx * 0.12, z: w.nx * side - w.nz * 0.12 };
  }

  /** The train whistles at him, and brakes if he will not move. */
  private railway(dt: number) {
    const tr = this.kit.train;
    this.whistle -= dt;
    if (!tr) return;
    const dx = this.pos.x - tr.position.x;
    const dz = this.pos.z - tr.position.z;
    const ahead = dx * Math.sin(tr.yaw) + dz * Math.cos(tr.yaw);
    const side = Math.abs(dx * Math.cos(tr.yaw) - dz * Math.sin(tr.yaw));
    const inWay = ahead > 0 && ahead < 17 && side < 3;
    if (inWay && ahead < 9) tr.hold(0.6);
    const d = Math.hypot(dx, dz);
    if (this.whistle > 0 || !(inWay || (d < 30 && this.whistle < -28))) return;
    this.whistle = 7;
    this.sfx('whistle', { volume: inWay ? 0.9 : 0.25 * (1 - d / 40) });
  }
  private whistle = 12;

  private collide(dt: number) {
    const p = this.pos;
    if (this.wall && (this.wall.t -= dt) <= 0) this.wall = null;
    // a building that just popped up around him pushes gently instead of teleporting him
    const max = 26 * dt + 0.02;
    const push = (x: number, z: number) => {
      const l = Math.hypot(x, z);
      const f = l > max ? max / l : 1;
      p.x += x * f;
      p.z += z * f;
    };
    const d = Math.hypot(p.x, p.z);
    if (d < TREE_R) {
      // straight into the tree: he slides round it instead of stopping
      const nx = p.x / (d || 1);
      const nz = p.z / (d || 1);
      const into = Math.max(0, -(this.vel.x * nx + this.vel.y * nz));
      const slip = into * dt * 0.7 * (Math.sign(this.vel.y * nx - this.vel.x * nz) || 1);
      push(nx * (TREE_R - d) - nz * slip, nz * (TREE_R - d) + nx * slip);
    }
    if (d > EDGE) push((p.x / d) * (EDGE - d), (p.z / d) * (EDGE - d));
    if (this.kit.posts !== this.postsSeen) this.syncSolids();
    const rail = this.kit.train?.push(p.x, p.z, 0.8);
    if (rail) push(rail.x, rail.z);
    // posts and crates: he slips round them, they never stop him
    for (const o of this.posts) {
      const ox = p.x - o.x;
      const oz = p.z - o.z;
      const l = Math.hypot(ox, oz) || 1e-3;
      const gap = o.r + 0.5 - l;
      if (gap <= 0) continue;
      const nx = ox / l;
      const nz = oz / l;
      const into = -(this.vel.x * nx + this.vel.y * nz);
      const side = Math.sign(this.vel.y * nx - this.vel.x * nz) || 1;
      const slip = Math.max(0, into) * dt * 0.7 * side;
      push(nx * gap - nz * slip, nz * gap + nx * slip);
    }
    for (let i = 0; i < this.solids.length; i++) {
      const b = this.solids[i];
      const ox = p.x - b.x;
      const oz = p.z - b.z;
      const c = Math.cos(b.yaw);
      const s = Math.sin(b.yaw);
      // world to box: x axis (c, -s), z axis (s, c)
      const lx = ox * c - oz * s;
      const lz = ox * s + oz * c;
      const ex = b.hw + BODY - Math.abs(lx);
      const ez = b.hd + BODY - Math.abs(lz);
      if (ex <= 0 || ez <= 0) continue;
      const px = ex < ez ? Math.sign(lx || 1) * ex : 0;
      const pz = ex < ez ? 0 : Math.sign(lz || 1) * ez;
      const wx = px * c + pz * s;
      const wz = -px * s + pz * c;
      const n = Math.hypot(wx, wz) || 1;
      const nx = wx / n;
      const nz = wz / n;
      const same = this.wall && this.wall.nx * nx + this.wall.nz * nz > 0.95;
      // the way to the nearer corner, measured along (-nz, nx)
      this.wall = { nx, nz, side: same ? this.wall!.side : Math.sign(ox * -nz + oz * nx) || 1, t: 0.15, house: i < this.houses };
      push(wx, wz);
    }
  }

  // ---------------------------------------------------------------- gifts in, gifts out

  private benchTop() {
    return this.slot(this.o.props.bench.stack(), BENCH_YAW, Math.max(0, this.s.town!.bench - 1), 0.98, 5, 2);
  }
  /** Position of the i-th gift in a heap `w` wide and `d` deep. */
  private slot(base: THREE.Vector3, yaw: number, i: number, size: number, w: number, d: number) {
    const per = w * d;
    const layer = Math.floor(i / per);
    const k = i % per;
    const lx = ((k % w) - (w - 1) / 2) * size * 1.06 + (layer % 2) * 0.12;
    const lz = (Math.floor(k / w) - (d - 1) / 2) * size * 1.06;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return new THREE.Vector3(base.x + lx * c + lz * s, base.y + layer * size * 0.8, base.z - lx * s + lz * c);
  }

  private armLayout() {
    const cap = carryCap(this.s);
    return cap <= 8 ? { w: 1, d: 1, size: 1.12 } : cap <= 13 ? { w: 2, d: 1, size: 1 } : { w: 2, d: 2, size: 0.95 };
  }
  private armSlot(i: number) {
    const l = this.armLayout();
    const a = this.santa.anchors?.carry;
    const base = a ? a.getWorldPosition(new THREE.Vector3()) : this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 1.5, 2.3, Math.cos(this.yaw) * 1.5));
    const p = this.slot(base, this.yaw, i, l.size, l.w, l.d);
    const up = p.y - base.y;
    p.x += this.sway.x * up * up * 0.012;
    p.z += this.sway.y * up * up * 0.012;
    return p;
  }

  /** Where a click is taking him, if he is still on his way. */
  private heading(): THREE.Vector3 | null {
    return this.pathI < this.path.length ? this.path[this.path.length - 1] : null;
  }
  /** He is here for this (the van, the sleigh), not just running past it. */
  private wants(spot: THREE.Vector3, thing: THREE.Vector3, reach: number): boolean {
    const to = this.heading();
    if (to) return flat(to, spot) < 5 && flat(this.pos, spot) < 5;
    // on foot: on its pad, or stopped next to it
    return flat(this.pos, spot) < 3.9 || (this.vel.length() < 4 && flat(this.pos, thing) < reach);
  }

  private hands(dt: number) {
    const { s } = this;
    const w = s.town!;
    if (this.cash && flat(this.pos, V(FIRST_CASH)) < REACH.cash) {
      const at = this.cash.position.clone().setY(1);
      this.cash.removeFromParent();
      this.cash = null;
      earn(s, TOWN.firstCash);
      w.guide = 1;
      this.sfx('cash');
      this.fx.burst(at, 34, [0x3fae5a, 0x7dffa0, 0xffc83d], { speed: 8, up: 12, size: 0.5 });
      for (let i = 0; i < 9; i++) this.fx.fly('coin', at, () => this.pos.clone().setY(this.pos.y + 3), { dur: 0.45, delay: i * 0.045 });
      this.popAt(at.setY(5), `+$${TOWN.firstCash}`, 'good');
      this.say('cash');
    }
    this.hopClock -= dt;
    this.lastHop += dt;
    if (this.lastHop > 0.5) this.hops = 0;
    if (this.hopClock > 0) return;
    const hop = (every: number) => {
      this.hopClock = every;
      this.lastHop = 0;
      this.hops++;
      this.sfx('pop', { semis: Math.min(19, [0, 2, 4, 7, 9][this.hops % 5] + 12 * Math.min(1, Math.floor(this.hops / 5))), volume: 0.8 });
    };
    if (s.buildings.workshop > 0 && w.bench - this.benchRamp > 0 && w.carry < carryCap(s) && flat(this.pos, V(BENCH)) < REACH.bench) {
      const from = this.benchTop();
      const color = w.bench;
      if (grabGifts(s, 1)) {
        this.inFlight++;
        const i = w.carry - 1;
        this.fx.fly('gift', from, () => this.armSlot(i), { dur: 0.26, arc: 2.2, color, done: () => this.inFlight-- });
        hop(0.085);
        if (w.carry === carryCap(s) && w.sack === 0 && Math.random() < 0.4) this.say('full');
      }
      return;
    }
    if (w.carry < 1 || (w.guide >= 0 && w.guide < 3)) return;
    if (this.wants(this.spot.sleigh, V(SLEIGH), REACH.sleigh)) {
      const from = this.armSlot(w.carry - 1);
      if (stashGift(s)) {
        const to = this.o.props.dock.drop();
        to.x += Math.random() * 2 - 1;
        this.fx.fly('gift', from, to, { dur: 0.36, arc: 4, color: w.carry, done: () => this.fx.burst(to, 3, [0x7df4ff, 0xffffff], { speed: 3, up: 5, size: 0.24, life: 0.6 }) });
        hop(0.08);
        this.checkEnough();
        if (w.carry === 0) {
          this.popAt(to.clone().setY(6), 'saved', 'spirit');
          this.sfx('spirit', { volume: 0.7 });
          if (Math.random() < 0.45) this.say('stash');
        }
      }
    } else if (this.wants(this.spot.van, V(VAN), REACH.van)) {
      const from = this.armSlot(w.carry - 1);
      const p = sellGift(s);
      if (p) {
        const to = this.o.props.van.drop();
        this.earnedPop += p;
        this.fx.fly('gift', from, to, { dur: 0.32, arc: 2.6, color: w.carry });
        this.fx.fly('coin', to, () => this.pos.clone().setY(this.pos.y + 3), { dur: 0.4, delay: 0.16, done: () => this.sfx('coin', { volume: 0.5 }) });
        hop(0.08);
        if (w.carry === 0) {
          this.popAt(this.pos.clone().setY(this.pos.y + 6), `+$${this.earnedPop}`, 'good');
          this.earnedPop = 0;
          this.sfx('cash');
          if (Math.random() < 0.45) this.say('sell');
        }
      }
    } else if (this.earnedPop) {
      this.popAt(this.pos.clone().setY(this.pos.y + 6), `+$${this.earnedPop}`, 'good');
      this.earnedPop = 0;
    }
  }

  /** Tell him once when the sleigh reaches what December wants. */
  private checkEnough() {
    const w = this.s.town!;
    const d = sleighTarget(this.s);
    const now = w.sleigh >= d.n;
    if (now && !this.enough && w.guide < 0) {
      this.hud.shout(d.sure ? 'Sleigh is ready' : 'That should do', 'Every other gift is yours to sell', 'green', 2600);
      this.sfx('badge');
    }
    this.enough = now;
  }

  // ---------------------------------------------------------------- pads

  /** Wages he has to keep back right now. */
  private due() {
    return paydayIn(this.s) < 7 ? wageBill(this.s) : 0;
  }

  /** Pads he has already been shown. */
  private known = new Set<PadId>();
  private boughtOnce = new Set<PadId>();

  /**
   * The first year hands out its pads a few at a time, cheapest first: a yard full of price tags
   * is homework. One that has been shown stays until it is bought; then it queues up again, so the
   * next reindeer never hides a building he has not seen yet. Elves are always for hire.
   */
  private shown(all: Pad[]): Pad[] {
    const { known } = this;
    for (const id of known) if (!all.some((p) => p.id === id)) known.delete(id);
    const must = (p: Pad) => this.s.year > 1 || p.paid > 0 || p.id === 'hire:crafter' || p.id === 'candy' || p.id === 'bribe';
    for (const p of all) if (must(p)) known.add(p.id);
    let room = 5 - known.size;
    const again = (p: Pad) => Number(this.boughtOnce.has(p.id));
    for (const p of [...all].sort((a, b) => again(a) - again(b) || a.cost - b.cost)) {
      if (room <= 0) break;
      if (known.has(p.id)) continue;
      known.add(p.id);
      room--;
    }
    return all.filter((p) => known.has(p.id));
  }

  private syncPads() {
    const list = this.shown(townPads(this.s));
    const seen = new Set<PadId>();
    for (const pad of list) {
      seen.add(pad.id);
      const have = this.pads.get(pad.id);
      const at = this.groundAt(V(padAt(pad.id, this.s.buildings.workshop)));
      if (have && flat(have.at, at) < 0.1) {
        have.pad = pad;
        continue;
      }
      have?.view.dispose();
      const view = new PadView(at.x, at.y, at.z, pad.id.startsWith('build:') ? 1.06 : 0.86);
      this.kit.world.add(view.root);
      this.pads.set(pad.id, { pad, view, at });
    }
    for (const [id, p] of this.pads) {
      if (seen.has(id)) continue;
      p.view.dispose();
      this.pads.delete(id);
    }
  }

  /**
   * Is this spot on the painted square, corners and edge included? The camera looks down at a slant, so standing
   * just in front of a pad already looks like standing on it: that counts too, once he has stopped.
   */
  private onSquare(p: { view: PadView; at: THREE.Vector3 }, who: { x: number; z: number } = this.pos) {
    const slow = this.vel.length() < 4;
    const dz = who.z - p.at.z;
    return Math.abs(p.at.x - who.x) < p.view.half + (slow ? 1 : 0.3) && dz > -p.view.half - 0.5 && dz < p.view.half + (slow ? 1.8 : 0.3);
  }

  private pay(dt: number) {
    if ((this.padClock -= dt) <= 0) {
      this.padClock = 0.1;
      this.syncPads();
    }
    const { s } = this;
    if (this.sated && flat(this.sated, this.pos) > 6.4) this.sated = null;
    let here: { pad: Pad; view: PadView; at: THREE.Vector3 } | null = null;
    for (const p of this.pads.values()) if (this.onSquare(p) && (!here || flat(p.at, this.pos) < flat(here.at, this.pos))) here = p;
    const to = this.heading();
    if (here && to && !this.onSquare(here, to)) here = null;
    if (!here) {
      this.onPad = null;
      this.toldNo = null;
      this.dwell = 0;
      this.coinN = 0;
      return;
    }
    if (this.onPad !== here.pad.id) {
      this.onPad = here.pad.id;
      this.dwell = 0;
      this.coinN = 0;
    }
    this.dwell += dt;
    // running across a pad is not buying
    if (this.dwell < 0.16) return;
    // in the first steps one purchase is one purchase: standing there and reading must not hire a second elf
    if (this.sated && here.pad.id === this.lastBought && s.town!.guide >= 0) return;
    // after a purchase the next one only starts if he can pay all of it, wages included
    const rest = here.pad.cost - here.pad.paid;
    if (this.sated && rest > s.bags - this.due()) {
      // never refuse in silence
      if (this.dwell > 1 && this.toldNo !== here.pad.id) {
        this.toldNo = here.pad.id;
        this.sfx('deny', { volume: 0.4 });
        this.popAt(here.at.clone().setY(5), rest > s.bags ? 'Not enough cash yet' : 'Wages first: payday is close', 'bad');
      }
      return;
    }
    if (s.bags < 0.5) {
      if (this.dwell < 0.16 + dt * 1.5) this.sfx('deny', { volume: 0.5 });
      return;
    }
    const { pad, view, at } = here;
    const r = payPad(s, pad.id, Math.max(26, pad.cost / 0.8) * dt);
    if (!r.spent && !r.done) return;
    pad.paid += r.spent;
    if ((this.coinClock -= dt) <= 0) {
      this.coinClock = 0.055;
      this.fx.fly('coin', this.pos.clone().setY(this.pos.y + 3), at.clone().add(new THREE.Vector3(Math.random() * 3 - 1.5, 0.3, Math.random() * 3 - 1.5)), { dur: 0.3, arc: 2.4 });
      this.sfx('coin', { semis: Math.min(24, this.coinN++), volume: 0.55 });
      view.kick();
    }
    if (r.done) this.bought(pad, at);
  }

  private bought(pad: Pad, at: THREE.Vector3) {
    const { s, hud } = this;
    const w = s.town!;
    this.padClock = 0;
    this.known.delete(pad.id);
    this.boughtOnce.add(pad.id);
    this.dwell = -1;
    this.sated = at.clone();
    this.lastBought = pad.id;
    if (Math.abs(s.bags - Math.round(s.bags)) < 0.01) s.bags = Math.round(s.bags);
    this.fx.burst(at.clone().setY(at.y + 1), 40, [0xffc83d, 0xe0283d, 0x2fae6a, 0xffffff], { speed: 9, up: 14, size: 0.42 });
    if (pad.id.startsWith('build:')) {
      const kind = pad.id.slice(6);
      this.shake = 0.7;
      this.sfx('build');
      // low enough to burst inside the picture: the camera looks down
      const roof = this.kit.top(kind as Parameters<PlayKit['top']>[0]) ?? at;
      this.fx.assemble(new THREE.Vector3(roof.x, this.kit.heightAt(roof.x, roof.z), roof.z), 6.5, Math.max(6, roof.y));
      this.rockets(new THREE.Vector3((roof.x + at.x) / 2, 0, (roof.z + at.z) / 2), 3 + pad.level! * 2, 8);
      this.kit.crowd.cheer(at, 45, 3);
      const gives = kind === 'mailroom' ? `The letters say: pack ${sleighTarget(s).n} gifts` : pad.gives;
      hud.shout(pad.level! > 1 ? `${pad.title.replace(/ \d$/, '')} level ${pad.level}` : SHOUT[kind], gives, '', 2200);
      if (pad.level! > 1 && Math.random() < 0.5) setTimeout(() => this.say('build'), 2300);
      if (w.guide === 1) w.guide = 2;
    } else if (pad.id.startsWith('hire:')) {
      this.kit.spawnAt = at.clone();
      this.sfx('hire');
      this.popAt(at.clone().setY(5), pad.title, 'good');
      this.say('hire');
    } else if (pad.id === 'candy' || pad.id === 'bribe') {
      this.sfx(pad.id === 'candy' ? 'hire' : 'stamp-naughty');
      if (pad.id === 'candy') hud.shout('Back to work', 'Sugar fixes everything', '', 1600);
      else this.popAt(at.clone().setY(5), `-${TOWN.bribeHeat} Heat`, 'good');
    } else {
      this.sfx('badge');
      const more = sleighTarget(s).n - this.wantN;
      this.popAt(at.clone().setY(5), pad.id === 'reindeer' && more > 0 ? `+3 houses: pack ${more} more` : pad.title, 'good');
      this.say(pad.id as 'reindeer' | 'sack' | 'sleigh');
    }
    this.viewChanged();
    this.save();
  }

  // ---------------------------------------------------------------- snowballs

  throwBall(at?: Foe) {
    if (this.frozen || this.cooldown > 0) return;
    this.cooldown = 0.34;
    this.throwT = 0;
    this.thrown++;
    if (this.thrown === 3) this.hud.hint(null);
    const near = this.foes.filter((f) => f.live && flat(f.aim, this.pos) < (f.kind === 'ufo' ? 58 : 44)).sort((a, b) => Number(b.urgent) - Number(a.urgent) || flat(a.aim, this.pos) - flat(b.aim, this.pos))[0];
    this.pendingThrow = at ?? near ?? null;
    if (this.pendingThrow && this.vel.length() < 2) this.yaw = Math.atan2(this.pendingThrow.aim.x - this.pos.x, this.pendingThrow.aim.z - this.pos.z);
    this.sfx('throw');
  }

  private combat(dt: number) {
    this.cooldown -= dt;
    if (this.throwT >= 0) {
      this.throwT += dt;
      if (this.pendingThrow !== undefined && this.throwT > 0.14) {
        const foe = this.pendingThrow;
        this.pendingThrow = undefined;
        const from = this.pos.clone().add(new THREE.Vector3(Math.cos(this.yaw) * -0.8, 4, -Math.sin(this.yaw) * -0.8));
        const to = foe ? foe.aim : this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 22, 0, Math.cos(this.yaw) * 22));
        const b = { pos: from, foe, to, t: 0 };
        this.balls.push(b);
        this.fx.snowballs.push(b);
      }
      if (this.throwT > 0.62) this.throwT = -1;
    }
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.t += dt;
      const to = b.foe?.live ? b.foe.aim : b.to;
      const d = b.pos.distanceTo(to);
      const step = (b.foe ? 52 : 34) * dt;
      if (d <= step + 0.6 || b.t > 2.2) {
        this.balls.splice(i, 1);
        this.fx.snowballs.splice(this.fx.snowballs.indexOf(b), 1);
        if (b.foe?.live) b.foe.hit();
        else this.fx.burst(to.clone(), 8, [0xffffff, 0xdfe9f5], { speed: 4, up: 5 });
        this.sfx('splat', { volume: b.foe ? 1 : 0.5 });
        continue;
      }
      b.pos.addScaledVector(to.clone().sub(b.pos).normalize(), step);
    }
  }

  // ---------------------------------------------------------------- what is next

  /** The sleigh target as last drawn. */
  private wantN = 0;
  /** Where this armful is going. */
  private errand: 'van' | 'sleigh' | null = null;

  private goal(): Goal {
    const { s } = this;
    const w = s.town!;
    const live = this.foes.filter((f) => f.live);
    const foe = live.find((f) => f.urgent) ?? live[0];
    if (foe) return { text: foe.goal, tone: 'bad', at: foe.kind !== 'ufo' ? foe.aim.clone().setY(foe.aim.y - 2.4) : flat(foe.aim, this.pos) > 26 ? this.groundAt(foe.aim) : null, high: 6 };
    const at = (id: PadId) => this.pads.get(id)?.at ?? null;
    if (w.guide === 0) return { text: 'Grab the cash', tone: 'good', at: this.groundAt(V(FIRST_CASH)), high: 2 };
    if (w.guide === 1) return { text: 'Stand on the glowing pad to build', tone: 'good', at: at('build:workshop'), high: 1 };
    if (w.guide === 2) {
      if (s.elves.crafter > 0) w.guide = 3;
      else return { text: 'Hire an elf', tone: 'good', at: at('hire:crafter'), high: 1 };
    }
    const bench = this.groundAt(V(BENCH));
    if (w.guide === 3) {
      if ((w.carry >= 2 && (w.bench === 0 || w.carry >= 5)) || w.sold + w.stashed > 0) w.guide = 4;
      else return { text: w.bench + w.carry > 0 ? 'Pick up the gifts' : 'Your elf is making gifts...', tone: 'good', at: bench, high: 5 };
    }
    const van = this.groundAt(this.spot.van);
    const sleigh = this.groundAt(this.spot.sleigh);
    if (w.guide === 4) {
      if (w.sold > 0 && w.carry === 0) w.guide = 5;
      else return { text: 'Sell them out of the van. Nobody has to know', tone: 'good', at: w.carry ? van : bench, high: 2 };
    }
    if (w.guide === 5) {
      // shown once is enough: somebody who would rather sell should not be nagged all year
      if (w.stashed > 0 || w.t > TOWN.monthSec * 2.2) w.guide = -1;
      else return w.carry ? { text: 'Now put some in the sleigh for Christmas', tone: 'good', at: sleigh, high: 2 } : { text: 'Grab more gifts', tone: 'good', at: bench, high: 5 };
    }
    const cap = carryCap(s);
    if (s.strike) {
      const candy = this.pads.get('candy')?.pad;
      const short = candy ? Math.ceil((candy.cost - candy.paid - s.bags) / sellPrice(s)) : 0;
      const there = flat(this.pos, V(BENCH)) < REACH.bench + 1.5;
      if (short <= 0) return { text: GOAL_VERB.candy!, tone: 'bad', at: at('candy'), high: 1 };
      if (w.carry >= Math.min(short, cap)) return { text: 'Sell those, then buy the elves candy', tone: 'bad', at: van, high: 2 };
      // at the bench it is one line, however the pile goes up and down
      return { text: w.bench > 1 && !there ? 'Strike! Grab what is left' : 'Strike! Stand here and make gifts yourself', tone: 'bad', at: bench, high: 5 };
    }
    if ((w.boom ?? 0) > 0 && w.carry + w.bench > 0) return { text: `Double price! ${Math.ceil(w.boom!)}s`, tone: 'good', at: w.carry > 0 && (w.carry >= cap * 0.6 || w.bench === 0) ? van : w.bench > 0 ? bench : van, high: 3 };
    const late = w.t > TOWN_YEAR_SEC - TOWN.monthSec * 1.3;
    const want = sleighTarget(s);
    const enough = w.sleigh >= want.n;
    const due = late ? 0 : this.due();
    if (due > s.bags && (w.carry > 0 || w.bench > 0)) return { text: `Payday in ${Math.ceil(paydayIn(s))}s! You owe $${Math.ceil(due)}`, tone: 'bad', at: w.carry ? van : bench, high: w.carry ? 2 : 5 };
    if (w.carry === 0) this.errand = null;
    if (w.carry > 0 && (this.errand || w.carry >= cap * 0.7 || w.bench === 0 || late)) {
      // grow first, save later
      const behind = w.sleigh < want.n * Math.pow(w.t / TOWN_YEAR_SEC, 1.9) * 1.15;
      if (late && enough) return { text: 'The sleigh has enough. Cash in the rest', tone: 'good', at: van, high: 2 };
      if (late) return { text: 'Pack the sleigh! December is coming', tone: 'bad', at: sleigh, high: 2 };
      // one armful, one place: the arrow must not change its mind halfway
      this.errand ??= behind ? 'sleigh' : 'van';
      return { text: 'Van for cash, sleigh for Christmas', at: this.errand === 'sleigh' ? sleigh : van, high: 2 };
    }
    if (this.visitor?.waiting && this.visitor.calling > 0 && !late) return { text: 'Somebody wants a word with you', at: this.visitor.pos.clone(), high: 5, call: true };
    const pads = [...this.pads.values()].filter((p) => p.pad.id !== 'bribe' || s.heat > TOWN.raidFrom - 4);
    const can = pads.find((p) => p.pad.cost - p.pad.paid <= s.bags - due);
    if (can) return { text: GOAL_VERB[can.pad.id] ?? `Build: ${can.pad.title}`, tone: 'good', at: can.at, high: 1 };
    if (w.bench >= Math.min(4, cap)) return { text: late && !enough ? 'Pack the sleigh! December is coming' : 'Gifts are piling up. Go get them', at: bench, high: 5 };
    const next = pads.sort((a, b) => a.pad.cost - a.pad.paid - (b.pad.cost - b.pad.paid))[0];
    // wages that are nearly due are already spent
    return { text: next ? `$${Math.max(1, Math.ceil(next.pad.cost - next.pad.paid - (s.bags - due)))} more for: ${next.pad.title}` : '', at: null };
  }

  /** Tests and screenshots: do what the arrow says. */
  private autoAt: THREE.Vector3 | null = null;
  private autopilot(dt: number) {
    const foe = this.foes.find((f) => f.live);
    if (foe && flat(foe.aim, this.pos) < 45) this.throwBall(foe);
    const g = this.goal();
    let at = g.at ?? (this.s.buildings.workshop ? this.spot.bench : null);
    if (!at) return;
    if (flat(at, V(BENCH)) < 1) at = this.spot.bench;
    const done = this.pathI >= this.path.length;
    if (flat(at, this.pos) > 1.2 && (done || !this.autoAt || flat(this.autoAt, at) > 2)) {
      this.walkTo(at);
      this.autoAt = at.clone();
    }
    void dt;
  }

  // ---------------------------------------------------------------- drawing

  private present(dt: number, t: number) {
    const { s, hud, kit } = this;
    const w = s.town!;
    if (this.viewDirty) {
      this.viewDirty = false;
      const v = viewOf(s, this.raidT > 0 ? 'raid' : undefined);
      v.elves = { ...v.elves, handler: 0 };
      v.reindeer = Math.max(0, (v.reindeer ?? 0) - this.foes.filter((f) => f.kind === 'stray').length);
      // a loaded game finds everybody at work already, not walking in from the gate
      this.o.scene.setView(v, this.firstView && v.elves!.crafter! > 0);
      this.firstView = false;
      this.porters.sync(s.elves.handler, kit.spawnAt ?? undefined);
      kit.spawnAt = null;
      this.syncSolids();
      if (this.bad !== s.heat >= 60) this.makeSanta();
    }

    // Santa
    const speed = this.vel.length();
    const carrying = w.carry > 0;
    this.sway.x += (-this.vel.x - this.sway.x) * Math.min(1, dt * 6);
    this.sway.y += (-this.vel.y - this.sway.y) * Math.min(1, dt * 6);
    this.santa.root.position.copy(this.pos);
    this.santa.root.rotation.y = this.yaw;
    const running = speed > 2 && !this.frozen;
    this.santa.update(dt, t, { pose: running ? (carrying ? 'carryRun' : 'run') : carrying ? 'carry' : this.over > 0 ? 'wave' : 'idle', speed: 0.75 + 0.35 * (speed / SANTA_SPEED), throwT: this.throwT });
    this.santa.root.updateMatrixWorld(true);

    this.month = Math.min(1, w.t / TOWN_YEAR_SEC) * TOWN.months;
    this.hero.speed = this.frozen ? 0 : speed;
    this.alarm = this.foes.find((f) => f.live)?.aim ?? null;
    this.dawn = 0.05 + 0.85 * Math.pow(Math.sin(Math.PI * Math.min(1, w.t / TOWN_YEAR_SEC)), 1.4);

    // props
    const { van, dock, bench } = this.o.props;
    const nearVan = flat(this.pos, V(VAN)) < 17;
    van.open = nearVan || (carrying && w.guide >= 3) || (w.boom ?? 0) > 0 ? 1 : 0.12;
    van.busy = nearVan && carrying ? 1 : 0;
    this.wantN = sleighTarget(s).n;
    dock.fill = Math.min(1, w.sleigh / this.wantN);
    if (bench.shown !== s.buildings.workshop > 0) {
      bench.shown = s.buildings.workshop > 0;
      this.syncSolids();
    }
    bench.running = (this.working || (s.elves.crafter > 0 && !s.strike)) && w.bench < benchCap(s);

    // gifts at rest, in arms, on porters
    const stack = bench.stack();
    const onBench = Math.max(0, w.bench - this.benchRamp);
    this.fx.draw(this.paused ? 0 : dt, t, (add) => {
      for (let i = 0; i < onBench; i++) add(this.slot(stack, BENCH_YAW, i, 0.98, 5, 2), BENCH_YAW + ((i * 37) % 7) * 0.05 - 0.15, 0.98, i * 5 + 3);
      const size = this.armLayout().size;
      for (let i = 0; i < w.carry - this.inFlight; i++) add(this.armSlot(i), this.yaw + ((i * 29) % 5) * 0.06 - 0.12, size, i * 3 + 2);
      this.porters.update(this.frozen ? 0 : dt, t, !s.strike && (w.bench > 0 || s.elves.crafter > 0), (p, ry, size, c) => add(p, ry, size, c));
    });

    // pads
    const g: Goal = this.over ? { text: '', at: null } : this.goal();
    if (g.call && this.visitor) this.visitor.calling -= dt;
    for (const p of this.pads.values()) {
      const left = Math.max(0, p.pad.cost - p.pad.paid);
      const can = s.bags >= left;
      const hot = p.pad.id === 'candy' || p.pad.id === 'bribe';
      const tone: PadTone = hot ? 'red' : can ? 'gold' : 'dim';
      p.view.set(p.pad.title, `$${Math.ceil(left)}`, p.pad.paid / p.pad.cost, tone);
      p.view.update(dt, t, g.at && flat(g.at, p.at) < 0.5 ? 1 : can ? 0.45 : 0);
    }
    const showDrops = s.buildings.workshop > 0 && (w.guide < 0 || w.guide >= 4 || (w.guide === 3 && carrying));
    this.sellPad.root.visible = this.savePad.root.visible = showDrops;
    if (showDrops) {
      this.sellPad.set('Sell', `$${sellPrice(s)}`, 0, 'red');
      this.savePad.set('Christmas', '', 0, 'gold');
      this.sellPad.update(dt, t, carrying ? 0.26 : 0);
      this.savePad.update(dt, t, carrying ? 0.26 : 0);
    }

    this.arrows.update(t, this.pos, g.at ?? null, (g as Goal).high ?? 2);
    this.camera(dt);

    // words
    hud.stats(s);
    hud.setGoal(g.text, (g as Goal).tone ?? '');
    const high = (p: readonly [number, number], y: number) => new THREE.Vector3(p[0], kit.heightAt(p[0], p[1]) + y, p[1]);
    const boom = Math.ceil(w.boom ?? 0);
    this.signs.van.set(boom ? `Double price!<small>$${sellPrice(s)} a gift, ${boom} seconds</small>` : `Black market<small>$${sellPrice(s)} a gift, +Heat</small>`, boom ? 'hot' : '');
    this.place(this.signs.van, high(VAN, 8.2), showDrops);
    this.signs.sleigh.set(`Christmas<small>saves gifts, +Spirit</small>`);
    this.place(this.signs.sleigh, high(SLEIGH, 7.4), showDrops);
    const cap = benchCap(s);
    this.signs.bench.set(w.bench >= cap ? `${w.bench} FULL!` : `${w.bench}`, w.bench >= cap ? 'full' : '');
    this.place(this.signs.bench, stack.clone().setY(stack.y + 1.6 + Math.ceil(onBench / 10) * 0.8), w.bench > 0);
    let near: { pad: Pad; at: THREE.Vector3 } | null = null;
    for (const p of this.pads.values()) if (flat(p.at, this.pos) < 6.4 && (!near || flat(p.at, this.pos) < flat(near.at, this.pos))) near = p;
    if (near) this.signs.tip.set(`<b>${near.pad.title}</b>${near.pad.gives}`);
    this.place(this.signs.tip, near ? near.at.clone().add(new THREE.Vector3(0, 0.2, 3.5)) : this.pos, !!near && !this.frozen);
    const head = this.screen(this.pos.clone().add(new THREE.Vector3(1.6, 3.6, 0)));
    hud.bubbleAt(head.x, head.y, this.view.w);

    // trouble you cannot see
    hud.el.classList.toggle('trouble', this.foes.length > 0);
    const f = this.foes.find((x) => x.live && !this.screen(x.aim).on);
    const v = !f && this.visitor && !this.visitor.asked ? this.screen(this.visitor.pos) : null;
    if (v && !v.on && !this.over) hud.edgeTo(v, 'Visitor', true);
    else hud.edgeTo(f && !this.over ? this.screen(f.aim) : null, f ? { ufo: 'Saucer', humbug: 'Humbug', stray: 'Reindeer' }[f.kind] : '');
  }

  private camera(dt: number) {
    const cam = this.kit.stage.camera;
    const aspect = cam.aspect;
    const lead = 0.24;
    const k = 1 - Math.exp(-dt * 5.5);
    // trouble: step back and lean toward it, so there is something to aim at
    const foe = this.foes.filter((f) => f.live).sort((a, b) => Number(b.urgent) - Number(a.urgent) || flat(a.aim, this.pos) - flat(b.aim, this.pos))[0];
    const gap = foe ? flat(foe.aim, this.pos) : 0;
    const want = foe && gap < 62 ? Math.min(1, gap / 24) : 0;
    const e1 = 1 - Math.exp(-dt * 2.6);
    this.lean.x += ((want ? ((foe.aim.x - this.pos.x) / gap) * Math.min(14, gap * 0.42) : 0) - this.lean.x) * e1;
    this.lean.y += ((want ? ((foe.aim.z - this.pos.z) / gap) * Math.min(14, gap * 0.42) - foe.aim.y * 0.35 : 0) - this.lean.y) * e1;
    this.back += (want * 0.26 - this.back) * e1;
    this.look.x += (this.pos.x + this.vel.x * lead + this.lean.x - this.look.x) * k;
    this.look.z += (this.pos.z + this.vel.y * lead + this.lean.y - this.look.z) * k;
    this.look.y += (this.pos.y + 2.4 - this.look.y) * k;
    const dist = DIST * this.zoom * (1 + this.back) * (aspect < 0.8 ? 1.5 : aspect < 1.2 ? 1.2 : 1);
    // something tall between him and us: look more from above
    const dir = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
    let hidden = false;
    const p = new THREE.Vector3();
    for (let d = 1.5; d < 24 && !hidden; d += 1.5) {
      p.copy(this.pos).addScaledVector(dir, d).y += 2;
      if (Math.hypot(p.x, p.z) < 7.2 * (1 - p.y / 26)) {
        hidden = true;
        break;
      }
      for (const b of this.solids) {
        if (p.y > b.h) continue;
        const ox = p.x - b.x;
        const oz = p.z - b.z;
        const c = Math.cos(b.yaw);
        const s = Math.sin(b.yaw);
        if (Math.abs(ox * c - oz * s) < b.hw + 0.8 && Math.abs(ox * s + oz * c) < b.hd + 0.8) {
          hidden = true;
          break;
        }
      }
    }
    this.pitch += ((hidden ? 1.04 : PITCH) - this.pitch) * (1 - Math.exp(-dt * 3.2));
    const target = this.look.clone();
    target.z -= dist * 0.07;
    const at = new THREE.Vector3(target.x, target.y + Math.sin(this.pitch) * dist, target.z + Math.cos(this.pitch) * dist);
    if (this.camFrom) {
      this.camT += dt / 1.5;
      const e = Math.min(1, this.camT);
      const q = e * e * (3 - 2 * e);
      at.lerpVectors(this.camFrom.position, at.clone(), q);
      target.lerpVectors(this.camFrom.target, target.clone(), q);
      if (e >= 1) this.camFrom = null;
    }
    this.shake = Math.max(0, this.shake - dt * 2.2);
    if (this.shake > 0) {
      const m = this.shake * this.shake * 0.9;
      at.x += (Math.random() - 0.5) * m;
      at.y += (Math.random() - 0.5) * m;
    }
    cam.position.copy(at);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    this.focus.copy(this.look);
  }

  // ---------------------------------------------------------------- the end

  /** Test hook: start trouble right now. */
  trouble(kind: TownTrouble) {
    if (kind === 'boom') this.s.town!.boom = TOWN.boomSec;
    this.on({ type: 'trouble', kind });
  }

  destroy() {
    for (const f of this.off) f();
    for (const f of this.foes) f.dispose();
    this.visitor?.dispose();
    for (const p of this.pads.values()) p.view.dispose();
    this.sellPad.dispose();
    this.savePad.dispose();
    this.porters.dispose();
    this.arrows.dispose();
    this.fx.dispose();
    this.cash?.removeFromParent();
    this.santa.root.removeFromParent();
    this.hud.destroy();
    this.o.props.bench.shown = this.s.buildings.workshop > 0;
    this.o.props.van.open = 0.12;
    this.o.props.van.busy = 0;
    this.kit.spawnAt = null;
    this.kit.fireworks.onBurst = null;
    this.o.scene.play(null);
  }
}
