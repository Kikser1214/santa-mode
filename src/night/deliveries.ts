/**
 * Delivery targets (one house each), their beacons, falling payloads and the impact predictor.
 */
import * as THREE from 'three';
import type { NightDelivery } from '../core/types';
import { createRng } from '../core/rng';
import { createGift } from '../assets/hero';
import { getNoiseTexture } from '../render';
import type { City, CityBuilding } from './city';
import { hdist } from './util';

export type TargetStatus = 'pending' | 'falling' | 'delivered' | 'missed' | 'stolen';

export interface Target {
  i: number;
  delivery: NightDelivery;
  building: CityBuilding;
  chimney: THREE.Vector3;
  status: TargetStatus;
}

export const GRAVITY = 24;
export const DRAG = 1.25;
/** A drop this close to the chimney is PERFECT, whatever the year. */
export const PERFECT_RADIUS = 4.5;
/** Within this many metres of the chimney the action button is about the drop. */
export const NEAR_RADIUS = 45;
/** How far off a drop may be and still go down the chimney: generous, a little less so each year. */
export const acceptRadius = (year: number) => Math.max(10.5, 12.5 - year * 0.7);

export const GOLD = new THREE.Color('#f2b441');
export const EMBER = new THREE.Color('#ff5a2a');

/**
 * Pick a house per delivery: naughty tends to mansions and penthouses, everyone spread out by up to
 * `spread` metres. The early years keep the round compact, so the next light is never far.
 */
export function assignTargets(city: City, deliveries: NightDelivery[], seed: number, spread = 400): Target[] {
  const rng = createRng(seed).fork('targets');
  const houses = city.buildings.filter((b) => b.chimneys.length > 0);
  const rich = houses.filter((b) => b.style === 'mansion' || b.style === 'penthouse');
  const plain = houses.filter((b) => b.style !== 'mansion' && b.style !== 'penthouse');
  const used = new Set<number>();
  const chosen: THREE.Vector3[] = [];
  const out: Target[] = [];
  deliveries.forEach((d, i) => {
    const preferRich = d.alignment === 'naughty' ? rng.chance(0.8) : rng.chance(0.06);
    let pool = (preferRich ? rich : plain).filter((b) => !used.has(b.index));
    if (!pool.length) pool = houses.filter((b) => !used.has(b.index));
    if (!pool.length) pool = houses;
    let best = pool[0];
    let bestScore = -Infinity;
    for (let k = 0; k < 14; k++) {
      const c = rng.pick(pool);
      let md = 1e9;
      for (const p of chosen) md = Math.min(md, hdist(p, c.center));
      // Leave room to turn between the last houses and the storm wall.
      const edge = Math.max(0, Math.max(Math.abs(c.center.x), Math.abs(c.center.z)) - (city.half - 80));
      const score = (chosen.length ? Math.min(md, spread) - Math.max(0, md - spread) * 0.8 : 200 - Math.hypot(c.center.x, c.center.z) * 0.3) + rng.range(0, 40) - edge * 4;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    used.add(best.index);
    chosen.push(best.center);
    out.push({ i, delivery: d, building: best, chimney: best.chimneys[0].clone(), status: 'pending' });
  });
  noLongHaul(city, out, houses, used, rng, spread);
  return out;
}

/** Fly the round nearest-first and move every house that would mean half a minute of empty sky. */
function noLongHaul(city: City, out: Target[], houses: City['buildings'], used: Set<number>, rng: ReturnType<typeof createRng>, spread: number) {
  const far = spread * 1.1;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    let at = new THREE.Vector3(0, 0, city.half + 40);
    const left = [...out];
    while (left.length) {
      left.sort((a, b) => hdist(a.chimney, at) - hdist(b.chimney, at));
      const t = left.shift()!;
      if (left.length < out.length - 1 && hdist(t.chimney, at) > far) {
        const ok = houses.filter((b) => {
          const d = hdist(b.center, at);
          if (used.has(b.index) || d < 130 || d > spread * 0.85) return false;
          if (Math.max(Math.abs(b.center.x), Math.abs(b.center.z)) > city.half - 80) return false;
          return out.every((o) => o === t || hdist(o.chimney, b.center) > 85);
        });
        const same = ok.filter((b) => (b.style === 'mansion' || b.style === 'penthouse') === (t.building.style === 'mansion' || t.building.style === 'penthouse'));
        const pool = same.length ? same : ok;
        if (pool.length) {
          used.delete(t.building.index);
          t.building = rng.pick(pool);
          used.add(t.building.index);
          t.chimney = t.building.chimneys[0].clone();
          moved = true;
        }
      }
      at = t.chimney;
    }
    if (!moved) return;
  }
}

