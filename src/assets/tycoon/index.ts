/**
 * Models for the playable town (docs/TOWN.md). `src/town/` is written against exactly these exports.
 * All in real metres at human scale: the town scales characters and props by about 2.1.
 */
import * as THREE from 'three';
import type { Animated, ShowcaseItem } from '../../core/model';
import { createSanta, type SantaState } from '../hero';
import { GIFT_COLORS, giftInstances, type GiftSpot } from './gift';
import { withStats } from './kit';
import { createGiftBench } from './bench';
import { createCashPile } from './cash';
import { createSleighDock } from './dock';
import { createVan } from './van';
import { createVisitor, type VisitorKind, type VisitorState } from './visitors';

/** Files in public/models this kit needs (art/*.py). Pages load them before they build anything. */
export const MODELS: readonly string[] = ['bld_gift', 'bld_cash', 'bld_van', 'bld_bench', 'bld_dock'];

export { createVan, type VanState } from './van';

export { createGiftBench, type BenchState } from './bench';

export { createSleighDock, type SleighDockState } from './dock';

export { createVisitor, type VisitorKind, type VisitorState } from './visitors';

export { createCashPile } from './cash';
export { giftGeometries, GIFT_COLORS } from './gift';

/* ------------------------------------------------------------------ showcase */

/** Showcase only: Santa holding a stack at his `carry` anchor, to check the pose against the boxes. */
function santaCarrying(n: number): Animated<SantaState> {
  const santa = createSanta();
  const spots: GiftSpot[] = [];
  for (let i = 0; i < n; i++) spots.push({ x: 0, y: i * 0.4, z: 0, ry: ((i * 37) % 7) * 0.05 - 0.15, s: 0.5, color: GIFT_COLORS[i % GIFT_COLORS.length] });
  const stack = giftInstances(spots);
  santa.anchors!.carry.add(stack.group);
  return santa;
}
function giftRow(): THREE.Group {
  const spots: GiftSpot[] = GIFT_COLORS.map((color, i) => ({ x: (i - 3.5) * 0.7, y: 0, z: 0, ry: i * 0.3, s: 0.5, color }));
  spots.push({ x: 0, y: 0, z: -0.8, s: 0.5, color: GIFT_COLORS[0] }, { x: 0, y: 0.4, z: -0.8, ry: 0.2, s: 0.5, color: GIFT_COLORS[3] }, { x: 0, y: 0.8, z: -0.8, ry: -0.1, s: 0.5, color: GIFT_COLORS[2] });
  return giftInstances(spots).group;
}
const KINDS: VisitorKind[] = ['suit', 'kol', 'lawyer', 'hoodie'];
const VISITOR = { idle: { pose: 'idle' }, walk: { pose: 'walk' }, wave: { pose: 'wave' } };
/** Showcase only: all four visitors side by side. */
function visitorLineup(): Animated<VisitorState> {
  const root = new THREE.Group();
  const all = KINDS.map((k, i) => {
    const v = createVisitor(k);
    v.root.position.x = (i - 1.5) * 1.0;
    root.add(v.root);
    return v;
  });
  return { root, update: (dt, t, st) => all.forEach((v) => v.update(dt, t, st)) };
}
const CARRY = { carry: { pose: 'carry' }, carryRun: { pose: 'carryRun' }, run: { pose: 'run' }, idle: { pose: 'idle' } };

const items: ShowcaseItem[] = [
  { name: 'van', create: createVan, states: { open: { open: 1, busy: 0 }, busy: { open: 1, busy: 1 }, shut: { open: 0, busy: 0 } } },
  { name: 'bench', create: createGiftBench, states: { on: { running: true }, off: { running: false } } },
  { name: 'sleigh-dock', create: createSleighDock, states: { empty: { fill: 0 }, half: { fill: 0.5 }, full: { fill: 1 } } },
  { name: 'cash-1', create: () => createCashPile(1) },
  { name: 'cash-2', create: () => createCashPile(2) },
  { name: 'cash-3', create: () => createCashPile(3) },
  { name: 'visitors', create: visitorLineup, states: VISITOR, note: 'suit, kol, lawyer, hoodie' },
  ...KINDS.map((k) => ({ name: 'visitor-' + k, create: () => createVisitor(k), states: VISITOR })),
  { name: 'gifts', create: giftRow, note: 'giftGeometries(), instanced' },
  { name: 'santa-carry', create: () => santaCarrying(5), states: CARRY, note: 'stack on the carry anchor' },
  { name: 'santa-carry-1', create: () => santaCarrying(1), states: CARRY },
];

export const showcase: ShowcaseItem[] = items.map(withStats);
