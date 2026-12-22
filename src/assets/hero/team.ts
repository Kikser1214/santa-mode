/**
 * The whole flying rig: sleigh, seated Santa, reindeer in pairs ahead on +Z (Rudolph leading
 * when the count is odd), leather reins and traces hung with bells, breath in the cold, lantern light,
 * and the boost magic.
 * Origin under the sleigh's centre. Gameplay orients `root`; everything here only leans inner parts.
 */
import * as THREE from 'three';
import type { Animated } from '../../core/model';
import { createRng } from '../../core/rng';
import { PAL, clamp01, damp, paint, tube, uberMaterial, type Paint, type V3 } from './kit';
import { rigged } from '../../models';
import { ATLAS_ATTRS, PAINT_ATTRS, SHADOW_ATTRS, front, fuse, lineUp, shadowBody, skinned, type Piece } from './fuse';
import { createReindeerRig, glowTexture, type ReindeerRig } from './reindeer';
import { NearFar, heroGold } from './rig';
import { SEATED_THROW_SEC, createSantaRig } from './santa';
import { SEAT_Z, createSleighRig, type SleighRig } from './sleigh';

export interface SleighTeamState {
  /** 0..1 of top speed. */
  speed: number;
  /** -1 (hard left) .. 1 (hard right). */
  bank: number;
  /** -1 (diving) .. 1 (climbing). */
  pitch: number;
  boost: boolean;
  /**
   * Optional throw trigger: bump this number (a counter) each time Santa drops a gift or throws
   * coal, and he makes a quick seated throwing motion. Leave it out and he just drives.
   */
  throw?: number;
}

/** How far below the sleigh the reindeer run, so the driver can see over the antlers. */
const DEER_DROP = -0.34;
const FIRST_Z = 3.5;
const PAIR_GAP = 2.25;
const PAIR_X = 0.66;
/** From an animal's middle to its trace ring. */
const HITCH = 0.31;
const LOOKS = ['a', 'b', 'c'] as const;

// ---------------------------------------------------------------------------------------------
// ropes: reins and traces, rebuilt on the CPU every frame (a few hundred vertices)
// ---------------------------------------------------------------------------------------------
interface Rope {
  a: THREE.Object3D;
  b: THREE.Object3D;
  /** sag as a fraction of length */
  slack: number;
  /** half width; `flat` squashes the other way (a strap instead of a cord) */
  radius: number;
  flat: number;
  /** bells strung along it */
  bells: number;
  /** sideways flutter amplitude in metres */
  flutter: number;
  phase: number;
}
const SEG = 9;
const RAD = 4;

class Ropes {
  mesh: THREE.Mesh;
  private pos: Float32Array;
  private nor: Float32Array;
  private A = new THREE.Vector3();
  private B = new THREE.Vector3();
  private P = new THREE.Vector3();
  private Q = new THREE.Vector3();
  private T = new THREE.Vector3();
  private N = new THREE.Vector3();
  private Bn = new THREE.Vector3();
  private inv = new THREE.Matrix4();
  private pts = new Float32Array((SEG + 1) * 3);
  readonly bells: THREE.InstancedMesh | null = null;
  private m4 = new THREE.Matrix4();

  constructor(private ropes: Rope[], paints: Paint[], private space: THREE.Object3D) {
    const ringCount = SEG + 1;
    const vPer = ringCount * RAD;
    const n = ropes.length * vPer;
    this.pos = new Float32Array(n * 3);
    this.nor = new Float32Array(n * 3);
    const idx: number[] = [];
    const col = new Float32Array(n * 3);
    const rmef = new Float32Array(n * 4);
    const c = new THREE.Color();
    ropes.forEach((_r, ri) => {
      const base = ri * vPer;
      const p = paints[ri];
      c.set(p.c);
      for (let v = 0; v < vPer; v++) {
        col.set([c.r, c.g, c.b], (base + v) * 3);
        rmef.set([p.r ?? 0.8, p.m ?? 0, p.e ?? 0, p.f ?? 0], (base + v) * 4);
      }
      for (let i = 0; i < SEG; i++) {
        for (let j = 0; j < RAD; j++) {
          const a = base + i * RAD + j, b = base + i * RAD + ((j + 1) % RAD), d = a + RAD, e = b + RAD;
          idx.push(a, d, b, b, d, e);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('rmef', new THREE.BufferAttribute(rmef, 4));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, uberMaterial());
    this.mesh.frustumCulled = false;
    this.mesh.name = 'reins';
    const bells = ropes.reduce((k, r) => k + r.bells, 0);
    if (bells) {
      const ball = new THREE.SphereGeometry(0.052, 7, 5);
      // heroGold reads vertex colours
      ball.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count * 3).fill(1), 3));
      this.bells = new THREE.InstancedMesh(ball, heroGold(), bells);
      this.bells.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.bells.frustumCulled = false;
      this.bells.name = 'bells';
    }
  }