/** Integrate one payload step: gravity plus horizontal air drag. */
export function stepPayload(p: THREE.Vector3, v: THREE.Vector3, dt: number) {
  v.y -= GRAVITY * dt;
  const k = Math.exp(-DRAG * dt);
  v.x *= k;
  v.z *= k;
  p.addScaledVector(v, dt);
}

export interface Prediction {
  impact: THREE.Vector3;
  /** Seconds the payload would fall. */
  time: number;
  /** Nearest pending target to the impact and its distance (at chimney height). */
  target: Target | null;
  miss: number;
}

const _p = new THREE.Vector3();
const _v = new THREE.Vector3();
/**
 * Simulate a drop from p with velocity v. Finds the pending chimney the drop would come closest to;
 * `miss` within `accept` means it goes in.
 */
export function predict(city: City, targets: Target[], p: THREE.Vector3, v: THREE.Vector3, accept: number, out: Prediction) {
  _p.copy(p);
  _v.copy(v);
  out.target = null;
  out.time = 0;
  out.miss = 1e9;
  const pending = targets.filter((t) => t.status === 'pending');
  const step = 1 / 30;
  for (let k = 0; k < 240; k++) {
    const py = _p.y;
    stepPayload(_p, _v, step);
    out.time += step;
    for (const t of pending) {
      if (py >= t.chimney.y && _p.y < t.chimney.y) {
        const f = (py - t.chimney.y) / (py - _p.y);
        const x = _p.x - _v.x * step * (1 - f);
        const z = _p.z - _v.z * step * (1 - f);
        const d = Math.hypot(x - t.chimney.x, z - t.chimney.z);
        if (d < out.miss) {
          out.miss = d;
          out.target = t;
          if (d < accept) {
            out.impact.set(x, t.chimney.y, z);
            return out;
          }
        }
      }
    }
    const h = city.heightAt(_p.x, _p.z);
    if (_p.y <= h) {
      out.impact.set(_p.x, h, _p.z);
      // Measure the miss against the nearest pending chimney too, so the ring can say "close".
      for (const t of pending) {
        // Landing on something much taller than the chimney is not a hit, however near it is.
        const d = hdist(_p, t.chimney) + (h > t.chimney.y + 6 ? 30 : 0);
        if (d < out.miss) {
          out.miss = d;
          out.target = t;
        }
      }
      return out;
    }
  }
  out.impact.copy(_p);
  return out;
}

/**
 * What marks the houses. The next house gets one tall, bright light beam and a spinning gem; the
 * others only a thin, dim thread, so there is never a question which light to fly to.
 */
export class Beacons {
  readonly root = new THREE.Group();
  private pillars: THREE.InstancedMesh;
  private gems: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private v = new THREE.Vector3();
  private e = new THREE.Euler();
  private c = new THREE.Color();
  private shaft: THREE.ShaderMaterial;
  /** 0..1 per target: how much it is "the" light right now (eased, so the beam grows and fades). */
  private glow: Float32Array;

