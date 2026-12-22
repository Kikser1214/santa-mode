/**
 * The city's own surfaces, on top of the shared T_* set in src/models/materials.ts. A Blender
 * material called C_<name> is swapped for one of these when a prefab's parts are read.
 *
 *   C_spill   additive light on snow and walls. Vertex colour = colour and falloff of the light,
 *             instance colour = how bright this copy is. No texture, no depth write.
 *   C_paint   vehicle paint: glossy, vertex colour = occlusion, instance colour = the paint
 *   C_ad      billboard faces from the ad atlas (see ads.ts); the instanced attribute aAd picks one
 *   C_street  the baked road surface (colour, bumps and wetness come with the model)
 */
import * as THREE from 'three';
import { surface, tickMaterials } from '../../models';

/** One clock for every twinkling bulb in the city. */
export const cityTime = { value: 0 };

/** Call once per frame with elapsed seconds. Drives all city light animation. */
export function updateCity(t: number): void {
  cityTime.value = t;
  tickMaterials(t);
}

const FOG_ADDITIVE = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb *= ( 1.0 - fogFactor );
#endif
`;

const cache = new Map<string, THREE.Material>();

function make(name: string): THREE.Material | null {
  if (name === 'spill') {
    const m = new THREE.MeshBasicMaterial({
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    });
    m.color.setScalar(1.15);
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', FOG_ADDITIVE);
    };
    m.customProgramCacheKey = () => 'city-spill2';
    m.userData.noShadow = true;
    return m;
  }
  if (name === 'paint') {
    return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25, envMapIntensity: 1.3 });
  }
  return null;
}

/** The material for C_<name>, or null. */
export function citySurface(name: string): THREE.Material | null {
  const hit = cache.get(name);
  if (hit) return hit;
  const m = make(name);
  if (!m) return null;
  m.name = 'C_' + name;
  cache.set(name, m);
  return m;
}

/** Register a surface that needs data from a model (the baked street material). */
export function setCitySurface(name: string, m: THREE.Material): void {
  m.name = 'C_' + name;
  cache.set(name, m);
}

/** True for materials the game dims and lights per instance: windows, bulbs, glows, light pools. */
export function isLightMaterial(m: THREE.Material): boolean {
  return /^(T_window$|T_bulb|T_glow|C_spill)/.test(m.name);
}

let _shadow: THREE.MeshBasicMaterial | undefined;
/** Shadow proxies draw nothing in the colour pass; they only cast. */
export function shadowProxyMat(): THREE.MeshBasicMaterial {
  if (_shadow) return _shadow;
  _shadow = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false });
  _shadow.shadowSide = THREE.DoubleSide;
  _shadow.name = 'city-shadow-proxy';
  return _shadow;
}

export const windowOff = () => surface('window_off')!;
