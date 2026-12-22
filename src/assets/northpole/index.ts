/**
 * The North Pole kit: Santa's company town. Eight workshop buildings (levels 1-3), the base
 * terrain with its 12 build plots, and set dressing. Everything is procedural; see `kit.ts`
 * for the shared materials and the geometry builder.
 */
import * as THREE from 'three';
import type { Animated, ShowcaseItem } from '../../core/model';
import { BUILDING_KINDS, type BuildingKind } from '../../core/types';
import { createRng, hashString, type Rng } from '../../core/rng';
import { Builder } from './kit';
import { buildLab, buildMailroom, buildStable, buildWorkshop, type Lvl, type Meta } from './buildings-a';
import { buildBackroom, buildBarracks, buildLounge, buildVault } from './buildings-b';
import { buildNorthPoleBase, type NorthPoleBase } from './base';
import { buildDecor, type GiantTree } from './decor';
import { PLACE_MODELS } from './places';
import { SUMMER_MODELS } from './world-summer';
import { WORLD_MODELS } from './world';
import { FAR_MODELS } from './far';
import { TRAIN_MODELS } from './train';
import { createModelBuilding, hasBuildingModel } from './bld';

/** Files in public/models this kit needs (art/*.py). Pages load them before they build anything. */
export const MODELS: readonly string[] = ['bld_workshop', 'bld_barracks', 'bld_stable', 'bld_mailroom', 'bld_lounge', 'bld_vault', 'bld_lab', 'bld_backroom', ...WORLD_MODELS, ...SUMMER_MODELS, ...PLACE_MODELS, ...FAR_MODELS, ...TRAIN_MODELS];

export type { NorthPoleBase } from './base';
export type { GiantTree } from './decor';
export { setShadowDetail } from './base';
export { fuseStatics } from './world';

export type DecorKind = 'giant-tree' | 'candy-cane' | 'pole-sign' | 'crate-stack' | 'igloo' | 'lamp-post' | 'gift-pile' | 'runway';

export interface WorkshopBuildingState {
  /** Staffed and running this month: lights on, smoke, moving parts. */
  active: boolean;
}

export interface WorkshopBuilding extends Animated<WorkshopBuildingState> {
  footprint: { w: number; d: number };
  height: number;
}

const BUILDERS: Record<BuildingKind, (b: Builder, L: Lvl, rng: Rng) => Meta> = {
  workshop: buildWorkshop,
  mailroom: buildMailroom,
  stable: buildStable,
  lab: buildLab,
  backroom: buildBackroom,
  barracks: buildBarracks,
  lounge: buildLounge,
  vault: buildVault,
};

/** Side of a build plot in metres: every building, yard props included, fits inside it. */
export const PLOT = 16;

/**
 * One of the eight workshop buildings at upgrade level 1-3 (bigger and fancier each level).
 * Each kind must read instantly from above. Front door faces +Z.
 * Anchors: `door` (on the ground in front of the entrance), `top` (above the highest point, for labels).
 */
export function createBuilding(kind: BuildingKind, level: 1 | 2 | 3 = 1): WorkshopBuilding {
  if (hasBuildingModel(kind)) return modelBuilding(kind, level);
  const b = new Builder();
  const meta = BUILDERS[kind](b, level, createRng(hashString(`${kind}-${level}`)));
  const built = b.build();
  const doorAnchor = new THREE.Object3D();
  doorAnchor.position.set(...meta.door);
  const topAnchor = new THREE.Object3D();
  topAnchor.position.set(0, meta.h + 1, 0);
  built.root.add(doorAnchor, topAnchor);

  // Guarantee the 16 x 16 m plot: measure the solid parts (not smoke or pools of light) and, if
  // yard props spill over, recentre and scale the whole model down a touch.
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  built.root.updateMatrixWorld(true);
  built.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.castShadow || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    m.geometry.computeBoundingBox();
    box.union(tmp.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld));
  });
  const w = box.max.x - box.min.x;
  const d = box.max.z - box.min.z;
  const fit = Math.min(1, PLOT / w, PLOT / d);
  const half = PLOT / 2;
  // shift only as far as needed to bring both edges inside the plot
  const shift = (lo: number, hi: number) => (hi * fit > half ? half - hi * fit : lo * fit < -half ? -half - lo * fit : 0);
  built.root.scale.setScalar(fit);
  built.root.position.set(shift(box.min.x, box.max.x), 0, shift(box.min.z, box.max.z));
  const root = new THREE.Group();
  root.name = `${kind}-${level}`;
  root.add(built.root);

  let last: boolean | null = null;
  return {
    root,
    footprint: { w: Math.min(PLOT, w * fit), d: Math.min(PLOT, d * fit) },
    height: meta.h * fit,
    anchors: { door: doorAnchor, top: topAnchor },
    update(dt, t, state) {
      const active = state?.active ?? true;
      if (active !== last) {
        built.setActive(active);
        last = active;
      }
      if (active) built.tick(t, dt);
    },
  };
}

/** The same contract, from the Blender model of this kind (art/bld_<kind>.py). */
function modelBuilding(kind: BuildingKind, level: 1 | 2 | 3): WorkshopBuilding {
  const built = createModelBuilding(kind, level);
  const doorAnchor = new THREE.Object3D();
  doorAnchor.position.set(...built.door);
  const topAnchor = new THREE.Object3D();
  topAnchor.position.set(0, built.h + 1, 0);
  const root = new THREE.Group();
  root.name = `${kind}-${level}`;
  root.add(built.root, doorAnchor, topAnchor);
  let last: boolean | null = null;
  return {
    root,
    footprint: { w: Math.min(PLOT, built.w), d: Math.min(PLOT, built.d) },
    height: built.h,
    anchors: { door: doorAnchor, top: topAnchor },
    vents: built.vents,
    update(dt, t, state) {
      const active = state?.active ?? true;
      if (active !== last) {
        built.setActive(active);
        last = active;
      }
      if (active) built.tick(t, dt);
    },
  };
}

