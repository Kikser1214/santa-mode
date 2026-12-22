/**
 * A pile of money on the snow (art/bld_gift.py -> bld_cash.glb): banded bricks of green notes that
 * slid off each other, stacks of gold coins and loose ones round it, and (size 3) a sack that would
 * not close. The notes are half lit from within so the pile reads at night from the town camera.
 * 4 draw calls: notes, coins, snow, glow on the snow.
 */
import * as THREE from 'three';
import { lightPool, prop } from './kit';

export function createCashPile(size: 1 | 2 | 3 = 1): THREE.Group {
  const s = Math.min(3, Math.max(1, Math.round(size))) as 1 | 2 | 3;
  const root = prop('bld_cash', `cash_${s}`);
  root.name = 'cash-pile';
  const r = [0, 0.9, 1.25, 1.6][s];
  root.add(lightPool(0xc8ff7a, 0.3, r, r, 0, 0));
  return root;
}
