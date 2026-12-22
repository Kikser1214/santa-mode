/**
 * Enemies of the Night: alien saucers that chase and beam cargo out of the sleigh, the Humbug's
 * rooftop snowball cannons, and searchlight drones. Plus Santa's coal, which answers all three.
 */
import * as THREE from 'three';
import { surface } from '../models';
import { boil } from './field';
import type { Animated } from '../core/model';
import type { Rng } from '../core/rng';
import { createDrone, createTurret, createUfo, type DroneState, type TurretState, type UfoState } from '../assets/cast';
import type { City } from './city';
import type { Fx } from './fx';
import type { Target } from './deliveries';
import { clamp, damp, hdist, wrapAngle } from './util';

export interface EnemyHooks {
  /** A saucer held the beam long enough. Return true when something was stolen. */
  steal(from: THREE.Vector3): boolean;
  /** Snowball connected. */
  hit(at: THREE.Vector3): void;
  /** Drone kept the sleigh lit for over a second. */
  spotted(): void;
  /** First time a saucer starts chasing (for barks). */
  chase(): void;
  sfx(name: 'ufo-beam' | 'ufo-down' | 'turret-fire' | 'alarm' | 'hit' | 'coal-throw', pan?: number): void;
}

export interface SleighView {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fwd: THREE.Vector3;
  speed: number;
  topSpeed: number;
  boosting: boolean;
}

type UfoMode = 'patrol' | 'chase' | 'flee' | 'down' | 'dead';
export interface Ufo {
  kind: 'ufo';
  /** Not in the game yet (gentle years bring threats in one at a time). */
  asleep: boolean;
  model: Animated<UfoState>;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  mode: UfoMode;
  goal: THREE.Vector3;
  beam: number;
  cooldown: number;
  hurt: number;
  spin: number;
  beamMesh: THREE.Mesh;
}
export interface Turret {
  kind: 'turret';
  asleep: boolean;
  model: Animated<TurretState>;
  pos: THREE.Vector3;
  yaw: number;
  pitch: number;
  reload: number;
  sight: number;
  canSee: boolean;
  dead: boolean;
  fireFlash: number;
}
export interface Drone {
  kind: 'drone';
  asleep: boolean;
  model: Animated<DroneState>;
  pos: THREE.Vector3;
  home: THREE.Vector3;
  phase: number;
  lit: number;
  locked: number;
  axis: THREE.Vector3;
  cone: THREE.Mesh;
  dead: boolean;
  fall: number;
  /** Has caught the sleigh at least once tonight. */
  caught?: boolean;
}
export type Enemy = Ufo | Turret | Drone;

interface Shot {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  coal: boolean;
  target: Enemy | null;
}

const CONE_LEN = 40; // matches the drone model's own searchlight
const CONE_HALF = 0.3;
const snowGeo = new THREE.SphereGeometry(0.55, 12, 8);
const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, emissive: 0x9fc4ff, emissiveIntensity: 0.6, roughness: 0.6 });
const coalGeo = new THREE.DodecahedronGeometry(0.45, 0);
const coalMat = new THREE.MeshStandardMaterial({ color: 0x15151a, emissive: 0xff4a1a, emissiveIntensity: 1.6, roughness: 0.9 });

/**
 * For enemies far away: the painted pieces of one rigid part (a gun is five meshes) as a single mesh. The
 * pieces keep moving with their part; anything that glows or is see-through stays as it is.
 */
