/**
 * Smoke, steam, breath, exhaust: every puff of the whole scene in one draw call.
 *
 * A puff is written once, when it is born; the vertex shader moves it from there, so a hundred chimneys
 * cost the CPU nothing per frame. The puffs are soft balls eaten away by noise, lit by the key light and the
 * sky (they glow at the edge when the light is behind them), tinted, and swallowed by fog and mist.
 */
import * as THREE from 'three';
import { createRng } from '../core/rng';
import { lightShared } from './mist';
import { getNoiseTexture } from './noise';

export interface EmitterOptions {
  /** World position. The vector is kept: move it and the smoke follows (or use `set`). */
  position: THREE.Vector3;
  /** Puffs per second. A chimney 1.5 to 3, a train 8, a vent 1. */
  rate?: number;
  /** Diameter of a grown puff, metres. */
  size?: number;
  /** Metres per second upwards. */
  rise?: number;
  color?: THREE.ColorRepresentation;
  /** 0..1 firelight from below while the puff is young. */
  warm?: number;
  /** Seconds a puff lives. */
  life?: number;
  /** 0..1 */
  opacity?: number;
  /** Random sideways speed, m/s. */
  spread?: number;
  /** Extra starting velocity (an exhaust pipe that points somewhere). */
  push?: THREE.Vector3;
}

export interface SmokeEmitter {
  position: THREE.Vector3;
  set(o: Partial<EmitterOptions>): void;
  /** One extra cloud of `n` puffs right now. */
  burst(n: number): void;
  /** No new puffs; the ones in the air fade out by themselves. */
  stop(): void;
}

export interface Smoke {
  /** Add this to the scene. */
  mesh: THREE.Mesh;
  /** World wind, m/s. New puffs take it with them. */
  wind: THREE.Vector3;
  emitter(o: EmitterOptions): SmokeEmitter;
  /** Once per frame. With a camera, emitters farther away than `range` rest. */
  update(dt: number, camera?: THREE.Camera): void;
  range: number;
  dispose(): void;
}

const VERT = /* glsl */ `
attribute vec4 aBorn;   // xyz where, w when
attribute vec4 aMove;   // xyz velocity, w life
attribute vec4 aLook;   // rgb colour, w size
attribute vec4 aMore;   // seed, warm, opacity, drag
uniform float uClock;
uniform vec3 uKeyDir;
varying vec2 vP;
varying vec2 vTurn;
varying vec4 vLook;     // rgb, alpha
varying vec4 vPuff;     // seed, age 0..1, warm, back light
varying vec3 vSun;
#include <fog_pars_vertex>
void main() {
  float age = uClock - aBorn.w;
  float k = age / aMove.w;
  if (k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float s = aMore.x * 6.2831;
  // fast out of the pipe, then slower and slower while the wind takes over
  vec3 at = aBorn.xyz + aMove.xyz * vec3(1.0, (1.0 - 0.38 * k), 1.0) * vec3(age * age / (age + aMore.w), age, age * age / (age + aMore.w));
  at.x += sin(age * 0.9 + s) * 0.09 * age;
  at.z += cos(age * 0.7 + s * 1.7) * 0.09 * age;
  float size = aLook.w * (0.28 + 0.92 * pow(k, 0.55)) * (0.8 + 0.4 * fract(aMore.x * 7.0));
  vec4 mvPosition = viewMatrix * vec4(at, 1.0);
  float turn = s + age * (fract(aMore.x * 13.0) - 0.5) * 0.7;
  vec2 c = position.xy;
  vec2 r = vec2(c.x * cos(turn) - c.y * sin(turn), c.x * sin(turn) + c.y * cos(turn));
  mvPosition.xy += r * size * 0.5;
  vP = r;               // lighting works in screen space
  vTurn = c;
  gl_Position = projectionMatrix * mvPosition;
  float near = smoothstep(1.0, 5.0, -mvPosition.z);
  vLook = vec4(aLook.rgb, aMore.z * smoothstep(0.0, 0.08, k) * pow(1.0 - k, 1.25) * near);
  vec3 ray = normalize(at - cameraPosition);
  vPuff = vec4(aMore.x, k, aMore.y * exp(-age * 1.1), pow(max(dot(ray, uKeyDir), 0.0), 6.0));
  vSun = mat3(viewMatrix) * uKeyDir;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform sampler2D uNoise;
uniform vec3 uKeyLight;
uniform vec3 uFill;
uniform vec3 uFillLow;
varying vec2 vP;
varying vec2 vTurn;
varying vec4 vLook;
varying vec4 vPuff;
varying vec3 vSun;
#include <fog_pars_fragment>
void main() {
  float rr = dot(vP, vP);
  if (rr > 1.0) discard;
  vec2 q = vTurn * 0.13 + vPuff.x * vec2(7.3, 3.1);
  float a = texture2D(uNoise, q + vPuff.y * 0.05).g;
  float b = texture2D(uNoise, q * 2.3 - vPuff.y * 0.09).b;
  float lump = a * 0.65 + b * 0.35;
  // eaten from the rim inwards, more the older it gets
  float body = (1.0 - rr) * (1.5 - 0.35 * vPuff.y) - (0.3 + 0.8 * vPuff.y) * (1.0 - lump);
  float alpha = smoothstep(0.0, 0.85, body) * vLook.a;
  if (alpha < 0.004) discard;
  vec3 n = normalize(vec3(vP + (vec2(a, b) - 0.5) * 0.9, sqrt(max(1.0 - rr, 0.0)) + 0.25));
  float sun = smoothstep(-0.55, 1.0, dot(n, normalize(vSun)));
  float rim = vPuff.w * (1.0 - smoothstep(0.0, 0.7, body));
  vec3 light = mix(uFillLow, uFill, n.y * 0.5 + 0.5) * 1.25 + uKeyLight * (0.28 + sun * 0.7 + rim * 1.3);
  vec3 fire = vec3(1.3, 0.6, 0.2) * vPuff.z * (0.35 + 0.65 * smoothstep(0.5, -0.9, vP.y));
  gl_FragColor = vec4(vLook.rgb * light * (0.72 + 0.4 * lump) + fire, 1.0);
  #include <fog_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * alpha, alpha);
}`;

