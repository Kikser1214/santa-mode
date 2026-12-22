/**
 * The reindeer: long-haul professionals (art/hero_deer.py -> hero_deer.glb). Heavy lids, a shaggy ruff,
 * a blanket that asks HOW'S MY FLYING?, and antlers with a history. Three ordinary looks, and the leader:
 * red nose, one eye that no longer closes, half an antler splinted with a candy cane.
 * Faces +Z, origin on the ground under the middle of the body.
 *
 * Bones (all the old ones, same joints): root, body, neck, head, earL/R, tail, f1-f3 and h1-h3 L/R.
 * New: ruff, bells, flap (the back of the blanket), jaw, tongue, lidL/R.
 * Seen from far away the whole animal is one light mesh (see NearFar).
 */
import * as THREE from 'three';
import type { Animated, Vent } from '../../core/model';
import { rigged } from '../../models';
import { damp, lerp, smoothstep } from './kit';
import { Lag, Motion, NearFar, anchorOn, blink, hash1, heroGold, lift, mergeSkinned, meshOf } from './rig';

export interface ReindeerState {
  gait: 'stand' | 'gallop';
  /** 0..1. Below about 0.3 a `gallop` is a walk. */
  speed: number;
}
export type ReindeerRig = Animated<ReindeerState> & { anchors: Record<string, THREE.Object3D>; vents: Vent[]; skeleton: THREE.Skeleton };

/** a: the chewer, with a bauble. b: wound in fairy lights. c: somebody's stocking. */
export type ReindeerLook = 'a' | 'b' | 'c';
const LOOKS: ReindeerLook[] = ['a', 'b', 'c'];

let _glowTex: THREE.DataTexture | null = null;
export function glowTexture(): THREE.DataTexture {
  if (_glowTex) return _glowTex;
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
      const a = Math.pow(Math.max(0, 1 - d), 2.2);
      const o = (y * n + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = 255;
      data[o + 3] = Math.round(a * 255);
    }
  }
  _glowTex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  _glowTex.magFilter = THREE.LinearFilter;
  _glowTex.minFilter = THREE.LinearFilter;
  _glowTex.needsUpdate = true;
  return _glowTex;
}

const NOSE_R = 0.086;
let _nose: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; halo: THREE.SpriteMaterial } | null = null;
/** The nose is shared by every leader there is: they pulse together, like a warning light. */
function noseParts() {
  return (_nose ??= {
    geo: new THREE.SphereGeometry(1, 14, 10),
    mat: new THREE.MeshStandardMaterial({ color: 0xe01410, emissive: 0xff1004, emissiveIntensity: 1.25, roughness: 0.35 }),
    halo: new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff3a2a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.4 }),
  });
}

// ---- gait ---------------------------------------------------------------------------------------
type Key = readonly [number, number];
/** Smooth periodic curve through [phase 0..1, value] keys (Catmull-Rom, wraps round). */
function cyc(ph: number, k: readonly Key[]): number {
  const n = k.length;
  const x = ph - Math.floor(ph);
  let i = n - 1;
  while (i > 0 && k[i][0] > x) i--;
  if (k[0][0] > x) i = -1;
  const at = (j: number) => k[((j % n) + n) % n][1];
  const when = (j: number) => k[((j % n) + n) % n][0] + Math.floor(j / n);
  const a = when(i), b = when(i + 1);
  const u = (x - a) / (b - a);
  const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
  const m1 = ((p2 - p0) * (b - a)) / (b - when(i - 1)), m2 = ((p3 - p1) * (b - a)) / (when(i + 2) - a);
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
}
// phase 0 = the hoof lands, about 0.42 = it leaves the ground. Negative x turn = forward.
const F1: Key[] = [[0, -0.6], [0.24, 0.12], [0.42, 0.82], [0.58, 0.4], [0.78, -0.72], [0.92, -1.08]];
const F2: Key[] = [[0, 0.02], [0.24, 0], [0.42, 0.2], [0.58, 1.55], [0.78, 1.45], [0.92, 0.3]];
const F3: Key[] = [[0, -0.2], [0.24, 0], [0.42, 0.75], [0.58, 1.0], [0.78, 0.55], [0.92, -0.1]];
const H1: Key[] = [[0, -0.8], [0.22, -0.08], [0.42, 0.88], [0.58, 0.66], [0.78, -0.36], [0.92, -0.98]];
const H2: Key[] = [[0, -0.18], [0.22, -0.32], [0.42, 0.1], [0.58, -1.1], [0.78, -1.35], [0.92, -0.6]];
const H3: Key[] = [[0, -0.1], [0.22, 0.05], [0.42, 0.8], [0.58, 1.1], [0.78, 0.6], [0.92, 0.05]];
/** When each hoof lands. Gallop: hind pair, stretch, front pair, everything tucked. Walk: one at a time. */
const LAND = { gallop: { hL: 0, hR: 0.1, fL: 0.44, fR: 0.55 }, walk: { hL: 0, fL: 0.25, hR: 0.5, fR: 0.75 } };