const merged = new Map<string, THREE.BufferGeometry | null>();
function simpler(root: THREE.Object3D): { one: THREE.Mesh; many: THREE.Mesh[] }[] {
  const out: { one: THREE.Mesh; many: THREE.Mesh[] }[] = [];
  const groups: { at: THREE.Object3D; many: THREE.Mesh[] }[] = [];
  root.traverse((o) => {
    const many = o.children.filter((c): c is THREE.Mesh => {
      const m = c as THREE.Mesh;
      const mat = m.material as THREE.Material;
      return m.isMesh && m.visible && !m.children.length && !(m as THREE.SkinnedMesh).isSkinnedMesh && !(m as THREE.InstancedMesh).isInstancedMesh
        && !Array.isArray(mat) && !mat.transparent && /^T_(?!glow|bulb|window)/.test(mat.name) && c.position.lengthSq() < 1e-8 && c.rotation.x === 0 && c.rotation.y === 0 && c.rotation.z === 0;
    });
    if (many.length > 1) groups.push({ at: o, many });
  });
  for (const { at, many } of groups) {
    const key = many.map((m) => m.geometry.uuid).join();
    let g = merged.get(key);
    if (g === undefined) {
      const l = boil(many.map((m) => ({ geometry: m.geometry, material: m.material as THREE.MeshStandardMaterial })), true);
      merged.set(key, (g = l.length === 1 ? l[0].geometry : null));
    }
    if (!g) continue;
    const one = new THREE.Mesh(g, surface('plain')!);
    one.name = 'far';
    one.visible = false;
    one.castShadow = false;
    at.add(one);
    out.push({ one, many });
  }
  return out;
}

/** One of each thing that is only made in mid-flight, so its shader can be compiled before the start. */
export const shotSamples = () => [new THREE.Mesh(snowGeo, snowMat), new THREE.Mesh(coalGeo, coalMat)];

export class Enemies {
  readonly root = new THREE.Group();
  ufos: Ufo[] = [];
  turrets: Turret[] = [];
  drones: Drone[] = [];
  private shots: Shot[] = [];
  private chased = false;
  /** Snowballs fired so far (tests). */
  fired = 0;
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private beamMat: THREE.MeshBasicMaterial;
  private coneMat: THREE.MeshBasicMaterial;
  /** Seconds a saucer must hold the beam before it takes a gift. */
  private beamTime: number;

