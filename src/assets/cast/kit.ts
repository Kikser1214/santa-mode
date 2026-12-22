/**
 * Cast kit: the acting tools. The models come from Blender (art/cast_*.py); this moves them.
 *
 * - `Rig`: bones of a loaded puppet by name. They rest with no rotation, so poses are plain euler angles.
 * - `Pose` + `makePoser`: write bone rotations per pose, blended on pose change.
 * - `createLightCone`: the soft beam of the saucer and the searchlight drone.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rigged } from '../../models';

export type Geo = THREE.BufferGeometry;

/** Build once, reuse for every instance. */
export function cached<T>(make: () => T): () => T {
  let v: T | undefined;
  return () => (v ??= make());
}

/** Merge raw geometries that already share the same attribute set. */
export function mergeRaw(list: Geo[]): Geo {
  return mergeGeometries(list, false)!;
}

/* ------------------------------------------------------------------ rig */

const _aq = new THREE.Quaternion();

export class Rig {
  readonly root: THREE.Group;
  readonly bones: THREE.Bone[] = [];
  readonly meshes: THREE.SkinnedMesh[] = [];
  readonly idx: Record<string, number>;
  private rest: Float32Array;

  /** `new Rig(rigged('cast_alien'))`. Remove the meshes you do not want from `rigged().root` before handing it over. */
  constructor(t: Rigged) {
    this.root = t.root;
    this.idx = {};
    const rest: number[] = [];
    t.root.traverse((o) => {
      const b = o as THREE.Bone;
      if (b.isBone) {
        this.idx[b.name] = this.bones.length;
        this.bones.push(b);
        rest.push(b.position.x, b.position.y, b.position.z);
      }
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) {
        m.frustumCulled = false;
        // Puppets cast shadows but do not receive them: self-shadowing a 1 m figure from a
        // city-sized shadow map only gives acne and blacked-out faces under hat brims.
        m.receiveShadow = false;
        this.meshes.push(m);
      }
    });
    this.rest = new Float32Array(rest);
  }
  has(name: string): boolean {
    return name in this.idx;
  }
  bone(name: string): THREE.Bone {
    return this.bones[this.idx[name]];
  }
  /** An empty object riding on a bone, for gameplay anchors. */
  anchor(bone: string, x = 0, y = 0, z = 0): THREE.Object3D {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    this.bone(bone).add(o);
    return o;
  }
  newPose(): Pose {
    return new Pose(this.idx, this.bones.length);
  }
  /**
   * Override a bone's orientation so it matches `q` in the model's own frame, whatever its
   * parents are doing (a staff kept upright, a tray kept level). Call after the pose is applied.
   */
  aim(name: string, q: THREE.Quaternion): void {
    const b = this.bones[this.idx[name]];
    if (!b) return;
    _aq.identity();
    for (let o = b.parent; o && o !== this.root; o = o.parent) _aq.premultiply(o.quaternion);
    b.quaternion.copy(_aq.invert()).multiply(q);
  }
  apply(pose: Pose): void {
    const d = pose.d;
    const r = this.rest;
    for (let i = 0; i < this.bones.length; i++) {
      const b = this.bones[i];
      const k = i * 9;
      b.rotation.set(d[k], d[k + 1], d[k + 2]);
      b.position.set(r[i * 3] + d[k + 3], r[i * 3 + 1] + d[k + 4], r[i * 3 + 2] + d[k + 5]);
      b.scale.set(d[k + 6], d[k + 7], d[k + 8]);
    }
  }
}

/** Per-bone rotation (additive), offset (additive) and scale (multiplicative). Unknown bone names are ignored. */
export class Pose {
  readonly d: Float32Array;
  constructor(private idx: Record<string, number>, private n: number) {
    this.d = new Float32Array(n * 9);
    this.reset();
  }
  reset(): this {
    const d = this.d;
    d.fill(0);
    for (let i = 0; i < this.n; i++) d[i * 9 + 6] = d[i * 9 + 7] = d[i * 9 + 8] = 1;
    return this;
  }
  /** Add rotation (radians, XYZ euler). */
  r(name: string, x = 0, y = 0, z = 0): this {
    const i = this.idx[name];
    if (i === undefined) return this;
    const d = this.d;
    d[i * 9] += x;
    d[i * 9 + 1] += y;
    d[i * 9 + 2] += z;
    return this;
  }
  /** Add an offset from the rest position. */
  p(name: string, x = 0, y = 0, z = 0): this {
    const i = this.idx[name];
    if (i === undefined) return this;
    const d = this.d;
    d[i * 9 + 3] += x;
    d[i * 9 + 4] += y;
    d[i * 9 + 5] += z;
    return this;
  }
  /** Multiply scale. */
  s(name: string, x: number, y = x, z = x): this {
    const i = this.idx[name];
    if (i === undefined) return this;
    const d = this.d;
    d[i * 9 + 6] *= x;
    d[i * 9 + 7] *= y;
    d[i * 9 + 8] *= z;
    return this;
  }
}

