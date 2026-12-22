/**
 * Arcade sleigh flight and the cameras that follow it.
 */
import * as THREE from 'three';
import type { City } from './city';
import { clamp, damp, dampVec, forwardOf, wrapAngle } from './util';

export interface FlightInput {
  /** -1 left .. 1 right */
  turn: number;
  /** -1 dive .. 1 climb */
  pitch: number;
  /** -1 slower .. 1 faster (rate of throttle change) */
  throttle: number;
  boost: boolean;
}

/** What the co-pilot (assist.ts) wants this frame. */
export interface FlightAssist {
  /** Nose attitude that holds a good height. */
  pitch: number;
  /** Lowest attitude that still clears the roofs ahead. */
  minPitch: number;
  /** 0..1, on final approach: ease off the speed. */
  approach: number;
  /** 0..1, pulling hard round to a house that is close: slower and much tighter. */
  tight: number;
}

export const FLOOR = 7;
export const CEILING = 190;

export class Flight {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  fwd = new THREE.Vector3(0, 0, 1);
  yaw = 0;
  pitch = 0;
  bank = 0;
  speed: number;
  /** The sleigh flies itself forward at its cruise speed; E / C and the wheel trim it. */
  throttle = 1;
  boosting = false;
  /** Seconds of collision immunity left. */
  invuln = 0;
  /** Seconds of "pushed back by the storm" left (for the HUD). */
  windWarn = 0;
  readonly minSpeed: number;
  readonly boostSpeed: number;
  private turnRate: number;
  private yawVel = 0;

  constructor(public topSpeed: number, handling: number) {
    this.minSpeed = topSpeed * 0.42;
    this.boostSpeed = topSpeed * 1.6;
    this.turnRate = 0.8 + clamp(handling, 0, 1) * 0.75;
    this.speed = topSpeed * 0.75;
  }

  /** Normalised speed for animation/audio: 0..1 of top speed (boost can exceed 1). */
  get speedFrac() {
    return this.speed / this.topSpeed;
  }
  /** Current turn rate in rad/s (+ = left). */
  get yawRate() {
    return this.yawVel;
  }

