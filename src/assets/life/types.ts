/** The contract between the town and the life kit. Re-exported from index.ts. */
import type * as THREE from 'three';

/** What the town tells the animals about itself. */
export interface LifeHost {
  heightAt(x: number, z: number): number;
  /** Nothing solid within `r` metres: no building, van, sleigh, bench, tree. */
  free(x: number, z: number, r: number): boolean;
  /** A walkable polyline round the buildings. */
  route(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[];
  /** Characters are drawn this much larger than life (2.1); draw animals to match. */
  scale: number;
}

export interface LifeState {
  /** Santa on the ground, or null on the title screen and behind menus. */
  santa: THREE.Vector3 | null;
  /** Metres per second; he runs at 14. */
  speed: number;
  /** 0 = 1 January .. 12 = 31 December, continuous. */
  month: number;
  mood: 'normal' | 'strike' | 'party' | 'raid';
  /** Something to bark at (the Humbug, a saucer, a stray), or null. */
  trouble: THREE.Vector3 | null;
}

export interface LifePart {
  root: THREE.Group;
  /** What Santa bumps into, in world metres. A new array whenever it changes, the same one until then. */
  readonly solids: readonly { x: number; z: number; r: number }[];
  update(dt: number, t: number, state: LifeState): void;
}
