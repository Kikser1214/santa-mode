/**
 * Small helpers for the sculpted hero models (public/models/hero_*.glb, built by art/hero_*.py):
 * anchors placed in model space, and the springs that make bellies, beards and tails lag behind.
 */
import * as THREE from 'three';
import type { Rigged } from '../../models';
import { heroEnv } from './kit';

const _p = new THREE.Vector3();

/** An empty object riding `bone`, placed at (x, y, z) of the model's rest pose. Call before anything is posed. */
export function anchorOn(r: Rigged, bone: string, x: number, y: number, z: number, name = bone): THREE.Object3D {
  const b = r.bones[bone];
  const a = new THREE.Object3D();
  a.name = name;
  r.root.updateMatrixWorld(true);
  a.position.copy(b.worldToLocal(_p.set(x, y, z).applyMatrix4(r.root.matrixWorld)));
  b.add(a);
  return a;
}

/** Take one named mesh out of a rigged model (or null). */
export function meshOf(r: Rigged, name: string): THREE.SkinnedMesh | null {
  return r.meshes.find((m) => m.name === name) ?? null;
}

/** A damped spring pulled around by something else's acceleration. `x` is the lagging offset. */
export class Lag {
  x = 0;
  v = 0;
  constructor(private stiff = 120, private dampK = 9, private limit = 1) {}
  step(dt: number, push: number): number {
    let left = Math.min(dt, 0.05);
    while (left > 1e-5) {
      const h = Math.min(left, 1 / 120);
      this.v += (-this.stiff * this.x - this.dampK * this.v - push) * h;
      this.x += this.v * h;
      left -= h;
    }
    if (this.x > this.limit) { this.x = this.limit; this.v = Math.min(0, this.v); }
    if (this.x < -this.limit) { this.x = -this.limit; this.v = Math.max(0, this.v); }
    return this.x;
  }
  reset(): void {
    this.x = this.v = 0;
  }
}

/**
 * Watches an object's motion through the world and reports its acceleration in its own frame
 * (x = its left, y up, z forward), smoothed and clamped. Jumps (teleports) are ignored.
 */
export class Motion {
  readonly acc = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  private prev = new THREE.Vector3();
  private prevVel = new THREE.Vector3();
  private has = 0;
  private q = new THREE.Quaternion();
  private w = new THREE.Vector3();
  private a = new THREE.Vector3();
  constructor(private max = 22) {}
  step(o: THREE.Object3D, dt: number): THREE.Vector3 {
    if (dt <= 0) return this.acc;
    o.getWorldPosition(this.w);
    if (this.has > 0 && this.w.distanceTo(this.prev) < 2.5) {
      this.vel.copy(this.w).sub(this.prev).divideScalar(dt);
      if (this.has > 1) {
        this.a.copy(this.vel).sub(this.prevVel).divideScalar(dt);
        o.getWorldQuaternion(this.q).invert();
        this.a.applyQuaternion(this.q).clampLength(0, this.max);
        this.acc.lerp(this.a, Math.min(1, dt * 18));
      }
      this.prevVel.copy(this.vel);
      this.has = 2;
    } else {
      this.has = 1;
      this.acc.set(0, 0, 0);
    }
    this.prev.copy(this.w);
    return this.acc;
  }
}

/** Stable 0..1 hash of an integer. */
export function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** 0..1 lid closure at time t: a blink now and then, sometimes two in a row. `seed` shifts the timing. */
export function blink(t: number, seed = 0, every = 3.6): number {
  const k = Math.floor(t / every);
  const at = k * every + hash1(k + seed * 17) * (every - 0.6);
  const u = (t - at) / 0.17;
  if (u >= 0 && u <= 1) return Math.sin(Math.PI * u);
  if (hash1(k * 3 + seed) > 0.7) {
    const u2 = (t - at - 0.3) / 0.15;
    if (u2 >= 0 && u2 <= 1) return Math.sin(Math.PI * u2);
  }
  return 0;
}

