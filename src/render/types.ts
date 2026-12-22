import type * as THREE from 'three';

export type Quality = 'low' | 'medium' | 'high';
export type AtmospherePreset = 'city-night' | 'north-pole' | 'studio';

/**
 * Live-tunable look of the post chain. Change any field at any time; it is read every frame.
 * Atmosphere presets write `exposureBias`, `shadowBias`, `highlightBias` and `shaftDirection`; the rest is yours.
 */
export interface PostSettings {
  /** Overall exposure before tone mapping. 1 = the tuned default. */
  exposure: number;
  /** Multiplier owned by the atmosphere (dawn brightening etc.). */
  exposureBias: number;
  /** 'film' keeps saturated colour clean and shadows open (default); 'aces' is punchier, 'agx' flatter. */
  toneMapping: 'film' | 'aces' | 'agx';
  /** 0 turns bloom off completely (skips the passes). */
  bloomStrength: number;
  /** Scene-linear brightness where bloom starts. Emissive intensity above ~1 glows. */
  bloomThreshold: number;
  bloomKnee: number;
  /** 0..1, how much of the wide halo survives relative to the tight glow. */
  bloomRadius: number;
  /** 0..1 darkening of the corners. */
  vignette: number;
  /** Film grain amount (0 = none). Skipped on 'low'. */
  grain: number;
  saturation: number;
  contrast: number;
  /** Multiplied into the shadows / highlights after tone mapping (1,1,1 = neutral). */
  shadowTint: THREE.Color;
  highlightTint: THREE.Color;
  /** The same two again, owned by the atmosphere (each month has its own grade). */
  shadowBias: THREE.Color;
  highlightBias: THREE.Color;
  /** Lens fringe at the frame edge. 0 by default (it reads as a glitch). Only on 'high'. */
  chromaticAberration: number;
  /** Ambient occlusion, 0..1.5. Not on 'low'. */
  ao: number;
  /** How far things shade each other, metres. */
  aoRadius: number;
  /** Colour of a fully closed-off corner (multiplied in): blue, never black. */
  aoTint: THREE.Color;
  /** Depth of field for titles and portraits: 0 = off (and free), 1 = strong. Not on 'low'. */
  dof: number;
  /** Distance from the camera that is sharp, and how far around it stays sharp (metres). */
  dofFocus: number;
  dofRange: number;
  /** Light shafts from the sun or moon when it is in view. The atmosphere aims them. Not on 'low'. */
  shafts: number;
  shaftDirection: THREE.Vector3;
  /** 0 = normal, 1 = fully faded to `fadeColor` (scene transitions). */
  fade: number;
  fadeColor: THREE.Color;
}

export interface QualityTier {
  /** Device pixel ratio cap. */
  pixelRatio: number;
  /** Total rendered pixel budget; the pixel ratio drops below the cap to respect it. */
  maxPixels: number;
  /** MSAA samples on the HDR scene target. */
  msaa: number;
  /** Depth is resolved and readable: ambient occlusion, depth of field, light shafts. */
  depthEffects: boolean;
  /** FXAA pass instead of MSAA. */
  fxaa: boolean;
  /** Bloom starts at 1/bloomScale resolution. */
  bloomScale: number;
  bloomMips: number;
  grain: boolean;
  chromaticAberration: boolean;
  /** Shadow map size per cascade. */
  shadowMap: number;
  /** How far from the camera shadows reach, metres. */
  shadowRange: number;
  snowflakes: number;
  stars: number;
  /** Cloud wisps in the sky shader. */
  clouds: boolean;
}

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  /** Render one frame, post-processing included. */
  render(dt: number): void;
  /**
   * Hand every shader the scene can need (hidden objects included) to the driver at once and wait for all of
   * them. Side by side this takes a fraction of the time that first use takes, one after the other.
   */
  compile(onProgress?: (k: number) => void): Promise<void>;
  resize(): void;
  setQuality(q: Quality): void;
  /** Share of the tier's resolution, 1 = all of it. */
  setScale(k: number): void;
  dispose(): void;
  /** Current quality tier. */
  readonly quality: Quality;
  /** Live post-processing settings. */
  post: PostSettings;
  /** Called after every quality change. Returns an unsubscribe function. */
  onQuality(cb: (q: Quality) => void): () => void;
  /** Draw calls / triangles of the last frame's scene pass (shadow passes included, post excluded). */
  stats: { calls: number; triangles: number };
}

export interface AtmosphereState {
  /** Where the player is. Snowfall, shadows and the sky follow this. */
  focus: THREE.Vector3;
  /** 0 = deep night, 1 = sunrise. The sky is the clock. */
  dawn: number;
  /**
   * 'north-pole' only: 0..1 through the year, January to December (month m sits at (m + 0.5) / 12).
   * Sky, light, mist, snowfall and thaw all follow it. Overrides `dawn`; leave it out to keep the dawn clock.
   */
  season?: number;
  /** Optional 0..1 override of how much snow has melted (the season drives it otherwise). */
  melt?: number;
  wind?: THREE.Vector3;
  /** Optional override of how far shadows reach from the camera, metres. */
  shadowRange?: number;
  /** Optional 0..1 snowfall density (default 1; values above 1 are clamped). */
  snow?: number;
}

export interface Atmosphere {
  root: THREE.Group;
  update(dt: number, t: number, s: AtmosphereState): void;
  dispose(): void;
  /** The shadow-casting key light (moon at night, sun at dawn; SunLight outdoors, DirectionalLight in the studio). */
  key: THREE.Light;
  /** Unit vector pointing from the scene towards the visible moon. */
  moonDirection: THREE.Vector3;
  /** Unit vector pointing towards where the sun rises. */
  sunDirection: THREE.Vector3;
  /** Current fog / horizon colour (linear). Handy for tinting far-away fakes. */
  fogColor: THREE.Color;
  /** Current colour of the ambient light on an upward facing surface (linear), for unlit FX. */
  ambientColor: THREE.Color;
}
