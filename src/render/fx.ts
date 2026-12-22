/**
 * Small light fakes that read as real lighting once bloom and the grade are on top:
 * glow sprites, soft additive light cones and instanced pools of light on the ground.
 * None of them are real lights, so they cost almost nothing and you can have hundreds.
 */
import * as THREE from 'three';
import { getGlowTexture } from './noise';

/**
 * Makes scene fog fade an additive material to black instead of towards the fog colour (which
 * would turn every distant glow into a bright fog-coloured quad). Call once on the material.
 */
export function additiveFog<T extends THREE.Material>(material: T): T {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    prev?.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      /* glsl */ `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor.rgb *= 1.0 - fogFactor;
#endif`,
    );
  };
  const key = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => (key ? key() : '') + '|additive-fog';
  (material as unknown as { fog: boolean }).fog = true;
  return material;
}

// ---------------------------------------------------------------- glow sprite

export interface GlowSpriteOptions {
  color?: THREE.ColorRepresentation;
  /** World diameter in metres. */
  size?: number;
  /** Brightness. 1 is a soft glow, 3+ blooms hard. */
  intensity?: number;
  /** Keep drawing through walls (lens-flare feel). Default false. */
  throughWalls?: boolean;
}

/**
 * A camera-facing soft glow (lantern, Rudolph's nose, a UFO light). Additive, never writes depth.
 * Change `sprite.material.color` / `sprite.scale` to animate it.
 */
export function createGlowSprite(opts: GlowSpriteOptions = {}): THREE.Sprite {
  const material = additiveFog(new THREE.SpriteMaterial({
    map: getGlowTexture(),
    color: new THREE.Color(opts.color ?? 0xffc46b).multiplyScalar(opts.intensity ?? 1.5),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    depthTest: !opts.throughWalls,
    toneMapped: false,
  }));
  const sprite = new THREE.Sprite(material);
  sprite.scale.setScalar(opts.size ?? 1);
  sprite.name = 'glow';
  return sprite;
}

// ---------------------------------------------------------------- light cone

export interface LightConeOptions {
  color?: THREE.ColorRepresentation;
  /** Length of the beam, metres. */
  length?: number;
  /** Radius at the far end. */
  radius?: number;
  /** Radius at the source. */
  startRadius?: number;
  intensity?: number;
  /** 0 = even along the beam, higher = fades out faster towards the far end. Default 1.6. */
  falloff?: number;
}

const CONE_VERT = /* glsl */ `
varying vec3 vNormalV;
varying vec3 vPosV;
varying float vAlong;
void main() {
  vAlong = uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vPosV = mv.xyz;
  vNormalV = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}`;

const CONE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
uniform float uFalloff;
varying vec3 vNormalV;
varying vec3 vPosV;
varying float vAlong;
void main() {
  // soft volume: brightest where we look through the middle of the cone, nothing at the silhouette
  float facing = abs(dot(normalize(vNormalV), normalize(-vPosV)));
  float core = pow(facing, 2.2);
  float along = pow(1.0 - vAlong, uFalloff) * smoothstep(0.0, 0.04, vAlong);
  gl_FragColor = vec4(uColor * (uIntensity * core * along), 1.0);
}`;

/**
 * A soft volumetric-looking beam: searchlights, tractor beams, headlights, a lamp's downward cone.
 * The source is at the mesh origin and the beam points down local **-Y**; rotate the mesh to aim it.
 * `mesh.material.uniforms.uIntensity.value` / `uColor.value` animate it.
 */
export function createLightCone(opts: LightConeOptions = {}): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const length = opts.length ?? 20;
  const geometry = new THREE.CylinderGeometry(opts.startRadius ?? 0.15, opts.radius ?? 4, length, 40, 1, true);
  geometry.translate(0, -length / 2, 0);
  // CylinderGeometry's v runs 1 at the top (source) to 0 at the bottom; we want 0 at the source
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(opts.color ?? 0xfff2c8) },
      uIntensity: { value: opts.intensity ?? 0.6 },
      uFalloff: { value: opts.falloff ?? 1.6 },
    },
    vertexShader: CONE_VERT,
    fragmentShader: CONE_FRAG,
    blending: THREE.AdditiveBlending,
    transparent: true,
    side: THREE.DoubleSide, forceSinglePass: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'light-cone';
  mesh.renderOrder = 20;
  return mesh;
}

// ---------------------------------------------------------------- light pools

export interface LightPoolOptions {
  color?: THREE.ColorRepresentation;
  intensity?: number;
  /** Height above the ground to avoid z-fighting. Default 0.06 m. */
  lift?: number;
}

/**
 * Pools of light on the ground (under street lamps, in front of lit windows and doors), all in
 * one draw call. Each entry is a centre and a radius; `stretch` makes an oval along `angle`.
 * Additive, so it brightens whatever snow or asphalt is under it.
 */
export function createLightPools(
  pools: { x: number; z: number; radius: number; y?: number; stretch?: number; angle?: number; color?: THREE.ColorRepresentation; intensity?: number }[],
  opts: LightPoolOptions = {},
): THREE.InstancedMesh {
  const geometry = new THREE.PlaneGeometry(2, 2);
  geometry.rotateX(-Math.PI / 2);
  const material = additiveFog(new THREE.MeshBasicMaterial({
    map: getGlowTexture(),
    color: 0xffffff,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, pools.length));
  mesh.count = pools.length;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const base = new THREE.Color(opts.color ?? 0xffc46b);
  const c = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  pools.forEach((pool, i) => {
    q.setFromAxisAngle(up, pool.angle ?? 0);
    p.set(pool.x, (pool.y ?? 0) + (opts.lift ?? 0.06), pool.z);
    s.set(pool.radius, 1, pool.radius * (pool.stretch ?? 1));
    mesh.setMatrixAt(i, m.compose(p, q, s));
    c.copy(pool.color !== undefined ? new THREE.Color(pool.color) : base).multiplyScalar((pool.intensity ?? 1) * (opts.intensity ?? 0.5));
    mesh.setColorAt(i, c);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.name = 'light-pools';
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  return mesh;
}
