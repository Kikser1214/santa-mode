/**
 * What stands about in the town: street lamps, bunting, the clutter of a working company town
 * (crates, barrels, sledges, woodpiles, snowmen with opinions), snow drifts and banks, the gate,
 * and on every unbuilt plot the ruins of what the last management left behind.
 */
import * as THREE from 'three';
import { SEASON_SITES } from '../life/seasons';
import { hasModel, surface } from '../../models';
import { PLACES, PLAZA_R, PLOT_YAW, RING_R, TAU, onDrop, type Land } from './world-land';
import { at, hash2, Sets } from './world';

const D = Math.PI / 180;
const PROPS = 'world_props';

/** Radius each prop takes on the ground, and whether Santa should walk round it. */
const SIZE: Record<string, [number, boolean]> = {
  crate: [0.8, true], crate_open: [0.9, true], crate_stack: [1.6, true], barrel: [0.5, true], barrel_down: [0.8, true], brazier: [0.6, true],
  sled: [1.0, false], sledge: [1.7, true], woodpile: [1.6, true], pallet: [1.0, false], lantern: [0.3, false], bench: [1.1, true],
  fence: [1.3, true], fence_broken: [1.3, true], signpost: [0.6, true], mailbox: [0.4, true], sacks: [0.9, true], shovel_pile: [1.1, true],
  cone: [0.3, false], hydrant: [0.35, true], cart: [1.4, true], snowman_intern: [1.0, true], snowman_rekt: [1.2, false], snowman_dip: [1.1, true],
  log_pile: [1.3, true], stump: [0.5, true],
};

