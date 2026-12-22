/**
 * Footprints and sledge ruts. A small mask that wraps around the world like wallpaper: it always covers
 * the `size` metres around the focus, nothing ever has to be copied when the focus moves, only the strip
 * that comes into view is wiped. The snow ground (snow.ts) reads it by itself.
 *
 *   R: how deep the snow is pressed      G: the little wall pushed up around the print
 */
import * as THREE from 'three';
import { snowShared } from './snow';
import type { Stage } from './types';

export interface Trails {
  /**
   * Press a print into the snow at a world position. `yaw` as in `rotation.y`, `w` and `l` the full width and
   * length in metres (the length runs along the facing), `depth` 0..1. Call it once per step, or every
   * half length for a rut.
   */
  stamp(x: number, z: number, yaw: number, w: number, l: number, depth?: number): void;
  /** Once per frame, before `stage.render`. */
  update(dt: number, focus: { x: number; z: number }): void;
  /** Smooth snow again. */
  clear(): void;
  /** Seconds a full-depth print takes to fill up. Snowfall should shorten it. */
  fill: number;
  dispose(): void;
}

const MAX_STAMPS = 128;
const VERT = /* glsl */ `
attribute vec4 aPlace; // u, v, half width, half length (in map units, print only)
attribute vec3 aTurn;  // sin, cos, depth
varying vec2 vP;
varying float vDepth;
void main() {
  vP = position.xy * 1.7;
  vDepth = aTurn.z;
  vec2 q = vP * aPlace.zw;
  vec2 at = aPlace.xy + vec2(q.x * aTurn.y + q.y * aTurn.x, -q.x * aTurn.x + q.y * aTurn.y);
  gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec2 vP;
varying float vDepth;
void main() {
  vec2 q = abs(vP);
  float d = pow(q.x * q.x * q.x + q.y * q.y * q.y, 0.3333);   // between an ellipse and a box
  float press = 1.0 - smoothstep(0.72, 1.08, d);
  float rim = smoothstep(0.85, 1.15, d) * (1.0 - smoothstep(1.15, 1.65, d));
  gl_FragColor = vec4(press * vDepth, rim * vDepth, 0.0, 1.0);
}`;
const FLAT_VERT = /* glsl */ `
uniform vec4 uRect;
void main() { gl_Position = vec4(mix(uRect.xy, uRect.zw, position.xy * 0.5 + 0.5) * 2.0 - 1.0, 0.0, 1.0); }`;
const FLAT_FRAG = /* glsl */ `
uniform vec4 uValue;
void main() { gl_FragColor = uValue; }`;

