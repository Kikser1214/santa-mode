/** Fireworks: rockets with a tail that burst into falling sparks. Additive points, one draw call, no lights. */
import * as THREE from 'three';
import { getGlowTexture } from '../render';

const CAP = 1500;
export const PARTY_COLORS = [0xffd45c, 0xff4a5c, 0x43e08a, 0x5aa8ff, 0xff7ad9, 0xffffff];

interface Rocket {
  p: THREE.Vector3;
  v: THREE.Vector3;
  fuse: number;
  color: THREE.Color;
  size: number;
}

export class Fireworks {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private rockets: Rocket[] = [];
  private queue: { t: number; at: THREE.Vector3; h: number; size: number; color?: number }[] = [];
  private pos = new Float32Array(CAP * 3);
  private vel = new Float32Array(CAP * 3);
  private col = new Float32Array(CAP * 3);
  /** age, life, size */
  private info = new Float32Array(CAP * 3);
  private head = 0;
  private busy = 0;
  /** A rocket has just gone off (sound). */
  onBurst: ((at: THREE.Vector3) => void) | null = null;

  constructor() {
    const g = new THREE.BufferGeometry();
    const dyn = (a: Float32Array, n: number) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', dyn(this.pos, 3));
    g.setAttribute('color', dyn(this.col, 3));
    g.setAttribute('aInfo', dyn(this.info, 3));
    for (let i = 0; i < CAP; i++) this.info[i * 3] = 1;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: getGlowTexture() }, uH: { value: 720 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 color;
        attribute vec3 aInfo;
        uniform float uH;
        varying vec3 vC;
        void main() {
          float k = clamp(aInfo.x / max(aInfo.y, 0.001), 0.0, 1.0);
          float a = 1.0 - k;
          // sparks flicker as they die
          float f = k > 0.55 ? 0.55 + 0.45 * sin(aInfo.x * 60.0 + float(gl_VertexID)) : 1.0;
          vC = color * a * a * f;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = k >= 1.0 ? 0.0 : clamp(aInfo.z * (0.5 + 0.5 * a) * uH * projectionMatrix[1][1] / max(1.0, -mv.z), 1.5, 160.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        varying vec3 vC;
        void main() { gl_FragColor = vec4(vC * texture2D(map, gl_PointCoord).r, 1.0); }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 16;
    this.points.name = 'fireworks';
    const size = new THREE.Vector2();
    this.points.onBeforeRender = (r) => {
      const rt = r.getRenderTarget();
      mat.uniforms.uH.value = (rt ? rt.height : r.getDrawingBufferSize(size).y) * 0.5;
    };
  }

  /** One rocket from the ground at `at`, bursting about `h` metres up, after `delay` seconds. */
  launch(at: THREE.Vector3, o: { h?: number; size?: number; delay?: number; color?: number } = {}): void {
    this.queue.push({ t: o.delay ?? 0, at: at.clone(), h: o.h ?? 26, size: o.size ?? 1, color: o.color });
  }

  /** A whole volley around a place. */
  volley(at: THREE.Vector3, n: number, spread: number, over = 1.6, o: { h?: number; size?: number } = {}): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const p = at.clone().add(new THREE.Vector3(Math.cos(a) * spread * Math.random(), 0, Math.sin(a) * spread * Math.random()));
      this.launch(p, { delay: (i / n) * over + Math.random() * 0.2, h: (o.h ?? 24) * (0.8 + Math.random() * 0.45), size: o.size, color: PARTY_COLORS[Math.floor(Math.random() * PARTY_COLORS.length)] });
    }
  }

  private spark(p: THREE.Vector3, vx: number, vy: number, vz: number, c: THREE.Color, gain: number, life: number, size: number): void {
    const i = this.head;
    this.head = (this.head + 1) % CAP;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([c.r * gain, c.g * gain, c.b * gain], i * 3);
    this.info.set([0, life, size], i * 3);
    this.busy = Math.max(this.busy, life);
  }

  update(dt: number): void {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      if ((q.t -= dt) > 0) continue;
      this.queue.splice(i, 1);
      const up = Math.sqrt(2 * 16 * q.h);
      this.rockets.push({
        p: q.at,
        v: new THREE.Vector3((Math.random() - 0.5) * 4, up, (Math.random() - 0.5) * 4),
        fuse: (up / 16) * 0.92,
        color: new THREE.Color(q.color ?? PARTY_COLORS[Math.floor(Math.random() * PARTY_COLORS.length)]),
        size: q.size,
      });
    }
    const gold = GOLD;
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.v.y -= 16 * dt;
      r.p.addScaledVector(r.v, dt);
      r.fuse -= dt;
      for (let k = 0; k < 2; k++) this.spark(r.p, (Math.random() - 0.5) * 1.6, -2 - Math.random() * 2, (Math.random() - 0.5) * 1.6, gold, 2.2, 0.35 + Math.random() * 0.25, 0.4);
      if (r.fuse > 0) continue;
      this.rockets.splice(i, 1);
      const n = Math.round(90 * r.size);
      const ring = Math.random() < 0.3;
      const second = Math.random() < 0.5 ? gold : r.color;
      for (let k = 0; k < n; k++) {
        // even points on a ball, or a flat ring now and then
        const y = ring ? (Math.random() - 0.5) * 0.15 : 1 - (2 * (k + 0.5)) / n;
        const a = k * 2.39996;
        const q = Math.sqrt(Math.max(0, 1 - y * y));
        const sp = (10 + Math.random() * 3) * r.size * (k % 3 ? 1 : 0.55);
        this.spark(r.p, Math.cos(a) * q * sp, y * sp + 1.5, Math.sin(a) * q * sp, k % 3 ? r.color : second, 5, 0.95 + Math.random() * 0.6, 0.5 * r.size);
      }
      this.spark(r.p, 0, 0, 0, r.color, 3, 0.2, 11 * r.size);
      this.onBurst?.(r.p);
    }
    if (this.busy <= 0) {
      this.points.visible = false;
      return;
    }
    this.busy -= dt;
    this.points.visible = true;
    const drag = Math.exp(-1.9 * dt);
    for (let i = 0; i < CAP; i++) {
      const j = i * 3;
      if (this.info[j] >= this.info[j + 1]) continue;
      this.info[j] += dt;
      this.vel[j] *= drag;
      this.vel[j + 1] = this.vel[j + 1] * drag - 5.5 * dt;
      this.vel[j + 2] *= drag;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.color.needsUpdate = a.aInfo.needsUpdate = true;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

const GOLD = new THREE.Color(1, 0.72, 0.3);
