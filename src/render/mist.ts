/**
 * Fog with a body. Importing this file (src/render does) teaches three's built-in fog two tricks,
 * for every material that takes `FogExp2`, without touching the materials:
 *
 *   - a mist layer that lies on the ground, thins out with height, drifts in slow lumps, and that you
 *     can rise out of or dive into (analytic, so it costs a few instructions and no pass);
 *   - the haze brightens towards the sun or the moon.
 *
 * The atmosphere writes the values below every frame. Plain objects on purpose: three clones uniforms
 * per material but keeps plain objects by reference, so one write reaches them all. A zero is "off",
 * which is also what a hand-written fog shader without these uniforms gets.
 */
import * as THREE from 'three';

export const mistShared = {
  /** x density per metre at the ground, y 1 / height, z ground level, w drift time */
  mist: { x: 0, y: 0.1, z: 0, w: 0 },
  /** rgb colour (linear), w the most it may cover */
  mistColor: { x: 0, y: 0, z: 0, w: 0.85 },
  /** xyz direction of the light, w how much the haze glows around it */
  glow: { x: 0, y: 1, z: 0, w: 0 },
};

/** The light of the moment for unlit effects (smoke): already divided by pi, multiply by the colour of the thing. */
export const lightShared = {
  uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
  uKeyLight: { value: new THREE.Color(0.5, 0.5, 0.5) },
  /** From above and from below. */
  uFill: { value: new THREE.Color(0.2, 0.25, 0.4) },
  uFillLow: { value: new THREE.Color(0.1, 0.12, 0.2) },
};

/** What dark glass and unlit bulbs mirror: the sky near the horizon and overhead. Written by the atmosphere. */
export const skyShared = {
  uSkyLow: { value: new THREE.Color(0.05, 0.08, 0.2) },
  uSkyHigh: { value: new THREE.Color(0.01, 0.02, 0.06) },
};

/** How much the pools of lamp light on the ground show: full at night, faint under the midnight sun. Written by the atmosphere. */
export const lampShared = { level: 1 };

/** The glow term, shared with the sky so land and sky meet in the same colour. `d` is a unit view ray. */
export const HAZE_GLOW_GLSL = /* glsl */ `
float hazeGlow(vec3 d, vec4 g) {
  float m = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(g.x, 0.0, g.z) + 1e-5)) * 0.5 + 0.5, 0.0);
  return 1.0 + g.w * m * m * m * m;
}`;

const C = THREE.ShaderChunk as unknown as Record<string, string>;
if (!C.fog_vertex.includes('vFogRay')) {
  C.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  #ifdef FOG_EXP2
    varying vec3 vFogRay;
  #endif
#endif`;
  C.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  #ifdef FOG_EXP2
    vFogRay = mvPosition.xyz * mat3( viewMatrix ); // camera to vertex, in world axes
  #endif
#endif`;
  C.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity;
    uniform vec4 fogMist;
    uniform vec4 fogMistColor;
    uniform vec4 fogGlow;
    varying vec3 vFogRay;
    ${HAZE_GLOW_GLSL}
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
  C.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    float fogLight = hazeGlow( vFogRay, fogGlow );
    if ( fogMist.x > 0.0 ) {
      float fogLen = length( vFogRay );
      float fogRise = vFogRay.y * fogMist.y;
      float fogPath = abs( fogRise ) < 1e-3 ? 1.0 : ( 1.0 - exp( - fogRise ) ) / fogRise;
      vec2 fogAt = cameraPosition.xz + vFogRay.xz;
      float fogLump = sin( fogAt.x * 0.023 + fogMist.w * 0.11 ) * sin( fogAt.y * 0.029 - fogMist.w * 0.07 )
        + 0.6 * sin( fogAt.x * 0.061 - fogAt.y * 0.047 + fogMist.w * 0.16 );
      float fogThick = fogMist.x * exp( - max( cameraPosition.y - fogMist.z, 0.0 ) * fogMist.y ) * fogLen * fogPath * ( 1.0 + 0.45 * fogLump );
      gl_FragColor.rgb = mix( gl_FragColor.rgb, fogMistColor.rgb * fogLight, ( 1.0 - exp( - max( fogThick, 0.0 ) ) ) * fogMistColor.w );
    }
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * fogLight, fogFactor );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #endif
#endif`;

  const extra = { fogMist: { value: mistShared.mist }, fogMistColor: { value: mistShared.mistColor }, fogGlow: { value: mistShared.glow } };
  Object.assign(THREE.UniformsLib.fog, extra);
  for (const lib of Object.values(THREE.ShaderLib)) if (lib.uniforms && 'fogColor' in lib.uniforms) Object.assign(lib.uniforms, extra);
}
