/**
 * Atmosphere presets: sky, lights, fog, image-based lighting and snowfall.
 * Everything is driven by `state.dawn` through small keyframe ramps so the look can be tuned
 * in one place (the LOOKS table below).
 */
import * as THREE from 'three';
import { CASTER_LAYER } from '../models/caster';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { createRng } from '../core/rng';
import { lampShared, lightShared, mistShared, skyShared } from './mist';
import { createAurora, createBackdrop, createSkyDome, createStarField } from './sky';
import { createSnowfall, snowShared } from './snow';
import { QUALITY_TIERS } from './stage';
import type { Atmosphere, AtmospherePreset, AtmosphereState, Stage } from './types';

// ---------------------------------------------------------------- ramps

type NumRamp = [number, number][];
interface ColKey {
  d: number;
  c: THREE.Color;
}
type ColRamp = ColKey[];

/** Colour keyframes: [dawn, hex, optional brightness multiplier]. */
function colours(...keys: [number, number, number?][]): ColRamp {
  return keys.map(([d, hex, k]) => ({ d, c: new THREE.Color(hex).multiplyScalar(k ?? 1) }));
}
function num(r: NumRamp, d: number): number {
  if (d <= r[0][0]) return r[0][1];
  for (let i = 1; i < r.length; i++) {
    if (d <= r[i][0]) {
      const a = r[i - 1];
      const b = r[i];
      const f = (d - a[0]) / (b[0] - a[0] || 1);
      return a[1] + (b[1] - a[1]) * (f * f * (3 - 2 * f));
    }
  }
  return r[r.length - 1][1];
}
function col(r: ColRamp, d: number, out: THREE.Color): THREE.Color {
  if (d <= r[0].d) return out.copy(r[0].c);
  for (let i = 1; i < r.length; i++) {
    if (d <= r[i].d) {
      const a = r[i - 1];
      const b = r[i];
      const f = (d - a.d) / (b.d - a.d || 1);
      return out.copy(a.c).lerp(b.c, f * f * (3 - 2 * f));
    }
  }
  return out.copy(r[r.length - 1].c);
}
function addScaled(out: THREE.Color, c: THREE.Color, k: number): void {
  out.r += c.r * k;
  out.g += c.g * k;
  out.b += c.b * k;
}
/** Unit vector from azimuth (degrees from +Z towards +X) and elevation (degrees above the horizon). */
function aim(azDeg: number, elDeg: number, out: THREE.Vector3): THREE.Vector3 {
  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}

// ---------------------------------------------------------------- looks

/** Every value is a ramp over one clock: `dawn` for CITY and POLE, `season` for YEAR. */
interface Look {
  zenith: ColRamp;
  horizon: ColRamp;
  horizonPow: NumRamp;
  glowLow: ColRamp;
  glowHigh: ColRamp;
  glowSpread: NumRamp;
  cityGlow: ColRamp;
  cloud: NumRamp;
  cloudColor: ColRamp;
  cloudLit: ColRamp;
  /** The cloud bank on the horizon: amount, its body and its lit crest. */
  bank: NumRamp;
  bankBody: ColRamp;
  bankLit: ColRamp;
  stars: NumRamp;
  starSize: NumRamp;
  twinkle: number;
  moonAz: NumRamp;
  moonEl: NumRamp;
  moonSize: NumRamp;
  moonColor: ColRamp;
  moonDisc: NumRamp;
  moonHalo: NumRamp;
  sunAz: NumRamp;
  sunEl: NumRamp;
  sunColor: ColRamp;
  sunDisc: NumRamp;
  /** The one shadow-casting light. It may stand higher than the visible moon or sun, so the ground still gets lit. */
  keyAz: NumRamp;
  keyEl: NumRamp;
  keyColor: ColRamp;
  key: NumRamp;
  /** Back light: always comes from beyond the subject, low, so it draws an edge and leaves the ground alone. */
  rimColor: ColRamp;
  rim: NumRamp;
  hemiSky: ColRamp;
  hemiGround: ColRamp;
  hemi: NumRamp;
  fogDensity: NumRamp;
  /** Fog colour = horizon colour times this (bright dawn skies need darker haze to keep depth). */
  fogDim: NumRamp;
  /** Height mist: density per metre at the ground, and the height it thins out over. */
  mist: NumRamp;
  mistHeight: NumRamp;
  mistColor: ColRamp;
  env: NumRamp;
  exposure: NumRamp;
  /** Only in what shiny things mirror: the lamps of the town around them, and the lit snow under them. */
  town: NumRamp;
  bounce: NumRamp;
  /** Split-tone grade, multiplied into shadows and highlights. */
  gradeShadow: ColRamp;
  gradeHigh: ColRamp;
  snowColor: ColRamp;
  /** How much falls, how fast (m/s down), and the wind it drifts on when the game gives none. */
  fall: NumRamp;
  fallSpeed: NumRamp;
  fallWind: NumRamp;
  sparkle: NumRamp;
  snowAlbedo: NumRamp;
  /** Colour of light that has travelled through snow (fake subsurface). */
  snowDeep: ColRamp;
  melt: NumRamp;
  /** What shows where the snow is gone. */
  moss: ColRamp;
  moss2: ColRamp;
  aurora: NumRamp;
  auroraAz: number;
  auroraLow: ColRamp;
  auroraHigh: ColRamp;
}