  update(t: number, taut: number): void {
    const { A, B, P, Q, T, N, Bn, pts } = this;
    this.space.updateWorldMatrix(true, false);
    this.inv.copy(this.space.matrixWorld).invert();
    let o = 0, bell = 0;
    for (const r of this.ropes) {
      r.a.updateWorldMatrix(true, false);
      r.b.updateWorldMatrix(true, false);
      A.setFromMatrixPosition(r.a.matrixWorld).applyMatrix4(this.inv);
      B.setFromMatrixPosition(r.b.matrixWorld).applyMatrix4(this.inv);
      const len = A.distanceTo(B);
      const sag = len * r.slack * (1 - 0.55 * taut);
      for (let i = 0; i <= SEG; i++) {
        const u = i / SEG;
        const bow = 4 * u * (1 - u);
        P.lerpVectors(A, B, u);
        P.y -= sag * bow;
        P.x += r.flutter * bow * Math.sin(t * 5.3 + r.phase + u * 4);
        P.y += r.flutter * 0.6 * bow * Math.sin(t * 7.1 + r.phase * 1.7 + u * 6);
        pts[i * 3] = P.x;
        pts[i * 3 + 1] = P.y;
        pts[i * 3 + 2] = P.z;
      }
      for (let k = 0; k < r.bells; k++) {
        const f = ((k + 1) / (r.bells + 1)) * SEG, i = Math.min(SEG - 1, Math.floor(f)), w = f - i, j = i * 3;
        this.m4.makeTranslation(
          pts[j] + (pts[j + 3] - pts[j]) * w + 0.012 * Math.sin(t * 13 + k * 2 + r.phase),
          pts[j + 1] + (pts[j + 4] - pts[j + 1]) * w - 0.05,
          pts[j + 2] + (pts[j + 5] - pts[j + 2]) * w,
        );
        this.bells!.setMatrixAt(bell++, this.m4);
      }
      for (let i = 0; i <= SEG; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(SEG, i + 1);
        P.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
        T.set(pts[i1 * 3] - pts[i0 * 3], pts[i1 * 3 + 1] - pts[i0 * 3 + 1], pts[i1 * 3 + 2] - pts[i0 * 3 + 2]).normalize();
        N.set(1, 0, 0);
        Bn.crossVectors(T, N).normalize();
        N.crossVectors(Bn, T).normalize();
        for (let j = 0; j < RAD; j++) {
          const a = (j / RAD) * Math.PI * 2 + Math.PI / 4;
          const cs = Math.cos(a), sn = Math.sin(a);
          Q.set(N.x * cs + Bn.x * sn, N.y * cs + Bn.y * sn, N.z * cs + Bn.z * sn);
          this.nor[o] = Q.x;
          this.nor[o + 1] = Q.y;
          this.nor[o + 2] = Q.z;
          const wide = cs * r.radius, thin = sn * r.radius * r.flat;
          this.pos[o] = P.x + N.x * wide + Bn.x * thin;
          this.pos[o + 1] = P.y + N.y * wide + Bn.y * thin;
          this.pos[o + 2] = P.z + N.z * wide + Bn.z * thin;
          o += 3;
        }
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
    if (this.bells) this.bells.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------------------------
// sparkle trail
// ---------------------------------------------------------------------------------------------
const MAX_SPARKS = 260;
class Sparks {
  points: THREE.Points;
  private pos = new Float32Array(MAX_SPARKS * 3);
  private col = new Float32Array(MAX_SPARKS * 3);
  private vel = new Float32Array(MAX_SPARKS * 3);
  private life = new Float32Array(MAX_SPARKS);
  private span = new Float32Array(MAX_SPARKS);
  private tint = new Float32Array(MAX_SPARKS * 3);
  private next = 0;
  private carry = 0;
  private rng = createRng(99);

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.pos.fill(0);
    const m = new THREE.PointsMaterial({
      size: 0.34,
      map: glowTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    // keep the trail out of bounding-box framing; it is never culled anyway
    g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.5, 0, -1.6), new THREE.Vector3(0.5, 1, 1.6));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 40);
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.name = 'sparkles';
  }

  emit(x: number, y: number, z: number, speed: number, spread: number): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX_SPARKS;
    const r = this.rng;
    this.pos.set([x + r.range(-0.05, 0.05), y + r.range(-0.05, 0.05), z + r.range(-0.05, 0.05)], i * 3);
    this.vel.set([r.range(-spread, spread), r.range(-spread, spread) + 0.25, -speed * r.range(0.6, 1.2)], i * 3);
    this.span[i] = r.range(0.45, 1.0);
    this.life[i] = this.span[i];
    const k = r();
    // gold, white-hot, and the odd cyan one
    const c = k < 0.55 ? [3.2, 2.0, 0.6] : k < 0.85 ? [3.0, 2.8, 2.2] : [0.6, 2.6, 3.0];
    this.tint.set(c, i * 3);
  }

  /** One puff of breath: slow, cold, gone in a second. */
  puff(p: THREE.Vector3, back: number): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX_SPARKS;
    const r = this.rng;
    this.pos.set([p.x + r.range(-0.04, 0.04), p.y, p.z], i * 3);
    this.vel.set([r.range(-0.3, 0.3), 1.2 + r.range(0, 0.5), -back * r.range(0.8, 1.1)], i * 3);
    this.life[i] = this.span[i] = r.range(0.5, 0.85);
    this.tint.set([0.34, 0.39, 0.46], i * 3);
  }

