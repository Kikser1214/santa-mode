/**
 * The black-market van (art/bld_van.py): a plum panel van with no plates, one hubcap gone (it is
 * lying in the snow), a primer-grey replacement door, a bumper hanging on one bolt, and a rolled
 * carpet on the roof with two elf shoes sticking out of it. NO QUESTIONS buzzes in red neon on a
 * board roped to the roof rack. The rear doors (+Z) swing open on a red-lit cargo bay where a man
 * in a trench coat, a fedora and sunglasses squats next to an open briefcase of cash.
 * One skinned model (body on its suspension, both doors, the bulb, the man): about 10 draw calls
 * with the neon, the exhaust puffs and the light spilling onto the snow.
 */
import * as THREE from 'three';
import type { Animated } from '../../core/model';
import { mergeRigCaster, rigged } from '../../models';
import { clamp01, damp, lerp } from '../hero/kit';
import { PI, dress, lightPool } from './kit';

export interface VanState {
  /** 0..1 doors open. */
  open: number;
  /** 0..1 how busy: the guy inside grabs gifts, the suspension bounces. */
  busy: number;
}

// ---- dimensions (as in the model) ----------------------------------------------------------------
const FLOOR = 0.62;
/** Rear plane (the doors). */
const RZ = 2.2;
/** Where the man squats. */
const FX = 0.2;
const FZ = 1.22;
/** Exhaust tip: out of the rear corner on his left, so the smoke stays clear of the doorway. */
const EXH = [1.02, 0.3, RZ + 0.2] as const;
/** The doors are modelled open by these angles. */
const OPEN_L = 2.25, OPEN_R = 2.05;
void FLOOR;

let _puffGeo: THREE.BufferGeometry | null = null;
let _puffMat: THREE.MeshStandardMaterial | null = null;
let _neonMat: THREE.MeshBasicMaterial | null = null;
const PUFFS = 5;

