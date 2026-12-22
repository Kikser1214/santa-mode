/**
 * The gift bench outside the Workshop (art/bld_bench.py): a heavy plank table with candy-stripe
 * trim, where finished gifts pile up for Santa, and behind it the contraption that makes them.
 * Toys go into the pot-bellied hopper, up the brass pipe that arches over the table, down into
 * the wrapping box, out along the belt and off the chute. While it runs the gears turn, parcels
 * ride the belt, the hopper shakes, the stack puffs and READY burns green.
 *
 * The table top is flat and empty: the game stacks gifts on `stack` (2.4 x 1.0 m usable, centred).
 * Front (Santa's side) faces +Z. About 16 draw calls.
 */
import * as THREE from 'three';
import type { Animated } from '../../core/model';
import { surface } from '../../models';
import { animate } from '../northpole/bldanim';
import { damp } from '../hero/kit';
import { GIFT_COLORS, giftGeometries, giftMaterials } from './gift';
import { lightPool, prop } from './kit';

export interface BenchState {
  /** True while elves are producing: belt turns, lamp glows. */
  running: boolean;
}

/** Height of the table top. */
const TOP = 0.82;
/** Conveyor: runs along X behind the table, from the wrapping box to the chute in the middle. */
const BELT_Y = 1.68, BELT_Z = -1.0, BELT_X0 = -1.5, BELT_X1 = -0.36;
const PARCELS = 3;
const PUFFS = 4;
const STACK = [1.22, 2.72, -1.66] as const;

let _readyMat: THREE.MeshBasicMaterial | null = null;
let _puffGeo: THREE.BufferGeometry | null = null;
let _puffMat: THREE.MeshStandardMaterial | null = null;

export function createGiftBench(): Animated<BenchState> {
  const root = new THREE.Group();
  root.name = 'gift-bench';
  const body = prop('bld_bench', 'bench');
  root.add(body);
  const motion = animate(body);

  // READY: its own material so the glow can be driven
  _readyMat ??= (surface('glow3') as THREE.MeshBasicMaterial).clone();
  const readyMat = _readyMat;
  body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && (o.name === 'bench_ready' || o.parent?.name === 'bench_ready')) {
      m.material = readyMat;
      m.castShadow = false;
    }
  });

  // parcels riding the belt
  const g = giftGeometries(), gm = giftMaterials();
  const boxes = new THREE.InstancedMesh(g.body, gm.body, PARCELS);
  const bows = new THREE.InstancedMesh(g.ribbon, gm.ribbon, PARCELS);
  for (let i = 0; i < PARCELS; i++) boxes.setColorAt(i, new THREE.Color(GIFT_COLORS[(i * 3 + 1) % GIFT_COLORS.length]));
  for (const im of [boxes, bows]) {
    im.frustumCulled = false;
    im.castShadow = true;
    root.add(im);
  }
  boxes.name = 'belt';

  // the stack puffs
  _puffGeo ??= new THREE.SphereGeometry(1, 7, 5);
  _puffMat ??= new THREE.MeshStandardMaterial({ color: 0xdfe6f2, emissive: 0x8a93a6, roughness: 1, transparent: true, opacity: 0.55, depthWrite: false });
  const puffs = new THREE.InstancedMesh(_puffGeo, _puffMat, PUFFS);
  puffs.frustumCulled = false;
  root.add(puffs);

  const pool = lightPool(0xffb060, 0.42, 2.7, 1.5, 0, 1.15);
  root.add(pool);

  const stack = new THREE.Object3D();
  stack.position.set(0, TOP, 0);
  const chute = new THREE.Object3D();
  chute.position.set(0, 1.6, -0.6);
  const lamp = new THREE.Object3D();
  lamp.position.set(0, 2.85, -0.75);
  root.add(stack, chute, lamp);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let run = 0;
  let travel = 0;
  function update(dt: number, t: number, state: BenchState): void {
    const want = state?.running ? 1 : 0;
    if (dt <= 0) {
      run = want;
      travel = want * t * 0.3;
    } else {
      run = damp(run, want, 5, dt);
      travel += dt * 0.3 * run;
    }
    motion.tick(t, dt, run);
    // out of the box, along the belt, a hop onto the tray, down the slide
    for (let i = 0; i < PARCELS; i++) {
      const k = (((travel + i / PARCELS) % 1) + 1) % 1;
      const a = Math.min(1, k / 0.7), b = Math.max(0, (k - 0.7) / 0.3);
      p.set(BELT_X0 + (BELT_X1 - BELT_X0) * a + b * 0.36, BELT_Y - 0.04 + Math.sin(Math.min(1, b * 2.2) * Math.PI) * 0.12 - b * b * 0.5, BELT_Z + b * b * 0.5);
      const size = 0.34 * Math.min(1, k * 12) * Math.min(1, (1 - k) * 9);
      q.setFromAxisAngle(up, i * 1.3 + b * 1.4);
      s.setScalar(Math.max(0.0001, size));
      m.compose(p, q, s);
      boxes.setMatrixAt(i, m);
      bows.setMatrixAt(i, m);
    }
    boxes.instanceMatrix.needsUpdate = bows.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < PUFFS; i++) {
      const life = (((travel * 2.2 + i / PUFFS) % 1) + 1) % 1;
      const sc = (0.08 + life * 0.3) * Math.sin(Math.min(1, life * 4) * Math.PI * 0.5) * (1 - life) * 0.9 * run;
      p.set(STACK[0] + Math.sin(life * 5 + i * 2) * 0.1 * life + life * 0.35, STACK[1] + life * 1.5, STACK[2]);
      s.setScalar(Math.max(0.0001, sc));
      puffs.setMatrixAt(i, m.compose(p, q.identity(), s));
    }
    puffs.instanceMatrix.needsUpdate = true;
    readyMat.color.setScalar(0.12 + run * (2.6 + 0.5 * Math.sin(t * 4.2)));
  }
  update(0, 0, { running: false });
  return { root, update, anchors: { stack, chute, lamp } };
}