  /**
   * `gentle` 0..1: 1 is the first year (slower saucers, sloppier cannons), 0 is the full game.
   * `asleep`: every threat waits for wakeNext() instead of being there from the start.
   */
  constructor(
    private city: City,
    private fx: Fx,
    private rng: Rng,
    counts: { ufos: number; turrets: number; drones: number },
    private targets: Target[],
    private hooks: EnemyHooks,
    private gentle = 0,
    asleep = false,
    /** 0..1: how much meaner than the full game. Year 5 is 1. */
    private mean = 0,
  ) {
    this.beamTime = 2 + 1.4 * gentle - 0.7 * mean;
    this.beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.4, 0.5), transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
    this.coneMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.6, 2.2), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    const beamGeo = new THREE.CylinderGeometry(0.6, 2.5, 1, 20, 1, true).translate(0, -0.5, 0);
    const coneR = Math.tan(CONE_HALF) * CONE_LEN;
    const coneGeo = new THREE.CylinderGeometry(0.3, coneR, CONE_LEN, 24, 1, true).translate(0, -CONE_LEN / 2, 0);

    const H = city.half;
    for (let i = 0; i < counts.ufos; i++) {
      const model = createUfo({ seed: i + 1 });
      const a = rng.range(0, Math.PI * 2);
      const pos = new THREE.Vector3(Math.cos(a) * H * 0.6, rng.range(70, 95), Math.sin(a) * H * 0.6);
      model.root.position.copy(pos);
      const beamMesh = new THREE.Mesh(beamGeo, this.beamMat);
      beamMesh.visible = false;
      this.root.add(model.root, beamMesh);
      model.root.visible = !asleep;
      this.ufos.push({ kind: 'ufo', asleep, model, pos, vel: new THREE.Vector3(), mode: 'patrol', goal: this.randomSky(), beam: 0, cooldown: 12 + i * 9, hurt: 0, spin: 0, beamMesh });
    }

    // Turrets guard the routes: flat roofs close to delivery targets.
    const roofs = city.buildings.filter((b) => b.flatRoof);
    const scored = roofs
      .map((b) => {
        let md = 1e9;
        for (const t of targets) md = Math.min(md, hdist(b.center, t.chimney));
        return { b, md: md + rng.range(0, 60) };
      })
      .sort((x, y) => x.md - y.md);
    const usedRoof = new Set<number>();
    for (let i = 0; i < counts.turrets; i++) {
      const pick = scored.find((s) => !usedRoof.has(s.b.index) && [...usedRoof].every((u) => hdist(city.buildings[u].center, s.b.center) > 120)) ?? scored.find((s) => !usedRoof.has(s.b.index));
      let pos: THREE.Vector3;
      if (pick) {
        usedRoof.add(pick.b.index);
        pick.b.flatRoof = false;
        pos = new THREE.Vector3(pick.b.center.x + (pick.b.max.x - pick.b.min.x) * 0.25, pick.b.roof, pick.b.center.z + (pick.b.max.z - pick.b.min.z) * 0.25);
      } else {
        const t = targets[i % Math.max(1, targets.length)];
        pos = t ? t.building.center.clone().setY(t.building.max.y) : new THREE.Vector3(0, 0, 0);
      }
      const model = createTurret();
      model.root.scale.setScalar(1.45);
      model.root.position.copy(pos);
      this.root.add(model.root);
      model.root.visible = !asleep;
      this.turrets.push({ kind: 'turret', asleep, model, pos, yaw: 0, pitch: 0.3, reload: 0.7 + (i % 3) * 0.5, sight: 0, canSee: false, dead: false, fireFlash: 0 });
    }

    // From the start of a full game every other cannon stands right beside a house on the list,
    // because the sleigh now flies too low and too fast for the ones on the roofs to matter alone.
    if (!asleep) this.turrets.forEach((tu, i) => i % 2 === 0 && this.guardHouse(tu, null, null));

    for (let i = 0; i < counts.drones; i++) {
      const t = targets.length ? targets[rng.int(0, targets.length - 1)] : null;
      const home = t ? t.chimney.clone().setY(t.chimney.y + 24) : new THREE.Vector3(0, 50, 0);
      const model = createDrone();
      model.root.position.copy(home);
      const cone = new THREE.Mesh(coneGeo, this.coneMat);
      this.root.add(model.root, cone);
      model.root.visible = !asleep;
      this.drones.push({ kind: 'drone', asleep, model, pos: home.clone(), home, phase: rng.range(0, 6), lit: 0, locked: 0, axis: new THREE.Vector3(0, -1, 0), cone, dead: false, fall: 0 });
    }
  }

  private randomSky() {
    const H = this.city.half * 0.9;
    return new THREE.Vector3(this.rng.range(-H, H), this.rng.range(65, 100), this.rng.range(-H, H));
  }

  get all(): Enemy[] {
    return [
      ...this.ufos.filter((u) => !u.asleep && u.mode !== 'down' && u.mode !== 'dead'),
      ...this.turrets.filter((t) => !t.asleep && !t.dead),
      ...this.drones.filter((d) => !d.asleep && !d.dead),
    ];
  }

  /** How many threats have not joined yet. */
  get sleeping() {
    let n = 0;
    for (const e of [...this.ufos, ...this.turrets, ...this.drones]) if (e.asleep) n++;
    return n;
  }

  /**
   * Bring in one more threat, a different kind each time where possible. A saucer flies in from
   * ahead so the player sees it coming; cannons and drones start far from the sleigh.
   */
  wakeNext(s: SleighView, focus: Target | null): Enemy['kind'] | null {
    const lists: Enemy[][] = [this.ufos, this.turrets, this.drones];
    // The kind with the smallest share awake goes next: ufo, turret, drone, ufo, turret ...
    let pick: Enemy[] | null = null;
    let low = 2;
    for (const l of lists) {
      if (!l.some((e) => e.asleep)) continue;
      const share = l.filter((e) => !e.asleep).length / l.length;
      if (share < low - 1e-6) {
        low = share;
        pick = l;
      }
    }
    if (!pick) return null;
    const far = pick.filter((e) => e.asleep).sort((a, b) => hdist(b.pos, s.pos) - hdist(a.pos, s.pos));
    const e = far.find((x) => hdist(x.pos, s.pos) > 140 && hdist(x.pos, s.pos) < 420) ?? far[0];
    e.asleep = false;
    e.model.root.visible = true;
    if (e.kind === 'turret') this.guardHouse(e, s, focus);
    if (e.kind === 'ufo') {
      const a = Math.atan2(s.fwd.x, s.fwd.z) + this.rng.range(-0.45, 0.45);
      e.pos.set(s.pos.x + Math.sin(a) * 210, Math.max(s.pos.y + 30, 72), s.pos.z + Math.cos(a) * 210);
      e.mode = 'chase';
      e.cooldown = 0;
      if (!this.chased) {
        this.chased = true;
        this.hooks.chase();
      }
    }
    return e.kind;
  }

  /** Set a cannon down beside a house that is still waiting, never the one being flown to. */
  private guardHouse(tu: Turret, s: SleighView | null, focus: Target | null) {
    const guarded = (t: Target) => this.turrets.some((o) => o !== tu && !o.asleep && !o.dead && hdist(o.pos, t.chimney) < 90);
    const next = this.targets
      .filter((t) => t.status === 'pending' && t !== focus && !guarded(t))
      .sort((a, b) => (s ? Math.abs(hdist(a.chimney, s.pos) - 200) - Math.abs(hdist(b.chimney, s.pos) - 200) : a.i - b.i))[0];
    if (!next) return;
    for (let k = 0; k < 24; k++) {
      const a = this.rng.range(0, Math.PI * 2);
      const r = this.rng.range(30, 46);
      const x = next.chimney.x + Math.cos(a) * r;
      const z = next.chimney.z + Math.sin(a) * r;
      if (this.city.near(x, z, 5).length) continue;
      tu.pos.set(x, 0, z);
      tu.reload = 0.7;
      tu.model.root.position.copy(tu.pos);
      return;
    }
  }

  /** Before the first frame: the simple far shapes have to be there when the shaders are warmed up. */
  prepare() {
    if (!this.parts) {
      this.parts = [...this.ufos, ...this.turrets, ...this.drones].map((e) => {
        const list: THREE.Mesh[] = [];
        e.model.root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh && o.castShadow) list.push(o as THREE.Mesh);
        });
        return { e, list, on: true, lod: simpler(e.model.root), far: false };
      });
    }
  }

  /** Only what is near the sleigh throws a shadow, and nothing is drawn that the fog has swallowed. */
  cull(at: THREE.Vector3) {
    this.prepare();
    for (const p of this.parts!) {
      const d = hdist(p.e.pos, at);
      const far = d > (p.far ? 112 : 124);
      if (far !== p.far) {
        p.far = far;
        for (const l of p.lod) {
          l.one.visible = far;
          for (const m of l.many) m.visible = !far;
        }
      }
      const on = d < (p.on ? 50 : 44);
      if (on !== p.on) {
        p.on = on;
        for (const m of p.list) m.castShadow = on;
      }
    }
  }
  private parts: { e: Enemy; list: THREE.Mesh[]; on: boolean; lod: ReturnType<typeof simpler>; far: boolean }[] | null = null;

  /** The threat a throw would go for right now: something close that is really after the sleigh. */
  threat(s: SleighView): Enemy | null {
    let best: Enemy | null = null;
    let bestScore = 1e9;
    for (const e of this.all) {
      const d = this.tmp.copy(e.pos).sub(s.pos);
      const dist = d.length();
      const ahead = d.dot(s.fwd) / Math.max(1, dist);
      let score = dist / 100 - ahead;
      if (e.kind === 'ufo') {
        // Overhead counts, but not far back on the tail: never ask for a throw at something unseen.
        if (e.mode !== 'chase' || dist > 100 || (ahead < 0.2 && dist > 24)) continue;
        score -= 1 + e.beam * 2;
      } else if (e.kind === 'turret') {
        if (dist > 135 || !e.canSee || ahead < 0.25) continue;
      } else if (dist > 80 || (ahead < 0.1 && e.lit <= 0)) continue;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  /** Where an enemy is, for aiming and HUD. */
  static posOf(e: Enemy) {
    return e.pos;
  }

  /** Enemy nearest to the aim direction, or null. */
  pickTarget(from: THREE.Vector3, aim: THREE.Vector3): Enemy | null {
    let best: Enemy | null = null;
    let bestScore = 1e9;
    for (const e of this.all) {
      const d = this.tmp.copy(e.pos).sub(from);
      const dist = d.length();
      if (dist > 260) continue;
      const ang = Math.acos(clamp(d.dot(aim) / dist, -1, 1));
      if (ang > 0.85 && dist > 60) continue;
      const score = ang * 2 + dist / 200;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  throwCoal(from: THREE.Vector3, sleighVel: THREE.Vector3, aim: THREE.Vector3, at: Enemy | null = null) {
    const target = at ?? this.pickTarget(from, aim);
    const dir = target ? this.tmp.copy(target.pos).sub(from).normalize() : this.tmp.copy(aim);
    const mesh = new THREE.Mesh(coalGeo, coalMat);
    mesh.position.copy(from);
    this.root.add(mesh);
    this.shots.push({ mesh, pos: from.clone(), vel: sleighVel.clone().add(dir.clone().multiplyScalar(85)), life: 3.2, coal: true, target });
    this.hooks.sfx('coal-throw');
    return target;
  }

  update(dt: number, t: number, s: SleighView, active: boolean) {
    const fx = this.fx;
    // ---------------------------------------------------------------- saucers
    for (const u of this.ufos) {
      if (u.asleep || u.mode === 'dead') continue;
      u.cooldown -= dt;
      const toS = this.tmp.copy(s.pos).sub(u.pos);
      const dist = toS.length();
      let beaming = false;
      if (u.mode === 'down') {
        u.vel.y -= 18 * dt;
        u.pos.addScaledVector(u.vel, dt);
        u.spin += dt * 6;
        if (Math.random() < 0.9) fx.smoke(u.pos);
        if (u.pos.y <= this.city.heightAt(u.pos.x, u.pos.z) + 1) {
          fx.boom(u.pos);
          u.mode = 'dead';
          u.model.root.visible = false;
          this.hooks.sfx('ufo-down');
        }
      } else if (u.mode === 'patrol') {
        const g = this.tmp2.copy(u.goal).sub(u.pos);
        if (g.length() < 20) u.goal.copy(this.randomSky());
        g.normalize().multiplyScalar(20);
        u.vel.lerp(g, 1 - Math.exp(-dt));
        // In the gentle years only one saucer is on the sleigh at a time.
        if (active && u.cooldown <= 0 && dist < 240 && !(this.gentle > 0 && this.chasing().length)) {
          u.mode = 'chase';
          if (!this.chased) {
            this.chased = true;
            this.hooks.chase();
          }
        }
      } else if (u.mode === 'chase') {
        // Hover just above the reindeer, where the camera can see it. A touch faster than its cruise speed, so
        // turning hard helps, boost leaves it behind and coal ends it.
        const goal = this.tmp2.copy(s.pos).addScaledVector(s.fwd, 4).add(new THREE.Vector3(0, 9.5, 0));
        const g = goal.sub(u.pos);
        const gl = g.length();
        // Behind the sleigh it hurries, so it ends up in view instead of nagging from off screen.
        const behind = toS.dot(s.fwd) > 2;
        const max = s.topSpeed * (1.04 - 0.07 * this.gentle) * (dist > 60 ? 1.1 : 1) * (behind ? 1.2 : 1);
        const want = g.normalize().multiplyScalar(Math.min(max, gl * 2.2 + 4));
        u.vel.lerp(want, 1 - Math.exp(-2.2 * dt));
        const h = hdist(u.pos, s.pos);
        const dy = u.pos.y - s.pos.y;
        if (active && h < 10 && dy > 4 && dy < 24) {
          beaming = true;
          if (u.beam === 0) this.hooks.sfx('ufo-beam');
          u.beam += dt;
          if (u.beam >= this.beamTime) {
            const took = this.hooks.steal(u.pos);
            u.beam = 0;
            u.mode = 'flee';
            u.cooldown = took ? 9 : 4;
            u.goal.copy(this.randomSky()).setY(130);
          }
        } else u.beam = Math.max(0, u.beam - dt * 0.7);
        if (dist > 340 || !active) {
          u.mode = 'patrol';
          u.cooldown = 8;
        }
      } else if (u.mode === 'flee') {
        const g = this.tmp2.copy(u.goal).sub(u.pos).normalize().multiplyScalar(40);
        u.vel.lerp(g, 1 - Math.exp(-1.5 * dt));
        if (u.cooldown <= 0) {
          u.mode = 'patrol';
          u.goal.copy(this.randomSky());
          u.cooldown = 10;
        }
      }
      if (u.mode !== 'down') {
        u.pos.addScaledVector(u.vel, dt);
        u.pos.y = Math.max(u.pos.y, this.city.heightAt(u.pos.x, u.pos.z) + 8);
      }
      u.hurt = damp(u.hurt, u.mode === 'down' ? 1 : 0, 3, dt);
      const r = u.model.root;
      r.visible = dist < 340 && (u.mode as UfoMode) !== 'dead';
      r.position.copy(u.pos);
      r.position.y += Math.sin(t * 2.1 + u.spin) * 0.4;
      r.rotation.set(clamp(u.vel.z * 0.012, -0.3, 0.3) + (u.mode === 'down' ? Math.sin(u.spin) * 0.5 : 0), u.spin, clamp(-u.vel.x * 0.012, -0.3, 0.3));
      u.model.update(dt, t, { beam: beaming, hurt: u.hurt });
      // The saucer model draws its own tractor beam.
      u.beamMesh.visible = false;
      if (beaming) {
        const len = Math.max(1, u.pos.y - s.pos.y + 2);
        u.beamMesh.position.copy(u.pos).y -= 0.8;
        u.beamMesh.scale.set(1, len, 1);
        this.beamMat.opacity = 0.035 + 0.02 * Math.sin(t * 25) + u.beam * 0.02;
      }
    }

    // ---------------------------------------------------------------- turrets
    for (const tu of this.turrets) {
      if (tu.asleep) continue;
      tu.fireFlash = Math.max(0, tu.fireFlash - dt);
      if (tu.dead) {
        tu.model.update(dt, t, { aimYaw: tu.yaw, aimPitch: -0.3, fire: false });
        if (Math.random() < 0.3) fx.smoke(tu.pos.clone().setY(tu.pos.y + 1.5));
        continue;
      }
      const muzzle = this.tmp.set(tu.pos.x, tu.pos.y + 2.6, tu.pos.z);
      const dist = muzzle.distanceTo(s.pos);
      // A cannon is three metres of wood: past this it is a pixel that costs ten draw calls.
      tu.model.root.visible = dist < 250;
      tu.sight -= dt;
      if (dist < 175 && tu.sight <= 0) {
        tu.canSee = !this.city.blocked(muzzle.clone().setY(muzzle.y + 1.5), s.pos);
        tu.sight = 0.3;
      }
      const engaged = active && dist < 165 && tu.canSee;
      // Lead the shot: solve for intercept time at the snowball's speed.
      const SPEED = 78 - 16 * this.gentle + 22 * this.mean;
      const rel = this.tmp2.copy(s.pos).sub(muzzle);
      const a = s.vel.lengthSq() - SPEED * SPEED;
      const b = 2 * rel.dot(s.vel);
      const c = rel.lengthSq();
      const disc = b * b - 4 * a * c;
      let tt = dist / SPEED;
      if (disc > 0 && a !== 0) {
        const t1 = (-b - Math.sqrt(disc)) / (2 * a);
        const t2 = (-b + Math.sqrt(disc)) / (2 * a);
        tt = Math.max(t1, t2) > 0 ? (t1 > 0 && t2 > 0 ? Math.min(t1, t2) : Math.max(t1, t2)) : tt;
      }
      const aimPt = rel.copy(s.pos).addScaledVector(s.vel, tt * (0.98 - 0.05 * this.gentle));
      const d = aimPt.clone().sub(muzzle);
      const wantYaw = Math.atan2(d.x, d.z);
      const wantPitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      if (engaged) {
        tu.yaw += clamp(wrapAngle(wantYaw - tu.yaw), -2.5 * dt, 2.5 * dt);
        tu.pitch = damp(tu.pitch, wantPitch, 4, dt);
        tu.reload -= dt;
        if (tu.reload <= 0 && Math.abs(wrapAngle(wantYaw - tu.yaw)) < 0.12) {
          tu.reload = (2.1 + this.rng.range(0, 0.9)) * (1 + 0.3 * this.gentle - 0.35 * this.mean);
          tu.fireFlash = 0.12;
          const spread = 0.028 + 0.026 * this.gentle;
          const dir = d.normalize();
          dir.x += this.rng.range(-spread, spread);
          dir.y += this.rng.range(-spread, spread);
          dir.z += this.rng.range(-spread, spread);
          dir.normalize();
          const mesh = new THREE.Mesh(snowGeo, snowMat);
          mesh.scale.setScalar(1.7);
          mesh.position.copy(muzzle);
          this.root.add(mesh);
          this.shots.push({ mesh, pos: muzzle.clone(), vel: dir.multiplyScalar(SPEED), life: 3, coal: false, target: null });
          this.fired++;
          this.hooks.sfx('turret-fire');
        }
      } else {
        tu.yaw += dt * 0.3;
        tu.pitch = damp(tu.pitch, 0.25, 1, dt);
      }
      tu.model.update(dt, t, { aimYaw: tu.yaw, aimPitch: tu.pitch, fire: tu.fireFlash > 0 });
    }

    // ---------------------------------------------------------------- drones
    for (const dr of this.drones) {
      if (dr.asleep) continue;
      if (dr.dead) {
        if (dr.fall >= 0) {
          dr.fall += dt;
          dr.pos.y -= dt * (10 + dr.fall * 20);
          dr.model.root.rotation.z += dt * 8;
          fx.smoke(dr.pos);
          if (dr.pos.y < this.city.heightAt(dr.pos.x, dr.pos.z)) {
            fx.boom(dr.pos);
            dr.model.root.visible = false;
            dr.fall = -1;
          }
          dr.model.root.position.copy(dr.pos);
        }
        dr.cone.visible = false;
        continue;
      }
      dr.phase += dt;
      const toS = this.tmp.copy(s.pos).sub(dr.pos);
      const dist = toS.length();
      dr.model.root.visible = dist < 300;
      let goal: THREE.Vector3;
      if (dr.locked > 0) {
        dr.locked -= dt;
        goal = this.tmp2.copy(s.pos).setY(s.pos.y + 20);
        dr.axis.lerp(toS.clone().normalize(), 1 - Math.exp(-6 * dt)).normalize();
      } else {
        goal = this.tmp2.set(dr.home.x + Math.cos(dr.phase * 0.25) * 70, dr.home.y + Math.sin(dr.phase * 0.6) * 5, dr.home.z + Math.sin(dr.phase * 0.25) * 70);
        const sweep = new THREE.Vector3(Math.sin(dr.phase * 0.9) * 0.75, -1, Math.cos(dr.phase * 0.63) * 0.6).normalize();
        dr.axis.lerp(sweep, 1 - Math.exp(-3 * dt)).normalize();
      }
      const g = goal.sub(dr.pos);
      const sp = dr.locked > 0 ? 24 : 11;
      if (g.length() > 0.5) dr.pos.addScaledVector(g.normalize(), Math.min(sp * dt, g.length()));
      const along = toS.dot(dr.axis);
      const inCone = active && along > 0 && along < CONE_LEN && Math.acos(clamp(along / dist, -1, 1)) < CONE_HALF;
      if (inCone) {
        if (dr.lit <= 0) this.hooks.sfx('alarm');
        dr.lit += dt;
        dr.locked = 2.2;
        if (dr.lit > 1) {
          dr.caught = true;
          this.hooks.spotted();
          dr.lit = -1.5;
        }
      } else if (dr.lit > 0) dr.lit = Math.max(0, dr.lit - dt * 0.5);
      else if (dr.lit < 0) dr.lit = Math.min(0, dr.lit + dt * 0.3);
      dr.model.root.position.copy(dr.pos);
      // The model's searchlight points down its -Y: tilt the drone so the beam follows our axis.
      dr.model.root.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dr.axis);
      dr.model.update(dt, t, { spotlight: true });
      dr.cone.visible = false;
      dr.cone.position.copy(dr.pos).y -= 0.3;
      dr.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dr.axis);
      this.coneMat.opacity = inCone ? 0.22 + 0.08 * Math.sin(t * 30) : 0.11;
      this.coneMat.color.setRGB(inCone ? 2.4 : 1.2, inCone ? 1.1 : 1.6, inCone ? 1.0 : 2.2);
    }

    // ---------------------------------------------------------------- projectiles
    for (const sh of this.shots) {
      sh.life -= dt;
      if (sh.coal && sh.target && this.isAlive(sh.target)) {
        const want = this.tmp.copy(sh.target.pos).sub(sh.pos).normalize().multiplyScalar(Math.max(90, sh.vel.length()));
        sh.vel.lerp(want, 1 - Math.exp(-7 * dt));
      } else if (sh.coal) sh.vel.y -= 14 * dt;
      else if (this.mean > 0 && active) {
        // Late in the campaign they curve after the sleigh: flying straight on is no longer an answer.
        const to = this.tmp.copy(s.pos).addScaledVector(s.vel, 0.15).sub(sh.pos);
        const v = sh.vel.length();
        if (to.dot(sh.vel) > 0) sh.vel.lerp(to.normalize().multiplyScalar(v), 1 - Math.exp(-(1 + 1.4 * this.mean) * dt)).setLength(v);
      }
      sh.pos.addScaledVector(sh.vel, dt);
      sh.mesh.position.copy(sh.pos);
      sh.mesh.rotation.x += dt * 9;
      sh.mesh.rotation.y += dt * 7;
      if (sh.coal) {
        if (Math.random() < 0.8) fx.glow.emit({ count: 1, pos: sh.pos, spread: 0.5, color: new THREE.Color(3, 1, 0.3), size: 0.6, life: 0.4 });
        for (const e of this.all) {
          const r = e.kind === 'ufo' ? 5.5 : e.kind === 'turret' ? 3 : 2.8;
          const c = e.kind === 'turret' ? this.tmp2.copy(e.pos).setY(e.pos.y + 1) : e.pos;
          if (sh.pos.distanceTo(c) < r) {
            this.knockDown(e);
            sh.life = 0;
            break;
          }
        }
      } else {
        fx.glow.emit({ count: 1, pos: sh.pos, spread: 0.4, color: new THREE.Color(0.7, 1.3, 2.4), size: 0.9, life: 0.5 });
        const front = this.tmp2.copy(s.pos).addScaledVector(s.fwd, 5);
        if (active && (sh.pos.distanceTo(s.pos) < 3.2 || sh.pos.distanceTo(front) < 2.4)) {
          this.hooks.hit(sh.pos);
          fx.splat(sh.pos, 0xffffff, 30);
          sh.life = 0;
        }
      }
      if (sh.life > 0 && sh.pos.y < this.city.heightAt(sh.pos.x, sh.pos.z)) {
        fx.splat(sh.pos, sh.coal ? 0x22222a : 0xffffff, 12);
        sh.life = 0;
      }
      if (sh.life <= 0) this.root.remove(sh.mesh);
    }
    this.shots = this.shots.filter((s2) => s2.life > 0);
  }

  isAlive(e: Enemy) {
    if (e.kind === 'ufo') return e.mode !== 'down' && e.mode !== 'dead';
    return !e.dead;
  }

  knockDown(e: Enemy) {
    this.fx.boom(e.pos.clone());
    if (e.kind === 'ufo') {
      e.mode = 'down';
      e.vel.set(e.vel.x * 0.3, 4, e.vel.z * 0.3);
      e.beamMesh.visible = false;
      this.hooks.sfx('ufo-down');
    } else if (e.kind === 'turret') {
      e.dead = true;
      this.hooks.sfx('ufo-down');
    } else {
      e.dead = true;
      e.fall = 0;
      this.hooks.sfx('ufo-down');
    }
    this.onDown?.(e);
  }
  onDown?: (e: Enemy) => void;

  /** Any saucer currently holding the beam on the sleigh: 0..1 of the steal timer. */
  beamLevel() {
    let m = 0;
    for (const u of this.ufos) if (u.mode === 'chase') m = Math.max(m, u.beam / this.beamTime);
    return m;
  }
  chasing() {
    return this.ufos.filter((u) => u.mode === 'chase');
  }
  litLevel() {
    let m = 0;
    for (const d of this.drones) if (!d.dead) m = Math.max(m, d.lit);
    return m;
  }

  dispose() {
    for (const sh of this.shots) this.root.remove(sh.mesh);
    this.beamMat.dispose();
    this.coneMat.dispose();
  }
}