  update(dt: number, rate: number, sources: THREE.Vector3[], speed: number): void {
    this.carry += rate * dt;
    while (this.carry >= 1 && sources.length) {
      this.carry -= 1;
      const s = sources[Math.floor(this.rng() * sources.length)];
      this.emit(s.x, s.y, s.z, 5 + 9 * speed, 0.55);
    }
    for (let i = 0; i < MAX_SPARKS; i++) {
      if (this.life[i] <= 0) {
        this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 0;
        continue;
      }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.span[i]);
      const o = i * 3;
      this.vel[o + 1] -= 1.2 * dt;
      this.pos[o] += this.vel[o] * dt;
      this.pos[o + 1] += this.vel[o + 1] * dt;
      this.pos[o + 2] += this.vel[o + 2] * dt;
      const tw = k * k * (0.6 + 0.4 * Math.sin(this.life[i] * 40 + i));
      this.col[o] = this.tint[o] * tw;
      this.col[o + 1] = this.tint[o + 1] * tw;
      this.col[o + 2] = this.tint[o + 2] * tw;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }

  /** Fill the trail as if it had been running for a while (used for frozen showcase frames). */
  prewarm(rate: number, sources: THREE.Vector3[], speed: number): void {
    for (let i = 0; i < 40; i++) this.update(1 / 40, rate, sources, speed);
  }
}

let _runnerGlowGeo: THREE.BufferGeometry | null = null;
function runnerGlowGeometry(): THREE.BufferGeometry {
  if (_runnerGlowGeo) return _runnerGlowGeo;
  const RUN: [number, number][] = [[-1.6, 0.2], [-1.5, 0.07], [-1.25, 0.035], [-0.4, 0.035], [0.5, 0.035], [1.0, 0.05], [1.36, 0.2], [1.57, 0.5], [1.58, 0.82], [1.42, 1.02]];
  const parts = [-1, 1].map((s) =>
    paint(tube(RUN.map(([z, y]) => [s * 0.62, y, z] as V3), 0.075, { radial: 5, seg: 20, up: [1, 0, 0], sy: 0.75 }), { c: 0xffffff }, 0, undefined, false),
  );
  const g = new THREE.BufferGeometry();
  const count = parts.reduce((n, p) => n + p.attributes.position.count, 0);
  const pos = new Float32Array(count * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array as Float32Array, o);
    o += p.attributes.position.count * 3;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  _runnerGlowGeo = g;
  return g;
}

