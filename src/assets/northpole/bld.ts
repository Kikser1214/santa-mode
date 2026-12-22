/**
 * A town building from Blender (art/bld_<kind>.py -> public/models/bld_<kind>.glb, one node per
 * level: `<kind>_1`, `<kind>_2`, `<kind>_3`). The model carries what the game needs in its custom
 * properties, in Blender axes (three = x, z, -y):
 *
 *   door  [x, y, z]              where a visitor stands, in front of the entrance
 *   size  [w, d, h]              footprint and height
 *   pools [x, y, r, k, colour]*  light on the snow
 *   smoke [x, y, z, size, rise]* chimneys (returned as `vents`: the scene draws the smoke)
 *
 * Its moving parts are child nodes played by `animate` (see bldanim.ts). Idle = lights out
 * (`setLit`), nothing moves; the scene pauses the vents.
 */
import * as THREE from 'three';
import type { Vent } from '../../core/model';
import type { BuildingKind } from '../../core/types';
import { dropSmallCasters, hasModel, mergeCasters, model } from '../../models';
import { lampShared } from '../../render';
import { animate } from './bldanim';
import { mats } from './kit';

export const buildingModel = (kind: BuildingKind) => `bld_${kind}`;
export const hasBuildingModel = (kind: BuildingKind) => hasModel(buildingModel(kind));

export interface ModelBuilding {
  root: THREE.Group;
  w: number;
  d: number;
  h: number;
  door: [number, number, number];
  /** Where smoke comes out (drawn by the scene). */
  vents: Vent[];
  setActive(on: boolean): void;
  tick(t: number, dt: number): void;
}

export function createModelBuilding(kind: BuildingKind, level: 1 | 2 | 3): ModelBuilding {
  const root = mergeCasters(model(buildingModel(kind), `${kind}_${level}`));
  const data = root.children[0].userData as Record<string, number[] | undefined>;
  const size = data.size ?? [10, 10, 6];
  const d0 = data.door ?? [0, -6, 0];
  const motion = animate(root);
  dropSmallCasters(root, 1.8);
  const M = mats();

  // light on the snow: every pool in one mesh
  const lights: THREE.Object3D[] = [];
  const pl = data.pools ?? [];
  if (pl.length >= 5) {
    const n = Math.floor(pl.length / 5);
    const pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), col = new Float32Array(n * 12);
    const idx: number[] = [];
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const [x, y, r, k, hex] = pl.slice(i * 5, i * 5 + 5);
      c.set(hex).multiplyScalar(k);
      const h = 0.05 + i * 0.0015;
      const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      quad.forEach(([a, b], j) => {
        pos.set([x + a * r, h, -y + b * r], (i * 4 + j) * 3);
        uv.set([(a + 1) / 2, (b + 1) / 2], (i * 4 + j) * 2);
        col.set([c.r, c.g, c.b], (i * 4 + j) * 3);
      });
      idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, M.pool);
    mesh.name = 'pools';
    mesh.onBeforeRender = () => M.pool.color.setScalar(lampShared.level);
    mesh.renderOrder = 2;
    root.add(mesh);
    lights.push(mesh);
  }

  // chimneys: the scene draws the smoke, we only say where it comes out
  const em = data.smoke ?? [];
  const vents: Vent[] = [];
  for (let e = 0; e + 4 < em.length; e += 5) {
    const at = new THREE.Object3D();
    at.position.set(em[e], em[e + 2], -em[e + 1]);
    root.add(at);
    vents.push({ at, size: em[e + 3] * 2.7, rise: Math.max(0.8, em[e + 4] / 4), rate: 2, warm: 0.3 });
  }

  let active = true;
  return {
    root,
    w: size[0],
    d: size[1],
    h: size[2],
    door: [d0[0], d0[2], -d0[1]],
    vents,
    setActive(on) {
      if (on === active) return;
      active = on;
      motion.lit(on);
      for (const o of lights) o.visible = on;
    },
    tick(t, dt) {
      motion.tick(t, dt);
    },
  };
}