const CITY: Look = {
  zenith: colours([0, 0x070e30], [0.5, 0x091236], [0.7, 0x101a4a], [0.85, 0x2a3c86], [1, 0x4a78cc]),
  horizon: colours([0, 0x283a88], [0.5, 0x2e3e90], [0.7, 0x40469c], [0.85, 0x7c66ac], [1, 0xe08a6c]),
  horizonPow: [[0, 3.4], [0.7, 3.4], [0.85, 4.2], [1, 5.0]],
  glowLow: colours([0.5, 0x000000], [0.7, 0xc8481c, 0.6], [0.85, 0xff6a2a, 1.0], [1, 0xff9040, 1.0]),
  glowHigh: colours([0.45, 0x000000], [0.7, 0x74308a, 0.45], [0.85, 0xdc5c80, 0.55], [1, 0xff8a90, 0.4]),
  glowSpread: [[0.5, 12], [0.7, 9], [0.85, 5], [1, 2.4]],
  cityGlow: colours([0, 0xc07a4a, 0.2], [0.7, 0xb0704a, 0.18], [1, 0xa06a3a, 0]),
  cloud: [[0, 0.5]],
  cloudColor: colours([0, 0x0a1024], [0.7, 0x10142c], [0.85, 0x2a2648, 0.6], [1, 0x5a4c66, 0.5]),
  cloudLit: colours([0, 0x8ea6e4], [0.7, 0x8fa0dc], [0.85, 0xb08cc0, 0.8], [1, 0xffc0a0, 0.7]),
  bank: [[0, 1]],
  bankBody: colours([0, 0x2c3f90], [0.7, 0x463f94], [0.85, 0x7a5490], [1, 0xc87a78]),
  bankLit: colours([0, 0x9cb4f0, 0.9], [0.7, 0xb09ce0, 0.9], [0.85, 0xff9c90, 1.0], [1, 0xffd0a0, 1.3]),
  stars: [[0, 1.25], [0.6, 1.2], [0.8, 0.55], [0.93, 0.08], [1, 0]],
  starSize: [[0, 1.1]],
  twinkle: 0.6,
  moonAz: [[0, 14]],
  moonEl: [[0, 17]],
  moonSize: [[0, 0.066]],
  moonColor: colours([0, 0xfff3dc]),
  moonDisc: [[0, 1.0], [0.7, 0.95], [0.9, 0.75], [1, 0.6]],
  moonHalo: [[0, 1.1], [0.7, 0.9], [0.9, 0.3], [1, 0.08]],
  sunAz: [[0, -42]],
  sunEl: [[0.5, -14], [0.85, -4], [1, 3.6]],
  sunColor: colours([0.84, 0xff7038], [1, 0xffa868]),
  sunDisc: [[0.9, 0], [1, 1]],
  keyAz: [[0, 14], [0.839, 14], [0.84, -42]],
  keyEl: [[0, 40], [0.839, 40], [0.84, 9], [1, 16]],
  keyColor: colours([0, 0xe4ecff], [0.7, 0xe2e4ff], [0.839, 0xe0dcff], [0.84, 0xff7038], [1, 0xffb070]),
  key: [[0, 2.0], [0.6, 2.0], [0.84, 0], [0.9, 1.0], [1, 3.8]],
  rimColor: colours([0, 0x9fc0ff], [0.6, 0xb0a8ff], [0.8, 0xff9468], [1, 0xffa060]),
  rim: [[0, 1.5], [0.7, 1.6], [0.84, 2.0], [1, 1.1]],
  hemiSky: colours([0, 0x7a98ff], [0.6, 0x8494ff], [0.85, 0xa48cf0], [1, 0xa8aef0]),
  hemiGround: colours([0, 0x5460b0], [0.7, 0x6860a8], [1, 0x9c7c88]),
  hemi: [[0, 1.1], [0.7, 1.2], [0.85, 1.5], [1, 1.4]],
  fogDensity: [[0, 0.0022], [0.8, 0.0022], [1, 0.002]],
  fogDim: [[0, 1], [0.8, 1], [1, 0.8]],
  mist: [[0, 0.004], [0.6, 0.005], [0.85, 0.009], [1, 0.008]],
  mistHeight: [[0, 12]],
  mistColor: colours([0, 0x4a62b8], [0.6, 0x6a62b4], [0.85, 0xb07c98], [1, 0xf0a880]),
  env: [[0, 0.55], [1, 0.8]],
  exposure: [[0, 1], [0.8, 1.04], [1, 0.95]],
  gradeShadow: colours([0, 0xffffff]),
  gradeHigh: colours([0, 0xffffff]),
  snowColor: colours([0, 0xc4d4fa, 0.75], [0.7, 0xc4c8f0, 0.75], [0.85, 0xe8c8d8, 0.85], [1, 0xffdccc, 1.0]),
  fall: [[0, 1]],
  fallSpeed: [[0, 1.7]],
  fallWind: [[0, 1]],
  sparkle: [[0, 1], [0.7, 0.9], [0.84, 0.3], [1, 1]],
  snowAlbedo: [[0, 0.56], [0.8, 0.58], [1, 0.74]],
  snowDeep: colours([0, 0x3e6cff], [0.7, 0x6a62ff], [0.85, 0xa068e0], [1, 0xc070b0]),
  melt: [[0, 0]],
  moss: colours([0, 0x5c7a34]),
  moss2: colours([0, 0x8f9440]),
  aurora: [[0, 0]],
  auroraAz: 0,
  auroraLow: colours([0, 0x5cffac]),
  auroraHigh: colours([0, 0xf96fdc]),
  town: [[0, 0]],
  bounce: [[0, 0]],
};

const POLE: Look = {
  ...CITY,
  zenith: colours([0, 0x071038], [0.5, 0x0a143e], [0.7, 0x142252], [0.85, 0x2a4284], [1, 0x4a72c0]),
  horizon: colours([0, 0x2a5a9c], [0.5, 0x2e5ca0], [0.7, 0x4a58a4], [0.85, 0x8068ac], [1, 0xecae98]),
  horizonPow: [[0, 4.0], [0.7, 3.4], [1, 2.2]],
  cityGlow: colours([0, 0x000000]),
  cloud: [[0, 0.36]],
  bank: [[0, 0.7]],
  bankBody: colours([0, 0x24508c], [0.7, 0x46509a], [0.85, 0x7c5c98], [1, 0xdc9c90]),
  stars: [[0, 1.8], [0.6, 1.7], [0.8, 0.7], [0.93, 0.1], [1, 0]],
  starSize: [[0, 1.25]],
  twinkle: 0.75,
  moonAz: [[0, -58]],
  moonEl: [[0, 23]],
  moonSize: [[0, 0.05]],
  sunAz: [[0, 62]],
  keyAz: [[0, -58], [0.839, -58], [0.84, 62]],
  keyEl: [[0, 40], [0.839, 40], [0.84, 9], [1, 18]],
  hemiSky: colours([0, 0x78a4ff], [0.7, 0x86a0ff], [0.85, 0xa894ee], [1, 0xd0c0ea]),
  hemiGround: colours([0, 0x5068a8], [0.7, 0x6464a4], [1, 0x9c7c88]),
  key: [[0, 2.0], [0.6, 2.0], [0.84, 0], [0.9, 1.0], [1, 3.6]],
  hemi: [[0, 1.1], [0.7, 1.2], [0.85, 1.5], [1, 1.4]],
  fogDensity: [[0, 0.0014], [1, 0.0017]],
  mist: [[0, 0]],
  aurora: [[0, 1.3], [0.6, 1.2], [0.85, 0.4], [1, 0.05]],
  auroraAz: 8,
};