/** The joined geometry is made for this many animals (more only if somebody asks for more). */
const LONGEST = 9;

/**
 * The look of the whole team in as few draws as it goes: all animals are one mesh, their brass is one with the
 * sleigh's gold, their fairy lights with the sleigh's, and one body throws everybody's shadow (Santa's is his own:
 * he comes and goes). Takes over what it draws from the sleigh. Far away the light animals take the place of the good ones.
 */
function teamSkin(sleigh: SleighRig, deer: ReindeerRig[], led: boolean): THREE.Object3D {
  // the leader goes first, so that a team of any length is the front part of the longest one
  const order = led ? [deer[deer.length - 1], ...deer.slice(0, -1)] : deer;
  const max = Math.max(LONGEST, order.length);
  const kits = Array.from({ length: max }, (_, i) => (led ? (i === 0 ? 'lead' : LOOKS[(i - 1) % LOOKS.length]) : LOOKS[i % LOOKS.length]));
  const key = (part: string) => `team:${part}:${led ? 'led' : 'pairs'}:${max}`;
  const skeleton = lineUp([sleigh.meshes[0].skeleton, ...order.map((d) => d.skeleton)]);

  const parts = rigged('hero_deer').meshes;
  const of = (n: string) => parts.find((m) => m.name === n)!;
  const car = (n: string) => sleigh.meshes.find((m) => m.name === n)!;
  const first = sleigh.meshes[0].skeleton.bones.length, each = order[0].skeleton.bones.length;
  const onCar = (...names: string[]): Piece[] => names.map((n) => ({ mesh: car(n), bone: 0 }));
  const onDeer = (names: (kit: string) => string[]): Piece[] => kits.flatMap((k, i) => names(k).map((n) => ({ mesh: of(n), bone: first + i * each })));
  const n = order.length;

  const near = fuse(key('near'), ATLAS_ATTRS, () => onDeer((k) => ['coat', `kit_${k}`]));
  const far = fuse(key('far'), ATLAS_ATTRS, () => onDeer((k) => ['coat_far', `kit_${k}_far`]));
  const gold = fuse(key('gold'), PAINT_ATTRS, () => [...onCar('gold'), ...onDeer(() => ['gold'])]);
  const bulbs = fuse(key('bulbs'), PAINT_ATTRS, () => [...onCar('bulbs'), ...onDeer((k) => (k === 'b' ? ['bulbs_b'] : []))]);
  const solid = ['hull', 'gold', 'cloth', 'toys'];
  const nearShade = fuse(key('near-shade'), SHADOW_ATTRS, () => [...onCar(...solid), ...onDeer((k) => ['coat', `kit_${k}`, 'gold'])]);
  const farShade = fuse(key('far-shade'), SHADOW_ATTRS, () => [...onCar(...solid), ...onDeer((k) => ['coat_far', `kit_${k}_far`])]);

  const back = FIRST_Z - 1.2, tip = FIRST_Z + (Math.ceil(n / 2) - 1) * PAIR_GAP + 1.4, mid = (back + tip) / 2;
  const box = new THREE.Box3(new THREE.Vector3(-1.3, DEER_DROP, -1.7 - mid), new THREE.Vector3(1.3, 2.3, tip - mid));
  const hide = of('coat').material as THREE.Material;
  const mesh = (name: string, f: { geo: THREE.BufferGeometry; ends: number[] }, piece: number, m: THREE.Material, receive = true) =>
    skinned(name, front(f.geo, f.ends[piece]), m, skeleton, box, receive);
  const shade = (f: { geo: THREE.BufferGeometry; ends: number[] }, piece: number) => shadowBody(front(f.geo, f.ends[piece]), skeleton, box, true);
  const bright = car('bulbs').material as THREE.Material;
  const wound = kits.slice(0, n).filter((k) => k === 'b').length;

  for (const m of sleigh.meshes) m.castShadow = false;
  car('gold').removeFromParent();
  car('bulbs').removeFromParent();
  const skin = new NearFar(
    [mesh('team-deer', near, 2 * n - 1, hide), mesh('team-gold', gold, n, heroGold()), shade(nearShade, solid.length + 3 * n - 1)],
    [mesh('team-deer-far', far, 2 * n - 1, hide), mesh('team-gold-far', gold, 0, heroGold()), shade(farShade, solid.length + 2 * n - 1)],
    21 + (tip - back) / 2,
  );
  skin.add(mesh('team-bulbs', bulbs, wound, bright, false));
  skin.position.z = mid;
  return skin;
}