interface Live extends SmokeEmitter {
  o: Required<Omit<EmitterOptions, 'push' | 'color'>> & { color: THREE.Color; push: THREE.Vector3 | null };
  owed: number;
  last: THREE.Vector3;
  on: boolean;
  awake: boolean;
}

export function createSmoke(max = 600): Smoke {
  const rng = createRng(4711);
  const make = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const born = make();
  const move = make();
  const look = make();
  const more = make();
  const all = [born, move, look, more];
  for (let i = 0; i < max; i++) born.setW(i, -1e6);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aBorn', born);
  geometry.setAttribute('aMove', move);
  geometry.setAttribute('aLook', look);
  geometry.setAttribute('aMore', more);
  geometry.instanceCount = 0;
  const clock = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...lightShared, uClock: clock, uNoise: { value: getNoiseTexture() } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'smoke';
  mesh.frustumCulled = false;
  mesh.renderOrder = 30;
  mesh.matrixAutoUpdate = false;

  const wind = new THREE.Vector3(0.9, 0, 0.35);
  const emitters = new Set<Live>();
  let head = 0;
  let used = 0;
  let dirtyFrom = -1;
  let dirtyCount = 0;
  const p = new THREE.Vector3();
  const eye = new THREE.Vector3();

  function spawn(e: Live, at: THREE.Vector3, ago: number): void {
    const o = e.o;
    const i = head;
    head = (head + 1) % max;
    used = Math.min(max, used + 1);
    const s = o.spread;
    const life = o.life * rng.range(0.8, 1.2);
    born.setXYZW(i, at.x + rng.range(-0.12, 0.12) * o.size, at.y, at.z + rng.range(-0.12, 0.12) * o.size, clock.value - ago);
    move.setXYZW(i, wind.x * rng.range(0.7, 1.2) + rng.range(-s, s) + (o.push?.x ?? 0), o.rise * rng.range(0.85, 1.2) + (o.push?.y ?? 0), wind.z * rng.range(0.7, 1.2) + rng.range(-s, s) + (o.push?.z ?? 0), life);
    look.setXYZW(i, o.color.r, o.color.g, o.color.b, o.size);
    more.setXYZW(i, rng(), o.warm, o.opacity, o.push ? 0.25 : 1.8);
    if (dirtyFrom < 0) dirtyFrom = i;
    dirtyCount++;
  }
  /** Fill the air above an emitter as if it had been burning for a while. */
  function prewarm(e: Live): void {
    const n = Math.min(40, Math.floor(e.o.rate * e.o.life));
    for (let k = n; k > 0; k--) spawn(e, e.position, k / Math.max(e.o.rate, 0.01));
  }

  const api: Smoke = {
    mesh,
    wind,
    range: 320,
    emitter(o) {
      const e: Live = {
        position: o.position,
        o: { rate: 2, size: 1.8, rise: 1.5, warm: 0, life: 4.5, opacity: 0.8, spread: 0.12, ...o, color: new THREE.Color(o.color ?? 0xdfe6f2), push: o.push ?? null },
        owed: 0,
        last: o.position.clone(),
        on: true,
        awake: false,
        set(n) {
          const { color, position, ...rest } = n;
          Object.assign(e.o, rest);
          if (color !== undefined) e.o.color.set(color);
          if (position) e.position.copy(position);
        },
        burst(n) {
          for (let k = 0; k < n; k++) spawn(e, e.position, rng() * 0.12);
        },
        stop() {
          e.on = false;
          emitters.delete(e);
        },
      };
      emitters.add(e);
      return e;
    },
    update(dt, camera) {
      clock.value += dt;
      if (camera) eye.setFromMatrixPosition(camera.matrixWorld);
      for (const e of emitters) {
        const near = !camera || e.position.distanceToSquared(eye) < api.range * api.range;
        if (!near) {
          e.awake = false;
          continue;
        }
        if (!e.awake) {
          e.awake = true;
          e.last.copy(e.position);
          prewarm(e);
        }
        e.owed += e.o.rate * dt;
        const n = Math.min(12, Math.floor(e.owed));
        e.owed -= Math.floor(e.owed);
        // strung out along the way it came, so a fast train leaves a ribbon and not beads
        for (let k = 0; k < n; k++) {
          const f = (k + 1) / n;
          spawn(e, p.lerpVectors(e.last, e.position, f), (1 - f) * dt);
        }
        e.last.copy(e.position);
      }
      if (dirtyCount) {
        for (const a of all) {
          if (dirtyCount >= max) a.clearUpdateRanges();
          else if (dirtyFrom + dirtyCount <= max) a.addUpdateRange(dirtyFrom * 4, dirtyCount * 4);
          else {
            a.addUpdateRange(dirtyFrom * 4, (max - dirtyFrom) * 4);
            a.addUpdateRange(0, (dirtyFrom + dirtyCount - max) * 4);
          }
          a.needsUpdate = true;
        }
        dirtyFrom = -1;
        dirtyCount = 0;
      }
      // stays in the scene even when empty, so its shader is built with the others and not at the first puff
      geometry.instanceCount = used;
    },
    dispose() {
      emitters.clear();
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
  return api;
}