/**
 * The year at the Pole, one clock turn from January (0) to December (1). Month m sits at (m + 0.5) / 12:
 *   Jan .04  Feb .12  Mar .21  Apr .29  May .37  Jun .46  Jul .54  Aug .62  Sep .71  Oct .79  Nov .87  Dec .96
 * The key light wanders once round the back of the town, so the shadows turn with the months. It never jumps:
 * the long way home (October to December) happens while the November storm has it dimmed.
 */
const YEAR: Look = {
  ...POLE,
  zenith: colours([0, 0x060f38], [0.12, 0x0c1a50], [0.21, 0x3c3c92], [0.33, 0x3f74c8], [0.5, 0x4d86d4], [0.62, 0x4470b4], [0.71, 0x3c2c74], [0.79, 0x221a52], [0.87, 0x1a2c50], [0.95, 0x050d38], [1, 0x050d38]),
  horizon: colours([0, 0x23609c], [0.12, 0x3c62b0], [0.21, 0xe898b4], [0.33, 0xf4c6b0], [0.5, 0xffd08a], [0.62, 0xf8b880], [0.71, 0xf07838], [0.79, 0x84589c], [0.87, 0x506c92], [0.95, 0x2660a8], [1, 0x2660a8]),
  horizonPow: [[0, 4], [0.21, 2.6], [0.5, 3.4], [0.71, 3], [0.87, 1.6], [0.95, 4.2]],
  glowLow: colours([0, 0x000000], [0.12, 0x803c50, 0.2], [0.21, 0xff8494, 0.7], [0.33, 0xffa870, 0.5], [0.5, 0xffb040, 0.8], [0.62, 0xff9840, 0.8], [0.71, 0xff5a14, 1.3], [0.79, 0xa04060, 0.35], [0.87, 0x000000]),
  glowHigh: colours([0, 0x000000], [0.12, 0x5a3c8c, 0.25], [0.21, 0xe88ad0, 0.5], [0.33, 0xf0b0b0, 0.3], [0.5, 0xffc880, 0.35], [0.71, 0xe0486c, 0.6], [0.79, 0x6a3a8c, 0.35], [0.87, 0x000000]),
  glowSpread: [[0, 4], [0.5, 2.2], [0.71, 2], [0.87, 4]],
  cloud: [[0, 0.3], [0.21, 0.5], [0.5, 0.34], [0.71, 0.55], [0.79, 0.45], [0.87, 0.95], [0.94, 0.25], [1, 0.2]],
  cloudColor: colours([0, 0x0a1430], [0.21, 0x6a4c84, 0.6], [0.5, 0xc09c88, 0.35], [0.71, 0x7c2c4c, 0.6], [0.79, 0x2c1c48], [0.87, 0x33435c], [0.95, 0x0a1430]),
  cloudLit: colours([0, 0x8ec8d8], [0.21, 0xffb8cc], [0.5, 0xfff0d0], [0.71, 0xff9450], [0.79, 0xc89ce0], [0.87, 0x8ca4c0, 0.6], [0.95, 0xa0c0f0]),
  bank: [[0, 0.7], [0.21, 0.9], [0.5, 0.7], [0.71, 1], [0.87, 1], [0.95, 0.5]],
  bankBody: colours([0, 0x1e5088], [0.21, 0xb878ac], [0.5, 0xeaa888], [0.71, 0x9c3c58], [0.79, 0x583c80], [0.87, 0x465f82], [0.95, 0x20549c]),
  bankLit: colours([0, 0x86d0c8, 0.8], [0.21, 0xffc4c8, 1.0], [0.5, 0xffecc0, 1.15], [0.71, 0xffa050, 1.4], [0.79, 0xe0b0e0, 0.9], [0.87, 0x7f98b4, 0.8], [0.95, 0xa8d0ff, 0.9]),
  stars: [[0, 1.8], [0.12, 1.4], [0.21, 0.25], [0.29, 0], [0.68, 0], [0.75, 0.5], [0.8, 1], [0.86, 0.1], [0.9, 0.3], [0.95, 2.6], [1, 2.6]],
  starSize: [[0, 1.25], [0.86, 1.25], [0.95, 1.9]],
  moonAz: [[0, -58], [0.12, -70], [0.6, -160], [0.76, -192], [0.84, -196], [0.93, -168], [1, -160]],
  moonEl: [[0, 23], [0.12, 14], [0.21, 2], [0.6, 2], [0.78, 12], [0.86, 16], [0.95, 26]],
  moonSize: [[0, 0.05], [0.6, 0.1], [0.82, 0.1], [0.95, 0.055]],
  moonColor: colours([0, 0xf4f4ff], [0.6, 0xffd8a8], [0.8, 0xffdcb4], [0.95, 0xfdf6ff]),
  moonDisc: [[0, 0.95], [0.12, 0.8], [0.21, 0], [0.7, 0], [0.77, 0.9], [0.83, 0.9], [0.87, 0.3], [0.94, 1.05]],
  moonHalo: [[0, 1], [0.12, 0.6], [0.21, 0], [0.7, 0], [0.78, 1.5], [0.87, 0.5], [0.95, 1.1]],
  sunAz: [[0, -110], [0.21, -140], [0.5, -160], [0.71, -166], [1, -190]],
  sunEl: [[0, -14], [0.12, -8], [0.21, 2], [0.33, 9], [0.5, 12], [0.62, 8], [0.71, 3], [0.77, -6], [0.86, -14]],
  sunColor: colours([0.12, 0xff90a0], [0.21, 0xffa8a0], [0.5, 0xffd890], [0.71, 0xff8030], [0.8, 0xff6030]),
  sunDisc: [[0.12, 0], [0.21, 0.6], [0.5, 1], [0.71, 1], [0.76, 0]],
  keyAz: [[0, -58], [0.12, -62], [0.21, -78], [0.5, -108], [0.71, -124], [0.8, -122], [0.95, -66], [1, -58]],
  keyEl: [[0, 40], [0.12, 36], [0.21, 24], [0.37, 30], [0.5, 27], [0.62, 24], [0.71, 22], [0.79, 30], [0.95, 42]],
  keyColor: colours([0, 0xe8f2ff], [0.12, 0xfff4f4], [0.21, 0xffe8dc], [0.33, 0xfff2dc], [0.5, 0xffeabf], [0.62, 0xffe0ac], [0.71, 0xffc48a], [0.79, 0xffe0c8], [0.87, 0xdce8f8], [0.95, 0xf6f8ff]),
  key: [[0, 3.8], [0.12, 4.3], [0.21, 5.8], [0.33, 6.6], [0.5, 7.4], [0.62, 7.2], [0.71, 7.0], [0.79, 5.2], [0.87, 2.4], [0.95, 2.9], [1, 2.9]],
  rimColor: colours([0, 0xa4e4ff], [0.12, 0xb8c0ff], [0.21, 0xffd0e0], [0.33, 0xffe8d0], [0.5, 0xffe6b0], [0.71, 0xffb060], [0.79, 0xc8a0ff], [0.87, 0x90b8f0], [0.95, 0x90d8ff]),
  rim: [[0, 1.7], [0.21, 1.7], [0.5, 1.5], [0.71, 2.2], [0.79, 2.1], [0.87, 1.5], [0.95, 2.1]],
  hemiSky: colours([0, 0x90b8ff], [0.12, 0x98b8ff], [0.21, 0xa0bcff], [0.33, 0xa0c8ff], [0.5, 0xa4ccff], [0.62, 0xa4c0ff], [0.71, 0xa0a8f4], [0.79, 0x9498f8], [0.87, 0x9cbcec], [0.95, 0x90b4ff]),
  hemiGround: colours([0, 0x7090d0], [0.21, 0xa8a4d0], [0.5, 0xc8bca8], [0.71, 0xb08c94], [0.79, 0x8c84c0], [0.87, 0x88a0c0], [0.95, 0x7490d8]),
  hemi: [[0, 1.05], [0.21, 1.15], [0.5, 1.15], [0.71, 1.15], [0.79, 1.15], [0.87, 1.8], [0.95, 0.95]],
  fogDensity: [[0, 0.0014], [0.21, 0.0022], [0.5, 0.002], [0.71, 0.0022], [0.79, 0.0016], [0.87, 0.006], [0.94, 0.0011], [1, 0.0011]],
  fogDim: [[0, 1], [0.21, 0.82], [0.5, 0.72], [0.71, 0.75], [0.87, 1]],
  mist: [[0, 0], [0.12, 0.0004], [0.21, 0.002], [0.33, 0.0012], [0.5, 0.0016], [0.62, 0.0012], [0.71, 0.0014], [0.79, 0.001], [0.87, 0.003], [0.93, 0]],
  mistHeight: [[0, 9], [0.5, 7], [0.87, 20], [0.95, 9]],
  mistColor: colours([0, 0x3c74b0], [0.21, 0xeca8cc], [0.5, 0xffdca0], [0.71, 0xf08850], [0.79, 0x8c68b4], [0.87, 0x6c88b0], [0.95, 0x3c74c0]),
  env: [[0, 0.95], [0.5, 0.85], [0.87, 1.0], [1, 0.95]],
  exposure: [[0, 1.06], [0.21, 1.02], [0.5, 0.96], [0.71, 1.02], [0.79, 1.1], [0.87, 1.12], [0.95, 1.04]],
  gradeShadow: colours([0, 0xffffff]),
  gradeHigh: colours([0, 0xffffff], [0.12, 0xffffff], [0.21, 0xfffaf6], [0.33, 0xfffcf6], [0.5, 0xfffbf0], [0.62, 0xfff9ec], [0.71, 0xfff8ee], [0.79, 0xfff8f2], [0.87, 0xffffff]),
  snowColor: colours([0, 0xc8dcff, 0.75], [0.21, 0xffe0ec, 0.9], [0.33, 0xfff0e0, 0.9], [0.45, 0xffd070, 1.5], [0.6, 0xffc860, 1.5], [0.71, 0xffc090, 1.0], [0.79, 0xe0ccf0, 0.75], [0.87, 0xd4e0f0, 0.8], [0.95, 0xdce8ff, 0.9]),
  // in summer nothing falls: a few golden motes hang in the midnight sun
  fall: [[0, 0.55], [0.21, 0.35], [0.33, 0.14], [0.45, 0.07], [0.6, 0.07], [0.71, 0.16], [0.79, 0.3], [0.87, 1], [0.93, 0.5], [1, 0.4]],
  fallSpeed: [[0, 1.5], [0.21, 1.1], [0.33, 0.6], [0.45, 0.06], [0.6, 0.06], [0.71, 0.7], [0.87, 3.4], [0.94, 1.1], [1, 1.1]],
  fallWind: [[0, 1], [0.45, 0.35], [0.6, 0.35], [0.79, 1.2], [0.87, 5.5], [0.94, 0.7], [1, 0.7]],
  sparkle: [[0, 1], [0.21, 0.9], [0.5, 1], [0.87, 0.3], [0.95, 1.5]],
  snowAlbedo: [[0, 0.73], [0.21, 0.8], [0.5, 0.84], [0.71, 0.8], [0.79, 0.76], [0.87, 0.78], [0.95, 0.68]],
  snowDeep: colours([0, 0x4c90ff], [0.21, 0x84a0ff], [0.5, 0x84b4ff], [0.71, 0x8c8cf0], [0.79, 0x7484f8], [0.87, 0x70a4e4], [0.95, 0x588cff]),
  melt: [[0, 0], [0.2, 0], [0.33, 0.35], [0.46, 0.85], [0.58, 1], [0.68, 0.8], [0.78, 0.35], [0.86, 0]],
  moss: colours([0.33, 0x7a7a3e], [0.46, 0x4c9434], [0.58, 0x5c9434], [0.7, 0x94502c], [0.8, 0x6a4038]),
  moss2: colours([0.33, 0x948a50], [0.46, 0x8cc048], [0.58, 0xa4b44c], [0.7, 0xc07830], [0.8, 0x80584a]),
  aurora: [[0, 1.9], [0.1, 1.4], [0.18, 0.2], [0.23, 0], [0.89, 0], [0.95, 1.6], [1, 1.6]],
  auroraLow: colours([0, 0x4cffa8], [0.12, 0x5cf0c0], [0.9, 0x50ffc0], [1, 0x58ffb8]),
  town: [[0, 1.1], [0.12, 0.9], [0.21, 0.5], [0.33, 0.35], [0.5, 0.25], [0.62, 0.35], [0.71, 0.7], [0.79, 1.05], [0.95, 1.4]],
  bounce: [[0, 1]],
  auroraHigh: colours([0, 0xb060ff], [0.12, 0xe060ff], [0.9, 0xff70d0], [1, 0xff78c8]),
};