/** A string of little flags (or bulbs) hanging between two points. */
function garland(land: Land, a: THREE.Vector3, b: THREE.Vector3, kind: 'flags' | 'bulbs', drop = 0.7, seed = 0): void {
  const L = a.distanceTo(b);
  const n = Math.max(4, Math.round(L / (kind === 'flags' ? 0.62 : 0.5)));
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const dir = new THREE.Vector3().subVectors(b, a).normalize();
  const pt = (u: number) => new THREE.Vector3().lerpVectors(a, b, u).setY(a.y + (b.y - a.y) * u - drop * 4 * u * (1 - u));
  const palette = (kind === 'flags' ? [0xe0283c, 0xf6f2ea, 0x2f8f5b, 0xf2b441, 0x2f7de0] : [0xff3b30, 0xffc46b, 0x35e07a, 0x5aa0ff, 0xffe9b0, 0xff3d81]).map((c) => new THREE.Color(c));
  const c = new THREE.Color();
  // the cord
  const cordC = new THREE.Color(0x3a4152);
  for (let i = 0; i <= n; i++) {
    const p = pt(i / n);
    pos.push(p.x, p.y + 0.02, p.z, p.x, p.y - 0.02, p.z);
    col.push(cordC.r, cordC.g, cordC.b, cordC.r, cordC.g, cordC.b);
    if (i < n) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k, k + 2, k + 1, k + 2, k + 3, k + 1);
    }
  }
  const I = new THREE.Matrix4();
  if (kind === 'flags') {
    for (let i = 0; i < n; i++) {
      const p0 = pt((i + 0.12) / n);
      const p1 = pt((i + 0.88) / n);
      const tip = new THREE.Vector3().lerpVectors(p0, p1, 0.5);
      tip.y -= 0.5;
      tip.x += dir.z * 0.1 * Math.sin(i * 2.4 + seed);
      tip.z -= dir.x * 0.1 * Math.sin(i * 2.4 + seed);
      c.copy(palette[(i + seed) % palette.length]);
      const k = pos.length / 3;
      for (const p of [p0, p1, tip]) {
        pos.push(p.x, p.y, p.z);
        col.push(c.r, c.g, c.b);
      }
      idx.push(k, k + 1, k + 2, k, k + 2, k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // flags hang down: light them from above whichever side is seen
  const nor = g.attributes.normal;
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, nor.getX(i) * 0.4, 0.9, nor.getZ(i) * 0.4);
  land.batch.geometry(g, surface('plain')!, I, { cast: false });
  if (kind === 'bulbs') {
    const ball = new THREE.IcosahedronGeometry(0.085, 0);
    const bulb = surface('bulb')!;
    for (let i = 1; i < n; i++) {
      const p = pt(i / n);
      const gg = ball.clone();
      const cc = palette[(i + seed) % palette.length];
      const cols = new Float32Array(gg.attributes.position.count * 3);
      for (let k = 0; k < cols.length; k += 3) cc.toArray(cols, k);
      gg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      gg.deleteAttribute('uv');
      land.batch.geometry(gg, bulb, new THREE.Matrix4().makeTranslation(p.x, p.y - 0.1, p.z), { cast: false });
    }
  }
}

export function buildTown(land: Land): { setPlotOccupied(i: number, occupied: boolean): void; group: THREE.Group } {
  const group = new THREE.Group();
  group.name = 'town';
  const { heightAt, batch } = land;
  const h = heightAt;

  // ---------------------------------------------------------------- ruins on the unbuilt plots
  let ruins: Sets | null = null;
  if (hasModel('world_plots')) {
    ruins = new Sets();
    const kind: Record<number, string> = { 0: 'ruin_c', 2: 'ruin_a', 4: 'ruin_b', 6: 'ruin_a', 7: 'ruin_c', 8: 'ruin_b', 9: 'ruin_a', 10: 'ruin_c' };
    land.plots.forEach((p, i) => {
      if ((PLACES as readonly number[]).includes(i)) return;
      ruins!.put('world_plots', kind[i], at(p.x, 0, p.z, PLOT_YAW[i] ?? 0), i);
    });
    group.add(ruins.build('ruins'));
  }

  if (hasModel('world_decor')) {
    // ---------------------------------------------------------------- street lamps (about twenty)
    const lamps: THREE.Vector3[] = [];
    const lamp = (x: number, z: number, lookX: number, lookZ: number, variant = 0, force = false) => {
      if (!force && !land.free(x, z, -0.4)) return null;
      const y = h(x, z);
      batch.put('world_decor', variant ? 'lamp_post_b' : 'lamp_post', at(x, y, z, Math.atan2(lookX - x, lookZ - z)));
      land.claim(x, z, 0.45, true);
      const top = new THREE.Vector3(x, y + 3.75, z);
      lamps.push(top);
      return top;
    };
    // the plaza: a pair at the mouth of each of the four main streets, fairy lights strung round the rim
    const rim: (THREE.Vector3 | null)[] = [];
    for (let k = 0; k < 4; k++)
      for (const s of [-1, 1]) {
        const a = k * 90 * D + s * 14.6 * D;
        rim.push(lamp(Math.cos(a) * (PLAZA_R + 0.5), Math.sin(a) * (PLAZA_R + 0.5), 0, 0, 1));
      }
    for (let k = 0; k < 4; k++) {
      // between the lamp after street k and the lamp before street k + 1, in two swags over a short post
      const a0 = rim[k * 2 + 1];
      const a1 = rim[((k + 1) % 4) * 2];
      if (!a0 || !a1) continue;
      const mid = (k * 90 + 45) * D;
      const post = lamp(Math.cos(mid) * (PLAZA_R + 0.5), Math.sin(mid) * (PLAZA_R + 0.5), 0, 0, 1);
      if (post) {
        garland(land, a0, post, 'bulbs', 1.0, k);
        garland(land, post, a1, 'bulbs', 1.0, k + 3);
      }
    }
    // the main street to the gate, with bunting across it
    for (const z of [31, 45.3]) {
      const l = lamp(-4.3, z, 0, z);
      const r = lamp(4.3, z, 0, z);
      if (l && r) garland(land, l, r, 'flags', 0.55, Math.round(z));
    }
    // the ring road
    for (let k = 0; k < 10; k++) {
      const a = ((k + 0.5) / 10) * TAU + 0.12;
      const r = k % 2 ? RING_R + 3.75 : RING_R - 3.75;
      lamp(Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * RING_R, Math.sin(a) * RING_R);
    }
    lamp(3.7, 78, 0, 78);
    lamp(-3.7, 86, 0, 86);
    lamp(3.7, -68.6, 0, -68.6);
    lamp(-3.7, -68.6, 0, -68.6);

    // ---------------------------------------------------------------- the gate on the road in
    batch.put('world_decor', 'gate', at(0, h(0, 90), 90, 0));
    land.claim(-4.3, 90, 0.9, true);
    land.claim(4.3, 90, 0.9, true);
  }

  if (hasModel(PROPS)) {
    const put = (node: string, x: number, z: number, yawDeg = 0, s = 1, force = false): boolean => {
      const [r, solid] = SIZE[node] ?? [1, false];
      if (!force && !land.free(x, z, r * s * 0.8)) return false;
      batch.put(PROPS, node, at(x, h(x, z), z, yawDeg * D, s));
      land.claim(x, z, r * s, solid);
      return true;
    };
    // ---------------------------------------------------------------- the first thing a new player sees: the main street
    // right of the street, between the sack pad and the lounge plot
    put('bench', 6.5, 29.2, -90);
    put('snowman_intern', 7.3, 33.4, -28);
    put('signpost', 4.7, 36.9, 12);
    put('lantern', 5.0, 31.2);
    put('sled', 7.9, 36.6, 40);
    // left of it: somebody's break corner by the woodpile
    put('woodpile', -7.3, 27.0, 90);
    put('brazier', -5.1, 30.4);
    put('barrel', -6.9, 31.6, 30);
    put('crate', -7.9, 29.9, 18);
    put('stump', -4.7, 33.2, 0, 1.1);
    put('log_pile', -6.6, 35.3, 78);
    put('shovel_pile', -8.2, 33.4, 140);
    // down by the ring road
    put('snowman_dip', -6.4, 53.4, 10);
    put('sledge', 21.5, 53.2, 100);
    put('crate_stack', -25.5, 51.5, 200);
    put('barrel', -23.4, 52.4);
    put('barrel_down', -27.6, 52.9, 60);
    put('mailbox', 4.4, 53.0, -90);
    // ---------------------------------------------------------------- round the plaza and the yards
    put('hydrant', 19.4, -9.2, 0);
    put('cone', 21.8, -5.4);
    put('cone', 22.6, -7.2, 40);
    put('crate_open', 22.4, 19.6, -30);
    put('pallet', 24.6, 21.2, 12);
    put('sacks', -23.6, 19.4, 40);
    put('cart', -26.5, -6.2, 110);
    put('barrel', -24.4, -7.8);
    put('bench', 6.8, -24.6, 90);
    put('mailbox', 8.2, -27.4, 0);
    put('crate', 26.4, -21.0, 30);
    put('crate_open', 27.9, -19.4, -15);
    put('sacks', 5.6, -45.2, 0);
    put('cart', -9.8, -54.2, 60);
    put('woodpile', -41.5, -8.5, 20);
    put('log_pile', -40.5, -4.8, 110);
    put('brazier', -38.2, 22.5);
    put('bench', -40.3, 23.6, 150);
    put('sledge', 41.2, -9.4, -70);
    put('signpost', 45.2, 5.8, 200);
    put('snowman_rekt', 5.4, 79.5, -20);
    put('fence', 5.0, 72.0, 90);
    put('fence_broken', 5.0, 75.2, 90);
    put('fence', -5.0, 70.5, 90);
    put('fence', -5.0, 73.7, 90);
    put('fence', -5.0, 82.5, 90);
    put('bench', 31.5, 51.0, 215);
    put('sled', 34.0, 52.6, 20);
    put('lantern', 30.3, 52.8);

    // ---------------------------------------------------------------- banks thrown up along the streets
    const bank = (x: number, z: number, yaw: number, k: number) => {
      const s = 0.6 + hash2(k, 3.1) * 0.6;
      const turn = yaw + (hash2(k, 4.4) - 0.5) * 0.5;
      // both ends count, not only the middle
      for (const e of [0, -2.6 * s, 2.6 * s]) {
        const ex = x + Math.cos(turn) * e;
        const ez = z - Math.sin(turn) * e;
        if (!land.free(ex, ez, 0.2) || onDrop(ex, ez, 0.6)) return;
      }
      batch.put(PROPS, k % 3 ? 'bank_a' : 'bank_b', at(x, h(x, z) - 0.03, z, turn, s, s * (0.5 + hash2(k, 9.2) * 0.5)), { cast: false });
    };
    let k = 0;
    for (const s of land.segs) {
      const L = Math.hypot(s[2] - s[0], s[3] - s[1]);
      const dx = (s[2] - s[0]) / L;
      const dz = (s[3] - s[1]) / L;
      for (let d = 3; d < L - 1; d += 7.5) {
        for (const side of [-1, 1]) {
          k++;
          if (hash2(k, 1.7) < 0.45) continue;
          const o = side * (4.5 + hash2(k, 5.3) * 0.5);
          bank(s[0] + dx * (d + hash2(k, 2.2) * 2) - dz * o, s[1] + dz * (d + hash2(k, 2.2) * 2) + dx * o, Math.atan2(dx, dz) + Math.PI / 2, k);
        }
      }
    }
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU + 0.03;
      for (const r of [RING_R - 4.6, RING_R + 4.4]) {
        k++;
        if (hash2(k, 1.7) < 0.5) continue;
        bank(Math.cos(a) * r, Math.sin(a) * r, -a, k);
      }
    }
    // ---------------------------------------------------------------- drifts wherever nothing else is
    const rng = land.rng.fork('drifts');
    const DR = ['drift_a', 'drift_b', 'drift_c', 'drift_d'];
    for (let i = 0; i < 260; i++) {
      const a = rng.range(0, TAU);
      const r = rng.range(19, 86);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const s = rng.range(0.8, 1.9);
      if (!land.free(x, z, 1.4 * s) || onDrop(x, z, 1.4 * s)) continue;
      if (SEASON_SITES.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 1.4 * s)) continue; // the month's decorations
      batch.put(PROPS, DR[i % 4], at(x, h(x, z) - 0.04, z, rng.range(0, TAU), s, s * rng.range(0.7, 1.3)), { cast: false });
      land.claim(x, z, 1.2 * s);
    }
    // ---------------------------------------------------------------- the outskirts: stumps, logs, a fence that gave up
    const odd = ['stump', 'stump', 'log_pile', 'fence', 'fence_broken', 'stump', 'barrel_down', 'pallet'];
    for (let i = 0; i < 70; i++) {
      const a = rng.range(0, TAU);
      const r = rng.range(58, 82);
      put(odd[i % odd.length], Math.cos(a) * r, Math.sin(a) * r, rng.range(0, 360), rng.range(0.9, 1.25));
    }
  }

  return {
    group,
    setPlotOccupied(i, occupied) {
      ruins?.show(i, !occupied);
    },
  };
}