let _gold: THREE.MeshStandardMaterial | null = null;
/**
 * T_gold for the hero models: the same polished brass, but it reflects the small hero environment
 * (kit.ts), so a gold star facing a black sky still looks like gold.
 */
export function heroGold(): THREE.MeshStandardMaterial {
  if (!_gold) {
    _gold = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xf2b441, roughness: 0.26, metalness: 1, envMap: heroEnv(), envMapIntensity: 2.4, emissive: 0xd98a1e, emissiveIntensity: 0.32 });
    _gold.name = 'hero_gold';
  }
  return _gold;
}

/** Swap T_gold for heroGold() on every mesh of a rigged model. */
export function gild(r: Rigged): void {
  for (const m of r.meshes) if ((m.material as THREE.Material).name === 'T_gold') m.material = heroGold();
}

/** Fuse skinned meshes of one rigged model that share a skeleton and a material into one draw call. Cached by `key`. */
const _merged = new Map<string, THREE.BufferGeometry>();
export function mergeSkinned(key: string, ...ms: THREE.SkinnedMesh[]): THREE.SkinnedMesh {
  let geo = _merged.get(key);
  if (!geo) {
    geo = new THREE.BufferGeometry();
    const total = ms.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
    for (const name of Object.keys(ms[0].geometry.attributes)) {
      const size = ms[0].geometry.attributes[name].itemSize;
      const joints = name === 'skinIndex';
      const arr = joints ? new Uint16Array(total * size) : new Float32Array(total * size);
      let o = 0;
      for (const m of ms) {
        const a = m.geometry.attributes[name] as THREE.BufferAttribute;
        for (let i = 0; i < a.count; i++) for (let j = 0; j < size; j++) arr[o++] = a.getComponent(i, j);
      }
      geo.setAttribute(name, joints ? new THREE.Uint16BufferAttribute(arr, size) : new THREE.Float32BufferAttribute(arr, size));
    }
    const idx: number[] = [];
    let base = 0;
    for (const m of ms) {
      const ix = m.geometry.index!;
      for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + base);
      base += m.geometry.attributes.position.count;
    }
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    _merged.set(key, geo);
  }
  const src = ms[0];
  const out = new THREE.SkinnedMesh(geo, src.material);
  out.name = key;
  out.bind(src.skeleton, src.bindMatrix);
  out.frustumCulled = false;
  out.castShadow = src.castShadow;
  out.receiveShadow = src.receiveShadow;
  return out;
}

const _c = new THREE.Vector3();
const _s = new THREE.Vector3();
/**
 * Detailed up close, one light mesh from afar. `cut` is the distance in metres for a life-size model in a 50 degree
 * camera; bigger models and longer lenses switch later. Asked by the renderer once per frame, so shadows follow.
 */
export class NearFar extends THREE.LOD {
  constructor(private near: THREE.Object3D[], private far: THREE.Object3D[], private cut: number) {
    super();
    this.name = 'near-far';
    this.add(...near, ...far);
    for (const o of far) o.visible = false;
  }
  override update(camera: THREE.Camera): void {
    const cam = camera as THREE.PerspectiveCamera;
    const e = cam.projectionMatrix.elements;
    const d = _c.setFromMatrixPosition(cam.matrixWorld).distanceTo(_p.setFromMatrixPosition(this.matrixWorld));
    const size = _s.setFromMatrixScale(this.matrixWorld).y * (e[5] / 2.145);
    const was = this.far[0].visible;
    const far = d > this.cut * size * (was ? 0.95 : 1.05);
    if (far === was) return;
    for (const o of this.near) o.visible = !far;
    for (const o of this.far) o.visible = far;
  }
}

/**
 * Paint, not darkness: a baked hero keeps a breath of its own colour in the deepest night, so fur and lacquer never go
 * black against a dark roof. Same shader features on every hero, so they share one program.
 */
export function lift(m: THREE.MeshStandardMaterial, k = 0.1): void {
  if (m.emissiveMap || !m.map) return;
  m.emissiveMap = m.map;
  m.emissive.set(0xffffff);
  m.emissiveIntensity = k;
  m.needsUpdate = true;
}