const LOOKS: Record<Exclude<AtmospherePreset, 'studio'>, Look> = { 'city-night': CITY, 'north-pole': POLE };

// ---------------------------------------------------------------- outdoor presets

function createOutdoor(stage: Stage, preset: Exclude<AtmospherePreset, 'studio'>): Atmosphere {
  const baseLook = LOOKS[preset];
  const scene = stage.scene;
  const root = new THREE.Group();
  root.name = `atmosphere:${preset}`;

  const sky = createSkyDome();
  const u = sky.uniforms;
  const stars = createStarField(QUALITY_TIERS.high.stars, u);
  stars.uniforms.uTwinkle.value = baseLook.twinkle;
  const aurora = preset === 'north-pole' ? createAurora(5) : null;
  if (aurora) aurora.uniforms.uAzimuth.value = (baseLook.auroraAz * Math.PI) / 180;
  const snow = createSnowfall(QUALITY_TIERS.high.snowflakes);
  root.add(sky.mesh, stars.points, snow.mesh);
  if (aurora) root.add(aurora.mesh);

  const hemi = new THREE.HemisphereLight(0x4162c4, 0x111a36, 1.7);
  const key = new SunLight(0xffffff, 3);
  key.castShadow = true;
  key.shadow.camera.layers.enable(CASTER_LAYER);
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.05;
  key.shadow.radius = 3.4; // soft edges
  key.shadow.intensity = 0.94;
  key.shadow.camera.near = 0.5;
  const rim = new THREE.DirectionalLight(0xffffff, 0);
  rim.castShadow = false;
  root.add(hemi, key, rim);

  const fogColor = new THREE.Color();
  const ambientColor = new THREE.Color();
  const fog = new THREE.FogExp2(0x1a2a5c, 0.0016);
  const prevFog = scene.fog;
  const prevBackground = scene.background;
  const prevEnvironment = scene.environment;
  const prevEnvIntensity = scene.environmentIntensity;
  scene.fog = fog;
  scene.background = fogColor;

  // image-based lighting from our own sky, so glossy paint, gold and glass have something to reflect
  const pmrem = new THREE.PMREMGenerator(stage.renderer);
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(sky.mesh.geometry, sky.material);
  envDome.frustumCulled = false;
  envDome.renderOrder = 1;
  envScene.add(envDome);
  if (aurora) {
    const envAurora = new THREE.Mesh(aurora.mesh.geometry, aurora.mesh.material);
    envAurora.frustumCulled = false;
    envAurora.renderOrder = 2;
    envScene.add(envAurora);
  }
  // what the sky alone leaves out: snow below that throws the light back up, and a town's worth of lamps
  const envSnow = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 6, 0, Math.PI * 2, Math.PI * 0.515, Math.PI * 0.485), new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false, fog: false }));
  envSnow.renderOrder = 3;
  const envTown = new THREE.Group();
  const lampAt = createRng(77);
  const LAMPS = [0xffb45a, 0xffc87a, 0xffa040, 0xffd090, 0xff5a48, 0x58e08a, 0xffb45a, 0x70b0ff];
  for (let i = 0; i < 18; i++) {
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(lampAt.range(0.09, 0.26), 12), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, fog: false }));
    const a = ((i + lampAt.range(0, 0.7)) / 18) * Math.PI * 2;
    const e = lampAt.range(0.05, 0.42);
    lamp.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(4.6);
    lamp.lookAt(0, 0, 0);
    lamp.renderOrder = 4;
    lamp.userData.glow = new THREE.Color(LAMPS[i % LAMPS.length]).multiplyScalar(lampAt.range(5, 11));
    envTown.add(lamp);
  }
  envSnow.visible = envTown.visible = false;
  envScene.add(envSnow, envTown);
  function dressEnv(look: Look, d: number): void {
    const town = num(look.town, d);
    const bounce = num(look.bounce, d);
    envTown.visible = town > 0;
    for (const l of envTown.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]) l.material.color.copy(l.userData.glow as THREE.Color).multiplyScalar(town);
    envSnow.visible = bounce > 0;
    const up = Math.max(0, keyDir.y) * key.intensity;
    envSnow.material.color.copy(key.color).multiplyScalar(up);
    addScaled(envSnow.material.color, hemi.color, hemi.intensity);
    envSnow.material.color.multiplyScalar((num(look.snowAlbedo, d) * bounce) / Math.PI);
  }
  let envRT: THREE.WebGLRenderTarget | null = null;
  let envClock = -9;
  let envAge = 0;
  function refreshEnv(look: Look, d: number): void {
    dressEnv(look, d);
    const old = envRT;
    envRT = pmrem.fromScene(envScene, 0, 0.1, 10, { size: 128 });
    scene.environment = envRT.texture;
    old?.dispose();
    envClock = d;
    envAge = 0;
  }

  const moonDirection = new THREE.Vector3();
  const sunDirection = new THREE.Vector3();
  const keyDir = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const tmpC = new THREE.Color();
  const tmpC2 = new THREE.Color();
  const wind = new THREE.Vector3();
  const rimDir = new THREE.Vector3(0, 0, -1);
  let primed = false;
  // a shooting star now and then, always somewhere the camera can see
  const shoot = { next: 4, t: 9, len: 0.8, from: new THREE.Vector3(), to: new THREE.Vector3() };
  const luck = createRng(31);
  let disposed = false;

  function applyQuality(): void {
    const tier = QUALITY_TIERS[stage.quality];
    key.shadow.mapSize.set(tier.shadowMap, tier.shadowMap);
    if (key.shadow.map) {
      key.shadow.map.dispose();
      (key.shadow as unknown as { map: THREE.WebGLRenderTarget | null }).map = null;
    }
    snow.setCount(tier.snowflakes);
    stars.setCount(tier.stars);
    sky.setClouds(tier.clouds);
  }
  applyQuality();
  const offQuality = stage.onQuality(applyQuality);

  const atmosphere: Atmosphere = {
    root,
    key,
    moonDirection,
    sunDirection,
    fogColor,
    ambientColor,
    update(dt, t, s) {
      if (disposed) return;
      const year = s.season !== undefined && preset === 'north-pole';
      const look = year ? YEAR : baseLook;
      const d = THREE.MathUtils.clamp((year ? s.season : s.dawn) ?? 0, 0, 1);
      const tier = QUALITY_TIERS[stage.quality];

      // ---- sky
      col(look.zenith, d, u.uZenith.value);
      col(look.horizon, d, u.uHorizon.value);
      u.uHorizonPow.value = num(look.horizonPow, d);
      col(look.glowLow, d, u.uGlowLow.value);
      col(look.glowHigh, d, u.uGlowHigh.value);
      u.uGlowSpread.value = num(look.glowSpread, d);
      col(look.cityGlow, d, u.uCityGlow.value);
      u.uCloud.value = num(look.cloud, d);
      col(look.cloudColor, d, u.uCloudColor.value);
      col(look.cloudLit, d, u.uCloudLit.value);
      u.uBank.value = num(look.bank, d);
      col(look.bankBody, d, u.uBankBody.value);
      col(look.bankLit, d, u.uBankLit.value);
      u.uMoonSize.value = num(look.moonSize, d);
      col(look.moonColor, d, u.uMoonColor.value);
      u.uMoonDisc.value = num(look.moonDisc, d);
      u.uMoonHalo.value = num(look.moonHalo, d);
      aim(num(look.moonAz, d), num(look.moonEl, d), moonDirection);
      u.uMoonDir.value.copy(moonDirection);
      aim(num(look.sunAz, d), num(look.sunEl, d), sunDirection);
      u.uSunDir.value.copy(sunDirection);
      col(look.sunColor, d, u.uSunColor.value);
      u.uSunDisc.value = num(look.sunDisc, d);
      u.uTime.value = t;

      // fog = the horizon colour plus a share of whatever glows there
      fogColor.copy(u.uHorizon.value);
      fogColor.multiplyScalar(num(look.fogDim, d));
      addScaled(fogColor, u.uGlowLow.value, 0.08);
      addScaled(fogColor, u.uGlowHigh.value, 0.25);
      addScaled(fogColor, u.uCityGlow.value, 0.4);
      u.uFog.value.copy(fogColor);
      fog.color.copy(fogColor);
      fog.density = num(look.fogDensity, d);

      skyShared.uSkyLow.value.copy(fogColor);
      skyShared.uSkyHigh.value.copy(u.uZenith.value).lerp(u.uHorizon.value, 0.25);

      const starLevel = num(look.stars, d);
      stars.uniforms.uBrightness.value = starLevel;
      stars.uniforms.uSize.value = num(look.starSize, d);
      stars.uniforms.uPixelRatio.value = stage.renderer.getPixelRatio();
      u.uMilky.value = Math.max(0, starLevel - 0.6) * 0.5;

      shoot.t += dt;
      shoot.next -= dt;
      if (shoot.next < 0) {
        shoot.next = luck.range(6, 19);
        if (starLevel > 0.6) {
          stage.camera.getWorldDirection(tmpV);
          const at = (Math.atan2(tmpV.x, tmpV.z) * 180) / Math.PI + luck.range(-34, 34);
          const el = luck.range(14, 34);
          const way = luck.chance(0.5) ? 1 : -1;
          aim(at, el, shoot.from);
          aim(at + way * luck.range(10, 22), el - luck.range(3, 9), shoot.to);
          shoot.t = 0;
          shoot.len = luck.range(0.5, 1.1);
        }
      }
      const sk = shoot.t / shoot.len;
      if (sk < 1.4) {
        const head = Math.min(1, sk);
        tmpV.copy(shoot.from).lerp(shoot.to, head).normalize();
        u.uShootHead.value.set(tmpV.x, tmpV.y, tmpV.z, Math.sin(Math.PI * Math.min(1, sk / 1.4)) * 1.1);
        u.uShootTail.value.copy(shoot.from).lerp(shoot.to, Math.max(0, sk - 0.45)).normalize();
      } else u.uShootHead.value.w = 0;

      let auroraLevel = 0;
      if (aurora) {
        auroraLevel = num(look.aurora, d);
        aurora.uniforms.uStrength.value = auroraLevel * 1.15;
        aurora.uniforms.uTime.value = t;
        col(look.auroraLow, d, aurora.uniforms.uColorLow.value);
        col(look.auroraHigh, d, aurora.uniforms.uColorHigh.value);
        aurora.mesh.visible = auroraLevel > 0.01;
      }

      // ---- lights. Always the same three; only their colour, strength and direction move.
      aim(num(look.keyAz, d), num(look.keyEl, d), keyDir);
      col(look.keyColor, d, key.color);
      key.intensity = num(look.key, d);
      key.position.copy(keyDir);
      key.shadow.camera.far = s.shadowRange ?? tier.shadowRange;

      // the back light stands beyond whatever the camera looks at, a little to the side away from the key
      stage.camera.getWorldDirection(tmpV);
      const yaw = Math.atan2(tmpV.x, tmpV.z);
      const side = Math.sin(yaw - Math.atan2(keyDir.x, keyDir.z)) >= 0 ? 1 : -1;
      aim((yaw * 180) / Math.PI + side * 38, 15, tmpV);
      rimDir.lerp(tmpV, primed ? 1 - Math.exp(-dt * 2.5) : 1).normalize();
      rim.position.copy(rimDir).multiplyScalar(100);
      col(look.rimColor, d, rim.color);
      rim.intensity = num(look.rim, d);

      col(look.hemiSky, d, hemi.color);
      col(look.hemiGround, d, hemi.groundColor);
      hemi.intensity = num(look.hemi, d);
      if (auroraLevel > 0 && aurora) {
        // the aurora breathes its colour into the fill light
        const breathe = Math.min(auroraLevel, 1.4) * (0.15 + 0.05 * Math.sin(t * 0.35) + 0.03 * Math.sin(t * 0.83 + 1.3));
        hemi.color.lerp(aurora.uniforms.uColorLow.value, breathe);
      }
      ambientColor.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI);

      lightShared.uKeyDir.value.copy(keyDir);
      lightShared.uKeyLight.value.copy(key.color).multiplyScalar(key.intensity / Math.PI);
      lightShared.uFill.value.copy(ambientColor);
      lightShared.uFillLow.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity / Math.PI);

      scene.environmentIntensity = num(look.env, d);
      lampShared.level = year ? num(look.town, d) : 1;
      stage.post.exposureBias = num(look.exposure, d);
      col(look.gradeShadow, d, stage.post.shadowBias);
      col(look.gradeHigh, d, stage.post.highlightBias);

      // ---- mist on the ground, and haze that glows towards the light
      const m = mistShared;
      m.mist.x = num(look.mist, d);
      m.mist.y = 1 / Math.max(0.5, num(look.mistHeight, d));
      m.mist.w = t;
      col(look.mistColor, d, tmpC);
      m.mistColor.x = tmpC.r;
      m.mistColor.y = tmpC.g;
      m.mistColor.z = tmpC.b;
      const lit = u.uSunDisc.value > 0.05 || (d > 0.7 && !year) ? sunDirection : moonDirection;
      m.glow.x += (lit.x - m.glow.x) * (primed ? Math.min(1, dt) : 1);
      m.glow.z += (lit.z - m.glow.z) * (primed ? Math.min(1, dt) : 1);
      m.glow.w = 0.55;
      stage.post.shaftDirection.copy(lit);
      u.uHazeGlow.value.set(m.glow.x, m.glow.y, m.glow.z, m.glow.w);

      // ---- snow
      if (s.wind) wind.copy(s.wind);
      else wind.set(1.3, 0, 0.5).multiplyScalar(num(look.fallWind, d));
      snow.velocity.set(wind.x, wind.y - num(look.fallSpeed, d), wind.z);
      col(look.snowColor, d, snow.color);
      tmpC.copy(key.color).multiplyScalar(key.intensity * 0.12);
      snow.glintColor.copy(tmpC);
      snow.setDensity((s.snow ?? 1) * num(look.fall, d));
      snow.update(dt, t, stage.camera, keyDir, stage.renderer.domElement.height);
      snowShared.uSnowSparkle.value = num(look.sparkle, d);
      // darker than real snow on purpose: people, houses and lamps have to stand out against it at night
      const white = num(look.snowAlbedo, d);
      snowShared.uSnowAlbedo.value.setRGB(white * 0.93, white * 0.97, white * 1.06);
      snowShared.uSnowHorizonFade.value.set(0, 0);
      col(look.snowDeep, d, snowShared.uSnowDeep.value).multiplyScalar(hemi.intensity / Math.PI);
      snowShared.uSnowMelt.value = s.melt ?? num(look.melt, d);
      col(look.moss, d, snowShared.uSnowMoss.value);
      col(look.moss2, d, snowShared.uSnowMoss2.value);
      snowShared.uSnowTime.value = t % 3600;

      // ---- reflections follow the clock (rarely: it is a few milliseconds)
      envAge += dt;
      if (envRT === null || Math.abs(d - envClock) > 0.3 || (Math.abs(d - envClock) > (year ? 0.02 : 0.035) && envAge > 1.5)) refreshEnv(look, d);
      primed = true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      offQuality();
      scene.remove(root);
      if (scene.fog === fog) scene.fog = prevFog;
      if (scene.background === fogColor) scene.background = prevBackground;
      if (envRT && scene.environment === envRT.texture) {
        scene.environment = prevEnvironment;
        scene.environmentIntensity = prevEnvIntensity;
      }
      envRT?.dispose();
      pmrem.dispose();
      for (const m of [envSnow, ...(envTown.children as THREE.Mesh[])]) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      sky.dispose();
      stars.dispose();
      aurora?.dispose();
      snow.dispose();
      key.dispose();
      rim.dispose();
      hemi.dispose();
    },
  };

  // dev hook (not part of the API): lets a test read the reflection target back
  Object.defineProperty(atmosphere, '__envTarget', { value: () => envRT, enumerable: false });

  scene.add(root);
  // prime every uniform so the first rendered frame is already correct
  atmosphere.update(0, 0, { focus: new THREE.Vector3(), dawn: 0 });
  return atmosphere;
}

