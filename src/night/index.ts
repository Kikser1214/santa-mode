/**
 * The Night: real-time 3D delivery run over the city against sunrise.
 *
 *   runNight(container, setup) -> Promise<NightResult>
 *
 * Builds everything inside `container` (canvas + DOM HUD), runs until sunrise / everything is
 * resolved / the player quits, cleans up completely and resolves.
 */
import * as THREE from 'three';
import type { NightResult, NightSetup } from '../core/types';
import { createRng } from '../core/rng';
import { createAtmosphere, createStage, type Quality } from '../render';
import { createGift, createSleighTeam } from '../assets/hero';
import { audio, type Sfx } from '../audio';
import { loadModels } from '../models';
import { NIGHT_MODELS } from '../models/sets';
import { buildCity } from './city';
import { View } from './field';
import { Feel } from './feel';
import { Life } from './life';
import { Fx } from './fx';
import {
  Beacons, DropRing, EMBER, GOLD, NEAR_RADIUS, PERFECT_RADIUS, Pointer, acceptRadius, assignTargets, makePayload, predict, stepPayload,
  type DropGrade, type Falling, type Prediction, type Target,
} from './deliveries';
import { Enemies, shotSamples, type Enemy, type SleighView } from './enemies';
import { ChaseCam, Flight, type FlightInput } from './flight';
import { Assist, AUTO_SLOW_SCALE } from './assist';
import { Controls, isTouchDevice } from './controls';
import { Coach, type Lesson } from './coach';
import { Hud, type Act } from './hud';
import { Barks, type BarkKey } from './barks';
import { Autopilot } from './autopilot';
import { clamp, damp, fmtTime, hdist, wrapAngle } from './util';

export interface NightOptions {
  /** Let the autopilot fly. */
  auto?: boolean;
  /** Start in first person. */
  firstPerson?: boolean;
  /** Start with pitch inverted (W dives, S climbs). The I key still toggles it mid-flight. */
  invertPitch?: boolean;
  quality?: Quality;
  /** Print fps and draw calls at the bottom. */
  debug?: boolean;
}

export interface NightDebugApi {
  state(): Record<string, unknown>;
  teleportToTarget(i: number): void;
  drop(): void;
  setTimeLeft(s: number): void;
  end(): void;
  setView(v: 'first' | 'third'): void;
  setAuto(on: boolean): void;
  setSlow(on: boolean): void;
  /** Put the nearest saucer right on top of the sleigh. */
  summonUfo(): void;
  /** What lives on the graphics card (src/night/shaders.mjs). */
  stage(): ReturnType<typeof createStage>;
  gpu(): { programs: { id: number; name: string }[]; geometries: number; textures: number; calls: number; tris: number };
}

declare global {
  interface Window {
    __night?: NightDebugApi;
    __ready?: boolean;
  }
}

/** Trees and street things from the other kits. */
const STREET_MODELS = ['pine', 'world_props'];
const SLOW_SCALE = 0.35;
const BOOST_DRAIN = 1;
const SLOW_DRAIN = 2.5;
/** How much faster than gravity a well aimed gift comes down. */
const STEERED_FALL = 1.9;
/** The automatic slow-down on final approach is cheap: about two magic per house. */
const AUTO_SLOW_DRAIN = 1;
/** Magic back in the tank for a PERFECT drop. */
const PERFECT_MAGIC = 2;
const INTRO = 1.9;
const OUTRO = 3.4;
/** Seconds (world time) a press may come too early (it waits for the green ring) or too late. */
const EARLY = 0.22;
const LATE = 0.22;

export async function runNight(container: HTMLElement, setup: NightSetup, opts: NightOptions = {}): Promise<NightResult> {
  await loadModels([...NIGHT_MODELS, ...STREET_MODELS]);
  return new Promise((resolve) => {
    const game = new NightGame(container, setup, opts, resolve);
    game.start();
  });
}

type Phase = 'countdown' | 'fly' | 'outro' | 'done';