export function createSleighTeamRig(opts: { reindeer?: number; bad?: boolean; lights?: boolean } = {}): Animated<SleighTeamState> & {
  anchors: Record<string, THREE.Object3D>;
} {
  const root = new THREE.Group();
  root.name = 'sleigh-team';
  const count = Math.max(1, Math.round(opts.reindeer ?? 4));
  const lights = opts.lights ?? true;

  // ---- sleigh + santa lean together -------------------------------------------------------------
  const car = new THREE.Group();
  car.name = 'car';
  root.add(car);
  const sleigh = createSleighRig();
  car.add(sleigh.root);
  const santa = createSantaRig({ bad: opts.bad });
  santa.root.position.set(0, 0.45, SEAT_Z - 0.1);
  car.add(santa.root);

  const lanternAnchor = sleigh.anchors.lantern;
  let lanternLight: THREE.PointLight | null = null;
  if (lights) {
    lanternLight = new THREE.PointLight(0xffb45e, 3, 6, 2);
    lanternLight.position.set(0, 0.15, -0.35);
    lanternAnchor.add(lanternLight);
  }

  // ---- reindeer ---------------------------------------------------------------------------------
  const team = new THREE.Group();
  team.name = 'reindeer';
  root.add(team);
  const deer: { rig: ReindeerRig; x: number; z: number; row: number; slot: THREE.Group }[] = [];
  const pairs = Math.floor(count / 2);
  const lead = count % 2 === 1;
  for (let i = 0; i < count; i++) {
    const isLead = lead && i === count - 1;
    const row = isLead ? pairs : Math.floor(i / 2);
    const x = isLead ? 0 : i % 2 === 0 ? PAIR_X : -PAIR_X;
    const z = FIRST_Z + row * PAIR_GAP + (isLead && pairs > 0 ? 0.1 : 0);
    const rig = createReindeerRig({ rudolph: isLead, phase: (i * 0.37 + (i % 2) * 0.13) % 1, light: lights, look: LOOKS[i % LOOKS.length], bare: true });
    const slot = new THREE.Group();
    slot.position.set(x, DEER_DROP, z);
    slot.add(rig.root);
    team.add(slot);
    deer.push({ rig, x, z, row, slot });
  }

  root.add(teamSkin(sleigh, deer.map((d) => d.rig), lead));

  // ---- harness ----------------------------------------------------------------------------------
  const ropes: Rope[] = [];
  const paints: Paint[] = [];
  const REIN: Paint = { c: 0xa3202c, r: 0.5, e: 0.12 };
  const TRACE: Paint = { c: 0x7a4526, r: 0.6, e: 0.1 };
  const POLE: Paint = { c: 0x9a5a2e, r: 0.55, e: 0.12 };
  const rope = (a: THREE.Object3D, b: THREE.Object3D, p: Paint, radius: number, slack: number, flutter: number, flat = 0.3, bells = 0) => {
    ropes.push({ a, b, slack, radius, flutter, flat, bells, phase: ropes.length * 1.37 });
    paints.push(p);
  };
  // centre line from the sleigh's nose through a ring between each pair, out to the leader
  const nose = new THREE.Object3D();
  nose.position.set(0, 0.62, 1.42);
  car.add(nose);
  let prev: THREE.Object3D = nose;
  const rows = pairs + (lead ? 1 : 0);
  const reinL: THREE.Object3D[] = [santa.anchors.handL];
  const reinR: THREE.Object3D[] = [santa.anchors.handR];
  for (let r = 0; r < rows; r++) {
    const members = deer.filter((d) => d.row === r);
    if (members.length === 2) {
      const [l, rt] = members; // l is on +X
      const node = new THREE.Object3D();
      node.position.set(0, 0.98, 0.36);
      // the ring rides between the pair; hang it from the left animal's body so it bobs with the stride
      l.rig.anchors.hitchR.add(node);
      node.position.set(-(PAIR_X - HITCH), -0.06, 0);
      rope(prev, node, POLE, 0.034, 0.03, 0.01, 0.45, r === 0 ? 5 : 4);
      rope(node, l.rig.anchors.hitchR, TRACE, 0.026, 0.05, 0.0);
      rope(node, rt.rig.anchors.hitchL, TRACE, 0.026, 0.05, 0.0);
      prev = node;
      reinL.push(l.rig.anchors.collar);
      reinR.push(rt.rig.anchors.collar);
    } else {
      const d = members[0];
      const front = new THREE.Object3D();
      d.rig.anchors.hitchL.add(front);
      front.position.set(-HITCH, -0.1, 0.12);
      rope(prev, front, POLE, 0.034, 0.03, 0.01, 0.45, 4);
      reinL.push(d.rig.anchors.collar);
      reinR.push(d.rig.anchors.collar);
    }
  }
  // the last of the line feels it in the mouth
  const last = deer.filter((d) => d.row === rows - 1);
  reinL.push(last[0].rig.anchors.bitL);
  reinR.push(last[last.length - 1].rig.anchors.bitR);
  for (const chain of [reinL, reinR]) {
    for (let i = 0; i < chain.length - 1; i++) rope(chain[i], chain[i + 1], REIN, i === 0 ? 0.027 : 0.023, i === 0 ? 0.075 : 0.05, i === 0 ? 0.03 : 0.015);
  }
  const harness = new Ropes(ropes, paints, root);
  root.add(harness.mesh);
  if (harness.bells) root.add(harness.bells);

  // ---- boost magic ------------------------------------------------------------------------------
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const glow = new THREE.Mesh(runnerGlowGeometry(), glowMat);
  glow.visible = false;
  glow.name = 'runner-glow';
  car.add(glow);
  const sparks = new Sparks();
  root.add(sparks.points);
  const sources: THREE.Vector3[] = [];
  const srcObjs: THREE.Object3D[] = [sleigh.anchors.runnerL, sleigh.anchors.runnerR];
  for (const o of srcObjs) sources.push(new THREE.Vector3());
  const hoofSources = deer.map((d) => new THREE.Vector3(d.x, DEER_DROP + 0.25, d.z - 0.4));
  const inv = new THREE.Matrix4();
  const mouth = new THREE.Vector3();
  const puffRng = createRng(7);

  // ---- anchors ----------------------------------------------------------------------------------
  const mk = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const anchors: Record<string, THREE.Object3D> = {
    drop: sleigh.anchors.drop,
    fpCamera: mk(car, 0, 1.84, SEAT_Z + 0.36),
    sack: sleigh.anchors.sack,
    lantern: lanternAnchor,
    lanternL: sleigh.anchors.lanternL,
    lanternR: sleigh.anchors.lanternR,
    santa: santa.root,
    santaHead: santa.anchors.head,
    lead: deer[deer.length - 1].rig.anchors.nose,
  };

  let boost = 0;
  let bank = 0;
  let pitch = 0;
  let speed = 0;
  let started = false;
  let lastT = 0;
  const deerState = { gait: 'gallop' as const, speed: 0 };
  const santaState = { pose: 'sit' as const };
  let lastThrow: number | undefined;
  let throwStart = -1;

  function update(dtIn: number, t: number, s: SleighTeamState): void {
    const st = s ?? { speed: 0.6, bank: 0, pitch: 0, boost: false };
    const dt = started ? Math.max(dtIn, 0) : 0;
    const snap = !started;
    const tb = clamp01(st.speed), tk = Math.max(-1, Math.min(1, st.bank)), tp = Math.max(-1, Math.min(1, st.pitch));
    speed = snap ? tb : damp(speed, tb, 4, dt);
    bank = snap ? tk : damp(bank, tk, 5, dt);
    pitch = snap ? tp : damp(pitch, tp, 5, dt);
    boost = snap ? (st.boost ? 1 : 0) : damp(boost, st.boost ? 1 : 0, st.boost ? 9 : 3.5, dt);
    const frozen = started && dtIn === 0 && t === lastT;
    lastT = t;

    // the car leans a little into the turn and with the climb, and shudders at speed
    const shake = speed * 0.006 + boost * 0.01;
    car.rotation.set(-pitch * 0.06 + shake * Math.sin(t * 23), 0, bank * 0.1 + shake * Math.sin(t * 19 + 1));
    car.position.y = 0.03 * Math.sin(t * 1.9) + shake * 0.8 * Math.sin(t * 31);

    sleigh.extras.swing = bank * 0.8;
    sleigh.extras.surge = -pitch * 0.5 - boost * 0.35;
    sleigh.extras.rattle = 0.25 + 0.75 * speed + 0.5 * boost;
    sleigh.update(dt, t);

    santa.extras.wind = clamp01(0.25 + 0.6 * speed + 0.35 * boost);
    santa.extras.lean = bank;
    santa.extras.drive = boost;
    if (st.throw !== undefined && st.throw !== lastThrow) {
      if (lastThrow !== undefined && started) throwStart = t;
      lastThrow = st.throw;
    }
    santa.extras.throwT = throwStart >= 0 ? t - throwStart : -1;
    if (throwStart >= 0 && t - throwStart > SEATED_THROW_SEC) throwStart = -1;
    santa.update(dt, t, santaState);

    // the team strings out into the turn and up into the climb, each animal on its own stride
    deerState.speed = clamp01(speed * 0.85 + boost * 0.4);
    for (const d of deer) {
      const k = d.row + 1;
      const zf = d.z - 1.4; // distance ahead of the sleigh's nose
      const wob = 0.05 * Math.sin(t * 1.3 + d.z * 0.9 + d.x * 2);
      d.slot.position.set(d.x - bank * 0.045 * zf * (1 + 0.12 * k), DEER_DROP + pitch * 0.07 * zf + wob, d.z + boost * 0.12 * k);
      d.slot.rotation.set(-pitch * 0.13, -bank * 0.11 * (0.6 + 0.25 * k), bank * 0.16);
      d.rig.update(dt, t, deerState);
    }
    harness.update(t, clamp01(0.3 + 0.7 * speed));

    // lantern flicker
    if (lanternLight) lanternLight.intensity = 3 * (0.9 + 0.07 * Math.sin(t * 11) + 0.05 * Math.sin(t * 27.3));

    // boost: glowing runners and a sparkle trail off the runners and hooves
    glow.visible = boost > 0.01;
    if (glow.visible) {
      const pulse = 0.8 + 0.2 * Math.sin(t * 18);
      glowMat.opacity = boost * 0.9 * pulse;
      glowMat.color.setRGB(2.6, 1.7, 0.55);
    }
    root.updateWorldMatrix(true, false);
    inv.copy(root.matrixWorld).invert();
    for (let i = 0; i < srcObjs.length; i++) {
      srcObjs[i].updateWorldMatrix(true, false);
      sources[i].setFromMatrixPosition(srcObjs[i].matrixWorld).applyMatrix4(inv);
    }
    if (dt > 0) {
      for (const d of deer) {
        const v = d.rig.vents[0];
        if (!v.on || puffRng() > dt * 14) continue;
        v.at.updateWorldMatrix(true, false);
        sparks.puff(mouth.setFromMatrixPosition(v.at.matrixWorld).applyMatrix4(inv), 2 + 7 * speed);
      }
    }
    const rate = boost * 240 + speed * 14;
    const all = boost > 0.3 ? [...sources, ...sources, ...hoofSources.map((h, i) => h.set(deer[i].slot.position.x, deer[i].slot.position.y + 0.2, deer[i].slot.position.z - 0.45))] : sources;
    if (snap || frozen) {
      if (snap) sparks.prewarm(rate, all, speed);
    } else sparks.update(dt, rate, all, speed);
    started = true;
  }

  update(0, 0, { speed: 0.6, bank: 0, pitch: 0, boost: false });
  started = false;
  root.updateMatrixWorld(true);
  return { root, update, anchors };
}