/**
 * The North Pole base: snowy terrain about 220 m across (plus hills and a backdrop of mountains)
 * with drifts, a frozen lake, paths, pines and street lamps. `plots` are 12 flat build slots
 * (local positions, each fits a 16 x 16 m building) around a central plaza at the origin: even
 * indices form the inner ring (35 m out), odd the outer ring (63 m out), 30 degrees apart.
 * Call `setPlotOccupied(i, true)` when something is built on a plot to hide its stakes and rope.
 */
export function createNorthPoleBase(opts: { seed?: number } = {}): NorthPoleBase {
  return buildNorthPoleBase(opts.seed ?? 1);
}

/** Set dressing. Origin at ground centre. The tree lights and runway lights animate on their own. */
export function createDecor(kind: 'giant-tree', seed?: number): GiantTree;
export function createDecor(kind: DecorKind, seed?: number): THREE.Group;
export function createDecor(kind: DecorKind, seed = 0): THREE.Group {
  return buildDecor(kind, seed);
}

// ------------------------------------------------------------------ showcase

/** The whole town on its plots, as the planning camera sees it. */
function createVillage(): Animated<{ active: boolean; mixed?: boolean }> {
  const root = new THREE.Group();
  const base = createNorthPoleBase();
  root.add(base.root);
  const place = (obj: THREE.Object3D, x: number, z: number, ry = 0) => {
    obj.position.set(x, base.heightAt(x, z), z);
    obj.rotation.y = ry;
    root.add(obj);
    return obj;
  };
  place(createDecor('giant-tree'), 0, 0);
  const s = base.spots;
  place(createDecor('runway'), s.runway.position.x, s.runway.position.z, s.runway.rotationY);
  place(createDecor('pole-sign'), s.poleSign.position.x, s.poleSign.position.z, s.poleSign.rotationY);
  place(createDecor('candy-cane'), -12, 14, 0.4);
  place(createDecor('candy-cane', 1), 14.5, -10, 2.2);
  place(createDecor('gift-pile'), -9.5, -11.5, 0.6);
  place(createDecor('crate-stack'), -40, 12.5, 0.2);
  place(createDecor('crate-stack', 2), 27, -41, 1.1);
  place(createDecor('igloo'), 66, -2, -1.2);
  place(createDecor('igloo', 3), -70, 4, 1.3);
  const layout: [number, BuildingKind, 1 | 2 | 3][] = [
    [0, 'lounge', 2],
    [1, 'backroom', 2],
    [2, 'mailroom', 2],
    [4, 'barracks', 3],
    [5, 'stable', 3],
    [6, 'workshop', 3],
    [8, 'lab', 3],
    [10, 'vault', 3],
    [7, 'barracks', 1],
    [11, 'workshop', 1],
  ];
  const buildings = layout.map(([i, kind, lvl]) => {
    const bld = createBuilding(kind, lvl);
    bld.root.position.copy(base.plots[i]);
    root.add(bld.root);
    base.setPlotOccupied(i, true);
    return bld;
  });
  // frame the town, not the mountains: give the far scenery small bounds for the viewer
  const town = new THREE.Box3(new THREE.Vector3(-72, 0, -72), new THREE.Vector3(72, 20, 72));
  base.root.traverse((o) => {
    if (o.name === 'terrain' || o.name === 'mountains') (o as THREE.Mesh).geometry.boundingBox = town.clone();
    if (o.name === 'pines') (o as THREE.InstancedMesh).boundingBox = town.clone();
  });
  root.traverse((o) => {
    if (o.name === 'runway') o.traverse((m) => ((m as THREE.Mesh).isMesh ? ((m as THREE.Mesh).geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 5, 5))) : 0));
  });
  return {
    root,
    update(dt, t, state) {
      buildings.forEach((bld, k) => bld.update(dt, t, { active: state?.mixed ? k % 3 !== 1 : (state?.active ?? true) }));
    },
  };
}

function baseForShowcase(): THREE.Group {
  const base = createNorthPoleBase();
  const town = new THREE.Box3(new THREE.Vector3(-72, 0, -72), new THREE.Vector3(72, 20, 72));
  base.root.traverse((o) => {
    if (o.name === 'terrain' || o.name === 'mountains') (o as THREE.Mesh).geometry.boundingBox = town.clone();
    if (o.name === 'pines') (o as THREE.InstancedMesh).boundingBox = town.clone();
  });
  return base.root;
}

export const showcase: ShowcaseItem[] = [
  ...BUILDING_KINDS.flatMap((k) =>
    ([1, 2, 3] as const).map((lvl) => ({
      name: `${k}-${lvl}`,
      create: () => createBuilding(k, lvl),
      states: { active: { active: true }, idle: { active: false } },
    })),
  ),
  {
    name: 'village',
    create: createVillage,
    states: { active: { active: true }, mixed: { active: true, mixed: true }, idle: { active: false } },
    note: 'Planning camera: &preset=north-pole&angle=0&elev=45&dist=0.4',
  },
  { name: 'base', create: baseForShowcase },
  ...(['giant-tree', 'candy-cane', 'pole-sign', 'crate-stack', 'igloo', 'lamp-post', 'gift-pile', 'runway'] as const).map((k) => ({
    name: k,
    create: () => createDecor(k),
  })),
];