  constructor(private targets: Target[]) {
    const n = Math.max(1, targets.length);
    this.glow = new Float32Array(n);
    // a soft shaft that always turns its face to the camera, with gold dust climbing in it
    const pillarGeo = new THREE.PlaneGeometry(2, 1, 1, 12).translate(0, 0.5, 0);
    this.shaft = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uNoise: { value: getNoiseTexture() } },
      vertexShader: /* glsl */ `
varying vec2 vP;
varying vec3 vC;
varying float vSeed;
void main() {
  vec3 at = instanceMatrix[3].xyz;
  float w = length(instanceMatrix[0].xyz);
  float h = length(instanceMatrix[1].xyz);
  vec2 to = normalize(cameraPosition.xz - at.xz + 1e-3);
  vec3 p = at + vec3(to.y, 0.0, -to.x) * position.x * w + vec3(0.0, position.y * h, 0.0);
  vP = vec2(position.x, position.y);
  vC = instanceColor;
  vSeed = fract(at.x * 0.137 + at.z * 0.071);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: /* glsl */ `
uniform float uT;
uniform sampler2D uNoise;
varying vec2 vP;
varying vec3 vC;
varying float vSeed;
void main() {
  float x = abs(vP.x);
  float body = exp(-x * x * 7.0) * 0.55 + exp(-x * x * 90.0) * 0.5;
  body *= 1.0 - smoothstep(0.75, 1.0, x);
  float up = pow(clamp(1.0 - vP.y, 0.0, 1.0), 2.2) * smoothstep(0.0, 0.012, vP.y);
  float dust = texture2D(uNoise, vec2(vP.x * 0.12 + vSeed, vP.y * 1.6 - uT * 0.035)).g;
  dust = 0.72 + 0.9 * smoothstep(0.5, 0.75, dust);
  gl_FragColor = vec4(vC * body * up * dust * 1.5, 1.0);
}`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide, forceSinglePass: true,
    });
    this.pillars = new THREE.InstancedMesh(pillarGeo, this.shaft, n);
    // a fat Christmas star over every house on the list
    const star = new THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const q = (k / 10) * Math.PI * 2, rr = k % 2 ? 0.66 : 1.45;
      star[k ? 'lineTo' : 'moveTo'](Math.sin(q) * rr, Math.cos(q) * rr);
    }
    star.closePath();
    const gemGeo = new THREE.ExtrudeGeometry(star, { depth: 0.24, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.2, bevelSegments: 2 }).translate(0, 0, -0.12);
    // brighter in the middle, so it has a shape even when it is all light
    const gp = gemGeo.attributes.position;
    const gc = new Float32Array(gp.count * 3);
    for (let k = 0; k < gp.count; k++) gc.fill(1.15 - 0.6 * Math.min(1, Math.hypot(gp.getX(k), gp.getY(k)) / 1.6) + (Math.abs(gp.getZ(k)) > 0.25 ? 0.25 : -0.15), k * 3, k * 3 + 3);
    gemGeo.setAttribute('color', new THREE.BufferAttribute(gc, 3));
    const gemMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false, toneMapped: false });
    this.gems = new THREE.InstancedMesh(gemGeo, gemMat, n);
    const c = new THREE.Color();
    targets.forEach((t, i) => {
      const base = t.delivery.payload === 'coal' ? EMBER : GOLD;
      this.pillars.setColorAt(i, c.copy(base));
      this.gems.setColorAt(i, c.copy(base).multiplyScalar(2.5));
    });
    for (const im of [this.pillars, this.gems]) {
      im.frustumCulled = false;
      im.renderOrder = 4;
      this.root.add(im);
    }
    this.gems.renderOrder = 0;
  }

  update(dt: number, t: number, cam: THREE.Vector3, focusIndex: number) {
    this.shaft.uniforms.uT.value = t;
    this.targets.forEach((tg, i) => {
      const live = tg.status === 'pending' || tg.status === 'falling';
      const d = cam.distanceTo(tg.chimney);
      const g = (this.glow[i] += ((i === focusIndex ? 1 : 0) - this.glow[i]) * (1 - Math.exp(-5 * dt)));
      // Keep the beam a few pixels wide however far away it is, and thin it out up close so it
      // never whites out the view.
      const near = Math.min(1, Math.max(0, (d - 25) / 160));
      const wide = Math.max(0.3 + near * 0.95, d * 0.0052) * 1.7;
      const thin = Math.max(0.12, d * 0.0011);
      const r = live ? thin + (wide - thin) * g : 0;
      // Flying right past it must not hang a sheet of light across the screen.
      const side = Math.min(1, Math.max(0, (Math.hypot(cam.x - tg.chimney.x, cam.z - tg.chimney.z) - 8) / 22));
      const pulse = (1 + Math.sin(t * 4) * 0.12 * g) * side;
      this.c.copy(tg.delivery.payload === 'coal' ? EMBER : GOLD).multiplyScalar((0.05 + 0.17 * near + g * (0.05 + 1.65 * near * near)) * pulse);
      this.pillars.setColorAt(i, this.c);
      this.m.compose(this.v.copy(tg.chimney).setY(tg.chimney.y + 1), this.q.identity(), this.s.set(Math.max(1e-4, r * 2.6), live ? 150 + 190 * g : 1e-4, 1));
      this.pillars.setMatrixAt(i, this.m);
      const gs = live ? Math.max(0.8, d * 0.005) * (0.75 + 0.75 * g) : 0;
      this.q.setFromEuler(this.e.set(0, t * (1.2 + g) + i, 0));
      this.m.compose(this.v.copy(tg.chimney).setY(tg.chimney.y + 6 + g * 2 + Math.sin(t * 2 + i) * 0.6 + gs), this.q, this.s.set(gs, gs, gs));
      this.gems.setMatrixAt(i, this.m);
    });
    this.pillars.instanceMatrix.needsUpdate = true;
    if (this.pillars.instanceColor) this.pillars.instanceColor.needsUpdate = true;
    this.gems.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const im of [this.pillars, this.gems]) {
      im.geometry.dispose();
      (im.material as THREE.Material).dispose();
      im.dispose();
    }
  }
}

export type DropGrade = 'far' | 'close' | 'good' | 'perfect';

const RING_COLORS: Record<DropGrade, THREE.Color> = {
  far: new THREE.Color(1.1, 0.8, 0.35),
  close: new THREE.Color(1.5, 0.85, 0.12),
  good: new THREE.Color(0.06, 1.35, 0.3),
  perfect: new THREE.Color(0.35, 2.1, 0.6),
};

/**
 * The one ring. It sits on the target chimney and shrinks as the drop lines up; green means a drop
 * now goes in, small and bright means PERFECT. The same mesh plays the shockwave after a landing.
 */
export class DropRing {
  readonly root = new THREE.Group();
  private ring: THREE.Mesh;
  private disc: THREE.Mesh;
  private wave: THREE.Mesh;
  private ringMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true });
  /** A curtain of light that stands on the ring: runs in dashes while it is only a guess, closes when a drop goes in. */
  private curtain: THREE.Mesh;
  private curtainMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() }, uA: { value: 0 }, uT: { value: 0 }, uSure: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
uniform vec3 uColor;
uniform float uA;
uniform float uT;
uniform float uSure;
varying vec2 vUv;
void main() {
  float dash = smoothstep(0.32, 0.5, abs(fract(vUv.x * 14.0 + uT * 0.35) - 0.5) + 0.12);
  float body = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.4) * mix(0.1 + 0.42 * dash, 0.62, uSure);
  gl_FragColor = vec4(uColor * body * uA, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true,
  });
  private discMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() }, uA: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uA; varying vec2 vP; void main() { float r = length(vP); gl_FragColor = vec4(uColor * uA * (0.18 + 0.9 * r * r * r), 1.0); }',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true,
  });
  private sure = 0;
  private waveMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true });
  private r = 34;
  private alpha = 0;
  private waveT = 9;
  private waveBig = false;
  constructor() {
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.032, 8, 80).rotateX(Math.PI / 2), this.ringMat);
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), this.discMat);
    this.wave = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2), this.waveMat);
    this.curtain = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 80, 1, true).translate(0, 0.5, 0), this.curtainMat);
    // v runs from the ring upwards
    for (const m of [this.ring, this.disc, this.wave, this.curtain]) {
      m.renderOrder = 9;
      m.visible = false;
      this.root.add(m);
    }
  }
  /** Ring radius for a predicted miss: big while far off, hugging the chimney when dead on. */
  static radius(miss: number, accept: number) {
    if (miss <= accept) return 3 + (miss / accept) * 6;
    return 9 + Math.min(1, (miss - accept) / 60) * 24;
  }
  update(dt: number, target: Target | null, miss: number, accept: number, grade: DropGrade, t: number) {
    const show = !!target;
    this.alpha += ((show ? 1 : 0) - this.alpha) * (1 - Math.exp(-7 * dt));
    if (target) {
      this.r += (DropRing.radius(miss, accept) - this.r) * (1 - Math.exp(-14 * dt));
      const lit = grade === 'good' || grade === 'perfect';
      const beat = lit ? 1 + Math.sin(t * 16) * 0.05 : 1;
      this.sure += ((lit ? 1 : 0) - this.sure) * (1 - Math.exp(-14 * dt));
      this.curtain.position.copy(target.chimney).y += 0.8;
      this.curtain.scale.set(this.r * beat, 2.2 + this.r * 0.16 + this.sure * 2.5, this.r * beat);
      this.curtainMat.uniforms.uColor.value.copy(RING_COLORS[grade]);
      for (const m of [this.ring, this.disc]) {
        m.position.copy(target.chimney).y += 0.8;
        m.scale.set(this.r * beat, Math.max(3, this.r * 0.5), this.r * beat);
      }
      this.ringMat.color.copy(RING_COLORS[grade]);
      this.discMat.uniforms.uColor.value.copy(RING_COLORS[grade]);
      this.discMat.uniforms.uA.value = this.alpha * (grade === 'perfect' ? 0.6 : grade === 'good' ? 0.4 : 0.05);
    } else this.r = 34;
    this.ringMat.opacity = this.alpha * (0.6 + 0.35 * this.sure);
    this.curtainMat.uniforms.uA.value = this.alpha;
    this.curtainMat.uniforms.uT.value = t;
    this.curtainMat.uniforms.uSure.value = this.sure;
    this.ring.visible = this.disc.visible = this.curtain.visible = this.alpha > 0.02 && show;

    this.waveT += dt;
    const k = this.waveT / (this.waveBig ? 0.9 : 0.6);
    this.wave.visible = k < 1;
    if (k < 1) {
      const e = 1 - (1 - k) ** 3;
      this.wave.scale.setScalar(3 + e * (this.waveBig ? 30 : 17));
      this.waveMat.opacity = 0.4 * (1 - k) ** 1.5;
    }
  }
  /** Shockwave on the roof when a delivery lands. */
  burst(at: THREE.Vector3, color: THREE.Color, big: boolean) {
    this.wave.position.copy(at).y += 1.2;
    this.waveMat.color.copy(color);
    this.waveT = 0;
    this.waveBig = big;
  }
  dispose() {
    for (const m of [this.ring, this.disc, this.wave, this.curtain]) m.geometry.dispose();
    this.curtainMat.dispose();
    this.ringMat.dispose();
    this.discMat.dispose();
    this.waveMat.dispose();
  }
}

/** A chunky gold arrow over the sleigh that always points at the next house. */
export class Pointer {
  readonly root = new THREE.Group();
  private arrow: THREE.Mesh;
  private mat: THREE.MeshStandardMaterial;
  private k = 0;
  private yaw = 0;
  constructor() {
    const s = new THREE.Shape();
    // Pointing along +Y in shape space, laid flat so it ends up pointing along +Z.
    s.moveTo(0, 1.25);
    s.lineTo(0.95, 0.1);
    s.lineTo(0.4, 0.1);
    s.lineTo(0.4, -1);
    s.lineTo(-0.4, -1);
    s.lineTo(-0.4, 0.1);
    s.lineTo(-0.95, 0.1);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 3 });
    geo.translate(0, 0, -0.11).rotateX(Math.PI / 2);
    this.mat = new THREE.MeshStandardMaterial({ color: 0xf2b441, emissive: 0xf2a020, emissiveIntensity: 0.85, roughness: 0.35, metalness: 0.3, fog: false });
    this.arrow = new THREE.Mesh(geo, this.mat);
    this.arrow.castShadow = false;
    this.root.add(this.arrow);
    this.root.visible = false;
  }
  /**
   * `bearing` is the angle to the house relative to where the camera looks (0 = straight ahead,
   * + = left, matching yaw). Hidden when the house is dead ahead: the beam itself says it better.
   */
  update(dt: number, t: number, at: THREE.Vector3, camYaw: number, bearing: number, show: boolean, coal: boolean) {
    const off = Math.abs(bearing);
    this.k += ((show && off > 0.3 ? 1 : 0) - this.k) * (1 - Math.exp(-(show ? 7 : 12) * dt));
    this.root.visible = this.k > 0.03;
    if (!this.root.visible) {
      this.yaw = bearing;
      return;
    }
    let d = bearing - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * (1 - Math.exp(-10 * dt));
    this.root.position.copy(at).y += 4.6 + Math.sin(t * 3) * 0.12;
    // Tip the arrow's plane toward the camera so it reads as an arrow, not as a line.
    this.root.rotation.set(-0.75, camYaw, 0, 'YXZ');
    this.arrow.rotation.y = this.yaw;
    this.root.scale.setScalar(this.k * (1.05 + Math.sin(t * 6) * 0.04));
    this.mat.color.copy(coal ? EMBER : GOLD);
    this.mat.emissive.copy(coal ? EMBER : GOLD);
  }
  dispose() {
    this.arrow.geometry.dispose();
    this.mat.dispose();
  }
}

export interface Falling {
  obj: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  target: Target;
  /** Seconds since it went down the chimney (sinking animation), -1 while falling. */
  sink: number;
  /** Seconds in the air so far. */
  age: number;
  /**
   * Set when the drop was good: the gift curves by this much (metres, x/z) over `air` seconds, so
   * a green ring always means it goes in.
   */
  steer: THREE.Vector3 | null;
  air: number;
  /** How far off the chimney it would have landed. */
  miss: number;
}

export function makePayload(t: Target): THREE.Group {
  const kind = t.delivery.payload === 'coal' ? 'coal' : t.delivery.alignment === 'naughty' && t.delivery.category === 'luxury' ? 'bag' : 'gift';
  return createGift({ kind, seed: t.i * 31 + 7 });
}
