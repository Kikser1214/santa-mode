/**
 * look.html: the beauty shot. The sleigh team flying low over a snowy neighbourhood at night.
 *
 *   look.html?cam=chase|orbit|high|moon|side|street|sky   camera
 *            &dawn=0..1                               the clock (default 0)
 *            &season=0..1                             the year (with preset=north-pole)
 *            &preset=city-night|north-pole|studio
 *            &t=<seconds>                             freeze time (deterministic screenshots)
 *            &quality=low|medium|high                 (keys 1 / 2 / 3 switch live)
 *            &reindeer=<n>  &bad=1  &snow=0..1  &angle=<deg> (orbit)  &fps=1 (stats overlay)
 *
 * It only uses exports that exist in the asset stubs, so it simply gets better as real models land.
 */
import * as THREE from 'three';
import { createHouse, createProp, createPropInstances, createStreet, createTower, type Building, type HouseStyle, type PropKind } from '../assets/city';
import { createSleighTeam, type SleighTeamState } from '../assets/hero';
import { createRng } from '../core/rng';
import { loadModels } from '../models';
import { NIGHT_MODELS } from '../models/sets';
import { probeEnvironment } from './selftest';
import { createAtmosphere, createGlowSprite, createLightCone, createLightPools, createSnowGround, createStage, type AtmospherePreset, type Quality } from './index';

await loadModels(NIGHT_MODELS);

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) && q.get(k) !== '' ? Number(q.get(k)) : d);
const app = document.getElementById('app')!;

const stage = createStage(app);
const preset = (q.get('preset') as AtmospherePreset) ?? 'city-night';
const atmo = createAtmosphere(stage, preset);
const scene = stage.scene;

// ---------------------------------------------------------------- the town

const ground = createSnowGround(9000);
scene.add(ground);

const rng = createRng(20261224);
const town = new THREE.Group();
town.name = 'town';
scene.add(town);

const STREETS_X = [-60, 0, 60, 120];
const Z0 = -200;
const Z1 = 200;
const buildings: Building[] = [];
const pools: Parameters<typeof createLightPools>[0] = [];
const occupied: { x: number; z: number; r: number }[] = [];
const styles: HouseStyle[] = ['cottage', 'cottage', 'townhouse', 'townhouse', 'mansion', 'trailer', 'cottage', 'penthouse'];

for (const sx of STREETS_X) {
  const street = createStreet({ length: Z1 - Z0 + 60, width: 12 });
  street.position.set(sx, 0, (Z0 + Z1) / 2);
  town.add(street);
  for (const side of [-1, 1]) {
    let z = Z0 + rng.range(0, 6);
    let seed = Math.floor(rng() * 1e6);
    while (z < Z1) {
      const style = rng.pick(styles);
      const lit = rng.chance(0.8);
      const b = createHouse({ seed: seed++, style, lit });
      const w = b.footprint.w;
      const d = b.footprint.d;
      z += w / 2;
      if (rng.chance(0.12)) {
        // an empty lot: leave it for pines and a snowman
        z += w / 2 + rng.range(4, 8);
        continue;
      }
      const x = sx + side * (6 + rng.range(5.5, 8) + d / 2);
      b.root.position.set(x, 0, z);
      b.root.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; // front door faces the street
      town.add(b.root);
      buildings.push(b);
      occupied.push({ x, z, r: Math.max(w, d) * 0.75 });
      if (lit) {
        // window light spilling onto the front yard
        pools.push({ x: x - side * (d / 2 + 2.6), z, radius: 4.6 + rng.range(0, 1.5), stretch: 1.25, intensity: rng.range(0.4, 0.7) });
      }
      z += w / 2 + rng.range(3.5, 7.5);
    }
  }
}

