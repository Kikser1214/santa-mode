/**
 * A real mirror at ground level. Before the frame the scene is drawn once more from under the ground, small and
 * without the ground itself; anything that is icy, wet or polished and lies near that height looks its reflection up
 * in the picture. The mirror is on only while its own stage draws: the city has another renderer and must never see it.
 */
import * as THREE from 'three';
import type { Stage } from './types';

const dark = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
dark.needsUpdate = true;

export const mirrorShared = {
  uMirror: { value: dark as THREE.Texture },
  /** World position to picture. */
  uMirrorAt: { value: new THREE.Matrix4() },
  /** 0 = no mirror: use the sky reflections every material has. */
  uMirrorOn: { value: 0 },
};

/** `mirrorAt(world position, tilt of the surface in x and z, blur 0..5)`: the light that arrives there from below the horizon line. */
export const MIRROR_GLSL = /* glsl */ `
uniform sampler2D uMirror;
uniform mat4 uMirrorAt;
uniform float uMirrorOn;
vec3 mirrorAt(vec3 at, vec2 tilt, float blur) {
  vec4 m = uMirrorAt * vec4(at.x, 0.0, at.z, 1.0);
  vec2 uv = m.xy / m.w;
  // a tilt sends the ray somewhere else: far things move more, but a fixed share of the picture is close enough
  uv += vec2(tilt.x, tilt.y * 1.4) * 0.09;
  return min(textureLod(uMirror, uv, blur).rgb, vec3(5.0));   // a bulb is a glint, not a firework
}
/** How much a glazed surface mirrors, looked at with this cosine. Kinder than physics: the camera looks down a lot. */
float mirrorShare(float facing, float flat_) { return flat_ + (1.0 - flat_) * pow(1.0 - clamp(facing, 0.0, 1.0), 4.0); }`;

/**
 * Teach a standard material to mirror what stands on the ground around it. Only its level parts near the ground do.
 * `mask`: GLSL that may lower `icy` (0..1) from `diffuseColor`, `glazeAt` (world position) and so on.
 */