  /**
   * Advance. `dt` is world time (slowed under time-slow), `ctrlDt` is the time used for steering
   * response, so turning stays responsive while the world crawls.
   * Returns a collision normal when the sleigh hit something this frame.
   */
  update(dt: number, ctrlDt: number, input: FlightInput, city: City, canBoost: boolean, assist: FlightAssist): THREE.Vector3 | null {
    this.throttle = clamp(this.throttle + input.throttle * ctrlDt * 0.8, 0, 1);
    this.boosting = input.boost && canBoost;
    const cruise = this.minSpeed + (this.topSpeed - this.minSpeed) * this.throttle;
    const want = this.boosting ? this.boostSpeed : Math.max(this.minSpeed, cruise * (1 - 0.25 * assist.approach) * (1 - 0.4 * assist.tight));
    this.speed = damp(this.speed, want, this.boosting ? 2.2 : want < this.speed ? 1.4 + 1.6 * assist.tight : 0.9, dt);

    // Turning: spring the yaw rate toward the input, slightly wider at high speed.
    const rate = this.turnRate * (1.15 - 0.3 * clamp(this.speedFrac, 0, 1.6) / 1.6) * (1 + 0.75 * assist.tight);
    this.yawVel = damp(this.yawVel, -input.turn * rate, 5, ctrlDt);
    this.yaw = wrapAngle(this.yaw + this.yawVel * ctrlDt);
    this.bank = damp(this.bank, clamp(-this.yawVel / rate, -1, 1) * 0.95 + input.turn * 0.1, 6, ctrlDt);

    // Pitch: the assist holds the height, the stick pushes against it, and roofs always win.
    const push = Math.min(1, Math.abs(input.pitch));
    let pitchTarget = assist.pitch * (1 - push) + input.pitch * 0.5;
    if (assist.minPitch > pitchTarget) pitchTarget = assist.minPitch;
    if (this.pos.y < FLOOR + 6) pitchTarget = Math.max(pitchTarget, (FLOOR + 6 - this.pos.y) * 0.08);
    if (this.pos.y > CEILING - 15) pitchTarget = Math.min(pitchTarget, -(this.pos.y - (CEILING - 15)) * 0.05);
    this.pitch = damp(this.pitch, pitchTarget, pitchTarget > this.pitch && assist.minPitch > 0.1 ? 5.5 : 3.4, ctrlDt);

    forwardOf(this.yaw, this.pitch, this.fwd);
    this.vel.copy(this.fwd).multiplyScalar(this.speed);

    // Soft border: the storm past the city edge pushes you back and swings your nose home.
    const over = Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z)) - (city.half + 45);
    if (over > 0) {
      const push = Math.min(1, over / 80);
      const home = Math.atan2(-this.pos.x, -this.pos.z);
      this.yaw = wrapAngle(this.yaw + clamp(wrapAngle(home - this.yaw), -1, 1) * push * 1.6 * dt);
      const r = Math.hypot(this.pos.x, this.pos.z) || 1;
      this.vel.x -= (this.pos.x / r) * push * 30;
      this.vel.z -= (this.pos.z / r) * push * 30;
      this.windWarn = 1.5;
    }
    this.windWarn = Math.max(0, this.windWarn - dt);
    this.invuln = Math.max(0, this.invuln - dt);

    this.pos.addScaledVector(this.vel, dt);
    this.pos.y = clamp(this.pos.y, FLOOR - 3, CEILING);
    return this.collide(city);
  }

  private collide(city: City): THREE.Vector3 | null {
    let normal: THREE.Vector3 | null = null;
    // Two spheres: the sleigh and the lead reindeer.
    const probes: [THREE.Vector3, number][] = [
      [this.pos.clone(), 2.2],
      [this.pos.clone().addScaledVector(this.fwd, 6), 1.6],
    ];
    for (const [p, rad] of probes) {
      for (const b of city.near(p.x, p.z, rad + 1)) {
        if (p.y > b.max.y + rad) continue;
        const cx = clamp(p.x, b.min.x, b.max.x);
        const cy = clamp(p.y, b.min.y, b.max.y);
        const cz = clamp(p.z, b.min.z, b.max.z);
        const d = new THREE.Vector3(p.x - cx, p.y - cy, p.z - cz);
        const len = d.length();
        if (len > rad) continue;
        let n: THREE.Vector3;
        let pen: number;
        if (len > 1e-4) {
          n = d.divideScalar(len);
          pen = rad - len;
        } else {
          // Inside the box: leave along the shallowest face.
          const opts: [number, THREE.Vector3][] = [
            [p.x - b.min.x, new THREE.Vector3(-1, 0, 0)],
            [b.max.x - p.x, new THREE.Vector3(1, 0, 0)],
            [b.max.y - p.y, new THREE.Vector3(0, 1, 0)],
            [p.z - b.min.z, new THREE.Vector3(0, 0, -1)],
            [b.max.z - p.z, new THREE.Vector3(0, 0, 1)],
          ];
          opts.sort((a, c) => a[0] - c[0]);
          n = opts[0][1];
          pen = opts[0][0] + rad;
        }
        this.pos.addScaledVector(n, pen + 0.4);
        normal = n.clone();
      }
    }
    if (this.pos.y < FLOOR - 2.5) normal = new THREE.Vector3(0, 1, 0);
    if (normal) this.bounce(normal);
    return normal;
  }

  private bounce(n: THREE.Vector3) {
    if (Math.abs(n.y) > 0.7) {
      // Scraped a roof or the street: pop up.
      this.pitch = 0.45;
      this.pos.y += 1.5;
    } else {
      const v = this.vel.clone().setY(0);
      v.addScaledVector(new THREE.Vector3(n.x, 0, n.z), -1.7 * v.dot(new THREE.Vector3(n.x, 0, n.z)));
      if (v.lengthSq() > 1) this.yaw = Math.atan2(v.x, v.z);
      this.yawVel = 0;
      this.pitch = Math.max(this.pitch, 0.2);
    }
    this.speed *= 0.55;
  }

  /** Put the rig somewhere. */
  place(p: THREE.Vector3, yaw: number) {
    this.pos.copy(p);
    this.yaw = yaw;
    this.pitch = 0;
    this.bank = 0;
    this.yawVel = 0;
    forwardOf(yaw, 0, this.fwd);
    this.vel.copy(this.fwd).multiplyScalar(this.speed);
  }

  /** Apply pose to the rig root. */
  pose(root: THREE.Object3D) {
    root.position.copy(this.pos);
    root.rotation.set(-this.pitch, this.yaw, this.bank * 0.55, 'YXZ');
  }
}

export type ViewMode = 'third' | 'first';

export class ChaseCam {
  mode: ViewMode = 'third';
  pos = new THREE.Vector3();
  look = new THREE.Vector3();
  fov = 62;
  shake = 0;
  /** A short push of the lens (boost, a perfect drop); dies down by itself. */
  punch = 0;
  private roll = 0;
  private tmp = new THREE.Vector3();
  private noise = 0;
  private aimK = 0;
  private aimPt = new THREE.Vector3();
  private foeK = 0;

  constructor(private camera: THREE.PerspectiveCamera) {}

