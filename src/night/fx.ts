/**
 * Cheap pooled particles for the Night: one draw call per blend mode. Sparkle trails, chimney
 * puffs, snowball splats, smoke from downed saucers.
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
attribute float aSize;
attribute vec4 aColor;
uniform float uScale;
varying vec4 vColor;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vColor = aColor;
  // Fade out right in front of the lens so trails never smear the screen.
  vColor.a *= smoothstep(3.0, 13.0, -mv.z);
  gl_PointSize = clamp(aSize * uScale / max(0.5, -mv.z), 0.0, 256.0);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
varying vec4 vColor;
uniform float uSoft;
uniform vec3 uLight;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  float a = 1.0 - smoothstep(uSoft, 1.0, d);
  if (a <= 0.001) discard;
  gl_FragColor = vec4(vColor.rgb * uLight, vColor.a * a);
}`;

export interface EmitOpts {
  count: number;
  pos: THREE.Vector3;
  /** Base velocity. */
  vel?: THREE.Vector3;
  /** Random velocity spread (m/s). */
  spread?: number;
  color: THREE.Color | number;
  /** 0..1 random brightness variation. */
  vary?: number;
  size?: number;
  sizeEnd?: number;
  life?: number;
  gravity?: number;
  drag?: number;
  alpha?: number;
  /** Random positional jitter. */
  jitter?: number;
}

export class Particles {
  readonly points: THREE.Points;
  private n: number;
  private pos: Float32Array;
  private vel: Float32Array;
  private col: Float32Array;
  private base: Float32Array; // r g b a
  private size: Float32Array;
  private size0: Float32Array;
  private size1: Float32Array;
  private life: Float32Array;
  private age: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private head = 0;
  private mat: THREE.ShaderMaterial;
  private rnd = 1;
  /** Light that falls on the particles (snow and smoke are not lamps). */
  readonly light = new THREE.Color(1, 1, 1);

  constructor(max: number, blending: THREE.Blending, soft = 0.2) {
    this.n = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.base = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.size0 = new Float32Array(max);
    this.size1 = new Float32Array(max);
    this.life = new Float32Array(max);
    this.age = new Float32Array(max).fill(1e9);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uScale: { value: 400 }, uSoft: { value: soft }, uLight: { value: this.light } },
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  private r() {
    // Visual-only noise; deterministic is not required here but keep it off Math.random anyway.
    this.rnd = (this.rnd * 16807) % 2147483647;
    return this.rnd / 2147483647;
  }

  emit(o: EmitOpts) {
    const c = o.color instanceof THREE.Color ? o.color : new THREE.Color(o.color);
    const sp = o.spread ?? 1;
    const j = o.jitter ?? 0;
    for (let k = 0; k < o.count; k++) {
      const i = this.head;
      this.head = (this.head + 1) % this.n;
      const v = 1 - (o.vary ?? 0.3) * this.r();
      this.pos[i * 3] = o.pos.x + (this.r() - 0.5) * j;
      this.pos[i * 3 + 1] = o.pos.y + (this.r() - 0.5) * j;
      this.pos[i * 3 + 2] = o.pos.z + (this.r() - 0.5) * j;
      this.vel[i * 3] = (o.vel?.x ?? 0) + (this.r() - 0.5) * 2 * sp;
      this.vel[i * 3 + 1] = (o.vel?.y ?? 0) + (this.r() - 0.5) * 2 * sp;
      this.vel[i * 3 + 2] = (o.vel?.z ?? 0) + (this.r() - 0.5) * 2 * sp;
      this.base[i * 4] = c.r * v;
      this.base[i * 4 + 1] = c.g * v;
      this.base[i * 4 + 2] = c.b * v;
      this.base[i * 4 + 3] = o.alpha ?? 1;
      this.size0[i] = (o.size ?? 0.5) * (0.7 + this.r() * 0.6);
      this.size1[i] = o.sizeEnd ?? this.size0[i] * 0.2;
      this.life[i] = (o.life ?? 1) * (0.7 + this.r() * 0.6);
      this.age[i] = 0;
      this.grav[i] = o.gravity ?? 0;
      this.drag[i] = o.drag ?? 0.5;
    }
  }

