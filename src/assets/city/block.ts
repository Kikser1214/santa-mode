/** A small demo neighbourhood built only from the kit's public pieces. Used by the showcase. */
import * as THREE from 'three';
import { createRng } from '../../core/rng';
import { createHouse, type Building, type HouseStyle } from './houses';
import { updateCity } from './materials';
import { createPropInstances, type PropKind } from './props';
import { createStreetGrid } from './streets';
import { createTower, type TowerKind } from './towers';

type Spec = { h: HouseStyle; lit?: boolean } | { t: TowerKind; floors: number };

export function createDemoBlock(seed = 1): { root: THREE.Group; update(dt: number, t: number): void; buildings: Building[] } {
  const root = new THREE.Group();
  root.name = 'demo-block';
  const rng = createRng(seed * 7919);
  const grid = createStreetGrid({ cols: 2, rows: 2, blockW: 40, blockD: 34, seed });
  root.add(grid.root);
  const buildings: Building[] = [];
  const props: Record<string, THREE.Matrix4[]> = {};
  const put = (kind: PropKind, x: number, z: number, ry = 0, s = 1) => {
    (props[kind] ??= []).push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s)));
  };
  let n = 0;
  const make = (s: Spec): Building => ('h' in s ? createHouse({ seed: seed * 100 + ++n, style: s.h, lit: s.lit }) : createTower({ seed: seed * 100 + ++n, kind: s.t, floors: s.floors }));

  const rows: [Spec[], Spec[]][] = [
    [[{ h: 'cottage' }, { h: 'townhouse' }, { h: 'townhouse' }, { h: 'cottage' }], [{ h: 'trailer' }, { h: 'cottage', lit: false }, { h: 'townhouse' }]],
    [[{ h: 'mansion' }, { h: 'penthouse' }], [{ h: 'cottage' }, { h: 'cottage' }, { h: 'trailer' }]],
    [[{ t: 'crypto', floors: 10 }, { h: 'cottage' }, { h: 'townhouse' }], [{ t: 'apartment', floors: 7 }, { h: 'trailer' }]],
    [[{ h: 'townhouse' }, { h: 'townhouse', lit: false }, { h: 'townhouse' }, { h: 'penthouse' }], [{ t: 'office', floors: 8 }, { h: 'cottage' }, { h: 'cottage' }]],
  ];
  grid.lots.forEach((lot, li) => {
    rows[li % rows.length].forEach((specs, side) => {
      const bs = specs.map(make);
      const total = bs.reduce((s, b) => s + b.footprint.w, 0);
      const gap = Math.max(0.4, (lot.w - total) / (bs.length + 1));
      let x = lot.x - (total + gap * (bs.length - 1)) / 2;
      for (const bd of bs) {
        const front = side === 0;
        const z = front ? lot.z + lot.d / 2 - bd.footprint.d / 2 - 0.4 : lot.z - lot.d / 2 + bd.footprint.d / 2 + 0.4;
        bd.root.position.set(x + bd.footprint.w / 2, 0, z);
        bd.root.rotation.y = front ? 0 : Math.PI;
        root.add(bd.root);
        buildings.push(bd);
        if (rng.chance(0.5)) put('snowman', x + bd.footprint.w / 2 + rng.range(-2, 2), z + (front ? 1 : -1) * (bd.footprint.d / 2 - 0.6), front ? 0 : Math.PI);
        x += bd.footprint.w + gap;
      }
    });
    // trees through the middle of the lot and cars along its side edges
    for (let i = 0; i < 9; i++) put('pine', lot.x + rng.range(-lot.w / 2 + 2, lot.w / 2 - 2), lot.z + rng.range(-2.2, 2.2), rng() * 6, rng.range(0.8, 1.25));
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) if (rng.chance(0.75)) put('car', lot.x + s * (lot.w / 2 - 1.4), lot.z + rng.range(-3.5, 3.5) + (i ? 6 : -6) * 0.0 + (i - 0.5) * 6.5, rng.chance(0.5) ? 0 : Math.PI);
  });

  // street furniture
  const rw = grid.streetWidth / 2 - grid.sidewalk;
  const kerb = rw + 0.75;
  grid.streetsX.forEach((sx, i) => {
    for (let z = -grid.depth / 2 + 10, j = 0; z < grid.depth / 2 - 6; z += 15, j++) {
      const s = (i + j) % 2 ? 1 : -1;
      put('lamp', sx + s * kerb, z, 0);
      if (rng.chance(0.25)) put('hydrant', sx - s * kerb, z + 4);
      if (rng.chance(0.2)) put('bench', sx - s * (kerb + 0.9), z - 3, -s * Math.PI / 2);
    }
  });
  grid.streetsZ.forEach((sz, i) => {
    for (let x = -grid.width / 2 + 17, j = 0; x < grid.width / 2 - 6; x += 15, j++) {
      const s = (i + j) % 2 ? 1 : -1;
      put('lamp', x, sz + s * kerb, 0);
      if (rng.chance(0.2)) put('mailbox', x + 5, sz - s * (kerb + 0.3), s > 0 ? Math.PI : 0);
      if (rng.chance(0.15)) put('dumpster', x - 4, sz + s * (kerb + 2.4), s > 0 ? 0 : Math.PI);
    }
  });
  put('billboard', -grid.width / 2 - 7, 14, Math.PI / 2);
  put('billboard', 22, -grid.depth / 2 - 7, 0);
  put('billboard', grid.width / 2 + 7, -20, -Math.PI / 2);
  // a ragged ring of pines to frame the block
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2 + rng() * 0.08;
    const rx = grid.width / 2 + 9 + rng() * 22, rz = grid.depth / 2 + 9 + rng() * 22;
    put('pine', Math.cos(a) * rx, Math.sin(a) * rz, rng() * 6, rng.range(0.9, 1.5));
  }
  (Object.keys(props) as PropKind[]).forEach((k, i) => root.add(createPropInstances(k, props[k], seed + i)));
  return { root, buildings, update: (_dt, t) => updateCity(t) };
}
