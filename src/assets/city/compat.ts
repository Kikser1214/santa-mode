/**
 * The kit's first interface (`createHouse`, `createTower` ... returning a `Building`), now served
 * from the prefabs. One Building is one copy of a prefab as plain meshes that share the prefab's
 * geometry, so whoever merges or instances them pays for each model once.
 */
import * as THREE from 'three';
import { createRng } from '../../core/rng';
import { createHouse as legacyHouse } from './houses';
import { cityPrefabs, prefabObject, prefabReady, type CityPrefab } from './prefabs';
import { updateCity } from './surfaces';

export type HouseStyle = 'cottage' | 'townhouse' | 'mansion' | 'trailer' | 'penthouse';
export const HOUSE_STYLES: HouseStyle[] = ['cottage', 'townhouse', 'mansion', 'trailer', 'penthouse'];

export interface Building {
  root: THREE.Group;
  /** The solid building in metres, centred on the origin (gardens reach further: see `prefab.lot`). */
  footprint: { w: number; d: number };
  /** Highest point of a house (chimney top). For towers: the roof deck, see `peak`. */
  height: number;
  /** Towers only: the very top including antennas and signs. */
  peak?: number;
  /** Local positions of each chimney's opening (top centre). Deliveries target these. */
  chimneys: THREE.Vector3[];
  /** Optional per-frame animation (blinking lights, turning wheels). */
  update?(dt: number, t: number): void;
  /** The prefab this is a copy of. */
  prefab?: CityPrefab;
}

/** One copy of a prefab in the Building shape. */
export function buildingOf(p: CityPrefab, lit = true): Building {
  const root = prefabObject(p, { lit });
  const turning = p.moving.map((m) => ({ o: root.getObjectByName(m.node)!, m }));
  return {
    root,
    footprint: { ...p.footprint },
    height: p.height,
    peak: p.kind === 'house' ? undefined : p.peak,
    chimneys: p.chimneys.map((c) => c.clone()),
    update: (_dt, t) => {
      updateCity(t);
      for (const { o, m } of turning) o.rotation[m.axis] = t * m.speed;
    },
    prefab: p,
  };
}

const ready = (kind: string, style?: string) => cityPrefabs().filter((p) => p.kind === kind && (!style || p.style === style) && prefabReady(p));

/** A house with at least one chimney. Front door faces +Z. `seed` picks the variant of the style. */
export function createHouse(opts: { seed: number; style?: HouseStyle; lit?: boolean }): Building {
  const rng = createRng((opts.seed * 2654435761) >>> 0);
  const style = opts.style ?? HOUSE_STYLES[rng.int(0, 3)];
  const list = ready('house', style);
  if (!list.length) return legacyHouse(opts);
  return buildingOf(list[createRng(((opts.seed + 17) * 2246822519) >>> 0).int(0, list.length - 1)], opts.lit !== false);
}