  /** Tall phone screens need a taller lens, or the town at the sides is cut off. */
  private lens(fov: number) {
    const a = this.camera.aspect;
    if (a >= 1.15) return fov;
    const k = Math.min(1.75, 1.15 / a);
    return Math.min(96, (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * k) * 180) / Math.PI);
  }

  /** Outro: trail behind and to the side, lagging, so the team stays framed against the sunrise. */
  outro(dt: number, f: Flight, down = 2.5) {
    const cam = this.camera;
    const side = new THREE.Vector3(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    const desired = f.pos.clone().addScaledVector(f.fwd, -21).addScaledVector(side, 6).add(new THREE.Vector3(0, 8.5, 0));
    dampVec(this.pos, desired, 3, dt);
    cam.position.copy(this.pos);
    dampVec(this.look, f.pos.clone().addScaledVector(f.fwd, 26).add(new THREE.Vector3(0, -down, 0)), 8, dt);
    cam.lookAt(this.look);
    this.fov = damp(this.fov, 58, 2, dt);
    cam.fov = this.lens(this.fov);
    cam.updateProjectionMatrix();
  }

  snap(f: Flight) {
    this.pos.copy(f.pos).addScaledVector(forwardOf(f.yaw, 0, this.tmp), -16).add(new THREE.Vector3(0, 5, 0));
    this.look.copy(f.pos);
  }

  update(dt: number, f: Flight, fpAnchor: THREE.Object3D | undefined, city: City, slow: boolean, aimPoint: THREE.Vector3 | null = null, foe: THREE.Vector3 | null = null) {
    const cam = this.camera;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    this.noise += dt * 37;
    this.punch = damp(this.punch, 0, 4.5, dt);
    const sh = this.shake * this.shake;
    const boost = f.boosting ? 1 : 0;
    const sf = clamp(f.speedFrac, 0, 1.6);
    if (this.mode === 'first' && fpAnchor) {
      fpAnchor.getWorldPosition(this.pos);
      cam.position.copy(this.pos);
      cam.rotation.set(f.pitch * 0.85 - 0.12, f.yaw + Math.PI, -f.bank * 0.35, 'YXZ');
      cam.near = 0.25;
      this.fov = damp(this.fov, 74 + boost * 14 + sf * 4 - (slow ? 6 : 0), 4, dt);
    } else {
      const flat = forwardOf(f.yaw, 0, this.tmp);
      // Aim mode (time-slow) lifts the camera and tilts it down toward the drop zone.
      this.aimK = damp(this.aimK, aimPoint ? 1 : slow ? 0.6 : 0, 2.2, dt);
      if (aimPoint) this.aimPt.copy(aimPoint);
      // A saucer overhead: drop back and look up enough to have both in the picture.
      this.foeK = damp(this.foeK, foe && !aimPoint ? 1 : 0, 3, dt);
      const alt = f.pos.y - city.heightAt(f.pos.x, f.pos.z);
      const dist = 11 + boost * 4.5 + sf * 1.5 + this.aimK * 4 + this.foeK * 5;
      const height = 5.1 - f.pitch * 3 + boost * 0.2 + this.aimK * 5.2 - this.foeK * 2.6;
      const desired = new THREE.Vector3().copy(f.pos).addScaledVector(flat, -dist).add(new THREE.Vector3(0, height, 0));
      dampVec(this.pos, desired, f.boosting ? 4.5 : 6.5, dt);
      // Never inside a roof.
      const floor = city.heightAt(this.pos.x, this.pos.z) + 2;
      if (this.pos.y < floor) this.pos.y = floor;
      const drop = clamp((alt - 18) * 0.12, 0, 6);
      // Aim at the middle of the team so sleigh and reindeer both read.
      const lookAt = new THREE.Vector3().copy(f.pos).addScaledVector(f.fwd, 10).add(new THREE.Vector3(0, 3.6 - drop * 0.55 * (1 - this.foeK) + this.foeK * 2.4, 0));
      // Near a chimney, swing the view down toward the predicted impact so the drop zone is on screen.
      // Never so far that the sleigh itself leaves the upper part of the picture.
      lookAt.lerp(this.aimPt, clamp(this.aimK, 0, 1) * 0.5);
      const down = Math.atan2(this.pos.y - lookAt.y, Math.hypot(lookAt.x - this.pos.x, lookAt.z - this.pos.z));
      const sleigh = Math.atan2(this.pos.y - f.pos.y, Math.max(4, Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z)));
      const most = sleigh;
      if (down > most) lookAt.y = this.pos.y - Math.tan(most) * Math.hypot(lookAt.x - this.pos.x, lookAt.z - this.pos.z);
      dampVec(this.look, lookAt, 10, dt);
      cam.position.copy(this.pos);
      cam.near = 0.1;
      cam.lookAt(this.look);
      this.roll = damp(this.roll, -f.bank * 0.22, 5, dt);
      cam.rotateZ(this.roll);
      this.fov = damp(this.fov, 60 + boost * 16 + sf * 5 - (slow ? 5 : 0), 3.5, dt);
    }
    if (sh > 0) {
      cam.position.x += Math.sin(this.noise * 1.3) * sh * 0.6;
      cam.position.y += Math.sin(this.noise * 1.7 + 1) * sh * 0.5;
      cam.rotateZ(Math.sin(this.noise * 0.9) * sh * 0.05);
    }
    if (boost) {
      cam.position.x += Math.sin(this.noise * 2.1) * 0.05;
      cam.position.y += Math.sin(this.noise * 2.7) * 0.05;
    }
    cam.fov = this.lens(this.fov + this.punch);
    cam.updateProjectionMatrix();
  }
}