// downtown: towers past the north end and a few to the east, silhouettes for the horizon
for (let i = 0; i < 16; i++) {
  const t = createTower({ seed: 100 + i, floors: rng.int(5, 16) });
  const north = i < 11;
  const x = north ? rng.range(-150, 230) : rng.range(190, 300);
  const z = north ? rng.range(Z1 + 70, Z1 + 260) : rng.range(-150, 220);
  if (occupied.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 22)) continue;
  t.root.position.set(x, 0, z);
  t.root.rotation.y = rng.int(0, 3) * (Math.PI / 2);
  town.add(t.root);
  buildings.push(t);
  occupied.push({ x, z, r: 16 });
}

// street props, instanced by kind
const propSets: Partial<Record<PropKind, THREE.Matrix4[]>> = {};
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
function place(kind: PropKind, x: number, z: number, yaw = 0, scale = 1): void {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), tmpQ.setFromAxisAngle(UP, yaw), tmpS.setScalar(scale));
  (propSets[kind] ??= []).push(m);
}
for (const sx of STREETS_X) {
  let i = 0;
  for (let z = Z0 + 8; z < Z1; z += 26, i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = sx + side * 7.6;
    place('lamp', x, z, side < 0 ? Math.PI / 2 : -Math.PI / 2);
    pools.push({ x: x - side * 1.6, z, radius: 7.5, intensity: 1.15, color: 0xffcf8a });
  }
  for (let z = Z0 + rng.range(4, 20); z < Z1; z += rng.range(14, 44)) {
    const side = rng.chance(0.5) ? -1 : 1;
    place('car', sx + side * 4.3, z, side < 0 ? Math.PI : 0);
  }
  for (let z = Z0 + rng.range(10, 40); z < Z1; z += rng.range(30, 80)) {
    const side = rng.chance(0.5) ? -1 : 1;
    place(rng.pick(['mailbox', 'hydrant', 'bench', 'dumpster'] as PropKind[]), sx + side * 8.6, z, side < 0 ? Math.PI / 2 : -Math.PI / 2);
  }
}
for (let i = 0; i < 9; i++) {
  place('snowman', rng.pick(STREETS_X) + rng.pick([-1, 1]) * rng.range(9.5, 12), rng.range(Z0, Z1), rng.range(0, 6.28));
}
place('billboard', -11, 96, Math.PI * 0.62);
place('billboard', 73, -70, -Math.PI * 0.4);
place('billboard', 12, 232, Math.PI);
// pines: back yards, empty lots, and a thinning forest belt around the town
let pinesPlaced = 0;
for (let i = 0; i < 2600 && pinesPlaced < 520; i++) {
  const far = i > 900;
  const x = far ? rng.range(-700, 760) : rng.range(-110, 170);
  const z = far ? rng.range(-520, 900) : rng.range(Z0 - 30, Z1 + 30);
  if (STREETS_X.some((sx) => Math.abs(x - sx) < 10.5) && z > Z0 - 30 && z < Z1 + 30) continue;
  if (occupied.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 2.5)) continue;
  place('pine', x, z, rng.range(0, 6.28), rng.range(0.7, 1.5) * (far ? 1.25 : 1));
  pinesPlaced++;
}
(Object.keys(propSets) as PropKind[]).forEach((kind, i) => {
  town.add(createPropInstances(kind, propSets[kind]!, 7 + i));
});
void createProp; // single props are covered by the instanced path above

const poolMesh = createLightPools(pools, { intensity: 0.5 });
town.add(poolMesh);

// ---------------------------------------------------------------- the hero

const team = createSleighTeam({ reindeer: Math.round(num('reindeer', 9)), bad: q.get('bad') === '1' });
const rig = new THREE.Group();
rig.add(team.root);
scene.add(rig);
const lanternAnchor = team.anchors?.lantern;
if (lanternAnchor) {
  // the sleigh lantern: a real (small) light so the rig carries its own warm pocket through the cold
  const lantern = new THREE.PointLight(0xffb060, 14, 14, 2);
  lanternAnchor.add(lantern);
  const glow = createGlowSprite({ color: 0xffb060, size: 1.1, intensity: 0.45 });
  lanternAnchor.add(glow);
}

