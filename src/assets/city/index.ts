/**
 * City kit: Trenchtown on Christmas Eve, 4 a.m. Owned by the city artist.
 *
 * The models are made in Blender (art/city_*.py -> public/models/city_*.glb, helpers in
 * art/lib/city.py) as PREFABS FOR INSTANCING: every house, tower and landmark exists once as a
 * near model (`<name>`) and a far model (`<name>_lod`), and can be drawn hundreds of times.
 *
 * ---------------------------------------------------------------------------------------------
 * THE API (stable; for the Night)
 *
 *   MODELS                         files to hand to loadModels() before anything below needs parts
 *   cityPrefabs(): CityPrefab[]    every building prefab. Measurements are known at once (they come
 *                                  from data/*.json); `near` / `far` / `shadow` need the models loaded.
 *     name, kind ('house' | 'tower' | 'landmark'), style (cottage | townhouse | mansion | trailer |
 *       penthouse, or the tower's / landmark's own name)
 *     footprint {w, d}   the SOLID building, centred on the origin. Collide with this box, 0..peak.
 *     lot {x0,z0,x1,z1}  everything the model covers, garden included (front is +z). Space lots by this.
 *     height             houses: chimney top. Towers: the roof deck.      peak: the very top.
 *     chimneys           Vector3[], local: the opening's top centre. Gifts go exactly here.
 *     flatRoof           a free deck at `height`; the quarter points (+-w/4, +-d/4) are clear.
 *     near, far          Part[] = { geometry, material }, one per material, shared (do not edit)
 *     shadow             BufferGeometry: a few boxes just inside the model. Cast shadows with this
 *                        (shadowProxyMat()) and leave castShadow off on the detail.
 *     moving             parts that turn: { node, axis, speed, pivot, parts }
 *   cityPrefab(name)               one of them
 *   isLightPart(part)              true for windows, bulbs, glows and light pools
 *   createPartInstances(parts, matrices, { light })  ->  { root, setLight(i, k), setMatrix(i, m) }
 *                                  one InstancedMesh per material. THE BRIGHTNESS KNOB: light parts get an
 *                                  instance colour that multiplies their glow. 0.12 = asleep, 1 = delivered.
 *                                  (Same trick by hand: InstancedMesh.setColorAt on the parts where
 *                                  isLightPart is true. Never set it on the other parts.)
 *   prefabObject(prefab, { lit, far })   one plain copy (meshes sharing the prefab's geometry + shadow proxy)
 *   cityVehicles(), cityPeople(), cityProps()        the same idea for traffic, pedestrians, street things
 *
 * The first interface still works and now returns the new models: createHouse, createTower,
 * createProp, createPropInstances, createStreet, createIntersection, createStreetGrid,
 * createDemoBlock, updateCity. A `Building` is one prefabObject plus the prefab's measurements.
 *
 * Call `updateCity(t)` once per frame: it runs the twinkle clock (and tickMaterials).
 * ---------------------------------------------------------------------------------------------
 */
import * as THREE from 'three';
import type { ShowcaseItem } from '../../core/model';
import { createDemoBlock } from './block';
import { createHouse, HOUSE_STYLES, type Building, type HouseStyle } from './compat';
import { cityModels, cityPeople, cityPrefab, cityPrefabs, cityProps, cityVehicles, cityParts, createPartInstances, isLightPart, prefabFiles, prefabObject, type CityModel, type CityPrefab, type MovingPart, type Part, type PrefabInstances } from './prefabs';
import { updateCity as tick, isLightMaterial, shadowProxyMat } from './surfaces';
import { updateCity as legacyTick } from './materials';
import { createProp, createPropInstances, PROP_KINDS, type PropKind } from './props';
import { createIntersection, createStreet, createStreetGrid, SIDEWALK_WIDTH, STREET_WIDTH, type StreetGrid } from './streets';
import { createTower, TOWER_KINDS, type TowerKind } from './towers';

/** Files in public/models this kit needs (art/*.py). Pages load them before they build anything. */
export const MODELS: readonly string[] = prefabFiles();

/** Call once per frame with elapsed seconds: the clock of every twinkling light in the city. */
export function updateCity(t: number): void {
  tick(t);
  legacyTick(t);
}

export type { Building, HouseStyle, PropKind, TowerKind, StreetGrid, CityModel, CityPrefab, MovingPart, Part, PrefabInstances };
export { cityModels, cityPeople, cityPrefab, cityPrefabs, cityProps, cityVehicles, cityParts, createPartInstances, isLightPart, isLightMaterial, prefabObject, shadowProxyMat };
export { createHouse, createTower, createProp, createPropInstances, createStreet, createIntersection, createStreetGrid, createDemoBlock };
export { HOUSE_STYLES, TOWER_KINDS, PROP_KINDS, STREET_WIDTH, SIDEWALK_WIDTH };
export { AD_COUNT } from './materials';

const anim = (root: THREE.Object3D) => ({ root: root as THREE.Group, update: (_dt: number, t: number) => updateCity(t) });