export function glaze(m: THREE.MeshStandardMaterial, o: { share: number; blur: number; tilt?: number; mask?: string; key: string }): void {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, mirrorShared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlazeAt;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  vec4 glazeTo = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    glazeTo = instanceMatrix * glazeTo;
  #endif
  vGlazeAt = (modelMatrix * glazeTo).xyz;
}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGlazeAt;\n${MIRROR_GLSL}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
if (uMirrorOn > 0.5) {
  vec3 glazeAt = vGlazeAt;
  vec3 glazeUp = (vec4(normal, 0.0) * viewMatrix).xyz;
  float icy = smoothstep(0.6, 0.9, glazeUp.y) * (1.0 - smoothstep(0.45, 0.7, abs(glazeAt.y)));
  ${o.mask ?? ''}
  vec3 glazeSee = mirrorAt(glazeAt, glazeUp.xz * ${(o.tilt ?? 1).toFixed(2)}, ${o.blur.toFixed(2)});
  // wet things are darker, and what they mirror shows the better for it
  reflectedLight.directDiffuse *= 1.0 - 0.38 * icy;
  reflectedLight.indirectDiffuse *= 1.0 - 0.38 * icy;
  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, glazeSee * mirrorShare(dot(normal, geometryViewDir), ${o.share.toFixed(2)}), icy);
}`);
  };
  m.customProgramCacheKey = () => 'glaze-' + o.key;
}

export interface Mirror {
  /** Left out of the reflection: the ground, and whatever is too small or too far to matter. */
  hide: THREE.Object3D[];
  /** Draw a frame with the mirror in it: `draw` is the `stage.render` of the same stage. */
  around(draw: () => void): void;
  dispose(): void;
}

export function createMirror(stage: Stage, opts: { height?: number; skip?: { of: THREE.Object3D; names: Set<string> } } = {}): Mirror {
  const h = opts.height ?? 0;
  const { renderer, scene, camera } = stage;
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true });
  target.texture.name = 'mirror';
  const eye = new THREE.PerspectiveCamera();
  const look = new THREE.Vector3();
  const size = new THREE.Vector2();
  const plane = new THREE.Plane();
  const cut = new THREE.Vector4();
  const q = new THREE.Vector4();
  const up = new THREE.Vector3(0, 1, 0);
  const ground = new THREE.Vector3();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const hide: THREE.Object3D[] = [];
  const back: THREE.Object3D[] = [];

  /** The picture lags one frame every other frame: half the price, and the lookup uses the camera it was taken with. */
  let turn = 0;

  function take(): boolean {
    camera.updateMatrixWorld();
    eye.position.setFromMatrixPosition(camera.matrixWorld);
    if (stage.quality === 'low' || eye.position.y < h + 0.2) {
      turn = 0;
      return false;
    }
    if (turn++ % 2) return true;
    // the camera, stood on its head on the other side of the ground
    camera.getWorldDirection(look).add(eye.position);
    look.y = 2 * h - look.y;
    eye.position.y = 2 * h - eye.position.y;
    eye.up.set(0, 1, 0).transformDirection(camera.matrixWorld);
    eye.up.y = -eye.up.y;
    eye.lookAt(look);
    eye.near = camera.near;
    eye.far = camera.far;
    eye.updateMatrixWorld();
    const p = eye.projectionMatrix.copy(camera.projectionMatrix);
    p.elements[8] *= -1;
    p.elements[12] *= -1;
    mirrorShared.uMirrorAt.value.copy(bias).multiply(p).multiply(eye.matrixWorldInverse);
    // cut everything below the ground off with a slanted near plane (Lengyel): no other shaders needed
    plane.setFromNormalAndCoplanarPoint(up, ground.set(0, h + 0.05, 0)).applyMatrix4(eye.matrixWorldInverse);
    cut.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    q.set((Math.sign(cut.x) + p.elements[8]) / p.elements[0], (Math.sign(cut.y) + p.elements[9]) / p.elements[5], -1, (1 + p.elements[10]) / p.elements[14]);
    cut.multiplyScalar(2 / cut.dot(q));
    p.elements[2] = cut.x;
    p.elements[6] = cut.y;
    p.elements[10] = cut.z + 1;
    p.elements[14] = cut.w;
    eye.projectionMatrixInverse.copy(p).invert();

    renderer.getDrawingBufferSize(size);
    const k = Math.min(0.5, 640 / size.x);
    const w = Math.max(4, Math.round(size.x * k));
    const hh = Math.max(4, Math.round(size.y * k));
    if (target.width !== w || target.height !== hh) target.setSize(w, hh);

    back.length = 0;
    if (opts.skip) for (const o of opts.skip.of.children)
      if (o.visible && opts.skip.names.has(o.name)) {
        o.visible = false;
        back.push(o);
      }
    for (const o of hide)
      if (o.visible) {
        o.visible = false;
        back.push(o);
      }
    const shadows = renderer.shadowMap.autoUpdate;
    const matrices = scene.matrixWorldAutoUpdate;
    renderer.shadowMap.autoUpdate = false;
    scene.matrixWorldAutoUpdate = false; // the frame itself does that in a moment
    mirrorShared.uMirror.value = dark; // never look into the picture while painting it
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, eye);
    renderer.setRenderTarget(before);
    renderer.shadowMap.autoUpdate = shadows;
    scene.matrixWorldAutoUpdate = matrices;
    for (const o of back) o.visible = true;
    return true;
  }

  return {
    hide,
    around(draw) {
      const on = take();
      mirrorShared.uMirror.value = on ? target.texture : dark;
      mirrorShared.uMirrorOn.value = on ? 1 : 0;
      try {
        draw();
      } finally {
        mirrorShared.uMirror.value = dark;
        mirrorShared.uMirrorOn.value = 0;
      }
    },
    dispose() {
      target.dispose();
    },
  };
}
