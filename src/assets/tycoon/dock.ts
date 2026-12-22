/**
 * The Christmas dock (art/bld_dock.py): Santa's sleigh parked side-on on a snowy plank dock, under
 * a gold arch wound with garland and warm bulbs, XMAS in lit gold letters and a star that turns.
 * A red carpet runs down to the snow on the loading side, two lanterns stand at the front corners,
 * two bells swing under the arch. It is the honourable opposite of the van: red lacquer, gold,
 * warm light, everything in the open.
 *
 * `fill` grows a heap of wrapped gifts in the sleigh, spilling over the rails and onto the planks
 * at 1. Loading side faces +Z. About 17 draw calls with the heap and the light on the snow.
 */
import * as THREE from 'three';
import type { Animated } from '../../core/model';
import { animate } from '../northpole/bldanim';
import { clamp01, damp, type V3 } from '../hero/kit';
import { GIFT_COLORS, giftGeometries, giftMaterials } from './gift';
import { PI, lightPool, prop } from './kit';

export interface SleighDockState {
  /** 0..1 how full the sleigh is: the heap of gifts grows. */
  fill: number;
}

/** Top of the planks. */
const DECK = 0.3;
const HZ = 1.3;
/** Underside of the sleigh body. */
const BODY_Y = DECK + 0.3;
/** Half width of the sleigh body. */
const SW = 0.62;
/** Arch. */
const AZ = -1.08, AY = 2.3, ARISE = 1.0;

interface Spot { p: V3; r: V3; s: number; c: number }

function heapSpots(): Spot[] {
  const out: Spot[] = [];
  let seed = 12345;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  };
  const F = BODY_Y + 0.06;
  let ci = 0;
  const put = (x: number, y: number, z: number, s: number, tilt = 0.06, r?: V3) => {
    out.push({ p: [x + rnd() * 0.05, y, z + rnd() * 0.04], r: r ?? [rnd() * tilt, rnd() * 0.9, rnd() * tilt], s, c: GIFT_COLORS[(ci++ * 3) % GIFT_COLORS.length] });
  };
  // bottom layer, then smaller layers on top
  for (const x of [-0.62, -0.1, 0.42]) for (const z of [-0.29, 0.29]) put(x, F, z, 0.5, 0.03);
  for (const x of [-0.5, 0.0, 0.46]) for (const z of [0.27, -0.27]) put(x, F + 0.39, z, 0.48, 0.1);
  for (const x of [-0.36, 0.2]) for (const z of [0.24, -0.24]) put(x, F + 0.76, z, 0.5, 0.14);
  put(-0.3, F + 1.14, 0.04, 0.5, 0.2);
  put(0.2, F + 1.15, -0.03, 0.46, 0.2);
  put(-0.04, F + 1.5, 0.02, 0.44, 0.25);
  // overflow: over the rails, on the seat, down on the planks
  put(-0.72, F + 0.66, SW + 0.06, 0.44, 0, [0.75, 0.3, 0.1]);
  put(0.62, F + 0.6, SW + 0.04, 0.4, 0, [0.6, -0.5, -0.15]);
  put(0.98, BODY_Y + 0.5, 0.1, 0.42, 0.1);
  put(-0.2, F + 0.72, -SW - 0.03, 0.42, 0, [-0.7, 0.2, 0.1]);
  put(-0.5, DECK, HZ - 0.36, 0.5, 0);
  put(0.38, DECK, HZ - 0.3, 0.44, 0, [0, 0.5, 0]);
  put(-0.46, DECK + 0.4, HZ - 0.36, 0.38, 0.1);
  put(1.3, DECK, HZ - 0.38, 0.4, 0, [0, -0.3, 0]);
  return out;
}

let _spots: Spot[] | null = null;

export function createSleighDock(): Animated<SleighDockState> {
  _spots ??= heapSpots();
  const spots = _spots;
  const root = new THREE.Group();
  root.name = 'sleigh-dock';
  const body = prop('bld_dock', 'dock');
  root.add(body);
  const motion = animate(body);
  const geo = giftGeometries();

  const mats = giftMaterials();
  const boxes = new THREE.InstancedMesh(geo.body, mats.body, spots.length);
  const ribbons = new THREE.InstancedMesh(geo.ribbon, mats.ribbon, spots.length);
  const col = new THREE.Color();
  spots.forEach((sp, i) => boxes.setColorAt(i, col.set(sp.c)));
  for (const im of [boxes, ribbons]) {
    im.castShadow = im.receiveShadow = true;
    im.frustumCulled = false;
    root.add(im);
  }
  boxes.name = 'heap';

  root.add(lightPool(0xffb45a, 0.55, 3.8, 2.3, 0, HZ + 0.9));
  // the sleigh's own lamp, and gold light under the arch
  root.add(lightPool(0xffc46b, 0.3, 2.4, 1.6, 0, 0, DECK + 0.03));

  const drop = new THREE.Object3D();
  drop.position.set(0, 1.5, 0);
  const sign = new THREE.Object3D();
  sign.position.set(0, AY + ARISE + 0.7, AZ);
  root.add(drop, sign);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  let shown = -1;
  let drawn = -1;
  function update(dt: number, t: number, state: SleighDockState): void {
    motion.tick(t, dt);
    const want = clamp01(state?.fill ?? 0);
    shown = shown < 0 || dt <= 0 ? want : damp(shown, want, 7, dt);
    if (Math.abs(shown - drawn) < 1e-4) return;
    drawn = shown;
    const f = shown * spots.length;
    const n = Math.min(spots.length, Math.ceil(f - 1e-6));
    for (let i = 0; i < n; i++) {
      const sp = spots[i];
      // the newest one pops in with a little overshoot
      const k = clamp01(f - i);
      const pop = k >= 1 ? 1 : 1 + 0.25 * Math.sin(k * PI) - Math.pow(1 - k, 2);
      p.set(sp.p[0], sp.p[1], sp.p[2]);
      q.setFromEuler(e.set(sp.r[0], sp.r[1], sp.r[2], 'YXZ'));
      s.setScalar(sp.s * Math.max(0.001, pop));
      m.compose(p, q, s);
      boxes.setMatrixAt(i, m);
      ribbons.setMatrixAt(i, m);
    }
    boxes.count = ribbons.count = n;
    boxes.instanceMatrix.needsUpdate = ribbons.instanceMatrix.needsUpdate = true;
  }
  update(0, 0, { fill: 0 });
  return { root, update, anchors: { drop, sign } };
}