/** `size` = metres covered around the focus. 64 suits the town. Pixels follow the quality tier. */
export function createTrails(stage: Stage, size = 64): Trails {
  const px = stage.quality === 'low' ? 512 : 1024;
  const rt = new THREE.WebGLRenderTarget(px, px, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  });
  rt.texture.name = 'trails';

  const cam = new THREE.Camera();
  const place = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STAMPS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const turn = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STAMPS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);
  const stampGeo = new THREE.InstancedBufferGeometry();
  stampGeo.setAttribute('position', quad);
  stampGeo.setIndex([0, 1, 2, 0, 2, 3]);
  stampGeo.setAttribute('aPlace', place);
  stampGeo.setAttribute('aTurn', turn);
  const base = { depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true } as const;
  const stampMat = new THREE.ShaderMaterial({
    ...base,
    vertexShader: VERT,
    fragmentShader: FRAG,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
  const flatGeo = new THREE.BufferGeometry();
  flatGeo.setAttribute('position', quad);
  flatGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const flat = () => ({ uRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uValue: { value: new THREE.Vector4() } });
  const fadeMat = new THREE.ShaderMaterial({
    ...base,
    uniforms: flat(),
    vertexShader: FLAT_VERT,
    fragmentShader: FLAT_FRAG,
    blending: THREE.CustomBlending,
    blendEquation: THREE.ReverseSubtractEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
  const wipeMat = new THREE.ShaderMaterial({ ...base, transparent: false, uniforms: flat(), vertexShader: FLAT_VERT, fragmentShader: FLAT_FRAG, blending: THREE.NoBlending });
  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(stampGeo, stampMat);
  mesh.frustumCulled = false;

  let count = 0;
  let due = 0;
  let cx = NaN;
  let cz = NaN;
  const mod1 = (v: number) => v - Math.floor(v);

  function draw(geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial): void {
    mesh.geometry = geo;
    mesh.material = mat;
    stage.renderer.render(mesh, cam);
  }
  /** Runs `fn` with the mask bound and puts the renderer back exactly as it was. */
  function onMap(fn: () => void): void {
    const r = stage.renderer;
    const target = r.getRenderTarget();
    const auto = r.autoClear;
    const shadows = r.shadowMap.autoUpdate;
    r.autoClear = false;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(rt);
    fn();
    r.setRenderTarget(target);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = shadows;
  }
  /** Wipe the band [a, b) of world metres along one axis (map coordinates wrap, so up to two rectangles). */
  function wipe(axis: 'x' | 'z', a: number, b: number): void {
    const len = Math.min(1, (b - a) / size);
    let from = mod1(a / size);
    let left = len;
    while (left > 1e-6) {
      const to = Math.min(1, from + left);
      if (axis === 'x') wipeMat.uniforms.uRect.value.set(from, 0, to, 1);
      else wipeMat.uniforms.uRect.value.set(0, from, 1, to);
      draw(flatGeo, wipeMat);
      left -= to - from;
      from = 0;
    }
  }
  function push(u: number, v: number, hw: number, hl: number, s: number, c: number, depth: number): void {
    if (count >= MAX_STAMPS) return;
    place.setXYZW(count, u, v, hw, hl);
    turn.setXYZ(count, s, c, depth);
    count++;
  }

  const api: Trails = {
    fill: 70,
    stamp(x, z, yaw, w, l, depth = 1) {
      const u = mod1(x / size);
      const v = mod1(z / size);
      const hw = w / 2 / size;
      const hl = l / 2 / size;
      const s = Math.sin(yaw);
      const c = Math.cos(yaw);
      const m = Math.max(hw, hl) * 1.8;
      const d = Math.min(1, Math.max(0, depth));
      for (const du of [0, u < m ? 1 : u > 1 - m ? -1 : 0]) {
        for (const dv of [0, v < m ? 1 : v > 1 - m ? -1 : 0]) {
          push(u + du, v + dv, hw, hl, s, c, d);
          if (dv === 0 && !(v < m || v > 1 - m)) break;
        }
        if (du === 0 && !(u < m || u > 1 - m)) break;
      }
    },
    update(dt, focus) {
      const moved = Math.abs(focus.x - cx) > 0.5 || Math.abs(focus.z - cz) > 0.5;
      due += (dt / Math.max(1, api.fill)) * 255;
      const step = due >= 2 ? Math.floor(due) : 0;
      if (cx === cx && !moved && !count && !step) return;
      onMap(() => {
        const h = size / 2;
        if (cx !== cx || Math.abs(focus.x - cx) >= size || Math.abs(focus.z - cz) >= size) wipe('x', focus.x - h, focus.x + h);
        else if (moved) {
          const dx = focus.x - cx;
          const dz = focus.z - cz;
          if (dx > 0) wipe('x', cx + h, focus.x + h);
          else if (dx < 0) wipe('x', focus.x - h, cx - h);
          if (dz > 0) wipe('z', cz + h, focus.z + h);
          else if (dz < 0) wipe('z', focus.z - h, cz - h);
        }
        if (step) {
          due -= step;
          fadeMat.uniforms.uValue.value.set(step / 255, step / 255, 0, 0);
          draw(flatGeo, fadeMat);
        }
        if (count) {
          stampGeo.instanceCount = count;
          place.needsUpdate = turn.needsUpdate = true;
          draw(stampGeo, stampMat);
          count = 0;
        }
      });
      if (moved || cx !== cx) {
        cx = focus.x;
        cz = focus.z;
      }
      snowShared.uTrailInfo.value.set(cx, cz, 1 / size, 1);
    },
    clear() {
      onMap(() => wipe('x', 0, size));
    },
    dispose() {
      if (snowShared.uTrailMap.value === rt.texture) {
        snowShared.uTrailMap.value = snowShared.noTrail;
        snowShared.uTrailInfo.value.set(0, 0, 0, 0);
      }
      rt.dispose();
      stampGeo.dispose();
      flatGeo.dispose();
      stampMat.dispose();
      fadeMat.dispose();
      wipeMat.dispose();
    },
  };
  // build the three little programs now, not at the first step
  push(0.5, 0.5, 0.01, 0.01, 0, 1, 0);
  due = 2;
  api.update(0, { x: 0, z: 0 });
  snowShared.uTrailMap.value = rt.texture;
  return api;
}