  update(dt: number, camera: THREE.PerspectiveCamera, viewportH: number) {
    this.mat.uniforms.uScale.value = viewportH / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (let i = 0; i < this.n; i++) {
      if (this.age[i] >= this.life[i]) {
        if (this.size[i] !== 0) {
          this.size[i] = 0;
          this.col[i * 4 + 3] = 0;
        }
        continue;
      }
      this.age[i] += dt;
      const t = Math.min(1, this.age[i] / this.life[i]);
      const k = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= k;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.grav[i] * dt;
      this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.size0[i] + (this.size1[i] - this.size0[i]) * t;
      const fade = t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9;
      this.col[i * 4] = this.base[i * 4];
      this.col[i * 4 + 1] = this.base[i * 4 + 1];
      this.col[i * 4 + 2] = this.base[i * 4 + 2];
      this.col[i * 4 + 3] = this.base[i * 4 + 3] * fade;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}

const WHITE_HOT = new THREE.Color(7, 5.2, 3);
const GOLD_RAIN = new THREE.Color(3, 2.1, 0.75);
const FIRE = new THREE.Color(3.4, 1.35, 0.35);
const EMBERS = new THREE.Color(3, 0.9, 0.3);
const CONFETTI = [new THREE.Color(3, 0.35, 0.45), new THREE.Color(0.35, 2.6, 0.9), new THREE.Color(2.4, 2.6, 3)];

/** Rings of light that run outwards: over a roof, or facing the camera round an explosion. */
class Waves {
  readonly root = new THREE.Group();
  private list: { m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; t: number; life: number; r0: number; r1: number; flat: boolean }[] = [];
  private next = 0;
  constructor(n = 5) {
    const geo = new THREE.PlaneGeometry(2, 2);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color() }, uK: { value: 0 } },
          vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: /* glsl */ `
uniform vec3 uColor;
uniform float uK;
varying vec2 vP;
void main() {
  float r = length(vP);
  float rim = exp(-pow((r - 0.86) / mix(0.09, 0.022, uK), 2.0));
  float fill = r * r * r * (1.0 - smoothstep(0.86, 0.9, r)) * 0.12;
  gl_FragColor = vec4(uColor * (rim + fill) * 0.55 * pow(clamp(1.0 - uK, 0.0, 1.0), 2.0) * (1.0 - smoothstep(0.95, 1.0, r)), 1.0);
}`,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide, forceSinglePass: true,
        }),
      );
      m.visible = false;
      m.renderOrder = 9;
      m.frustumCulled = false;
      this.root.add(m);
      this.list.push({ m, t: 9, life: 1, r0: 1, r1: 10, flat: true });
    }
  }
  fire(at: THREE.Vector3, color: THREE.Color, r0: number, r1: number, life: number, flat: boolean) {
    const w = this.list[this.next++ % this.list.length];
    Object.assign(w, { t: 0, life, r0, r1, flat });
    w.m.position.copy(at);
    w.m.material.uniforms.uColor.value.copy(color);
    w.m.rotation.set(-Math.PI / 2, 0, 0);
  }
  update(dt: number, camera: THREE.Camera) {
    for (const w of this.list) {
      w.t += dt;
      const k = w.t / w.life;
      w.m.visible = k < 1;
      if (k >= 1) continue;
      if (!w.flat) w.m.quaternion.copy(camera.quaternion);
      w.m.scale.setScalar(w.r0 + (w.r1 - w.r0) * (1 - (1 - k) ** 3));
      w.m.material.uniforms.uK.value = k;
    }
  }
  dispose() {
    this.list[0].m.geometry.dispose();
    for (const w of this.list) w.m.material.dispose();
  }
}

const _v = new THREE.Vector3();
const _p = new THREE.Vector3();