export function createVan(): Animated<VanState> {
  const rig = rigged('bld_van');
  const root = new THREE.Group();
  root.name = 'van';
  root.add(dress(rig.root));
  root.updateMatrixWorld(true);
  const bone = (n: string) => rig.bones[n];

  // the neon letters get their own material so they can buzz
  const neon = rig.meshes.find((m) => m.name === 'neon' || m.parent?.name === 'neon')!;
  _neonMat ??= (neon.material as THREE.MeshBasicMaterial).clone();
  const neonMat = _neonMat;
  neon.material = neonMat;
  neon.castShadow = false;
  mergeRigCaster(rig.meshes);
  const halo = lightPool(0xff2a22, 0.35, 2.0, 1.2, 0.05, 1.68, 3.1);
  halo.rotation.x = PI / 2 - 0.42;
  const haloBase = halo.material.color.clone();
  root.add(halo);

  // light spilling out of the back onto the snow
  const pool = lightPool(0xff4a22, 1, 2.0, 2.3, 0, RZ + 1.25);
  const poolBase = pool.material.color.clone();
  root.add(pool);

  // exhaust
  _puffGeo ??= new THREE.SphereGeometry(1, 7, 5);
  _puffMat ??= new THREE.MeshStandardMaterial({ color: 0x59616f, emissive: 0x7f8898, roughness: 1, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false });
  const puffs = new THREE.InstancedMesh(_puffGeo, _puffMat, PUFFS);
  puffs.frustumCulled = false;
  puffs.name = 'exhaust';
  root.add(puffs);

  /** An empty riding on a bone, at a point given in the van's own space. */
  const anchor = (b: string, x: number, y: number, z: number): THREE.Object3D => {
    const o = new THREE.Object3D();
    o.position.copy(bone(b).worldToLocal(root.localToWorld(new THREE.Vector3(x, y, z))));
    bone(b).add(o);
    return o;
  };
  const anchors = {
    /** Where a gift is handed in: the middle of the door opening. */
    drop: anchor('root', 0, 1.1, RZ),
    /** The exhaust tip. */
    exhaust: anchor('root', EXH[0], EXH[1], EXH[2]),
    /** The man's head, for a speech bubble. */
    head: anchor('fHead', FX, 1.95, FZ + 0.24),
  };

  const body = bone('body'), doorL = bone('doorL'), doorR = bone('doorR'), bulb = bone('bulb');
  const fig = bone('fig'), chest = bone('fChest'), head = bone('fHead');
  const armL = bone('fArmL'), armR = bone('fArmR'), foreL = bone('fForeL'), foreR = bone('fForeR');
  const bodyY = body.position.y;
  const figZ = fig.position.z;
  let busy = 0;
  let open = -1;
  let grab = 0; // phase of the grabbing cycle
  let chug = 0; // phase of the exhaust
  let swing = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();

  function update(dt: number, t: number, state: VanState): void {
    const wantOpen = clamp01(state?.open ?? 0);
    const wantBusy = clamp01(state?.busy ?? 0);
    const frozen = dt <= 0;
    open = open < 0 || frozen ? wantOpen : damp(open, wantOpen, 14, dt);
    busy = frozen ? wantBusy : damp(busy, wantBusy, 6, dt);
    if (frozen) {
      grab = t * 7.2;
      chug = t;
    } else {
      grab += dt * 7.2 * (0.35 + 0.65 * busy);
      chug += dt * (1 + 1.6 * busy);
    }

    // doors: swing wide, the left one a little further, both rattle when it gets busy
    const ease = open * open * (3 - 2 * open);
    const rattle = busy * 0.035 * Math.sin(t * 23);
    doorL.rotation.y = (ease - 1) * OPEN_L + rattle * ease;
    doorR.rotation.y = (1 - ease) * OPEN_R + rattle * ease;

    // suspension: idling shudder, plus a heavy bounce every time something lands in the back
    const k = 0.5 - 0.5 * Math.cos(grab); // 0 arms in, 1 arms out
    const land = Math.pow(Math.max(0, Math.sin(grab + 2.2)), 3); // just after he hauls it in
    const idle = 0.004 * Math.sin(t * 31) + 0.003 * Math.sin(t * 19.3);
    body.position.y = bodyY + idle - busy * (0.045 * land - 0.012 * Math.sin(grab * 2 + 0.5));
    body.rotation.x = busy * (0.022 * land - 0.008 * k) + 0.002 * Math.sin(t * 27);
    body.rotation.z = busy * 0.02 * Math.sin(grab + 0.8) + 0.003 * Math.sin(t * 23.7);
    swing = frozen ? 0.1 * Math.sin(t * 2.1) : damp(swing, 0.1 * Math.sin(t * 2.1) + busy * 0.4 * Math.sin(grab + 1), 8, dt);
    bulb.rotation.set(swing * 0.6, 0, swing);

    // the man. Calm: scanning the street, flicking his notes, beckoning. Busy: grab, haul, repeat.
    const scan = Math.sin(t * 0.8) * 0.5 + Math.sin(t * 0.37) * 0.25;
    const beck = Math.pow(Math.max(0, Math.sin(t * 3.4)), 2) * (Math.sin(t * 0.6) > -0.3 ? 1 : 0);
    const flick = Math.sin(t * 9) * 0.12 * (Math.sin(t * 0.9) > 0.2 ? 1 : 0.2);
    const calm = 1 - busy;
    const haul = Math.max(0, Math.sin(grab + PI)); // on the way back in
    fig.rotation.set(0, 0, 0);
    // doors open: he shuffles up to the sill, where the street (and the camera) can see him
    fig.position.z = figZ + ease * 0.5;
    chest.rotation.set(calm * (0.12 + 0.02 * Math.sin(t * 1.6)) + busy * (0.5 * k - 0.08), calm * scan * 0.15 + busy * 0.45 * haul, 0);
    head.rotation.set(calm * (0.05 - 0.1 * beck) + busy * (-0.3 * k + 0.15), calm * scan + busy * 0.3 * haul, calm * 0.05 * Math.sin(t * 0.5));
    // left arm: holds the fan of notes up / reaches
    armL.rotation.set(lerp(-0.75, -0.55 - 1.0 * k, busy), 0, lerp(0.25, 0.12 - 0.3 * k, busy));
    foreL.rotation.set(lerp(-1.75 + flick, -1.7 + 1.5 * k, busy), 0, lerp(-0.2 + flick, 0.0, busy));
    // right arm: beckons / reaches
    armR.rotation.set(lerp(-0.95 - 0.1 * beck, -0.55 - 1.0 * k, busy), 0, lerp(-0.2, -0.12 + 0.3 * k, busy));
    foreR.rotation.set(lerp(-0.7 - 1.0 * beck, -1.7 + 1.5 * k, busy), 0, 0);

    // light on the snow: only what gets out past the doors, flickering with the bulb
    const flicker = 0.92 + 0.08 * Math.sin(t * 17) * Math.sin(t * 5.3);
    pool.material.color.copy(poolBase).multiplyScalar(ease * flicker * 1.15);
    pool.visible = ease > 0.01;
    // the neon buzzes, and now and then half dies for a moment
    const dip = Math.sin(t * 0.83) > 0.965 || Math.sin(t * 2.9 + 1) > 0.992 ? 0.25 : 1;
    neonMat.color.setScalar(2.6 * dip * (0.9 + 0.1 * Math.sin(t * 47)));
    halo.material.color.copy(haloBase).multiplyScalar(dip * (0.9 + 0.1 * Math.sin(t * 47)));

    // exhaust puffs: lazy at idle, chugging when busy
    for (let i = 0; i < PUFFS; i++) {
      const life = (((chug * 0.55 + i / PUFFS) % 1) + 1) % 1;
      const grow = Math.sin(Math.min(1, life * 4) * PI * 0.5);
      const fade = life > 0.6 ? 1 - (life - 0.6) / 0.4 : 1;
      const sc = (0.07 + life * 0.3) * grow * fade * (0.8 + 0.5 * busy);
      const sway = Math.sin(life * 6 + i * 2.1) * 0.12 * life;
      p.set(EXH[0] + 0.05 + sway + life * 0.75, EXH[1] + life * life * 1.5 + life * 0.15, EXH[2] + 0.05 + life * 0.6);
      s.set(sc, sc * 0.85, sc);
      puffs.setMatrixAt(i, m.compose(p, q, s));
    }
    puffs.instanceMatrix.needsUpdate = true;
  }

  update(0, 0, { open: 1, busy: 0 });
  open = -1;
  root.updateMatrixWorld(true);
  return { root, update, anchors };
}
