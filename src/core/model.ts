import type * as THREE from 'three';

/**
 * Every animated 3D asset in the game is returned in this shape.
 * - `root`: add this to the scene. Origin at ground centre, front faces +Z, 1 unit = 1 metre.
 * - `update`: call once per frame. `dt` seconds since last frame, `t` seconds since start,
 *   `state` describes what the thing is doing right now.
 * - `anchors`: named empty objects parented inside `root` that gameplay code reads
 *   (e.g. where gifts drop from, where the first-person camera sits).
 */
/**
 * Somewhere smoke or steam comes out. Assets do not draw puffs: they list their vents and the scene
 * draws all of them in one call (`createSmoke` in src/render).
 */
export interface Vent {
  /** An empty object inside `root`; its world position is read every frame, so it may move. */
  at: THREE.Object3D;
  /** Diameter of a grown puff in metres (chimney 1.6), metres per second upwards (1.5), puffs per second (2). */
  size?: number;
  rise?: number;
  rate?: number;
  color?: THREE.ColorRepresentation;
  /** 0..1 firelight from below. */
  warm?: number;
  /** Set to false to pause it (a building that is not working). */
  on?: boolean;
}

export interface Animated<S = void> {
  root: THREE.Group;
  update(dt: number, t: number, state: S): void;
  anchors?: Record<string, THREE.Object3D>;
  vents?: Vent[];
}

/** One entry in a kit's `showcase` export, shown by showcase.html. */
export interface ShowcaseItem {
  name: string;
  create(): Animated<any> | THREE.Object3D;
  /** Named states to preview: showcase.html?kit=x&item=y&state=name */
  states?: Record<string, unknown>;
  note?: string;
}
