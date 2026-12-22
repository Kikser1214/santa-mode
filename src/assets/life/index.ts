/**
 * What makes the town feel lived in: animals and the things people put out through the year.
 * Built by art/life_*.py. The town scene (src/workshop) owns one of each and updates it every frame.
 */
import type { ShowcaseItem } from '../../core/model';
import { createSeasons, SEASON_MODELS, seasonShowcase } from './seasons';
import { ANIMAL_MODELS, animalShowcase, createWildlife } from './wildlife';

export type { LifeHost, LifePart, LifeState } from './types';
export { lifeSignals } from './shared';
export { createSeasons, createWildlife };

/** Files in public/models this kit needs (art/*.py). Pages load them before they build anything. */
export const MODELS: readonly string[] = [...SEASON_MODELS, ...ANIMAL_MODELS];

export const showcase: ShowcaseItem[] = [...animalShowcase, ...seasonShowcase];