// ---------------------------------------------------------------- studio

function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const s = new THREE.Scene();
  const basic = (hex: number, k: number) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false, fog: false });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), basic(0x0c1222, 1));
  (shell.material as THREE.MeshBasicMaterial).side = THREE.BackSide;
  s.add(shell);
  const panel = (w: number, h: number, x: number, y: number, z: number, hex: number, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(hex, k));
    m.position.set(x, y, z);
    m.lookAt(0, 0.5, 0);
    s.add(m);
  };
  panel(9, 9, -8, 9, 9, 0xfff0dc, 7); // key softbox, front-left-high
  panel(10, 6, 11, 2.5, 5, 0x9fb6ff, 1.6); // fill, front-right
  panel(4, 12, 8, 5, -11, 0xbfd6ff, 6); // cool rim strip, back-right
  panel(3, 9, -11, 4, -8, 0xffc890, 2.6); // warm kicker, back-left
  panel(14, 14, 0, 16, 0, 0xcfd8ff, 1.1); // top
  panel(40, 40, 0, -6, 0, 0x8fa2c8, 0.5); // floor bounce
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(s, 0.03, 0.1, 100);
  pmrem.dispose();
  s.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });
  return rt;
}

function createStudio(stage: Stage): Atmosphere {
  const scene = stage.scene;
  const root = new THREE.Group();
  root.name = 'atmosphere:studio';

  const backdrop = createBackdrop();
  root.add(backdrop.mesh);

  const fogColor = new THREE.Color(0x141a2c);
  backdrop.uniforms.uFloor.value.copy(fogColor);
  skyShared.uSkyLow.value.set(0x2c3654);
  skyShared.uSkyHigh.value.set(0x141a2c);
  const fog = new THREE.Fog(fogColor.getHex(), 10, 60);
  fog.color.copy(fogColor);
  const prevFog = scene.fog;
  const prevBackground = scene.background;
  const prevEnvironment = scene.environment;
  const prevEnvIntensity = scene.environmentIntensity;
  scene.fog = fog;
  scene.background = fogColor;

  // The rig turns with the camera, like a turntable shoot: the subject is always lit from the
  // camera's left-front, with rims from behind.
  const rig = new THREE.Group();
  root.add(rig);
  const hemi = new THREE.HemisphereLight(0xb4c2ea, 0x3a4260, 0.55);
  const key = new THREE.DirectionalLight(0xfff0de, 2.3);
  key.castShadow = true;
  key.shadow.camera.layers.enable(CASTER_LAYER);
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  const fill = new THREE.DirectionalLight(0x9db6ff, 0.5);
  const rimCool = new THREE.DirectionalLight(0xbcd6ff, 2.4);
  const rimWarm = new THREE.DirectionalLight(0xffc48a, 1.0);
  const keyDir = new THREE.Vector3(-0.5, 0.78, 0.62).normalize();
  const fillDir = new THREE.Vector3(0.8, 0.25, 0.55).normalize();
  const rimCoolDir = new THREE.Vector3(0.55, 0.55, -0.75).normalize();
  const rimWarmDir = new THREE.Vector3(-0.8, 0.35, -0.55).normalize();
  for (const l of [key, fill, rimCool, rimWarm]) {
    rig.add(l, l.target);
    l.target.position.set(0, 0, 0);
  }
  rig.add(hemi);

  const envRT = createStudioEnvironment(stage.renderer);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.45;

  const moonDirection = keyDir.clone();
  const sunDirection = keyDir.clone();
  const ambientColor = new THREE.Color();
  const camPos = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const offset = new THREE.Vector3();
  let extent = -1;
  let disposed = false;

  function applyQuality(): void {
    const size = stage.quality === 'low' ? 1024 : stage.quality === 'high' ? 4096 : 2048;
    key.shadow.mapSize.set(size, size);
    if (key.shadow.map) {
      key.shadow.map.dispose();
      (key.shadow as unknown as { map: THREE.WebGLRenderTarget | null }).map = null;
    }
  }
  applyQuality();
  const offQuality = stage.onQuality(applyQuality);

  const atmosphere: Atmosphere = {
    root,
    key,
    moonDirection,
    sunDirection,
    fogColor,
    ambientColor,
    update(_dt, _t, s) {
      if (disposed) return;
      stage.camera.getWorldPosition(camPos);
      // what the camera is looking at: the focus if it is in front of us, else a point ahead
      centre.copy(s.focus);
      offset.copy(camPos).sub(centre);
      const dist = Math.max(offset.length(), 0.5);
      const az = Math.atan2(offset.x, offset.z);
      rig.position.copy(centre);
      rig.rotation.y = az;
      scene.environmentRotation.set(0, az, 0);

      // fit the shadow box and the light positions to the size of the subject (inferred from framing)
      const e = THREE.MathUtils.clamp(dist * 0.8, 1.5, 400);
      if (Math.abs(e - extent) > extent * 0.02) {
        extent = e;
        const c = key.shadow.camera;
        c.left = -e;
        c.right = e;
        c.top = e;
        c.bottom = -e;
        c.near = 0.1;
        c.far = e * 6;
        c.updateProjectionMatrix();
        key.position.copy(keyDir).multiplyScalar(e * 3);
        fill.position.copy(fillDir).multiplyScalar(e * 3);
        rimCool.position.copy(rimCoolDir).multiplyScalar(e * 3);
        rimWarm.position.copy(rimWarmDir).multiplyScalar(e * 3);
      }

      // the floor dissolves into the backdrop a little behind the subject
      fog.near = dist * 2.2;
      fog.far = dist * 9;
      moonDirection.copy(keyDir).applyAxisAngle(THREE.Object3D.DEFAULT_UP, az);
      sunDirection.copy(moonDirection);
      ambientColor.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI);
      stage.post.exposureBias = 1;
      stage.post.shadowBias.setRGB(1, 1, 1);
      stage.post.highlightBias.setRGB(1, 1, 1);
      lightShared.uKeyDir.value.copy(moonDirection);
      lightShared.uKeyLight.value.copy(key.color).multiplyScalar(key.intensity / Math.PI);
      lightShared.uFill.value.copy(ambientColor);
      lightShared.uFillLow.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity / Math.PI);
      snowShared.uSnowSparkle.value = 0.22;
      snowShared.uSnowDeep.value.setRGB(0, 0, 0);
      snowShared.uSnowMelt.value = 0;
      // a mid-dark stage floor: models sit on it with readable feet and contact shadows
      snowShared.uSnowAlbedo.value.setRGB(0.12, 0.14, 0.21);
      snowShared.uSnowHorizonFade.value.set(0.035, 0.26);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      offQuality();
      scene.remove(root);
      if (scene.fog === fog) scene.fog = prevFog;
      if (scene.background === fogColor) scene.background = prevBackground;
      if (scene.environment === envRT.texture) {
        scene.environment = prevEnvironment;
        scene.environmentIntensity = prevEnvIntensity;
        scene.environmentRotation.set(0, 0, 0);
      }
      snowShared.uSnowAlbedo.value.setRGB(1, 1, 1);
      snowShared.uSnowHorizonFade.value.set(0, 0);
      envRT.dispose();
      backdrop.dispose();
      for (const l of [key, fill, rimCool, rimWarm]) l.dispose();
      hemi.dispose();
    },
  };

  scene.add(root);
  atmosphere.update(0, 0, { focus: new THREE.Vector3(), dawn: 0 });
  return atmosphere;
}

/** Sky, stars, moon, aurora, lights, fog and snowfall for a preset. Adds itself to stage.scene. */
export function createAtmosphere(stage: Stage, preset: AtmospherePreset): Atmosphere {
  return preset === 'studio' ? createStudio(stage) : createOutdoor(stage, preset);
}