function lineup(lit: boolean, markers = false) {
  const g = new THREE.Group();
  let x = 0;
  HOUSE_STYLES.forEach((style, i) => {
    const b = createHouse({ seed: 20 + i, style, lit });
    b.root.position.x = x + b.footprint.w / 2;
    g.add(b.root);
    if (markers) {
      for (const c of b.chimneys) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff00ff }));
        m.position.copy(c).add(b.root.position);
        g.add(m);
      }
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(b.footprint.w, b.footprint.d), new THREE.MeshBasicMaterial({ color: 0x35e07a, wireframe: true }));
      fp.rotation.x = -Math.PI / 2;
      fp.position.set(b.root.position.x, 0.12, 0);
      g.add(fp);
    }
    x += b.footprint.w + 3;
  });
  g.children.forEach((c) => (c.position.x -= x / 2));
  return g;
}

function propRow() {
  const g = new THREE.Group();
  PROP_KINDS.forEach((k, i) => {
    const p = createProp(k, i);
    p.position.x = (i - 4) * 4.2 + (k === 'billboard' ? 0 : 0);
    if (k === 'billboard') p.position.z = -7;
    g.add(p);
  });
  return g;
}

function instancedField() {
  const g = new THREE.Group();
  const kinds: PropKind[] = ['pine', 'car', 'lamp', 'snowman', 'dumpster', 'billboard'];
  kinds.forEach((k, row) => {
    const ms: THREE.Matrix4[] = [];
    const n = k === 'billboard' ? 4 : 12;
    for (let i = 0; i < n; i++) ms.push(new THREE.Matrix4().makeTranslation((i - (n - 1) / 2) * (k === 'billboard' ? 10 : 4.4), 0, row * 7 - 16));
    g.add(createPropInstances(k, ms, row + 1));
  });
  return g;
}

function prefabItems(): ShowcaseItem[] {
  const out: ShowcaseItem[] = [];
  for (const p of cityModels()) {
    out.push({ name: p.name, create: () => anim(prefabObject(p)) });
    out.push({ name: p.name + '-lod', create: () => anim(prefabObject(p, { far: true })) });
    out.push({ name: p.name + '-dark', create: () => anim(prefabObject(p, { lit: false })) });
  }
  return out;
}

export const showcase: ShowcaseItem[] = [
  ...prefabItems(),
  { name: 'block', create: () => createDemoBlock(1), note: 'demo neighbourhood: the ensemble test' },
  { name: 'cottage', create: () => anim(createHouse({ seed: 1, style: 'cottage', lit: true }).root) },
  { name: 'townhouse', create: () => anim(createHouse({ seed: 2, style: 'townhouse', lit: true }).root) },
  { name: 'mansion', create: () => anim(createHouse({ seed: 3, style: 'mansion', lit: true }).root) },
  { name: 'trailer', create: () => anim(createHouse({ seed: 4, style: 'trailer', lit: true }).root) },
  { name: 'penthouse', create: () => anim(createHouse({ seed: 5, style: 'penthouse', lit: true }).root) },
  { name: 'cottage2', create: () => anim(createHouse({ seed: 11, style: 'cottage', lit: true }).root) },
  { name: 'townhouse2', create: () => anim(createHouse({ seed: 12, style: 'townhouse', lit: true }).root) },
  { name: 'mansion2', create: () => anim(createHouse({ seed: 13, style: 'mansion', lit: true }).root) },
  { name: 'trailer2', create: () => anim(createHouse({ seed: 14, style: 'trailer', lit: true }).root) },
  { name: 'penthouse2', create: () => anim(createHouse({ seed: 15, style: 'penthouse', lit: true }).root) },
  { name: 'cottage-dark', create: () => anim(createHouse({ seed: 1, style: 'cottage', lit: false }).root) },
  { name: 'houses', create: () => anim(lineup(true)) },
  { name: 'houses-dark', create: () => anim(lineup(false)) },
  { name: 'targets', create: () => anim(lineup(true, true)), note: 'magenta = chimney openings, green = footprint' },
  { name: 'tower', create: () => anim(createTower({ seed: 7 }).root) },
  { name: 'tower-apartment', create: () => anim(createTower({ seed: 3, kind: 'apartment', floors: 8 }).root) },
  { name: 'tower-office', create: () => anim(createTower({ seed: 4, kind: 'office', floors: 11 }).root) },
  { name: 'tower-crypto', create: () => anim(createTower({ seed: 5, kind: 'crypto', floors: 13 }).root) },
  { name: 'street', create: () => createStreet({ length: 60 }) },
  { name: 'intersection', create: () => createIntersection() },
  { name: 'grid', create: () => createStreetGrid({ cols: 3, rows: 2, blockW: 40, blockD: 34 }).root },
  { name: 'props', create: () => anim(propRow()) },
  { name: 'instanced', create: () => anim(instancedField()), note: 'createPropInstances: 12 of each' },
  { name: 'pine', create: () => createProp('pine') },
  { name: 'pine-lit', create: () => anim(createProp('pine', 3)) },
  { name: 'lamp', create: () => createProp('lamp', 1) },
  { name: 'car', create: () => createProp('car') },
  { name: 'billboard', create: () => createProp('billboard') },
  { name: 'billboard2', create: () => createProp('billboard', 2) },
  { name: 'snowman', create: () => createProp('snowman', 1) },
  { name: 'bench', create: () => createProp('bench') },
  { name: 'mailbox', create: () => createProp('mailbox') },
  { name: 'hydrant', create: () => createProp('hydrant') },
  { name: 'dumpster', create: () => createProp('dumpster', 1) },
];