/** 0..1 window: in over `a..b`, out over `c..d`. */
const win = (x: number, a: number, b: number, c: number, d: number) => smoothstep(a, b, x) * (1 - smoothstep(c, d, x));

let made = 0;

/** `bare`: bones, nose and anchors only. The sleigh team draws all its animals itself, in one go (team.ts). */
export function createReindeerRig(opts: { rudolph?: boolean; phase?: number; light?: boolean; look?: ReindeerLook; bare?: boolean } = {}): ReindeerRig {
  const lead = !!opts.rudolph;
  const kit = lead ? 'lead' : (opts.look ?? LOOKS[made++ % LOOKS.length]);
  const r = rigged('hero_deer');
  const root = new THREE.Group();
  root.name = lead ? 'rudolph' : 'reindeer';
  root.add(r.root);

  // the file holds every look: keep this one, fused into one mesh near and one far
  const need = (n: string) => meshOf(r, n)!;
  const coat = need('coat');
  const skeleton = coat.skeleton;
  const holder = coat.parent!;
  lift(coat.material as THREE.MeshStandardMaterial);
  if (!opts.bare) {
    const nearMesh = mergeSkinned(`deer-${kit}`, coat, need(`kit_${kit}`));
    const farMesh = mergeSkinned(`deer-${kit}-far`, need('coat_far'), need(`kit_${kit}_far`));
    const gold = need('gold');
    gold.material = heroGold();
    gold.skeleton = skeleton;
    gold.castShadow = false; // bells and buckles lie on the body: its shadow is enough
    holder.add(new NearFar([nearMesh, gold], [farMesh], 21));
    const bulbs = meshOf(r, `bulbs_${kit}`);
    if (bulbs) {
      bulbs.skeleton = skeleton;
      bulbs.name = `deer-bulbs-${kit}`;
    }
    for (const m of r.meshes) if (m !== gold && m !== bulbs) m.removeFromParent();
  } else for (const m of r.meshes) m.removeFromParent();

  const nose = anchorOn(r, 'head', 0, 1.45, 1.14, 'nose');
  let light: THREE.PointLight | null = null;
  if (lead) {
    const n = noseParts();
    const m = new THREE.Mesh(n.geo, n.mat);
    m.scale.setScalar(NOSE_R);
    const halo = new THREE.Sprite(n.halo);
    halo.scale.setScalar(0.8 / NOSE_R);
    m.add(halo);
    if (opts.light ?? true) {
      light = new THREE.PointLight(0xff3020, 2.2, 4.5, 2);
      light.position.set(0, 3.5, 5.5); // well clear of the nose, or it bleaches its own source (units of NOSE_R)
      m.add(light);
    }
    nose.add(m);
  }

  const anchors: Record<string, THREE.Object3D> = {
    nose,
    bitL: anchorOn(r, 'head', 0.15, 1.455, 0.965, 'bitL'),
    bitR: anchorOn(r, 'head', -0.15, 1.455, 0.965, 'bitR'),
    hitchL: anchorOn(r, 'body', 0.31, 1.0, 0.36, 'hitchL'),
    hitchR: anchorOn(r, 'body', -0.31, 1.0, 0.36, 'hitchR'),
    back: anchorOn(r, 'body', 0, 1.24, 0.05, 'back'),
    collar: anchorOn(r, 'body', 0, 1.32, 0.24, 'collar'),
  };
  const breath: Vent = { at: anchorOn(r, 'head', 0, 1.4, 1.24, 'breath'), size: 0.55, rise: 0.35, rate: 5, warm: 0, on: false };

  const { body, neck, head, tail, earL, earR, ruff, bells, flap, jaw, tongue, lidL, lidR } = r.bones;
  const legs = (['L', 'R'] as const).map((s) => ({
    s, f1: r.bones['f1' + s], f2: r.bones['f2' + s], f3: r.bones['f3' + s], h1: r.bones['h1' + s], h2: r.bones['h2' + s], h3: r.bones['h3' + s],
  }));
  const bodyRest = r.rest.body;
  const seed = lead ? 5.3 : (opts.phase ?? hash1(made)) * 17.3;
  const phase0 = opts.phase ?? 0;
  let phase = phase0;
  let g = 0, sp = 0;
  let started = false;
  let lastT = 0;

  const motion = new Motion();
  const tailX = new Lag(110, 6, 0.7), tailY = new Lag(110, 6, 0.8), earS = new Lag(170, 7, 0.7), ruffX = new Lag(90, 6, 0.4), ruffZ = new Lag(90, 6, 0.3), bellX = new Lag(140, 4, 0.6);

  function update(dtIn: number, t: number, state: ReindeerState): void {
    const moving = state?.gait === 'gallop';
    const speed = state?.speed ?? 0;
    const dt = started ? Math.max(dtIn, 0) : 0;
    g = started ? damp(g, moving ? 1 : 0, 6, dt) : moving ? 1 : 0;
    sp = started ? damp(sp, speed, 5, dt) : speed;
    const run = g * smoothstep(0.18, 0.42, sp);                 // 0 = walk, 1 = gallop
    const still = 1 - g;
    const rate = lerp(0.5 + 2.2 * sp, 1.2 + 1.05 * sp, smoothstep(0.18, 0.42, sp));
    phase += (started ? t - lastT : t) * rate;
    lastT = t;
    started = true;
    const ts = t + seed;
    const amp = g * lerp(0.42, 0.78 + 0.22 * sp, run);
    const walk = g - run;

    // ---- legs --------------------------------------------------------------------------------------
    for (const L of legs) {
      const k = smoothstep(0.2, 0.8, run);
      const off = (key: 'f' | 'h') => lerp(LAND.walk[`${key}${L.s}`], LAND.gallop[`${key}${L.s}`], k);
      const f = phase - off('f'), h = phase - off('h');
      const fold = lerp(0.62, 1, run);
      L.f1.rotation.x = amp * cyc(f, F1);
      L.f2.rotation.x = amp * fold * cyc(f, F2);
      L.f3.rotation.x = amp * cyc(f, F3);
      L.h1.rotation.x = amp * cyc(h, H1);
      L.h2.rotation.x = amp * fold * cyc(h, H2);
      L.h3.rotation.x = amp * cyc(h, H3);
      L.f1.rotation.z = L.h1.rotation.z = 0;
    }

    // ---- the trunk: hinds drive and the front comes up, fronts land and it comes down, hard ---------------
    const w = Math.PI * 2;
    const rock = Math.cos(w * (phase - 0.2)) + 0.22 * Math.cos(2 * w * (phase - 0.24));
    const air = Math.cos(w * (phase - 0.97));
    const heave = Math.cos(2 * w * (phase - 0.12));
    body.position.set(
      bodyRest.x + walk * 0.02 * Math.sin(w * phase),
      bodyRest.y + run * (0.055 + 0.03 * sp) * (air + 0.35 * heave) + walk * 0.012 * heave + still * 0.004 * Math.sin(ts * 1.6),
      bodyRest.z + run * 0.03 * Math.sin(w * (phase - 0.3)),
    );
    body.rotation.set(-run * 0.125 * rock, 0, walk * 0.035 * Math.sin(w * phase) + still * 0.02 * Math.sin(ts * 0.42) + run * 0.02 * Math.sin(w * phase + seed));
    const breathe = 1 + (0.012 + 0.008 * run) * Math.sin(ts * (1.6 + 3 * g));
    body.scale.set(breathe, breathe, 1);

    // ---- business: he is working, but he is also a person ------------------------------------------------------
    let nx = 0, ny = 0, hx = 0, hy = 0, hz = 0, chew = 0, shut = 0, shake = 0, stare = 0, paw = 0;
    if (still > 0.01) {
      const u = ts % 26;
      ny += 0.2 * Math.sin(ts * 0.31);
      hy += 0.18 * Math.sin(ts * 0.31 + 0.7);
      hz += 0.05 * Math.sin(ts * 0.29);
      hx += 0.05 * Math.sin(ts * 0.53) - 0.02;
      // nose down in the snow, rooting about, then up again to chew on what he found
      const graze = win(u, 2.5, 3.8, 6.6, 7.6);
      nx += 1.5 * graze;
      body.rotation.x += 0.13 * graze * still;
      body.position.y -= 0.03 * graze * still;
      hx += graze * (-0.3 + 0.09 * Math.sin(ts * 4.1));
      ny += graze * (0.12 * Math.sin(ts * 1.9) - 0.2 * Math.sin(ts * 0.31));
      chew = Math.max(win(u, 7.8, 8.2, 12.4, 13), 0.5 * graze);
      // a proper head shake: ears, bells, ruff and all
      shake = win(u, 14, 14.2, 14.9, 15.3);
      paw = win(u, 16.4, 16.7, 18.3, 18.7);
      // he drops off standing up, catches himself and pretends nothing happened
      const doze = smoothstep(19.2, 23.4, u) * (1 - smoothstep(23.9, 24.05, u));
      nx += 0.3 * doze - 0.12 * win(u, 23.95, 24.1, 24.5, 25);
      hx += 0.25 * doze;
      shut = 0.95 * smoothstep(19.4, 21.5, u) * (1 - smoothstep(23.9, 24.0, u));
      stare = win(u, 23.95, 24.05, 24.9, 25.4);
      nx *= still; ny *= still; hx *= still; hy *= still; hz *= still; chew *= still; shake *= still; shut *= still; paw *= still; stare *= still;
      legs[0].f1.rotation.x += paw * (-0.55 + 0.3 * Math.sin(ts * 7));
      legs[0].f2.rotation.x += paw * (1.0 + 0.4 * Math.sin(ts * 7 + 1.2));
    }
    if (run > 0.01) {
      // every so often one of them looks back over his shoulder to see who is driving
      const every = 11, n = Math.floor(ts / every), u = ts - n * every - hash1(n + Math.floor(seed * 7)) * 6;
      const look = run * win(u, 0, 0.5, 1.6, 2.2), dir = hash1(n * 3 + Math.floor(seed)) > 0.5 ? 1 : -1;
      ny += 0.55 * look * dir;
      hy += 0.95 * look * dir;
      hz += -0.12 * look * dir;
      stare = Math.max(stare, look);
      const u2 = (ts * 1.0 + 4.7) % 13.7;
      shake = Math.max(shake, 0.6 * run * win(u2, 0, 0.15, 0.6, 0.95));
    }
    const sh = shake * Math.sin(t * 27);
    // the neck reaches as the fronts land and lifts as the hinds drive; the head works against it
    const reach = Math.cos(w * (phase - 0.66));
    neck.rotation.set(run * (0.4 + 0.12 * sp + 0.15 * reach) + walk * (0.16 + 0.07 * heave) + nx, ny + 0.12 * sh, 0.1 * sh);
    head.rotation.set(-run * (0.27 + 0.08 * sp + 0.13 * Math.cos(w * (phase - 0.74))) - walk * (0.08 + 0.05 * Math.cos(2 * w * (phase - 0.2))) + hx, hy + 0.1 * sh, hz + 0.32 * sh);

    // ---- everything that hangs off him ------------------------------------------------------------------------
    const a = motion.step(root, dt);
    const tx = dt > 0 ? tailX.step(dt, a.y * 1.6 + a.z * 1.2) : 0;
    const ty = dt > 0 ? tailY.step(dt, -a.x * 2.2) : 0;
    const es = dt > 0 ? earS.step(dt, a.y * 1.5) : 0;
    const rx = dt > 0 ? ruffX.step(dt, a.z * 1.3) : 0;
    const rz = dt > 0 ? ruffZ.step(dt, -a.x * 1.3) : 0;
    const bx = dt > 0 ? bellX.step(dt, a.z * 1.6) : 0;
    const wind = run * (0.4 + 0.6 * sp);
    const beat = Math.cos(w * (phase - 0.12));                  // a beat behind the trunk
    // ears: pinned and slapping at a gallop; standing, each has its own opinion
    const flick = (k: number) => still * Math.pow(Math.max(0, Math.sin(ts * 1.13 + k)), 24) * Math.sin(t * 38) * 0.5;
    earL.rotation.set(0.1 * walk * heave, wind * 0.75 + 0.12 * wind * Math.sin(t * 15), -0.16 * wind - run * 0.3 * beat - 0.12 * walk * heave + es + flick(0) + 0.7 * sh + 0.1 * still * Math.sin(ts * 0.7));
    earR.rotation.set(0.1 * walk * heave, -wind * 0.75 - 0.12 * wind * Math.sin(t * 15 + 1), 0.16 * wind + run * 0.3 * beat + 0.12 * walk * heave - es - flick(2.1) + 0.7 * sh - 0.1 * still * Math.sin(ts * 0.7 + 1));
    const wag = still * Math.pow(Math.max(0, Math.sin(ts * 0.9)), 6);
    tail.rotation.set(-0.2 * wind + run * 0.34 * Math.cos(w * (phase - 0.4)) + 0.12 * wag + tx, 0.5 * wag * Math.sin(ts * 15) + ty, 0.1 * walk * Math.sin(w * phase));
    ruff.rotation.set(wind * (0.16 + 0.06 * Math.sin(t * 13 + seed)) + run * 0.13 * beat + 0.05 * walk * heave + 0.02 * Math.sin(ts * 1.6) + rx, 0, rz + 0.25 * sh + 0.05 * walk * Math.sin(w * phase));
    bells.rotation.set(run * 0.13 * Math.cos(w * (phase - 0.3)) + 0.05 * walk * heave + bx * 0.5, 0, 0.05 * g * Math.sin(w * phase + 0.6) + 0.12 * sh);
    // the back of the blanket flaps in the wind
    flap.rotation.set(wind * (0.13 + 0.1 * Math.sin(t * 16 + seed) + 0.07 * Math.sin(t * 25.3)) + run * 0.09 * beat, 0, 0.05 * wind * Math.sin(t * 19 + seed));

    // ---- the face -----------------------------------------------------------------------------------------------
    const ch = Math.sin(ts * 7.4);
    const pant = run * (0.16 + 0.05 * Math.sin(w * (phase - 0.5)));
    jaw.rotation.set(chew * 0.07 * (1 + ch) + pant, chew * 0.16 * Math.cos(ts * 7.4), 0);
    const out = Math.max(0.001, run * smoothstep(0.45, 0.8, sp) * (seed % 1 > 0.35 || lead ? 1 : 0.35));
    tongue.scale.setScalar(out);
    tongue.rotation.set(0.35 * wind + 0.2 * run * beat + 0.12 * Math.sin(t * 14), 0, 0.3 * wind + 0.25 * Math.sin(w * (phase - 0.2)) * run);
    const bl = blink(t, seed, 4.1);
    const lids = Math.min(1, Math.max(shut, bl) - 0.55 * stare - 0.12 * run + 0.12 * still * Math.sin(ts * 0.23));
    lidL.rotation.x = 0.78 * lids;
    // the leader's right eye saw it happen and has not closed properly since
    lidR.rotation.x = lead ? -0.72 + 0.5 * bl * (hash1(Math.floor(t / 4.1)) > 0.6 ? 1 : 0) + 0.05 * Math.sin(t * 31) * win(ts % 9, 6, 6.1, 6.5, 6.6) : 0.78 * Math.min(1, lids + 0.05);

    // breath in the cold: a slow cloud at rest, one per stride at a gallop
    breath.on = still > 0.5 ? (ts * 0.42) % 1 < 0.28 : (phase * (run > 0.5 ? 0.5 : 1)) % 1 < 0.35;

    if (lead) {
      const pulse = 0.85 + 0.15 * Math.sin(t * 3.1) + 0.05 * Math.sin(t * 17);
      const n = noseParts();
      n.mat.emissiveIntensity = 1.25 * pulse;
      n.halo.opacity = 0.4 * pulse;
      if (light) light.intensity = 2.2 * pulse;
    }
  }

  update(0, 0, { gait: 'stand', speed: 0 });
  started = false;
  phase = phase0;
  root.updateMatrixWorld(true);
  return { root, update, anchors, vents: [breath], skeleton };
}
