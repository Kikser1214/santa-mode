/**
 * The look of the whole game: renderer + post chain, atmosphere presets, snow.
 * See README.md in this folder for the full API and the quality tiers.
 */
import './mist';

export { lampShared } from './mist';
export type { Atmosphere, AtmospherePreset, AtmosphereState, PostSettings, Quality, QualityTier, Stage } from './types';
export { createStage, defaultPostSettings, QUALITY_TIERS } from './stage';
export { createAtmosphere } from './atmosphere';
export { autoQuality, type AutoQuality, type Graphics } from './auto';
export { createSnowGround, createSnowMaterial } from './snow';
export { additiveFog, createGlowSprite, createLightCone, createLightPools, type GlowSpriteOptions, type LightConeOptions, type LightPoolOptions } from './fx';
export { createSmoke, type EmitterOptions, type Smoke, type SmokeEmitter } from './smoke';
export { createMirror, glaze, mirrorShared, type Mirror } from './mirror';
export { createTrails, type Trails } from './trails';
export { getGlowTexture, getNoiseTexture } from './noise';
export { createVents, type Vents } from './vents';