if (q.get('beam') === '1') {
  // ?beam=1: a delivery beam under the sleigh, to eyeball createLightCone
  const beam = createLightCone({ color: 0xbfe4ff, length: 16, radius: 5, startRadius: 0.4, intensity: 0.5 });
  beam.position.set(0, -0.4, 0);
  team.root.add(beam);
}

// flight path: a stadium loop. North up the main street, U-turn, south down the next street.
const R = 30;
const HALF = 150;
const STRAIGHT = HALF * 2;
const ARC = Math.PI * R;
const LOOP = STRAIGHT * 2 + ARC * 2;
function pathAt(s: number, out: THREE.Vector3): THREE.Vector3 {
  s = ((s % LOOP) + LOOP) % LOOP;
  if (s < STRAIGHT) return out.set(0, 0, -HALF + s);
  s -= STRAIGHT;
  if (s < ARC) {
    const a = s / R;
    return out.set(R - R * Math.cos(a), 0, HALF + R * Math.sin(a));
  }
  s -= ARC;
  if (s < STRAIGHT) return out.set(2 * R, 0, HALF - s);
  s -= STRAIGHT;
  const a = s / R;
  return out.set(R + R * Math.cos(a), 0, -HALF - R * Math.sin(a));
}

// ---------------------------------------------------------------- cameras

type Cam = 'sky' | 'chase' | 'orbit' | 'high' | 'moon' | 'side' | 'street';
const cam = (q.get('cam') as Cam) ?? 'chase';
const SPEED = 24;
const ALT = cam === 'moon' ? 46 : 15.5;
const startS: Record<Cam, number> = { sky: 60, chase: 116, orbit: 104, high: 80, moon: STRAIGHT + ARC * 0.5, side: 130, street: 150 };
const frozen = q.has('t') ? num('t', 0) : null;
const dawn = num('dawn', 0);
const season = q.has('season') ? num('season', 0) : undefined;
const snowAmount = num('snow', 1);

const pos = new THREE.Vector3();
const ahead = new THREE.Vector3();
const behind = new THREE.Vector3();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const look = new THREE.Vector3();
const focus = new THREE.Vector3();
const state: SleighTeamState = { speed: 0.7, bank: 0, pitch: 0, boost: false };

function updateRig(t: number): void {
  const s = startS[cam] + t * SPEED;
  pathAt(s, pos);
  pathAt(s + 5, ahead);
  pathAt(s - 5, behind);
  fwd.copy(ahead).sub(behind).normalize();
  right.crossVectors(fwd, UP).normalize();
  // bank from how fast the heading turns
  const h0 = Math.atan2(pos.x - behind.x, pos.z - behind.z);
  const h1 = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
  let dh = h1 - h0;
  if (dh > Math.PI) dh -= Math.PI * 2;
  if (dh < -Math.PI) dh += Math.PI * 2;
  const bank = THREE.MathUtils.clamp(dh * 5.5, -1, 1);
  const bob = Math.sin(t * 0.9) * 0.5 + Math.sin(t * 0.37 + 1) * 0.35;
  const climb = Math.cos(t * 0.9) * 0.45 * 0.9 + Math.cos(t * 0.37 + 1) * 0.35 * 0.37;
  pos.y = ALT + bob;
  state.bank = bank;
  state.pitch = THREE.MathUtils.clamp(climb * 0.6, -1, 1);
  rig.position.copy(pos);
  rig.rotation.set(0, 0, 0);
  rig.rotateY(Math.atan2(fwd.x, fwd.z));
  rig.rotateX(-climb * 0.05);
  rig.rotateZ(bank * 0.32);
  focus.copy(pos);
}