class NightGame {
  private stage: ReturnType<typeof createStage>;
  private atmo: ReturnType<typeof createAtmosphere>;
  private rng: ReturnType<typeof createRng>;
  private city: ReturnType<typeof buildCity>;
  private targets: Target[];
  private view = new View();
  private life: Life;
  private feel: Feel;
  /** Drawn once behind the curtain, then thrown away. */
  private samples: THREE.Group | null = new THREE.Group();
  private hoofT = 0;
  private skimT = 0;
  private lastBack = new THREE.Vector3();
  private runners: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];
  private fx = new Fx();
  private beacons: Beacons;
  private ring = new DropRing();
  private pointer = new Pointer();
  private team: ReturnType<typeof createSleighTeam>;
  private flight: Flight;
  private cam: ChaseCam;
  private hud: Hud;
  private barks: Barks;
  private controls: Controls;
  private coach = new Coach();
  private assist = new Assist();
  private enemies: Enemies;
  private auto = new Autopilot();
  private autoOn: boolean;
  private pred: Prediction = { impact: new THREE.Vector3(), time: 0, target: null, miss: 1e9 };
  /** Metres from the predicted landing spot to the chimney, along and across the flight path. */
  private along = 1e9;
  private lateral = 1e9;
  /** How far off a drop may be this year. */
  private accept: number;
  /** 1 in the first year, 0 from the third on. */
  private gentle: number;
  private falling: Falling[] = [];
  /** The gift just dropped: the camera stays with it until it has landed (plus `left` seconds). */
  private watch: { t: Target; left: number } | null = null;
  private flyers: { obj: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number }[] = [];

  private phase: Phase = 'countdown';
  private phaseT = 0;
  private paused = false;
  private t = 0;
  private timeLeft: number;
  private magic: number;
  private armor: number;
  private coal: number;
  private hitsTaken = 0;
  private ufosDowned = 0;
  private wrongDrops = 0;
  /** Bumped on every drop and coal throw; the rig turns it into Santa's throwing motion. */
  private throws = 0;
  private aborted = false;
  private endReason: 'sunrise' | 'done' | 'quit' = 'sunrise';
  private slow = false;
  private forceSlow = false;
  private scale = 1;
  private wasBoosting = false;
  private wasSlow = false;
  // The action button.
  private act: Act = null;
  private grade: DropGrade = 'far';
  private foe: Enemy | null = null;
  private lastGood: { target: Target; miss: number; at: number } | null = null;
  private armed: { target: Target; until: number } | null = null;
  // Score: only for the pops and the last banner, the sim never sees it.
  private combo = 0;
  private bestCombo = 0;
  private perfects = 0;
  private score = 0;
  private passing: Target | null = null;
  // Threats that join one at a time in the gentle years.
  private flyT = 0;
  private wakeAt = Infinity;
  private wakeGap = 0;
  private woken = 0;
  private wokeT = -9;
  private houseOnScreen: { x: number; y: number; on: boolean } | null = null;
  private dropCd = 0;
  private coalCd = 0;
  /** Until then the button does not drop: it said THROW a moment ago. */
  private deafUntil = 0;
  private raf = 0;
  private last = 0;
  private frames = 0;
  private lowTimeSaid = false;
  private noMagicSaid = false;
  private focus: Target | null = null;
  private quality: Quality;
  private perf = { acc: 0, n: 0, checks: 0, fps: 60, calls: 0, tris: 0 };
  private listeners: [EventTarget, string, EventListener][] = [];
  private aimMid = new THREE.Vector3();
  private tagPos = new THREE.Vector3();
  private outroDir = new THREE.Vector3(1, 0.35, 0).normalize();

  constructor(
    private container: HTMLElement,
    private setup: NightSetup,
    private opts: NightOptions,
    private resolve: (r: NightResult) => void,
  ) {
    this.quality = opts.quality ?? 'high';
    this.stage = createStage(container, { quality: this.quality });
    this.atmo = createAtmosphere(this.stage, 'city-night');
    this.rng = createRng(setup.seed).fork('night');
    this.city = buildCity(setup.seed);
    // the town is denser than the one the round was timed for, so a nearer house is always to be had. The bots set this
    // number: at 365 clumsy pilots did better than they used to, at 415 good ones ran out of time
    this.targets = assignTargets(this.city, setup.deliveries, setup.seed, 385);
    this.beacons = new Beacons(this.targets);
    this.team = createSleighTeam({ reindeer: setup.reindeer, bad: setup.badSanta });
    this.gentle = clamp((3 - setup.year) / 2, 0, 1);
    this.accept = acceptRadius(setup.year);
    this.flight = new Flight(setup.sleigh.topSpeed, setup.sleigh.handling);
    this.cam = new ChaseCam(this.stage.camera);
    this.autoOn = !!opts.auto;
    this.timeLeft = setup.durationSec;
    this.magic = setup.magic;
    this.armor = Math.max(1, setup.sleigh.armor);
    this.coal = setup.sleigh.coalAmmo;
    const scene = this.stage.scene;
    this.life = new Life(this.city, setup.seed);
    this.feel = new Feel(setup.seed);
    this.city.onPop = (b, isCoal, first) => {
      if (!first && hdist(b.center, this.flight.pos) < 170) for (const c of b.chimneys) this.fx.cough(c, isCoal);
    };
    for (const kind of ['gift', 'bag', 'coal'] as const) this.samples!.add(createGift({ kind, seed: 1 }));
    this.samples!.add(...shotSamples());
    scene.add(this.samples!, this.life.root, this.feel.root, this.city.root, this.fx.root, this.beacons.root, this.ring.root, this.pointer.root, this.team.root);
    this.stage.renderer.info.autoReset = false;
    this.shafts0 = this.stage.post.shafts;
    if (opts.firstPerson) this.cam.mode = 'first';

    this.hud = new Hud(container, {
      resume: () => this.setPaused(false),
      pause: () => this.setPaused(true),
      quit: () => this.quit(),
      toggleInvert: () => (this.controls.invert = !this.controls.invert),
      isInverted: () => this.controls?.invert ?? !!opts.invertPitch,
      toggleView: () => this.toggleView(),
    });
    this.controls = new Controls(container, {
      action: () => this.action(),
      key: (c) => this.key(c),
      touch: () => this.hud.setTouch(true),
      blocked: () => this.paused || this.phase === 'done',
    });
    this.controls.invert = !!opts.invertPitch;
    this.controls.bindButtons(this.hud.actionBtn, this.hud.boostBtn);
    this.hud.setTouch(isTouchDevice());
    this.barks = new Barks((line) => this.hud.bark(line));
    this.enemies = new Enemies(this.city, this.fx, this.rng.fork('enemies'), this.setup.threats, this.targets, {
      steal: (from) => this.steal(from),
      hit: () => this.snowballHit(),
      spotted: () => {
        this.timeLeft = Math.max(0, this.timeLeft - 8);
        this.hud.pop('Spotted!', '8 seconds lost', 'bad');
        this.hud.hurt();
        this.barks.say('spotted', this.t);
      },
      chase: () => {
        this.barks.say('ufoSpotted', this.t, true);
      },
      sfx: (n) => {
        this.sfx(n);
        if (n === 'turret-fire' && this.rng.chance(0.35)) this.barks.say('turretFire', this.t);
      },
    }, this.gentle, this.gentle > 0, clamp((setup.year - 3) / 2, 0, 1));
    this.enemies.onDown = (e) => {
      const points = e.kind === 'ufo' ? 200 : 100;
      this.score += points;
      if (e.kind === 'ufo') {
        this.ufosDowned++;
        this.barks.say('ufoDown', this.t, true);
      }
      this.hud.pop(e.kind === 'ufo' ? 'UFO down!' : e.kind === 'turret' ? 'Cannon down!' : 'Drone down!', `+${points}`, 'alien', e.pos);
    };
    scene.add(this.enemies.root);

    // The first house is dead ahead, a few seconds away: the first thing a new player sees is a
    // light to fly to, already in front of the reindeer.
    const start = new THREE.Vector3(0, 44, this.city.half + 40);
    const RUN = 240;
    const fit = (t: Target) => Math.abs(start.z - t.chimney.z - RUN) + Math.abs(t.chimney.x) * 0.1 + (t.chimney.y > 22 ? 120 : 0);
    const first = [...this.targets].sort((a, b) => fit(a) - fit(b))[0];
    if (first) {
      start.x = first.chimney.x;
      start.z = Math.min(start.z, first.chimney.z + RUN);
      start.y = Math.max(44, this.city.heightAt(start.x, start.z) + 20);
      this.focus = first;
    }
    this.flight.place(start, Math.PI);
    this.flight.pose(this.team.root);
    this.cam.snap(this.flight);

    // When the threats join (years 1 and 2). From year 3 everything is out there from the start.
    const threats = this.enemies.sleeping;
    if (threats) {
      this.wakeAt = setup.durationSec * (0.15 + 0.17 * this.gentle);
      this.wakeGap = Math.max(9, (setup.durationSec * 0.82 - this.wakeAt) / threats);
    }
  }

  start() {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K | string, fn: (e: any) => void) => {
      t.addEventListener(type, fn as EventListener, { passive: false });
      this.listeners.push([t, type, fn as EventListener]);
    };
    on(window, 'keydown', () => audio.init());
    on(window, 'pointerdown', () => audio.init());
    on(window, 'resize', () => this.stage.resize());
    on(window, 'wheel', (e: WheelEvent) => {
      this.flight.throttle = clamp(this.flight.throttle - Math.sign(e.deltaY) * 0.08, 0, 1);
    });
    this.enemies.prepare();
    try {
      audio.init();
      audio.music('night');
    } catch {
      /* audio is optional */
    }
    const coal = this.targets.filter((t) => t.delivery.payload === 'coal').length;
    const n = this.targets.length;
    if (!n) this.hud.showTitle('Nothing to deliver', '', INTRO);
    else this.hud.showTitle(n === 1 ? 'One chimney' : `${n} chimneys`, coal === n ? 'All coal. Be done by sunrise.' : 'Be done by sunrise.', INTRO);
    this.installApi();
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  // ---------------------------------------------------------------- input
  /** Keys that are neither steering nor the action button. */
  private key(c: string) {
    if (c === 'Escape' || c === 'KeyP' || c === 'KeyH') {
      if (this.phase === 'fly' || this.phase === 'countdown') this.setPaused(!this.paused);
      return;
    }
    if (this.paused) return;
    if (c === 'KeyV') this.toggleView();
    if (c === 'KeyM') {
      this.controls.mouseSteer = !this.controls.mouseSteer;
      this.hud.pop(`Mouse steering ${this.controls.mouseSteer ? 'on' : 'off'}`, '', 'soft');
    }
    if (c === 'KeyI') {
      this.controls.invert = !this.controls.invert;
      this.hud.pop(`Up and down ${this.controls.invert ? 'inverted' : 'normal'}`, '', 'soft');
    }
    if (c === 'KeyF' && this.phase === 'fly') this.tryCoal(null);
  }

  private toggleView() {
    this.cam.mode = this.cam.mode === 'third' ? 'first' : 'third';
  }

  private setPaused(p: boolean) {
    this.paused = p;
    this.hud.setPaused(p);
    this.controls.release();
    if (p) audio.flight(null);
  }

  private quit() {
    this.aborted = true;
    this.endReason = 'quit';
    this.setPaused(false);
    this.finish();
  }

  // ---------------------------------------------------------------- actions
  private dropOrigin() {
    const a = this.team.anchors?.drop;
    const p = new THREE.Vector3();
    if (a) a.getWorldPosition(p);
    else p.copy(this.flight.pos).y -= 0.5;
    return p;
  }
  private dropVelocity() {
    return this.flight.vel.clone().multiplyScalar(0.92).add(new THREE.Vector3(0, -2, 0));
  }

  /**
   * Space, click or tap. Near a chimney it is always about the drop: green ring, it goes; a moment
   * too early, it waits for green. Otherwise it throws coal at whatever is after the sleigh.
   */
  private action() {
    if (this.phase === 'countdown') return this.skipIntro();
    if (this.phase !== 'fly' || this.autoOn) return;
    if (this.readyTarget()) return void this.tryDrop();
    // the thumb was still going for the throw: that is not a gift in the snow
    if (this.t < this.deafUntil) return;
    if (this.dropEta() < EARLY && this.pred.target) {
      this.armed = { target: this.pred.target, until: this.t + 2.2 };
      return;
    }
    if (this.foe && this.coal > 0) {
      this.tryCoal(this.foe);
      this.coach.done('coal');
      return;
    }
    this.tryDrop();
  }

  /** The house a drop would reach right now, forgiving a press that is a hair late. */
  private readyTarget(): { target: Target; miss: number } | null {
    const p = this.pred;
    if (p.target && p.target.status === 'pending' && p.miss <= this.accept) return { target: p.target, miss: p.miss };
    const g = this.lastGood;
    if (g && g.target.status === 'pending' && this.t - g.at < LATE) return { target: g.target, miss: this.accept };
    return null;
  }

  /** World seconds until the ring turns green on this line, or Infinity. */
  private dropEta() {
    if (this.lateral > this.accept * 0.97 || this.along <= 0) return Infinity;
    const enter = this.along - Math.sqrt(this.accept ** 2 - this.lateral ** 2);
    return Math.max(0, enter) / Math.max(5, this.flight.speed);
  }

  private tryDrop() {
    if (this.dropCd > 0) return;
    const ready = this.readyTarget();
    let tg = ready?.target ?? null;
    let miss = ready?.miss ?? 0;
    if (!ready) {
      // Green lands, yellow does not: a press just outside the ring is a gift in the snow. Only
      // someone who has never dropped one is stopped from doing that.
      const p = this.pred;
      const close = p.target && p.target.status === 'pending' && p.miss < this.accept * 1.7;
      if (!close || !this.coach.knows('drop')) {
        this.sfx('deny');
        this.dropCd = 0.4;
        if (p.target && p.miss < NEAR_RADIUS) this.hud.pop('Wait for green', '', 'soft');
        return;
      }
      tg = p.target;
      miss = p.miss;
    }
    if (!tg) return;
    this.dropCd = 0.35;
    this.armed = null;
    const obj = makePayload(tg);
    const pos = this.dropOrigin();
    obj.position.copy(pos);
    this.stage.scene.add(obj);
    tg.status = 'falling';
    // A good drop is steered the last few metres, so green always means it goes in.
    let steer: THREE.Vector3 | null = null;
    let air = 1;
    if (ready) {
      const p = pos.clone();
      const v = this.dropVelocity();
      air = 0;
      while (air < 8 && !(v.y < 0 && p.y <= tg.chimney.y)) {
        stepPayload(p, v, 1 / 60);
        air += 1 / 60;
      }
      steer = tg.chimney.clone().sub(p).setY(0);
    }
    this.falling.push({
      obj,
      pos,
      vel: this.dropVelocity(),
      spin: new THREE.Vector3(this.rng.range(-4, 4), this.rng.range(-4, 4), this.rng.range(-4, 4)),
      target: tg,
      sink: -1,
      age: 0,
      steer,
      air,
      miss,
    });
    this.watch = { t: tg, left: ready ? 0.55 : 0.25 };
    this.throws++;
    this.sfx('drop');
    if (ready) this.coach.done('drop');
  }

  private tryCoal(at: Enemy | THREE.Vector3 | null) {
    if (this.coalCd > 0) return;
    if (this.coal <= 0) {
      this.sfx('deny');
      this.hud.pop('Out of coal', '', 'soft');
      this.coalCd = 0.5;
      return;
    }
    this.coal--;
    this.coalCd = 0.45;
    const from = new THREE.Vector3();
    const sack = this.team.anchors?.sack;
    if (sack) sack.getWorldPosition(from);
    else from.copy(this.flight.pos).y += 1.5;
    let aimDir: THREE.Vector3;
    const foe = at && 'kind' in at ? at : null;
    const point = at ? ('kind' in at ? at.pos : at) : null;
    if (point) aimDir = point.clone().sub(from).normalize();
    else if (this.cam.mode === 'first') aimDir = this.stage.camera.getWorldDirection(new THREE.Vector3());
    else aimDir = this.flight.fwd.clone().lerp(this.stage.camera.getWorldDirection(new THREE.Vector3()), 0.5).normalize();
    this.enemies.throwCoal(from, this.flight.vel, aimDir, foe);
    this.throws++;
  }

  private steal(from: THREE.Vector3): boolean {
    const pending = this.targets.filter((t) => t.status === 'pending');
    if (!pending.length) return false;
    const tg = pending[this.rng.int(0, pending.length - 1)];
    tg.status = 'stolen';
    const obj = makePayload(tg);
    this.stage.scene.add(obj);
    this.flyers.push({ obj, from: this.flight.pos.clone(), to: from.clone(), t: 0 });
    this.hud.pop('Gift stolen!', tg.delivery.from, 'bad');
    this.combo = 0;
    this.hud.hurt();
    this.barks.say('stolen', this.t, true);
    return true;
  }

  private damage(kind: 'hit' | 'crash') {
    this.hitsTaken++;
    this.armor--;
    this.hud.hurt();
    this.cam.shake = Math.min(1.4, this.cam.shake + (kind === 'crash' ? 1.2 : 0.8));
    if (this.armor <= 0) {
      const pending = this.targets.filter((t) => t.status === 'pending');
      this.armor = Math.max(1, this.setup.sleigh.armor);
      this.sfx('crash');
      if (pending.length) {
        // one parcel in the first two years, two in the third and fourth, three in the last
        const n = Math.min(pending.length, 1 + Math.floor((Math.min(5, this.setup.year) - 1) / 2));
        let last = '';
        for (let i = 0; i < n; i++) {
          const tg = pending.splice(this.rng.int(0, pending.length - 1), 1)[0];
          tg.status = 'stolen';
          last = tg.delivery.payload;
        }
        this.hud.pop('Wrecked!', n > 1 ? `Lost ${n} parcels` : `Lost one ${last}`, 'bad');
        this.combo = 0;
        this.fx.boom(this.flight.pos.clone());
        this.barks.say('crash', this.t, true);
      }
    } else {
      this.sfx(kind === 'hit' ? 'hit' : 'crash');
      this.barks.say('hit', this.t);
    }
  }

  private snowballHit() {
    if (this.phase !== 'fly') return;
    this.flight.speed *= 0.6;
    this.damage('hit');
  }

  private sfx(name: Sfx | string) {
    try {
      audio.sfx(name as Sfx);
    } catch {
      /* optional */
    }
  }

  // ---------------------------------------------------------------- frame
  private frame(realDt: number) {
    const info = this.stage.renderer.info;
    info.reset();
    if (this.paused) {
      this.stage.render(0);
      return;
    }
    this.t += realDt;
    this.phaseT += realDt;
    this.dropCd -= realDt;
    this.coalCd -= realDt;
    const f = this.flight;
    const flying = this.phase === 'fly';

    // What the player (or the autopilot) wants.
    let input: FlightInput = flying ? this.controls.read(realDt) : { turn: 0, pitch: 0, throttle: 0, boost: false };
    let wantSlow = flying && (this.forceSlow || this.controls.slowKey);
    if (flying && this.autoOn) {
      const a = this.auto.update(realDt, f, this.targets, this.pred, this.accept, this.enemies, this.magic, this.coal, this.t);
      input = a.input;
      wantSlow = wantSlow || a.slow;
      if (a.drop) this.tryDrop();
      if (a.coalAt) this.tryCoal(a.coalAt);
    }
    // The co-pilot: height, a hand on the reins, and a breath of slow time for the drop.
    const steerFor = flying ? this.focus : null;
    this.assist.update(realDt * this.scale, f, this.city, steerFor, input, flying && !this.autoOn ? 0.3 : 0);
    if (flying) input.turn = clamp(input.turn + this.assist.turn, -1, 1);
    const autoSlow = flying && !wantSlow && !input.boost && this.magic > 0.5 && this.assist.wantsSlow(realDt, this.pred, this.along, this.lateral, this.accept);

    // Magic.
    const canMagic = this.magic > 0;
    this.slow = (wantSlow || autoSlow) && canMagic;
    const boosting = input.boost && canMagic;
    if (flying) {
      const drain = (boosting ? BOOST_DRAIN : 0) + (this.slow ? (wantSlow ? SLOW_DRAIN : AUTO_SLOW_DRAIN) : 0);
      this.magic = Math.max(0, this.magic - drain * realDt);
      if (this.magic <= 0 && !this.noMagicSaid && (input.boost || wantSlow)) {
        this.noMagicSaid = true;
        this.barks.say('outOfMagic', this.t, true);
      }
      if (boosting && !this.wasBoosting) {
        this.sfx('boost');
        this.cam.punch += 9;
      }
      if (this.slow && !this.wasSlow && wantSlow) this.sfx('time-slow');
      if (boosting) this.coach.done('boost');
    }
    this.wasBoosting = boosting;
    this.wasSlow = this.slow;
    // A landing gets half a second of slow time of its own, so the burst is there to be enjoyed.
    if (this.watch && this.watch.t.status !== 'falling' && (this.watch.left -= realDt) <= 0) this.watch = null;
    const landing = flying && this.watch?.t.status === 'delivered' && !boosting;
    this.scale = damp(this.scale, this.slow ? (wantSlow ? SLOW_SCALE : AUTO_SLOW_SCALE) : landing ? 0.4 : 1, 14, realDt);
    const dt = realDt * this.scale;

    if (this.phase === 'countdown') this.updateCountdown(realDt);
    else if (this.phase === 'fly') {
      const hit = f.update(dt, Math.max(dt, realDt * 0.65), input, this.city, boosting, this.assist);
      if (hit && f.invuln <= 0) {
        f.invuln = 1;
        this.damage('crash');
        this.fx.splat(f.pos.clone(), 0xdfe9f5, 30);
      }
      this.timeLeft -= dt;
      this.flyT += dt;
      this.wakeThreats();
      if (this.timeLeft < 30 && !this.lowTimeSaid) {
        this.lowTimeSaid = true;
        this.barks.say('lowTime', this.t, true);
      }
      if (boosting && f.speedFrac > 1.2 && this.rng.chance(realDt * 0.15)) this.barks.say('boost', this.t);
    } else if (this.phase === 'outro') {
      f.speed = damp(f.speed, f.boostSpeed, 1.5, realDt);
      f.yaw = f.yaw + Math.atan2(Math.sin(Math.atan2(this.outroDir.x, this.outroDir.z) - f.yaw), Math.cos(Math.atan2(this.outroDir.x, this.outroDir.z) - f.yaw)) * Math.min(1, realDt * 1.2);
      // up over the roofs, then level: the town lies below, the sun comes up ahead
      f.pitch = damp(f.pitch, f.pos.y < 78 ? 0.36 : 0.05, 1.8, realDt);
      f.bank = damp(f.bank, 0, 2, realDt);
      f.fwd.set(Math.sin(f.yaw) * Math.cos(f.pitch), Math.sin(f.pitch), Math.cos(f.yaw) * Math.cos(f.pitch));
      f.vel.copy(f.fwd).multiplyScalar(f.speed);
      f.pos.addScaledVector(f.vel, realDt);
      if (this.phaseT > OUTRO) this.complete();
    }
    f.pose(this.team.root);
    if (this.phase === 'countdown') this.team.root.position.y += Math.sin(this.t * 2) * 0.3;
    this.team.update(dt, this.t, { speed: clamp(f.speedFrac, 0, 1), bank: clamp(f.bank, -1, 1), pitch: clamp(f.pitch / 0.5, -1, 1), boost: boosting || this.phase === 'outro', throw: this.throws });
    this.team.root.updateMatrixWorld(true);

    // Prediction for aiming (and the autopilot next frame).
    predict(this.city, this.targets, this.dropOrigin(), this.dropVelocity(), this.accept, this.pred);
    this.lineUp();
    if (flying && this.armed) {
      if (this.t > this.armed.until || this.armed.target.status !== 'pending') this.armed = null;
      else if (this.pred.target === this.armed.target && this.pred.miss <= this.accept * 0.9) this.tryDrop();
    }

    this.updatePayloads(dt);
    this.enemies.update(dt, this.t, this.sleighView(), flying);
    if (this.frames > 2) this.enemies.cull(f.pos);
    this.foe = flying ? this.enemies.threat(this.sleighView()) : null;
    const was = this.act;
    this.act = !flying ? null : this.readyTarget() || this.dropEta() < EARLY ? 'drop' : this.foe && this.coal > 0 ? 'coal' : null;
    if (was === 'coal' && this.act !== 'coal') this.deafUntil = this.t + 0.5;
    const dawn = clamp(1 - this.timeLeft / Math.max(1, this.setup.durationSec), 0, 1);
    this.city.update(dt, this.t, dawn);
    this.life.update(dt, this.t, { pos: f.pos, fwd: f.fwd, speed: f.speed, dawn, flying });
    this.trail(dt, boosting);

    // Camera.
    if (this.phase === 'countdown') this.introCamera();
    else if (this.phase === 'outro') {
      // a finished round looks down on the town it has lit, a late one into the sun
      this.cam.outro(realDt, f, this.endReason === 'done' && this.timeLeft > 12 ? 10 : 2.5);
    } else {
      // Within ~120 m of the focus chimney, frame sleigh, ring and chimney together.
      const fc = this.focus && this.focus.status === 'pending' ? this.focus : null;
      const lookOut = this.foe?.kind === 'ufo' && this.act !== 'drop' && this.foe.pos.distanceTo(f.pos) < 60 ? this.foe.pos : null;
      const aimPt = this.watch ? this.watch.t.chimney : fc && this.facing(fc) < 0.6 && hdist(fc.chimney, f.pos) < 120 ? this.aimMid.copy(this.pred.impact).lerp(fc.chimney, 0.5) : null;
      this.cam.update(realDt, f, this.team.anchors?.fpCamera, this.city, this.slow, aimPt, lookOut);
    }
    this.focus = this.findFocus();
    this.watchPass();
    const fc2 = this.focus;
    this.beacons.update(realDt, this.t, this.stage.camera.position, fc2 ? fc2.i : -1);
    const ringOn = this.phase !== 'outro' && fc2 && fc2.status === 'pending' && hdist(fc2.chimney, f.pos) < 280 && !(this.pred.target === fc2 && this.along < -this.accept - 3) ? fc2 : null;
    const ringMiss = this.pred.target === fc2 ? this.pred.miss : 200;
    this.ring.update(realDt, ringOn, ringMiss, this.accept, this.grade, this.t);
    if (fc2) {
      const camYaw = Math.atan2(f.pos.x - this.stage.camera.position.x, f.pos.z - this.stage.camera.position.z);
      const to = Math.atan2(fc2.chimney.x - f.pos.x, fc2.chimney.z - f.pos.z);
      this.pointer.update(realDt, this.t, f.pos, camYaw, wrapAngle(to - camYaw), flying && this.cam.mode === 'third' && hdist(fc2.chimney, f.pos) > 45, fc2.delivery.payload === 'coal');
    } else this.pointer.root.visible = false;
    this.fx.update(dt, this.stage.camera, this.stage.renderer.domElement.clientHeight || 720);
    this.feel.update(dt, this.t, { vel: f.vel, speedFrac: f.speedFrac, boost: clamp((f.speedFrac - 1.02) / 0.4, 0, 1), dawn, runners: this.runners, on: this.cam.mode === 'third' || this.phase === 'outro' }, this.stage.camera.position);
    this.life.smoke.update(dt, this.stage.camera);

    this.atmo.update(realDt, this.t, { focus: f.pos, dawn });
    try {
      audio.flight(this.phase === 'done' ? null : { speed: clamp(f.speedFrac, 0, 1), boost: boosting, urgency: dawn });
    } catch {
      /* optional */
    }

    this.updateHud(realDt, dawn, boosting);
    const warm = this.frames < 2;
    this.view.all = warm;
    this.view.detail = this.quality === 'high' ? 1.25 : this.quality === 'low' ? 0.75 : 1;
    this.view.set(this.stage.camera);
    this.city.pack(this.view);
    this.life.pack(this.view);
    // snow and smoke take the light of the hour
    const amb = this.atmo.ambientColor;
    this.fx.soft.light.setRGB(0.24 + amb.r * 0.75, 0.25 + amb.g * 0.75, 0.3 + amb.b * 0.75);
    // sun through the streets in the last half minute
    // a sleeping town is dark: the picture opens up as it wakes, and again with the sun
    this.stage.post.exposure = 0.8 + 0.1 * this.city.awake() + 0.12 * smooth(0.6, 0.95, dawn);
    this.stage.post.shafts = this.shafts0 + 0.85 * smooth(0.8, 1, dawn);
    if (warm) this.warmUp();
    else {
      // the curtain goes up
      if (this.fadeK > 0) this.fadeK = Math.max(0, this.fadeK - realDt * 2.6);
      this.stage.post.fade = this.fadeK;
      this.stage.render(realDt);
    }

    // Perf bookkeeping and quality.
    this.perf.calls = info.render.calls;
    this.perf.tris = info.render.triangles;
    this.frames++;
    if (this.frames === 3) window.__ready = true;
    this.perfTick(realDt);

    if (flying) this.checkEnd();
  }

  private fadeK = 1;
  private shafts0 = 0;
  /**
   * The first two frames are drawn behind a dark curtain with everything visible at once: every shader,
   * texture and buffer the flight can need is on the graphics card before the player sees anything.
   */
  private warmUp() {
    const hidden: THREE.Object3D[] = [];
    const culled: THREE.Object3D[] = [];
    const casters: THREE.Object3D[] = [];
    // three.js looks up the shared shadow program again only when the kind of mesh changes, and its first shadow
    // pass runs before any light is counted: without this the first falling gift would build a program in flight
    const fresh = ((_r: unknown, _o: unknown, _c: unknown, _s: unknown, _g: unknown, m: THREE.Material) => {
      m.needsUpdate = true;
    }) as unknown as THREE.Object3D['onBeforeShadow'];
    this.samples?.position.copy(this.flight.pos);
    this.stage.scene.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
      if (o.frustumCulled) {
        culled.push(o);
        o.frustumCulled = false;
      }
      if (o.castShadow && !Object.hasOwn(o, 'onBeforeShadow')) {
        casters.push(o);
        o.onBeforeShadow = fresh;
      }
    });
    this.stage.post.fade = 1;
    this.stage.render(0);
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    for (const o of casters) delete (o as { onBeforeShadow?: unknown }).onBeforeShadow;
    if (this.frames === 1 && this.samples) {
      this.stage.scene.remove(this.samples);
      this.samples = null;
    }
  }

  /** The sleigh is already flying while the camera swings round behind it: no countdown. */
  private updateCountdown(realDt: number) {
    const f = this.flight;
    f.speed = f.topSpeed * 0.8;
    f.vel.copy(f.fwd).multiplyScalar(f.speed);
    f.pos.addScaledVector(f.vel, realDt * 0.6);
    if (this.phaseT > 0.4 && this.phaseT - realDt <= 0.4) this.barks.say('start', this.t, true);
    if (this.phaseT >= INTRO) this.skipIntro();
  }
  private skipIntro() {
    if (this.phase !== 'countdown') return;
    this.phase = 'fly';
    this.phaseT = 0;
    this.sfx('bell');
    this.flight.speed = this.flight.topSpeed;
  }

  // ---------------------------------------------------------------- what is going on around the sleigh
  private sleighView(): SleighView {
    const f = this.flight;
    return { pos: f.pos, vel: f.vel, fwd: f.fwd, speed: f.speed, topSpeed: f.topSpeed, boosting: f.boosting };
  }

  /** Angle between the nose and a house (radians, 0 = dead ahead). */
  private facing(t: Target) {
    const f = this.flight;
    return Math.abs(wrapAngle(Math.atan2(t.chimney.x - f.pos.x, t.chimney.z - f.pos.z) - f.yaw));
  }

  /** How the predicted landing spot sits relative to its chimney, and how good a drop would be. */
  private lineUp() {
    const p = this.pred;
    this.along = this.lateral = 1e9;
    this.grade = 'far';
    if (!p.target) return;
    const dx = p.target.chimney.x - p.impact.x;
    const dz = p.target.chimney.z - p.impact.z;
    const sin = Math.sin(this.flight.yaw);
    const cos = Math.cos(this.flight.yaw);
    this.along = dx * sin + dz * cos;
    this.lateral = Math.abs(dx * cos - dz * sin);
    if (p.miss <= PERFECT_RADIUS) this.grade = 'perfect';
    else if (p.miss <= this.accept) this.grade = 'good';
    else if (p.miss < NEAR_RADIUS) this.grade = 'close';
    if (p.miss <= this.accept) this.lastGood = { target: p.target, miss: p.miss, at: this.t };
  }

  /** Years 1 and 2: the first drops are unopposed, then one more threat at a time. */
  private wakeThreats() {
    if (!this.enemies.sleeping) return;
    const done = this.targets.filter((t) => t.status !== 'pending' && t.status !== 'falling').length;
    // One more after every house from the second (third) on; a slow round gets them by the clock.
    const byRoute = done >= this.woken + 1 + Math.round(this.gentle);
    if (!byRoute && this.flyT < this.wakeAt) return;
    if (this.flyT < this.wokeT + 5) return;
    this.enemies.wakeNext(this.sleighView(), this.focus);
    this.woken++;
    this.wokeT = this.flyT;
    this.wakeAt = this.flyT + this.wakeGap;
  }

  /** Flying past a house without a drop ends the streak and earns a fresh slow-down next time. */
  private watchPass() {
    const p = this.pred;
    if (p.target && p.target.status === 'pending' && p.miss < 25) this.passing = p.target;
    const w = this.passing;
    if (!w) return;
    if (w.status !== 'pending') this.passing = null;
    else if (hdist(w.chimney, this.flight.pos) > 80) {
      this.passing = null;
      this.combo = 0;
      this.assist.rearm();
    }
  }

  private introCamera() {
    const f = this.flight;
    const k = clamp(this.phaseT / INTRO, 0, 1);
    const e = k * k * (3 - 2 * k);
    const ang = (1 - e) * 2.3;
    const dist = 26 - e * 11.5;
    const back = new THREE.Vector3(-Math.sin(f.yaw), 0, -Math.cos(f.yaw));
    back.applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
    const cam = this.stage.camera;
    cam.position.copy(f.pos).addScaledVector(back, dist).add(new THREE.Vector3(0, 3 + (1 - e) * 2 + e * 1.6, 0));
    cam.lookAt(f.pos.clone().add(new THREE.Vector3(0, 1.5, 0)).addScaledVector(f.fwd, e * 10));
    cam.fov = 55;
    cam.updateProjectionMatrix();
    this.cam.pos.copy(cam.position);
    this.cam.look.copy(f.pos).addScaledVector(f.fwd, 10);
  }

  private trail(dt: number, boosting: boolean) {
    const f = this.flight;
    const cos = Math.cos(f.yaw), sin = Math.sin(f.yaw);
    BACK.copy(f.pos).addScaledVector(f.fwd, -1.9);
    this.runners[0].set(BACK.x - cos * 0.8, BACK.y + 0.1 - f.bank * 0.35, BACK.z + sin * 0.8);
    this.runners[1].set(BACK.x + cos * 0.8, BACK.y + 0.1 + f.bank * 0.35, BACK.z - sin * 0.8);
    if (this.phase === 'countdown' || dt <= 0) {
      this.lastBack.copy(BACK);
      return;
    }
    // Dust that has come off the ribbons: strewn along the way since the last frame, so it never beads.
    const g = this.fx.glow;
    const n = boosting ? 5 : 2;
    for (const run of this.runners)
      for (let k = 0; k < n; k++) {
        AT.copy(run).lerp(SIDE.copy(run).sub(BACK).add(this.lastBack), this.rng());
        g.emit({ count: 1, pos: AT, vel: SIDE.copy(f.vel).multiplyScalar(0.12), spread: boosting ? 2.4 : 1, color: boosting ? CYAN : DUST, vary: 0.8, size: boosting ? 0.24 : 0.15, sizeEnd: 0.03, life: boosting ? 1 : 1.3, gravity: 2, drag: 1.6, jitter: 0.3 });
      }
    this.lastBack.copy(BACK);
    // Hooves strike sparks from thin air, one pair after the other.
    this.hoofT += dt * (6 + f.speedFrac * 9);
    if (this.hoofT > 1) {
      this.hoofT %= 1;
      const pairs = Math.ceil(this.setup.reindeer / 2);
      const pair = this.rng.int(0, Math.max(0, pairs - 1));
      const s = this.rng.chance(0.5) ? 0.66 : -0.66;
      AT.copy(f.pos).addScaledVector(f.fwd, 3.5 + pair * 2.25 + this.rng.range(-0.7, 0.7));
      AT.x += cos * s;
      AT.z -= sin * s;
      AT.y -= 0.5;
      g.emit({ count: 5, pos: AT, vel: SIDE.copy(f.vel).multiplyScalar(0.55), spread: 1.8, color: boosting ? CYAN : DUST, size: 0.2, sizeEnd: 0.03, life: 0.6, gravity: 5, drag: 1.2 });
    }
    // Rudolph's nose leaves a faint red thread.
    AT.copy(f.pos).addScaledVector(f.fwd, 4 + this.setup.reindeer * 1.1).y += 1.2;
    if (this.rng.chance(0.5)) g.emit({ count: 1, pos: AT, spread: 0.2, color: NOSE, size: 0.3, life: 0.5 });
    // Skimming a roof or a treetop tears the snow off it.
    this.skimT -= dt;
    if (this.skimT <= 0) {
      this.skimT = 0.035;
      AT.copy(f.pos).addScaledVector(f.fwd, 5);
      let h = this.city.heightAt(AT.x, AT.z);
      const tree = h ? null : this.city.treeNear(AT.x, AT.z, 6);
      if (tree) {
        h = tree.h;
        AT.x = tree.x;
        AT.z = tree.z;
      }
      const gap = f.pos.y - h;
      if (h > 3 && gap < 17) {
        AT.y = h * (tree ? 0.8 : 0.9) + 0.4;
        this.fx.powder(AT, f.vel, gap < 9 ? 5 : 2);
      }
    }
  }

  private updatePayloads(dt: number) {
    for (const p of this.falling) {
      const tg = p.target;
      if (p.sink >= 0) {
        p.sink += dt;
        p.obj.position.set(tg.chimney.x, tg.chimney.y + 0.6 - p.sink * 4, tg.chimney.z);
        p.obj.scale.setScalar(Math.max(0.01, 1 - p.sink * 2.5));
        continue;
      }
      const py = p.pos.y;
      // A green drop goes down quicker than it would fall: it lands while the house is still in front.
      const fdt = dt * (p.steer ? STEERED_FALL : 1);
      stepPayload(p.pos, p.vel, fdt);
      p.age += fdt;
      p.obj.position.copy(p.pos);
      if (p.steer) {
        const k = clamp(p.age / p.air, 0, 1);
        p.obj.position.addScaledVector(p.steer, k * k * (3 - 2 * k));
      }
      p.obj.rotation.x += p.spin.x * dt;
      p.obj.rotation.y += p.spin.y * dt;
      p.obj.rotation.z += p.spin.z * dt;
      if (this.rng.chance(0.6)) this.fx.glow.emit({ count: 1, pos: p.obj.position, spread: 0.3, color: tg.delivery.payload === 'coal' ? new THREE.Color(3, 0.8, 0.3) : new THREE.Color(3, 2.2, 0.9), size: 0.4, life: 0.6 });
      if (py >= tg.chimney.y && p.pos.y < tg.chimney.y) {
        if (p.steer || hdist(p.pos, tg.chimney) <= this.accept) {
          p.sink = 0;
          this.delivered(tg, p.miss);
          continue;
        }
      }
      if (p.steer) continue;
      const h = this.city.heightAt(p.pos.x, p.pos.z);
      if (p.pos.y <= h || p.pos.y < -5) {
        p.pos.y = h;
        this.fx.splat(p.pos.clone(), 0xdfe9f5, 22);
        tg.status = 'missed';
        this.wrongDrops++;
        p.sink = 99;
        p.obj.visible = false;
        this.sfx('miss');
        this.combo = 0;
        this.hud.pop('Missed!', tg.delivery.from, 'bad', p.pos);
        this.barks.say('missed', this.t);
      }
    }
    this.falling = this.falling.filter((p) => {
      if (p.sink > 0.45) {
        this.stage.scene.remove(p.obj);
        return false;
      }
      return true;
    });
    for (const fl of this.flyers) {
      fl.t += dt;
      const k = Math.min(1, fl.t / 1.1);
      fl.obj.position.lerpVectors(fl.from, fl.to, k * k);
      fl.obj.rotation.y += dt * 8;
      fl.obj.scale.setScalar(1 - k * 0.7);
      if (k >= 1) this.stage.scene.remove(fl.obj);
    }
    this.flyers = this.flyers.filter((fl) => fl.t < 1.1);
  }

  private delivered(tg: Target, miss: number) {
    tg.status = 'delivered';
    const coal = tg.delivery.payload === 'coal';
    const perfect = miss <= PERFECT_RADIUS;
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const points = 100 * this.combo + (perfect ? 100 : 0);
    this.score += points;
    const at = tg.chimney.clone().setY(tg.chimney.y + 0.5);
    this.fx.deliver(at, coal, perfect);
    if (!coal) this.life.cheer(tg.building);
    this.cam.punch += perfect ? 5 : 3;
    this.city.wake(tg.building, coal, this.targets.filter((t) => t.status === 'delivered').length / this.targets.length, this.flight.fwd);
    this.ring.burst(tg.chimney, perfect ? new THREE.Color(3, 2.3, 0.8) : coal ? new THREE.Color(3, 0.9, 0.3) : new THREE.Color(0.5, 3, 1.1), perfect);
    this.sfx('deliver');
    if (perfect) {
      this.perfects++;
      this.sfx('badge');
      this.magic = Math.min(this.setup.magic, this.magic + PERFECT_MAGIC);
    } else if (!coal) this.sfx(tg.delivery.alignment === 'naughty' ? 'cash' : 'spirit');
    this.hud.pop(perfect ? 'PERFECT!' : coal ? 'Coal delivered' : 'Delivered!', `+${points}`, perfect ? 'gold' : 'good', tg.chimney.clone().setY(tg.chimney.y + 6));
    const key: BarkKey = coal ? 'coalDelivered' : tg.delivery.alignment === 'naughty' ? 'deliveredNaughty' : 'deliveredNice';
    this.barks.say(key, this.t);
  }

  /** The next house: near and roughly ahead, and it stays the next one until another is clearly better. */
  private findFocus(): Target | null {
    if (this.autoOn && this.auto.current && this.auto.current.status === 'pending') return this.auto.current;
    if (this.pred.target && this.pred.target.status === 'pending' && this.pred.miss < NEAR_RADIUS) return this.pred.target;
    const f = this.flight;
    const cost = (t: Target) => {
      const d = hdist(t.chimney, f.pos);
      const ang = this.facing(t);
      // Just flew past it: anything ahead is a better idea than circling.
      return d + ang * 55 + (d < 75 && ang > 1 ? 170 : 0);
    };
    let best: Target | null = null;
    let bd = 1e9;
    for (const t of this.targets) {
      if (t.status !== 'pending') continue;
      const c = cost(t);
      if (c < bd) {
        bd = c;
        best = t;
      }
    }
    const cur = this.focus;
    if (cur && cur.status === 'pending' && best && cost(cur) < bd * 1.3 + 25) return cur;
    return best;
  }

  private updateHud(realDt: number, dawn: number, boosting: boolean) {
    const f = this.flight;
    const cam = this.stage.camera;
    const flying = this.phase === 'fly';
    const left = this.targets.filter((t) => t.status === 'pending' || t.status === 'falling').length;
    const fc = this.focus && this.focus.status === 'pending' ? this.focus : null;
    const dist = fc ? hdist(fc.chimney, f.pos) : 0;
    const off = fc ? this.facing(fc) : 9;
    const ready = !!this.readyTarget();

    // Lessons, most urgent first.
    const want: Lesson[] = [];
    if (flying && !this.autoOn) {
      if (!this.coach.knows('steer') && ((this.controls.steered > 0.8 && off < 0.3) || this.targets.some((t) => t.status === 'delivered'))) this.coach.done('steer');
      if (ready) want.push('drop');
      if (this.act === 'coal') want.push('coal');
      if (!ready && this.act !== 'drop') want.push('steer');
      if (this.coach.knows('drop') && fc && dist > 230 && off < 0.35 && this.magic > 4) want.push('boost');
    }
    const threats = flying && this.enemies.all.length > 0;
    // Nobody reads while a gift is on its way down.
    if (this.watch) want.length = 0;
    const prompt = this.coach.update(realDt, want, this.controls.kind);
    this.hud.update(realDt, {
      timeLeft: this.timeLeft,
      dawn,
      magic: this.magic,
      magicMax: Math.max(1, this.setup.magic),
      hearts: this.armor,
      heartsMax: Math.max(1, this.setup.sleigh.armor),
      coal: threats ? this.coal : -1,
      boosting,
      slow: this.slow,
      left,
      combo: this.combo,
      prompt,
      beam: flying ? this.enemies.beamLevel() : 0,
      // Never name an action the button would not do right now.
      beamHelp: this.act === 'drop' ? 'UFO is stealing a gift!' : this.coal > 0 ? 'UFO is stealing a gift: throw coal!' : 'UFO is stealing a gift: boost!',
      lit: flying ? Math.max(0, this.enemies.litLevel()) : 0,
      storm: flying && f.windWarn > 0 && off > 0.7,
      deaf: flying && !this.autoOn && this.controls.deaf,
      view: this.cam.mode,
      act: this.act,
      ready,
      stick: this.controls.stick,
    });
    const w = this.stage.renderer.domElement.clientWidth || 1280;
    const h = this.stage.renderer.domElement.clientHeight || 720;
    this.houseOnScreen = this.hud.world(
      realDt, cam, w, h,
      fc && flying && !(ready && prompt?.lesson === 'drop') ? { pos: this.tagPos.copy(fc.chimney).setY(fc.chimney.y + 13), who: fc.delivery.from, dist, coal: fc.delivery.payload === 'coal', go: ready } : null,
      this.foe ? { pos: this.foe.pos, ready: this.act === 'coal' } : null,
    );
    if (this.opts.debug) {
      this.hud.debug.textContent = `${this.perf.fps.toFixed(0)} fps · ${this.perf.calls} calls · ${(this.perf.tris / 1000).toFixed(0)}k tris · q=${this.quality} · bldg ${this.city.stats.buildings} (${this.city.stats.species} species, ${this.city.stats.buildMs} ms, ${Math.round(this.city.awake() * 100)}% awake)${this.autoOn ? ' · AUTOPILOT' : ''}`;
    } else if (this.autoOn) this.hud.debug.textContent = 'AUTOPILOT';
  }

  private perfTick(dt: number) {
    this.perf.acc += dt;
    this.perf.n++;
    if (this.perf.acc < 2) return;
    const avg = this.perf.acc / this.perf.n;
    this.perf.fps = 1 / avg;
    this.perf.acc = 0;
    this.perf.n = 0;
    this.perf.checks++;
    if (this.opts.quality || this.perf.checks < 2) return;
    // Step quality down if frames run long; never back up mid-night (no popping).
    if (avg > 1 / 40 && this.quality === 'high') {
      this.quality = 'medium';
      this.stage.setQuality('medium');
    } else if (avg > 1 / 28 && this.quality === 'medium' && this.perf.checks > 3) {
      this.quality = 'low';
      this.stage.setQuality('low');
    }
  }

  private checkEnd() {
    const open = this.targets.some((t) => t.status === 'pending' || t.status === 'falling');
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.endReason = 'sunrise';
      this.beginOutro();
    } else if (!open) {
      this.endReason = 'done';
      this.beginOutro();
    }
  }

  private beginOutro() {
    if (this.phase !== 'fly') return;
    this.phase = 'outro';
    this.phaseT = 0;
    const delivered = this.targets.filter((t) => t.status === 'delivered').length;
    const all = delivered === this.targets.length;
    const extra = `${this.perfects ? ` · ${this.perfects} perfect` : ''}${this.bestCombo > 1 ? ` · best combo ×${this.bestCombo}` : ''}`;
    if (this.endReason === 'done') {
      this.hud.showTitle(all ? 'Every chimney!' : 'Sack is empty', `${delivered} of ${this.targets.length} delivered · ${fmtTime(this.timeLeft)} to spare${extra}`, 0, true);
      this.barks.say(all ? 'allDone' : 'sackEmpty', this.t, true);
      this.sfx(all ? 'win' : 'bell');
    } else {
      this.hud.showTitle('Sunrise', `${delivered} of ${this.targets.length} delivered${extra}`, 0, true);
      this.barks.say('sunrise', this.t, true);
      this.sfx(delivered >= this.targets.length * 0.6 ? 'bell' : 'fail');
    }
    // Fly off toward the brightest part of the sky (east), camera holds and watches.
    // Into the sun when it is up; a round finished at night ends over the roofs it has lit.
    const p = this.flight.pos;
    if (this.endReason === 'done' && this.timeLeft > 12) this.outroDir.set(-p.x, 0, -p.z).addScaledVector(this.flight.fwd, 60).setY(0).normalize();
    else this.outroDir.copy(this.atmo.sunDirection).setY(0).normalize();
    if (delivered >= this.targets.length * 0.5) this.city.wakeAll(this.flight.pos);
    if (all) {
      const at = new THREE.Vector3();
      for (let k = 0; k < 7; k++) this.life.celebrate(at.copy(this.flight.pos).addScaledVector(this.outroDir, 210 + k * 26).add(new THREE.Vector3((k % 2 ? 1 : -1) * this.outroDir.z * (40 + k * 14), 0, (k % 2 ? -1 : 1) * this.outroDir.x * (40 + k * 14))).setY(20), 3);
    }
  }

  private complete() {
    this.hud.fadeOut();
    this.phase = 'done';
    setTimeout(() => this.finish(), 650);
  }

  private result(): NightResult {
    const ids = (s: string[]) => this.targets.filter((t) => s.includes(t.status)).map((t) => t.delivery.id);
    return {
      delivered: ids(['delivered']),
      missed: ids(['missed', 'pending', 'falling']),
      stolen: ids(['stolen']),
      wrongDrops: this.wrongDrops,
      hitsTaken: this.hitsTaken,
      ufosDowned: this.ufosDowned,
      timeLeftSec: Math.max(0, Math.round(this.timeLeft * 10) / 10),
      // Net: magic that PERFECT drops put back was not spent.
      magicUsed: Math.round(Math.max(0, this.setup.magic - this.magic) * 10) / 10,
      aborted: this.aborted,
      spotted: this.enemies.drones.filter((d) => d.caught).length,
    };
  }

  private finished = false;
  private finish() {
    if (this.finished) return;
    this.finished = true;
    const res = this.result();
    this.dispose();
    this.resolve(res);
  }

  private dispose() {
    cancelAnimationFrame(this.raf);
    for (const [t, type, fn] of this.listeners) t.removeEventListener(type, fn);
    this.listeners = [];
    this.controls.dispose();
    try {
      audio.flight(null);
      audio.music('off');
    } catch {
      /* optional */
    }
    this.enemies.dispose();
    this.beacons.dispose();
    this.ring.dispose();
    this.pointer.dispose();
    this.fx.dispose();
    this.city.dispose();
    this.life.dispose();
    this.feel.dispose();
    this.atmo.dispose();
    const scene = this.stage.scene;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const mm of mats) {
        for (const v of Object.values(mm)) if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose();
        mm.dispose();
      }
    });
    scene.clear();
    this.hud.dispose();
    this.stage.dispose();
    if (window.__night === this.api) delete window.__night;
  }

  // ---------------------------------------------------------------- debug / automation API
  private api: NightDebugApi | null = null;
  private installApi() {
    const g = this;
    this.api = {
      state() {
        const by = (s: string) => g.targets.filter((t) => t.status === s).length;
        return {
          phase: g.phase,
          timeLeft: Math.round(g.timeLeft * 10) / 10,
          delivered: by('delivered'),
          missed: by('missed'),
          stolen: by('stolen'),
          pending: by('pending') + by('falling'),
          total: g.targets.length,
          position: g.flight.pos.toArray().map((v) => Math.round(v * 10) / 10),
          speed: Math.round(g.flight.speed),
          magic: Math.round(g.magic * 10) / 10,
          armor: g.armor,
          coal: g.coal,
          hitsTaken: g.hitsTaken,
          ufosDowned: g.ufosDowned,
          wrongDrops: g.wrongDrops,
          view: g.cam.mode,
          drawCalls: g.perf.calls,
          triangles: g.perf.tris,
          fps: Math.round(g.perf.fps),
          quality: g.quality,
          city: g.city.stats,
          auto: g.autoOn,
          aim: { impact: g.pred.impact.toArray().map((v) => Math.round(v)), miss: Math.round(g.pred.miss), target: g.pred.target ? g.pred.target.i : -1 },
          cam: g.stage.camera.position.toArray().map((v) => Math.round(v)),
          yaw: Math.round(g.flight.yaw * 100) / 100,
          prompt: g.hud.promptText,
          act: g.act,
          ready: !!g.readyTarget(),
          grade: g.grade,
          foe: g.foe ? g.foe.kind : null,
          slow: g.slow,
          combo: g.combo,
          perfects: g.perfects,
          score: g.score,
          threatsOut: g.enemies.all.length,
          snowballs: g.enemies.fired,
          threatsWaiting: g.enemies.sleeping,
          /** Where the next house is on screen (px), and how far away (m). */
          house: g.houseOnScreen,
          houseDist: g.focus ? Math.round(hdist(g.focus.chimney, g.flight.pos)) : -1,
        };
      },
      teleportToTarget(i: number) {
        const t = g.targets[i];
        if (!t) return;
        const yaw = g.flight.yaw;
        const p = t.chimney.clone().add(new THREE.Vector3(-Math.sin(yaw) * 70, 0, -Math.cos(yaw) * 70));
        p.y = t.chimney.y + 18;
        for (let k = 0; k <= 10; k++) p.y = Math.max(p.y, g.city.heightAt(p.x + (t.chimney.x - p.x) * k / 10, p.z + (t.chimney.z - p.z) * k / 10) + 12);
        g.flight.place(p, Math.atan2(t.chimney.x - p.x, t.chimney.z - p.z));
        g.flight.speed = g.flight.minSpeed;
        g.flight.throttle = 0;
        g.cam.snap(g.flight);
        g.focus = t;
        g.skipIntro();
      },
      drop: () => g.tryDrop(),
      setTimeLeft(s: number) {
        g.timeLeft = s;
      },
      end: () => g.quit(),
      setView(v) {
        g.cam.mode = v;
      },
      setAuto(on) {
        g.autoOn = on;
      },
      setSlow(on) {
        g.forceSlow = on;
      },
      stage: () => g.stage,
      gpu() {
        const i = g.stage.renderer.info;
        return { programs: (i.programs ?? []).map((p) => ({ id: (p as unknown as { id: number }).id, name: p.name })), geometries: i.memory.geometries, textures: i.memory.textures, calls: g.perf.calls, tris: g.perf.tris };
      },
      summonUfo() {
        const u = g.enemies.ufos.find((x) => x.mode !== 'dead' && x.mode !== 'down');
        if (!u) return;
        u.asleep = false;
        u.model.root.visible = true;
        u.pos.copy(g.flight.pos).addScaledVector(g.flight.fwd, -25).setY(g.flight.pos.y + 14);
        u.mode = 'chase';
        u.cooldown = 0;
      },
    };
    window.__night = this.api;
  }
}

const BACK = new THREE.Vector3();
const AT = new THREE.Vector3();
const SIDE = new THREE.Vector3();
const DUST = new THREE.Color(1.7, 1.05, 0.36);
const CYAN = new THREE.Color(0.35, 1.5, 2.1);
const NOSE = new THREE.Color(3, 0.4, 0.3);
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

export { GOLD, EMBER };