export class Fx {
  readonly glow = new Particles(3000, THREE.AdditiveBlending, 0.02);
  readonly soft = new Particles(1300, THREE.NormalBlending, 0.12);
  readonly waves = new Waves();
  readonly root = new THREE.Group();
  constructor() {
    this.root.add(this.glow.points, this.soft.points, this.waves.root);
    // smoke goes under the sparks
    this.soft.points.renderOrder = 4;
  }
  update(dt: number, camera: THREE.PerspectiveCamera, h: number) {
    this.glow.update(dt, camera, h);
    this.soft.update(dt, camera, h);
    this.waves.update(dt, camera);
  }
  /** Chimney delivery: soot out of the pot, a fountain of gold, a ring of light over the roof. */
  deliver(p: THREE.Vector3, coal: boolean, perfect = false) {
    const main = coal ? EMBERS : GOLD_RAIN;
    // the flash in the pot
    this.glow.emit({ count: 1, pos: p, spread: 0, color: coal ? FIRE : WHITE_HOT, size: perfect ? 15 : 11, sizeEnd: 2, life: 0.34, drag: 0, vary: 0 });
    // soot first, straight up and then rolling out
    this.soft.emit({ count: 16, pos: p, vel: _v.set(0, 9, 0), spread: 1.4, color: 0x4a4658, size: 1.6, sizeEnd: 5.5, life: 1.5, drag: 2.2, alpha: 0.6, jitter: 0.6 });
    this.soft.emit({ count: 12, pos: p, vel: _v.set(0, 2, 0), spread: 5, color: coal ? 0x35323f : 0xdfe9f5, size: 1.4, sizeEnd: 4.5, life: 1.2, drag: 2.6, alpha: 0.5, jitter: 1 });
    // a tight jet, then a wide fountain that rains back on the roof
    this.glow.emit({ count: perfect ? 60 : 36, pos: p, vel: _v.set(0, perfect ? 24 : 18, 0), spread: 2.4, color: main, size: 0.55, sizeEnd: 0.08, life: 1.3, gravity: 13, drag: 1 });
    this.glow.emit({ count: perfect ? 130 : 80, pos: p, vel: _v.set(0, perfect ? 13 : 10, 0), spread: perfect ? 9 : 7, color: main, size: 0.42, sizeEnd: 0.06, life: 1.9, gravity: 10, drag: 0.8, vary: 0.6 });
    this.waves.fire(_p.copy(p).setY(p.y + 0.8), coal ? EMBERS : GOLD_RAIN, 2, perfect ? 34 : 24, perfect ? 1 : 0.75, true);
    if (coal) return;
    for (const c of CONFETTI)
      this.glow.emit({ count: perfect ? 34 : 16, pos: p, vel: _v.set(0, perfect ? 15 : 11, 0), spread: perfect ? 10 : 7.5, color: c, size: 0.5, sizeEnd: 0.16, life: 1.9, gravity: 8, drag: 1.1 });
  }
  /** A handful of sparks out of a chimney whose house has just woken up. */
  cough(p: THREE.Vector3, coal: boolean) {
    this.glow.emit({ count: 9, pos: p, vel: _v.set(0, 7, 0), spread: 1.8, color: coal ? EMBERS : GOLD_RAIN, size: 0.45, sizeEnd: 0.06, life: 1.2, gravity: 5, drag: 0.9 });
  }
  /** Powder torn off a roof or a tree by the sleigh. */
  powder(p: THREE.Vector3, vel: THREE.Vector3, n: number) {
    this.soft.emit({ count: n, pos: p, vel: _v.copy(vel).multiplyScalar(0.34).setY(3.2), spread: 2.6, color: 0xe4eefb, size: 0.8, sizeEnd: 3.4, life: 1.1, gravity: 2.5, drag: 1.6, alpha: 0.34, jitter: 2.6 });
    this.glow.emit({ count: n, pos: p, vel: _v.copy(vel).multiplyScalar(0.3).setY(4), spread: 3.4, color: POWDER, size: 0.16, sizeEnd: 0.05, life: 1.2, gravity: 4, drag: 1.4, jitter: 2.6 });
  }
  splat(p: THREE.Vector3, color = 0xdfe9f5, n = 18) {
    this.soft.emit({ count: n, pos: p, vel: _v.set(0, 3, 0), spread: 4, color, size: 1, sizeEnd: 3.2, life: 1, gravity: 6, drag: 2, alpha: 0.7, jitter: 0.6 });
    this.soft.emit({ count: n, pos: p, vel: _v.set(0, 5, 0), spread: 7, color, size: 0.35, sizeEnd: 0.15, life: 0.9, gravity: 16, drag: 0.5, alpha: 0.95 });
  }
  boom(p: THREE.Vector3) {
    this.glow.emit({ count: 1, pos: p, spread: 0, color: WHITE_HOT, size: 30, sizeEnd: 6, life: 0.26, drag: 0, vary: 0 });
    this.waves.fire(p, FIRE, 2, 30, 0.7, false);
    // the ball of fire hangs, the sparks fly
    this.glow.emit({ count: 34, pos: p, vel: _v.set(0, 3, 0), spread: 7, color: FIRE, size: 5, sizeEnd: 0.6, life: 0.7, drag: 4, jitter: 2, vary: 0.6 });
    this.glow.emit({ count: 110, pos: p, spread: 25, color: GOLD_RAIN, size: 0.6, sizeEnd: 0.08, life: 1.5, gravity: 15, drag: 0.9, vary: 0.5 });
    this.glow.emit({ count: 40, pos: p, spread: 13, color: new THREE.Color(0.8, 3, 0.6), size: 0.8, sizeEnd: 0.1, life: 1.7, gravity: 5, drag: 1 });
    this.soft.emit({ count: 12, pos: p, spread: 12, color: 0x5b6076, size: 0.9, sizeEnd: 0.7, life: 1.6, gravity: 20, drag: 0.3, alpha: 1 });
    this.soft.emit({ count: 30, pos: p, vel: _v.set(0, 5, 0), spread: 5, color: 0x5a5468, size: 3.5, sizeEnd: 11, life: 2.4, drag: 1.4, alpha: 0.6, jitter: 3 });
  }
  smoke(p: THREE.Vector3) {
    this.soft.emit({ count: 1, pos: p, vel: _v.set(0, 2, 0), spread: 1, color: 0x5a5468, size: 2, sizeEnd: 7, life: 1.8, drag: 1, alpha: 0.6, jitter: 1.5 });
    this.glow.emit({ count: 1, pos: p, vel: _v.set(0, 2, 0), spread: 2, color: FIRE, size: 1.4, sizeEnd: 0.2, life: 0.5, drag: 1, jitter: 1 });
  }
  dispose() {
    this.glow.dispose();
    this.soft.dispose();
    this.waves.dispose();
  }
}
const POWDER = new THREE.Color(0.9, 1.1, 1.5);