function updateCamera(t: number): void {
  const c = stage.camera;
  if (cam === 'sky') {
    // over the roofs, looking at the sky the way the town's title camera does (&angle=, degrees from +Z)
    c.fov = 50;
    const a = (num('angle', 180) * Math.PI) / 180;
    c.position.set(0, num('y', 26), 0);
    look.set(Math.sin(a) * 100, num('y', 26) + num('up', 14), Math.cos(a) * 100);
  } else if (cam === 'chase') {
    c.fov = 50;
    c.position.copy(pos).addScaledVector(fwd, -11.5).addScaledVector(right, 4.6).addScaledVector(UP, 4.6);
    look.copy(pos).addScaledVector(fwd, 18).addScaledVector(right, 1.2).addScaledVector(UP, 1.4);
  } else if (cam === 'orbit') {
    c.fov = 42;
    const a = ((q.has('angle') ? num('angle', 0) : 205 + t * 9) * Math.PI) / 180;
    c.position.copy(pos).addScaledVector(fwd, Math.cos(a) * 17 + 3).addScaledVector(right, Math.sin(a) * 17).addScaledVector(UP, 1.2);
    look.copy(pos).addScaledVector(fwd, 3.5).addScaledVector(UP, 1.2);
  } else if (cam === 'high') {
    c.fov = 55;
    c.position.copy(pos).addScaledVector(fwd, -52).addScaledVector(right, 14).addScaledVector(UP, 46);
    look.copy(pos).addScaledVector(fwd, 30);
  } else if (cam === 'moon') {
    // long lens from below: the team crossing the face of the moon
    c.fov = 17;
    look.copy(pos).addScaledVector(fwd, 3.5).addScaledVector(UP, 1.3);
    c.position.copy(look).addScaledVector(atmo.moonDirection, -95);
  } else if (cam === 'side') {
    c.fov = 38;
    c.position.copy(pos).addScaledVector(right, 21).addScaledVector(fwd, 9).addScaledVector(UP, -3.5);
    look.copy(pos).addScaledVector(fwd, 3.5).addScaledVector(UP, 1.0);
  } else {
    // street: a person on the pavement watching it pass overhead
    c.fov = 60;
    c.position.set(5.2, 1.7, pos.z + 30);
    look.copy(pos).addScaledVector(fwd, 4);
  }
  c.updateProjectionMatrix();
  c.lookAt(look);
}

// ---------------------------------------------------------------- overlay + loop

let overlay: HTMLDivElement | null = null;
if (q.get('fps') === '1') {
  overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;left:10px;top:10px;font:12px/1.4 ui-monospace,monospace;color:#cfe0ff;background:#0008;padding:6px 9px;border-radius:6px;white-space:pre;pointer-events:none';
  document.body.appendChild(overlay);
}
window.addEventListener('keydown', (e) => {
  const map: Record<string, Quality> = { Digit1: 'low', Digit2: 'medium', Digit3: 'high' };
  if (map[e.code]) stage.setQuality(map[e.code]);
});

const clock = new THREE.Clock();
let frames = 0;
let acc = 0;
let accN = 0;
let cpuAcc = 0;
function frame(): void {
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = frozen ?? clock.elapsedTime;
  const sim = frozen === null ? dt : 0;
  const t0 = performance.now();
  updateRig(t);
  team.update(sim, t, state);
  for (const b of buildings) b.update?.(sim, t);
  updateCamera(t);
  // snow keeps falling even when the flight is frozen
  atmo.update(dt, frozen === null ? t : frozen + clock.elapsedTime, { focus, dawn, season, snow: snowAmount });
  stage.render(dt);
  cpuAcc += performance.now() - t0;
  acc += dt;
  accN++;
  if (overlay && acc > 0.5) {
    overlay.textContent = `${(accN / acc).toFixed(0)} fps   cpu ${(cpuAcc / accN).toFixed(1)} ms\n${stage.stats.calls} calls   ${(stage.stats.triangles / 1000).toFixed(0)}k tris\nquality ${stage.quality} (1/2/3)   ${stage.canvas.width}x${stage.canvas.height}\n${buildings.length} buildings`;
    acc = accN = cpuAcc = 0;
  }
  if (++frames === 4) (window as unknown as { __ready: boolean }).__ready = true;
  requestAnimationFrame(frame);
}
Object.assign(window, { __stage: stage, __atmo: atmo, __probeEnv: () => probeEnvironment(stage) });
frame();