/**
 * Returns `step(dt, t, poseName)`: evaluates the named pose, cross-fades from wherever the rig
 * was when the pose name changed, and applies it. With dt = 0 (frozen frame) it snaps.
 */
export function makePoser<N extends string>(
  rig: Rig,
  poses: Record<N, (p: Pose, t: number) => void>,
  blendTime = 0.28,
): (dt: number, t: number, name: N) => void {
  const target = rig.newPose();
  const from = rig.newPose();
  const out = rig.newPose();
  let cur: N | null = null;
  let k = 1;
  return (dt, t, name) => {
    const fn = poses[name] ?? poses[Object.keys(poses)[0] as N];
    if (name !== cur) {
      if (cur !== null && dt > 0) {
        from.d.set(out.d);
        k = 0;
      } else k = 1;
      cur = name;
    }
    target.reset();
    fn(target, t);
    if (k < 1) {
      k = Math.min(1, k + dt / blendTime);
      const e = k * k * (3 - 2 * k);
      const a = from.d;
      const b = target.d;
      const o = out.d;
      for (let i = 0; i < o.length; i++) o[i] = a[i] + (b[i] - a[i]) * e;
    } else out.d.set(target.d);
    rig.apply(out);
  };
}

/* ------------------------------------------------------------------ small maths */

export const TAU = Math.PI * 2;
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
/** Cheap deterministic hash → 0..1. */
export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
/** 1 during a short blink, else 0. `seed` de-syncs characters. */
export function blink(t: number, seed = 0): number {
  const period = 3.1 + hash(seed) * 2;
  const ph = (t + hash(seed + 7) * period) % period;
  return ph < 0.11 ? 1 : ph > 0.5 && ph < 0.58 && hash(seed + 3) > 0.6 ? 1 : 0;
}

/* ------------------------------------------------------------------ light cones */

const coneVert = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying float vK;
varying float vDist;
attribute float along;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vK = along;
  gl_Position = projectionMatrix * mv;
}`;
const coneFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uPower;
uniform float uTime;
uniform float uBands;
uniform float uSpeed;
varying vec3 vN;
uniform vec2 uFade;
varying vec3 vV;
varying float vK;
varying float vDist;
void main() {
  // soft volumetric edge: bright where we look through the thick middle of the cone
  float f = abs(dot(normalize(vN), normalize(vV)));
  f = pow(f, 1.6);
  // strongest at the source, fading out toward the far end
  float fall = pow(clamp(1.0 - vK, 0.0, 1.0), 1.35) * smoothstep(0.0, 0.03, vK);
  float bands = 1.0;
  if (uBands > 0.0) {
    float b = sin((vK * uBands - uTime * uSpeed) * 6.2831853);
    bands = 0.55 + 0.45 * smoothstep(-0.2, 0.9, b);
  }
  // fade out as the camera gets close or flies inside, so the beam never whites out the screen
  float nearFade = smoothstep(uFade.x, uFade.y, vDist);
  vec3 col = uColor * uPower * f * fall * bands * nearFade;
  gl_FragColor = vec4(col, 1.0);
}`;

export interface LightCone {
  mesh: THREE.Mesh;
  /** Call each frame; `power` 0 hides it. */
  set(t: number, power: number): void;
}

const coneGeoCache = new Map<string, Geo>();
/**
 * A soft additive cone of light pointing down -Y from the origin.
 * `bands` > 0 gives rings travelling along it (tractor beam).
 */
export function createLightCone(o: { length: number; r0: number; r1: number; color: number; bands?: number; speed?: number; fadeNear?: number; fadeFar?: number }): LightCone {
  const key = `${o.length}|${o.r0}|${o.r1}`;
  let g = coneGeoCache.get(key);
  if (!g) {
    g = new THREE.CylinderGeometry(o.r0, o.r1, o.length, 40, 24, true);
    g.translate(0, -o.length / 2, 0);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const along = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) along[i] = -pos.getY(i) / o.length;
    g.setAttribute('along', new THREE.BufferAttribute(along, 1));
    coneGeoCache.set(key, g);
  }
  const mat = new THREE.ShaderMaterial({
    vertexShader: coneVert,
    fragmentShader: coneFrag,
    uniforms: {
      uColor: { value: new THREE.Color(o.color) },
      uPower: { value: 1 },
      uTime: { value: 0 },
      uBands: { value: o.bands ?? 0 },
      uSpeed: { value: o.speed ?? 1 },
      uFade: { value: new THREE.Vector2(o.fadeNear ?? 2, o.fadeFar ?? 12) },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
    fog: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'light-cone';
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  return {
    mesh,
    set(t, power) {
      mesh.visible = power > 0.003;
      mat.uniforms.uPower.value = power;
      mat.uniforms.uTime.value = t;
    },
  };
}
