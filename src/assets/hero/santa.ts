/**
 * Santa: a big tired boss. A sculpted, baked model (art/hero_santa.py -> hero_santa.glb): one skinned
 * body with a painted atlas, plus the Bad Santa kit (second colourway, sunglasses, cigar, chain).
 * Faces +Z, his left is +X. Origin on the ground between his boots.
 *
 * Bones (same joints as ever, so every pose and anchor still fits): root, hips, spine, chest, head,
 * beard, hat1, hat2, pom, arm/fore/hand L R, leg/shin/foot L R. New: belly, lidL/R, browL/R,
 * stacheL/R, cigar.
 */
import * as THREE from 'three';
import type { Animated } from '../../core/model';
import { rigged } from '../../models';
import { damp, lerp, smoothstep } from './kit';
import { Lag, Motion, anchorOn, blink, lift, meshOf } from './rig';

export interface SantaState {
  /**
   * `run` is a committed jog, `carry` stands holding a stack against the chest (see anchor `carry`),
   * `carryRun` is the jog with the stack. `throw` is a standing one-shot that restarts whenever the
   * pose changes to it: release at THROW_RELEASE_SEC, over by about 0.6 s (it repeats every
   * THROW_CYCLE_SEC while held).
   */
  pose: 'idle' | 'walk' | 'sit' | 'wave' | 'throw' | 'run' | 'carry' | 'carryRun';
  /** Cadence of `run` / `carryRun`: 1 = normal, 0.6 = trudging, 1.4 = sprint. Changing it never jumps the stride. */
  speed?: number;
  /**
   * Seconds since a snowball throw started, or negative / undefined for none. Layers the throwing
   * arm (same timing as the `throw` pose) over whatever the body is doing, so he can throw on the run.
   */
  throwT?: number;
}

/** Standing throw: the hand lets go this long after the pose (or `throwT`) starts. */
export const THROW_RELEASE_SEC = 0.18;
/** Standing throw: the whole move repeats this often while the pose is held. */
export const THROW_CYCLE_SEC = 0.9;
/** Stride phase speed of `run` at speed 1, radians per second (one full left + right cycle = 2π). */
export const RUN_CADENCE = 9.2;

/** Extra knobs the sleigh team drives. Not part of the public state. */
export interface SantaExtras {
  /** 0..1 how hard the wind pulls the hat and beard back. */
  wind: number;
  /** -1..1 lean into a turn (seated). */
  lean: number;
  /** 0..1 extra reins shake. */
  drive: number;
  /**
   * Seconds since a seated throw started (a gift over the side, or a lump of coal), or a negative
   * number for none. Only the upper body moves, so it layers over any pose (the sleigh uses 'sit').
   */
  throwT?: number;
}

/** How long the seated throw overlay lasts. */
export const SEATED_THROW_SEC = 0.85;

export type SantaRig = Animated<SantaState> & { extras: SantaExtras; anchors: Record<string, THREE.Object3D> };

// ---- animation ----------------------------------------------------------------------------------
const CH = [
  'hips_px', 'hips_py', 'hips_pz', 'hips_rx', 'hips_ry', 'hips_rz', 'spine_rx', 'spine_ry', 'spine_rz', 'chest_rx', 'chest_ry', 'chest_rz',
  'head_rx', 'head_ry', 'head_rz',
  'armL_rx', 'armL_ry', 'armL_rz', 'foreL_rx', 'foreL_ry', 'foreL_rz', 'handL_rx', 'handL_rz',
  'armR_rx', 'armR_ry', 'armR_rz', 'foreR_rx', 'foreR_ry', 'foreR_rz', 'handR_rx', 'handR_rz',
  'legL_rx', 'legL_rz', 'shinL_rx', 'footL_rx', 'legR_rx', 'legR_rz', 'shinR_rx', 'footR_rx',
  // face: lids 0 = his usual half-mast, 1 = shut, negative = wide; brows up / frown; moustache lift
  'lids', 'brow_up', 'brow_frown', 'stache',
] as const;
type Ch = (typeof CH)[number];
type Pose = Record<Ch, number>;
const blank = (): Pose => Object.fromEntries(CH.map((c) => [c, 0])) as Pose;
const POSES = ['idle', 'walk', 'sit', 'wave', 'throw', 'run', 'carry', 'carryRun'] as const;

/** Piecewise smooth keyframes over a 0..1 phase. */
function keys(ph: number, k: [number, number][]): number {
  if (ph <= k[0][0]) return k[0][1];
  for (let i = 0; i < k.length - 1; i++) {
    if (ph <= k[i + 1][0]) return lerp(k[i][1], k[i + 1][1], smoothstep(k[i][0], k[i + 1][0], ph));
  }
  return k[k.length - 1][1];
}
/** 0..1 window: in over `a..b`, out over `c..d`. */
const win = (x: number, a: number, b: number, c: number, d: number) => smoothstep(a, b, x) * (1 - smoothstep(c, d, x));

function relaxedArms(p: Pose, t: number, bad: boolean) {
  // heavy arms hanging off heavy shoulders; the bad one carries them wide, like he owns the street
  const wide = bad ? 0.2 : 0.1;
  p.armL_rz = wide;
  p.armR_rz = -wide;
  p.armL_rx = -0.06 + 0.02 * Math.sin(t * 1.3);
  p.armR_rx = -0.06 + 0.02 * Math.sin(t * 1.3 + 1);
  p.foreL_rx = -0.22;
  p.foreR_rx = -0.22;
  p.foreL_rz = -0.12;
  p.foreR_rz = 0.12;
}

/** Arms out in front, forearms level, holding the bottom of a stack against the belly. */
function carryArms(p: Pose, jog: number) {
  // nearly straight, reaching under the bottom box, mitts clamped on its sides
  p.armL_rx = -1.0 + 0.04 * jog;
  p.armR_rx = -1.0 + 0.04 * jog;
  p.armL_rz = -0.4;
  p.armR_rz = 0.4;
  p.foreL_rx = -0.22 - 0.05 * jog;
  p.foreR_rx = -0.22 - 0.05 * jog;
  p.foreL_rz = -0.04;
  p.foreR_rz = 0.04;
}

/** The jog's legs, hips and bounce. `g` is the stride phase, `k` scales how hard he commits. */
function jogLegs(p: Pose, g: number, k: number) {
  const s = Math.sin(g), c = Math.cos(g);
  // lowest as a boot lands and the weight comes down, highest mid-flight
  p.hips_py = -0.035 - 0.05 * k * Math.cos(g * 2 - 0.5);
  p.hips_px = -0.022 * k * c;
  p.hips_ry = 0.13 * k * s;
  p.hips_rz = 0.075 * k * c;
  // left leg forward when s > 0
  p.legL_rx = -0.82 * k * s - 0.22;
  p.legR_rx = 0.82 * k * s - 0.22;
  p.legL_rz = 0.07;
  p.legR_rz = -0.07;
  // heels kick up behind as each leg swings through: the soles flash at the camera
  p.shinL_rx = 0.3 + 1.45 * k * Math.pow(Math.max(0, c), 1.3);
  p.shinR_rx = 0.3 + 1.45 * k * Math.pow(Math.max(0, -c), 1.3);
  p.footL_rx = -(p.legL_rx + p.shinL_rx) * 0.5 - 0.2 * Math.max(0, s) + 0.35 * Math.max(0, c);
  p.footR_rx = -(p.legR_rx + p.shinR_rx) * 0.5 - 0.2 * Math.max(0, -s) + 0.35 * Math.max(0, -c);
}

/** Time since the standing throw began, wrapped so it repeats while held. */
const throwU = (lt: number) => (lt < 0 ? 0 : lt % THROW_CYCLE_SEC);
/**
 * Right arm, twist and lean of the standing throw at `u` seconds in. Release at 0.18 s.
 * A real wind-up in the time there is: the whole trunk coils back over the right hip with the off
 * arm pointing at the target, then everything unwinds at once and the arm ends across the body.
 */
function throwUpper(p: Pose, u: number) {
  p.spine_rx = keys(u, [[0, 0.07], [0.11, -0.3], [0.18, 0.16], [0.3, 0.46], [0.5, 0.22], [0.68, 0.07]]);
  p.chest_ry = keys(u, [[0, 0], [0.11, -0.95], [0.18, 0.2], [0.3, 0.8], [0.5, 0.34], [0.68, 0]]);
  p.chest_rz = keys(u, [[0, 0], [0.11, -0.16], [0.3, 0.18], [0.68, 0]]);
  p.hips_ry = keys(u, [[0, 0], [0.11, -0.34], [0.2, 0.26], [0.4, 0.14], [0.68, 0]]);
  p.head_ry = -p.chest_ry * 0.62;
  p.head_rx = keys(u, [[0, 0.04], [0.11, -0.2], [0.3, -0.06], [0.68, 0.04]]);
  // cocked: elbow out to the side, mitt up behind the hat. Then whipped over the top and all the way down
  p.armR_rx = keys(u, [[0, -0.06], [0.11, -2.25], [0.18, -2.35], [0.3, -0.6], [0.42, 0.34], [0.68, -0.06]]);
  p.armR_rz = keys(u, [[0, -0.1], [0.11, -1.45], [0.18, -0.4], [0.3, 0.36], [0.5, 0.16], [0.68, -0.1]]);
  p.foreR_rx = keys(u, [[0, -0.22], [0.11, -1.85], [0.18, -0.12], [0.3, -0.06], [0.5, -0.4], [0.68, -0.22]]);
  p.foreR_rz = 0.12;
  p.handR_rx = keys(u, [[0, 0], [0.11, 0.6], [0.18, -0.7], [0.34, -0.25], [0.68, 0]]);
  // the off arm points at the target, then swings out wide and back for balance: the bit you see from behind
  p.armL_rx = keys(u, [[0, -0.06], [0.11, -1.25], [0.2, 0.2], [0.34, 0.7], [0.68, -0.06]]);
  p.armL_rz = keys(u, [[0, 0.1], [0.11, 0.5], [0.2, 0.95], [0.34, 0.6], [0.68, 0.1]]);
  p.foreL_rx = keys(u, [[0, -0.22], [0.11, -0.3], [0.3, -0.5], [0.68, -0.22]]);
  // he means it: eyes wide for the wind-up, a scowl through the release
  p.lids = keys(u, [[0, 0], [0.08, -0.7], [0.3, -0.3], [0.68, 0]]);
  p.brow_frown = keys(u, [[0, 0], [0.12, 1], [0.4, 0.8], [0.68, 0]]);
  p.stache = keys(u, [[0, 0], [0.14, 0.9], [0.4, 0.3], [0.68, 0]]);
}
const THROW_CH: Ch[] = ['armR_rx', 'armR_rz', 'foreR_rx', 'foreR_rz', 'handR_rx', 'lids', 'brow_frown', 'stache'];

/** Arm angles that put the mitt where it is wanted, solved against the skeleton's own lengths. */
const REACH = {
  watch: [-0.95, -0.24, -0.32, -0.34, 0.03, -0.72],
  scratch: [-0.8, -0.22, -0.19, -1.05, -0.06, -1.02],
  cigar: [-1.19, -0.16, -0.46, -0.7, -0.06, -0.95],
  belt: [-0.42, -0.22, 0.05, -0.5, -0.1, -0.83],
} as const;

/**
 * The little business of a man who has been standing here too long. `lt` = seconds in the pose.
 * Normal: checks his watch, stretches his back, scratches under the beard.
 * Bad: hitches the belt, rolls the neck, draws on the cigar.
 */
function business(p: Pose, lt: number, bad: boolean) {
  const u = lt % 21;
  const mix = (c: Ch, v: number, w: number) => (p[c] = lerp(p[c], v, w));
  // one arm to a solved reach: [arm x y z, forearm x y z] for his left, mirrored for the right
  const reach = (s: 'L' | 'R', q: readonly number[], w: number) => {
    const k = s === 'L' ? 1 : -1;
    mix(`arm${s}_rx`, q[0], w); mix(`arm${s}_ry`, q[1] * k, w); mix(`arm${s}_rz`, q[2] * k, w);
    mix(`fore${s}_rx`, q[3], w); mix(`fore${s}_ry`, q[4] * k, w); mix(`fore${s}_rz`, q[5] * k, w);
  };
  // 3.2 .. 6.6 s
  let w = win(u, 3.2, 3.9, 5.9, 6.6);
  if (w > 0) {
    if (!bad) {
      // the watch: left forearm up across the belly, head down, a small disappointed shake
      reach('L', REACH.watch, w); mix('handL_rx', -0.2, w);
      mix('head_rx', 0.2, w); mix('head_ry', 0.2 + 0.07 * Math.sin((u - 4.6) * 9) * win(u, 4.6, 4.8, 5.5, 5.8), w); mix('head_rz', -0.05, w);
      mix('spine_rx', 0.07, w); mix('brow_up', 0.5 * win(u, 4.0, 4.3, 5.6, 5.9), w); mix('lids', -0.25, w);
    } else {
      // both thumbs in the belt, a hitch up, hips forward
      const hitch = win(u, 4.1, 4.35, 4.6, 5.0);
      for (const s of ['L', 'R'] as const) {
        reach(s, REACH.belt, w);
        p[`fore${s}_rx`] -= 0.22 * hitch * w;
      }
      mix('hips_pz', 0.035 + 0.02 * hitch, w); mix('spine_rx', -0.1, w); mix('chest_rx', -0.08, w); mix('head_rx', -0.14, w);
      p.hips_py += 0.02 * hitch * w;
    }
  }
  // 9.6 .. 13.4 s
  w = win(u, 9.6, 10.4, 12.6, 13.4);
  if (w > 0) {
    if (!bad) {
      // the back: fists into the small of it, belly out, face to the sky, then the slump comes back
      const arch = win(u, 10.2, 11.0, 12.2, 12.9);
      for (const s of ['L', 'R'] as const) {
        const k = s === 'L' ? 1 : -1;
        mix(`arm${s}_rx`, 0.5, w); mix(`arm${s}_rz`, 0.5 * k, w); mix(`fore${s}_rx`, -1.5, w); mix(`fore${s}_rz`, -0.5 * k, w);
      }
      mix('spine_rx', -0.2 * arch + 0.05, w); mix('chest_rx', -0.16 * arch, w); mix('hips_pz', 0.05 * arch, w);
      mix('head_rx', -0.34 * arch, w); mix('head_ry', 0, w); mix('lids', 0.75 * arch, w); mix('brow_up', 0.6 * arch, w); mix('stache', 0.5 * arch, w);
    } else {
      // the neck: slow roll, one way then the other
      const r = Math.sin((u - 9.6) / 3.8 * Math.PI * 2);
      mix('head_rz', 0.34 * r, w); mix('head_rx', -0.1 + 0.12 * Math.abs(r), w); mix('head_ry', 0.1 * r, w);
      mix('chest_rz', 0.04 * r, w); mix('lids', 0.6, w);
    }
  }
  // 16.4 .. 19.4 s
  w = win(u, 16.4, 17.0, 18.8, 19.4);
  if (w > 0) {
    const scr = Math.sin(u * 17);
    // right mitt up under the beard (bad: to the cigar), scratching
    reach('R', bad ? REACH.cigar : REACH.scratch, w);
    if (!bad) p.foreR_rx += 0.07 * scr * w;
    mix('handR_rx', bad ? 0 : 0.2 * scr, w);
    mix('head_rz', bad ? 0.05 : 0.1 + 0.015 * scr, w); mix('head_rx', bad ? -0.12 : -0.08, w); mix('head_ry', -0.12, w);
    mix('lids', bad ? 0.3 : 0.45, w); mix('stache', 0.4 + 0.3 * scr, w);
  }
}

const poseFns: Record<(typeof POSES)[number], (p: Pose, t: number, lt: number, g: number, bad: boolean) => void> = {
  idle(p, t, lt, _g, bad) {
    relaxedArms(p, t, bad);
    const sway = Math.sin(t * 0.7);
    const br = Math.sin(t * 1.5);
    p.hips_rz = 0.018 * sway;
    p.hips_px = 0.012 * sway;
    p.hips_py = -0.006 + 0.004 * br;
    p.spine_rx = 0.07 + 0.014 * br; // tired slouch
    p.spine_rz = -0.012 * sway;
    p.chest_rx = 0.05 - 0.012 * br;
    p.head_rx = 0.04 + 0.03 * Math.sin(t * 0.5 + 1) + 0.01 * br;
    p.head_ry = 0.14 * Math.sin(t * 0.33);
    p.head_rz = 0.02 * Math.sin(t * 0.41);
    p.legL_rz = 0.05;
    p.legR_rz = -0.05;
    // eyes drift shut, he catches himself
    const nod = (t % 14.5) / 14.5;
    p.lids = 0.55 * smoothstep(0.55, 0.93, nod) * (1 - smoothstep(0.95, 0.97, nod));
    p.head_rx += 0.1 * smoothstep(0.7, 0.94, nod) * (1 - smoothstep(0.95, 0.99, nod));
    p.brow_up = 0.5 * win(nod, 0.95, 0.97, 0.99, 1.0);
    if (bad) {
      // chest out, chin up, weight on one hip
      p.hips_rz = 0.05 + 0.02 * sway;
      p.hips_px = 0.03;
      p.spine_rz = -0.04;
      p.spine_rx = -0.03 + 0.012 * br;
      p.chest_rx = -0.05;
      p.head_rx = -0.1 + 0.03 * Math.sin(t * 0.5 + 1);
      p.head_rz = -0.05;
      p.legL_rz = 0.1;
      p.legR_rz = -0.08;
      p.legR_rx = -0.1;
      p.shinR_rx = 0.14;
      p.lids = 0;
      p.brow_frown = 0.7;
    }
    business(p, lt, bad);
  },
  walk(p, t, _lt, _g, bad) {
    const ph = t * 5.4;
    const s = Math.sin(ph), c = Math.cos(ph);
    // a heavy man: he drops onto each boot and rolls over it
    p.hips_py = -0.016 + 0.03 * Math.cos(ph * 2 - 0.35);
    p.hips_px = -0.03 * c;
    p.hips_ry = 0.12 * s;
    p.hips_rz = 0.06 * c;
    p.spine_rx = 0.13 + 0.02 * Math.cos(ph * 2 - 1.2);
    p.spine_rz = -0.075 * c;
    p.chest_ry = -0.22 * s;
    p.chest_rx = 0.04;
    p.head_ry = 0.12 * s;
    p.head_rz = 0.035 * c;
    p.head_rx = 0.03 + 0.03 * Math.cos(ph * 2 - 1.6);
    // left leg forward when s > 0
    p.legL_rx = -0.52 * s - 0.05;
    p.legR_rx = 0.52 * s - 0.05;
    p.legL_rz = 0.07;
    p.legR_rz = -0.07;
    p.shinL_rx = 0.12 + 0.95 * Math.pow(Math.max(0, c), 1.5);
    p.shinR_rx = 0.12 + 0.95 * Math.pow(Math.max(0, -c), 1.5);
    p.footL_rx = -(p.legL_rx + p.shinL_rx) * 0.55 - 0.14 * Math.max(0, s);
    p.footR_rx = -(p.legR_rx + p.shinR_rx) * 0.55 - 0.14 * Math.max(0, -s);
    p.armL_rx = 0.5 * s - 0.05;
    p.armR_rx = -0.5 * s - 0.05;
    p.armL_rz = 0.17;
    p.armR_rz = -0.17;
    p.foreL_rx = -0.35 - 0.28 * Math.max(0, -s);
    p.foreR_rx = -0.35 - 0.28 * Math.max(0, s);
    p.foreL_rz = -0.1;
    p.foreR_rz = 0.1;
    if (bad) {
      // the roll: shoulders dip into each step, chin up, arms carried wide
      p.chest_rz = 0.1 * c;
      p.chest_rx = -0.05;
      p.spine_rx = 0.02;
      p.hips_ry = 0.2 * s;
      p.head_rx = -0.1 + 0.04 * Math.cos(ph * 2 - 1.6);
      p.head_rz = -0.07 * c;
      p.armL_rz = 0.34;
      p.armR_rz = -0.34;
      p.armL_rx = 0.36 * s - 0.05;
      p.armR_rx = -0.36 * s - 0.05;
      p.brow_frown = 0.7;
    }
  },
  sit(p, t) {
    p.hips_py = -0.33;
    p.hips_rx = -0.06;
    p.spine_rx = 0.1 + 0.01 * Math.sin(t * 1.4);
    p.chest_rx = 0.06;
    p.head_rx = -0.1 + 0.015 * Math.sin(t * 0.9);
    p.head_ry = 0.05 * Math.sin(t * 0.37);
    p.legL_rx = -1.5;
    p.legR_rx = -1.5;
    p.legL_rz = 0.2;
    p.legR_rz = -0.2;
    p.shinL_rx = 1.42;
    p.shinR_rx = 1.42;
    p.footL_rx = 0.1;
    p.footR_rx = 0.1;
    const sh = 0.03 * Math.sin(t * 2.3);
    p.armL_rx = -0.72 + sh;
    p.armR_rx = -0.72 - sh;
    p.armL_rz = 0.08;
    p.armR_rz = -0.08;
    p.foreL_rx = -0.95 - sh;
    p.foreR_rx = -0.95 + sh;
    p.foreL_rz = -0.32;
    p.foreR_rz = 0.32;
    p.handL_rx = -0.2;
    p.handR_rx = -0.2;
    p.lids = -0.2;
  },
  wave(p, t, _lt, _g, bad) {
    poseFns.idle(p, t, 0, 0, bad);
    const w = Math.sin(t * 7.5);
    p.armR_rx = -0.25;
    p.armR_rz = -2.25;
    p.foreR_rx = -0.2;
    p.foreR_rz = -0.55 + 0.42 * w;
    p.handR_rz = 0.25 * w;
    p.chest_rz = 0.07;
    p.spine_rz += 0.04;
    p.head_rz = -0.1;
    p.head_ry = -0.05;
    p.head_rx = -0.06;
    p.lids = -0.5;
    p.brow_up = 0.8;
    p.brow_frown = 0;
    p.stache = 0.6 + 0.2 * Math.sin(t * 3.7);
  },
  throw(p, _t, lt, _g, bad) {
    relaxedArms(p, lt, bad);
    const u = throwU(lt);
    throwUpper(p, u);
    // step into it: weight back onto the right boot, then the left one plants and he follows through
    p.legL_rz = 0.09;
    p.legR_rz = -0.09;
    p.legL_rx = keys(u, [[0, 0], [0.11, -0.42], [0.2, -0.4], [0.5, -0.2], [0.68, 0]]);
    p.shinL_rx = keys(u, [[0, 0], [0.11, 0.7], [0.2, 0.2], [0.68, 0]]);
    p.legR_rx = keys(u, [[0, 0], [0.11, 0.06], [0.26, 0.42], [0.5, 0.16], [0.68, 0]]);
    p.shinR_rx = keys(u, [[0, 0], [0.11, 0.16], [0.28, 0.5], [0.68, 0]]);
    p.footR_rx = keys(u, [[0, 0], [0.26, 0.4], [0.68, 0]]);
    p.hips_py = keys(u, [[0, 0], [0.11, -0.045], [0.2, 0.0], [0.3, -0.07], [0.68, 0]]);
    p.hips_pz = keys(u, [[0, 0], [0.11, -0.09], [0.28, 0.13], [0.68, 0]]);
    p.hips_px = keys(u, [[0, 0], [0.11, -0.03], [0.28, 0.03], [0.68, 0]]);
  },
  run(p, _t, _lt, g) {
    const s = Math.sin(g);
    jogLegs(p, g, 1);
    p.hips_rx = 0.06;
    p.spine_rx = 0.25 + 0.03 * Math.cos(g * 2);
    p.spine_rz = -0.085 * Math.cos(g);
    p.chest_rx = 0.07;
    p.chest_ry = -0.32 * s;
    p.head_rx = -0.2 + 0.05 * Math.cos(g * 2 - 0.9);
    p.head_ry = 0.14 * s;
    p.head_rz = 0.04 * Math.cos(g);
    // elbows out and pumping: the silhouette from behind
    p.armL_rx = 1.0 * s - 0.1;
    p.armR_rx = -1.0 * s - 0.1;
    p.armL_rz = 0.42;
    p.armR_rz = -0.42;
    p.foreL_rx = -1.45 - 0.35 * Math.max(0, -s);
    p.foreR_rx = -1.45 - 0.35 * Math.max(0, s);
    p.foreL_rz = -0.3;
    p.foreR_rz = 0.3;
    // not built for this: eyes wide, puffing through the moustache
    p.lids = -0.6;
    p.brow_up = 0.6;
    p.stache = 0.5 + 0.5 * Math.sin(g * 2);
  },
  carry(p, t, _lt, _g, bad) {
    carryArms(p, 0);
    const sway = Math.sin(t * 0.7);
    p.hips_rz = 0.016 * sway;
    p.hips_py = -0.012 + 0.004 * Math.sin(t * 1.5);
    // leaning back a touch against the weight, craning to see round the stack
    p.spine_rx = -0.05 + 0.01 * Math.sin(t * 1.5);
    p.spine_rz = -0.012 * sway;
    p.chest_rx = -0.04;
    p.head_rx = -0.1;
    p.head_ry = 0.34 * Math.sin(t * 0.45);
    p.head_rz = 0.1 * Math.sin(t * 0.45);
    p.legL_rz = 0.09;
    p.legR_rz = -0.09;
    p.brow_up = bad ? 0 : 0.4;
    p.brow_frown = bad ? 0.7 : 0;
  },
  carryRun(p, _t, _lt, g) {
    const s = Math.sin(g);
    jogLegs(p, g, 0.85);
    carryArms(p, Math.cos(g * 2 - 0.8));
    p.hips_ry *= 0.5;
    p.hips_rx = 0.03;
    p.spine_rx = 0.07 + 0.025 * Math.cos(g * 2);
    p.spine_ry = -p.hips_ry;
    p.spine_rz = -0.07 * Math.cos(g);
    p.chest_rx = -0.03;
    p.head_rx = -0.14 + 0.04 * Math.cos(g * 2 - 0.9);
    p.head_ry = 0.22 + 0.06 * s;
    p.head_rz = 0.1;
    p.lids = -0.5;
    p.brow_up = 0.5;
    p.stache = 0.4 + 0.4 * Math.sin(g * 2);
  },
};

/** Rest position of the `carry` anchor. */
const CARRY_X = 0, CARRY_Y = 1.08, CARRY_Z = 0.7;
/** Height of the spine joint the upper body leans about. */
const LEAN_PIVOT_Y = 1.0;
/** Lid bone turn (radians about X) that shuts the eye from his usual half-mast. */
const LID_SHUT = 0.62;

export function createSantaRig(opts: { bad?: boolean } = {}): SantaRig {
  const bad = !!opts.bad;
  const r = rigged('hero_santa');
  const root = new THREE.Group();
  root.name = bad ? 'santa-bad' : 'santa';
  root.add(r.root);

  // one file, two looks: the Bad Santa colourway rides along on a carrier mesh that is never drawn
  const body = meshOf(r, 'body')!;
  const carrier = meshOf(r, 'tex_bad');
  if (bad && carrier) body.material = carrier.material;
  carrier?.removeFromParent();
  const cloth = body.material as THREE.MeshStandardMaterial;
  lift(cloth, 0.2);
  cloth.normalScale.set(0.6, 0.6); // the fur is baked from fat tufts: at full strength it looks like gravel
  const gear = meshOf(r, 'gear');
  if (gear) gear.castShadow = false; // shades, cigar and chain: the body's shadow is enough
  if (!bad) {
    gear?.removeFromParent();
    meshOf(r, 'ember')?.removeFromParent();
  }

  const anchors = {
    handL: anchorOn(r, 'handL', 0.575, 0.79, 0.07),
    handR: anchorOn(r, 'handR', -0.575, 0.79, 0.07),
    eyes: anchorOn(r, 'head', 0, 1.662, 0.2, 'eyes'),
    head: anchorOn(r, 'head', 0, 1.62, 0.03),
    /**
     * Bottom centre of a carried stack: on his forearms, against the belly. Stays upright and
     * faces +Z; in `carry` / `carryRun` it rides the body's bounce and lean.
     */
    carry: new THREE.Object3D(),
  };
  anchors.carry.position.set(CARRY_X, CARRY_Y, CARRY_Z);
  root.add(anchors.carry);

  const B = r.bones;
  const targets = CH.map((c) => {
    const [bone, prop] = c.split('_');
    const b = B[bone];
    return b && prop ? { bone: b, prop, rest: r.rest[bone] } : null;
  });
  const weights = POSES.map(() => 0);
  const scratch = blank();
  const acc = blank();
  let started = false;
  let lastPose: SantaState['pose'] = 'idle';
  let poseStart = 0;
  let lastT = 0;
  /** Stride phase of the jog, advanced by dt * cadence * speed so speed changes never pop. */
  let gait = 0;
  const RUN_I = POSES.indexOf('run'), CARRY_I = POSES.indexOf('carry'), CARRYRUN_I = POSES.indexOf('carryRun');
  const extras: SantaExtras = { wind: 0, lean: 0, drive: 0 };
  const { hat1, hat2, pom, beard, spine, chest, belly, lidL, lidR, browL, browR, stacheL, stacheR, cigar } = B;
  const rest = r.rest;
  // things that lag behind the body when it starts, stops, lands or turns
  const motion = new Motion();
  const bellyY = new Lag(150, 9, 0.06), bellyZ = new Lag(120, 10, 0.05), bellyX = new Lag(120, 10, 0.05);
  const beardX = new Lag(90, 7, 0.5), beardZ = new Lag(90, 7, 0.5), hatX = new Lag(60, 5, 0.7), hatZ = new Lag(60, 5, 0.7);

  function update(dtIn: number, t: number, state: SantaState): void {
    const pose = state?.pose ?? 'idle';
    const dt = started ? Math.max(dtIn, 0) : 0;
    if (!started || pose !== lastPose) {
      poseStart = t;
      lastPose = pose;
    }
    const speed = state?.speed ?? 1;
    // frozen frames (dt = 0 with a new t: the asset viewer scrubbing) get a phase straight from t
    if (dt > 0) gait += dt * RUN_CADENCE * speed;
    else if (!started || t !== lastT) gait = t * RUN_CADENCE * speed;
    lastT = t;
    let sum = 0;
    for (let i = 0; i < POSES.length; i++) {
      const target = POSES[i] === pose ? 1 : 0;
      weights[i] = started ? damp(weights[i], target, 9, dt) : target;
      sum += weights[i];
    }
    started = true;
    for (const c of CH) acc[c] = 0;
    for (let i = 0; i < POSES.length; i++) {
      const w = weights[i] / sum;
      if (w < 0.002) continue;
      for (const c of CH) scratch[c] = 0;
      poseFns[POSES[i]](scratch, t, t - poseStart, gait, bad);
      for (const c of CH) acc[c] += scratch[c] * w;
    }
    // seated lean into turns
    acc.spine_rz += -extras.lean * 0.16;
    acc.head_rz += extras.lean * 0.08;
    acc.spine_rx += extras.drive * 0.05;
    // seated throw: wind up over the right shoulder, fling, settle back onto the reins
    const tt = extras.throwT ?? -1;
    if (tt >= 0 && tt < SEATED_THROW_SEC) {
      const ph = tt / SEATED_THROW_SEC;
      const w = keys(ph, [[0, 0], [0.12, 1], [0.8, 1], [1, 0]]);
      const mix = (c: Ch, v: number) => (acc[c] = lerp(acc[c], v, w));
      mix('armR_rx', keys(ph, [[0, -0.7], [0.35, -2.9], [0.55, -1.2], [0.8, -0.6], [1, -0.7]]));
      mix('armR_rz', keys(ph, [[0, -0.08], [0.35, -0.35], [0.55, -0.15], [1, -0.08]]));
      mix('foreR_rx', keys(ph, [[0, -0.9], [0.35, -1.5], [0.55, -0.15], [0.8, -0.5], [1, -0.9]]));
      mix('handR_rx', keys(ph, [[0, -0.2], [0.35, 0.4], [0.55, -0.5], [1, -0.2]]));
      acc.chest_ry += w * keys(ph, [[0, 0], [0.35, -0.4], [0.55, 0.32], [1, 0]]);
      acc.spine_rx += w * keys(ph, [[0, 0], [0.35, -0.1], [0.55, 0.16], [1, 0]]);
      acc.head_ry += w * keys(ph, [[0, 0], [0.35, 0.2], [0.55, -0.18], [1, 0]]);
      acc.brow_frown += w * 0.8;
      acc.stache += w * keys(ph, [[0, 0], [0.4, 0.8], [1, 0]]);
    }
    // standing throw on top of anything: only the right arm is taken over, the twist is added
    const st = state?.throwT ?? -1;
    if (st >= 0 && st < 0.68) {
      const w = keys(st, [[0, 0], [0.05, 1], [0.5, 1], [0.68, 0]]);
      for (const c of CH) scratch[c] = 0;
      throwUpper(scratch, st);
      for (const c of THROW_CH) acc[c] = lerp(acc[c], scratch[c], w);
      acc.chest_ry += w * scratch.chest_ry * 0.7;
      acc.spine_rx += w * (scratch.spine_rx - 0.07) * 0.6;
      acc.head_ry += w * scratch.head_ry * 0.7;
    }
    for (let i = 0; i < CH.length; i++) {
      const tg = targets[i];
      if (tg) tg.bone.position.copy(tg.rest);
    }
    for (let i = 0; i < CH.length; i++) {
      const tg = targets[i];
      if (!tg) continue;
      const v = acc[CH[i]];
      switch (tg.prop) {
        case 'rx': tg.bone.rotation.x = v; break;
        case 'ry': tg.bone.rotation.y = v; break;
        case 'rz': tg.bone.rotation.z = v; break;
        case 'px': tg.bone.position.x = tg.rest.x + v; break;
        case 'py': tg.bone.position.y = tg.rest.y + v; break;
        case 'pz': tg.bone.position.z = tg.rest.z + v; break;
      }
    }

    const walkW = weights[1] / sum;
    const runW = (weights[RUN_I] + weights[CARRYRUN_I]) / sum;
    // what the world does to him: acceleration in his own frame drives the soft parts
    const a = motion.step(root, dt);
    const by = dt > 0 ? bellyY.step(dt, a.y * 0.9) : 0;
    const bz = dt > 0 ? bellyZ.step(dt, a.z * 0.5) : 0;
    const bx = dt > 0 ? bellyX.step(dt, a.x * 0.5) : 0;
    const brx = dt > 0 ? beardX.step(dt, a.z * 2.2 - a.y * 1.4) : 0;
    const brz = dt > 0 ? beardZ.step(dt, -a.x * 2.2) : 0;
    const hx = dt > 0 ? hatX.step(dt, a.z * 2.6) : 0;
    const hz = dt > 0 ? hatZ.step(dt, -a.x * 2.6 + a.y * 1.2) : 0;

    // breathing: the belly goes out as the chest comes up, a beat apart
    const br = Math.sin(t * 1.5), br2 = Math.sin(t * 1.5 - 0.6);
    chest.scale.set(1 + 0.012 * br2, 1 + 0.01 * br, 1 + 0.022 * br2);
    spine.scale.set(1, 1, 1);
    // the stride: belly and hat land a beat after the boots
    const jig = runW * Math.sin(gait * 2 - 1.9) + 0.45 * walkW * Math.sin(t * 10.8 - 1.7);
    belly.position.set(rest.belly.x + bx, rest.belly.y - 0.03 * jig + by, rest.belly.z + 0.012 * br + 0.016 * jig + bz);
    belly.scale.set(1 + 0.03 * br + 0.03 * jig, 1 - 0.05 * jig, 1 + 0.05 * br + 0.07 * jig);
    belly.rotation.set(0.05 * jig, 0, 0);

    // hat flop, pom, beard
    const bounce = walkW * Math.sin(t * 10.8 - 0.8) + 0.25 * Math.sin(t * 1.7) + 2.1 * runW * Math.sin(gait * 2 - 2.3);
    const wind = extras.wind;
    const flut = wind * (Math.sin(t * 13) * 0.6 + Math.sin(t * 21.7) * 0.4);
    // the crown stays up (from the front a hat laid flat is only its white rim), the tip streams behind
    hat1.rotation.set(-0.16 * wind + 0.03 * flut + 0.3 * hx, 0, 0.03 * bounce + 0.12 * wind + 0.3 * hz);
    hat2.rotation.set(-0.8 * wind + 0.12 * flut + 0.6 * hx, 0, 0.1 * bounce + 0.45 * wind + 0.12 * flut + 0.6 * hz);
    pom.rotation.set(0.16 * flut + 0.9 * hx, 0, 0.22 * bounce + 0.5 * wind + 0.2 * flut + 0.9 * hz);
    beard.rotation.set(
      0.02 * Math.sin(t * 1.5 + 0.5) + 0.06 * walkW * Math.sin(t * 10.8 + 0.6) + 0.13 * runW * Math.sin(gait * 2 - 1.4) - 0.1 * wind + 0.03 * flut + brx,
      0.05 * flut,
      0.04 * flut + 0.035 * walkW * Math.sin(t * 5.4 - 0.9) + brz,
    );
    hat1.rotation.x += -0.1 * runW + 0.07 * jig;
    hat2.rotation.x += -0.16 * runW;

    // the face: lids, brows, moustache
    const shut = Math.max(blink(t, bad ? 3 : 1), 0);
    const lid = LID_SHUT * Math.min(1, Math.max(-0.6, acc.lids) * (1 - shut) + shut) - 0.1 * wind;
    lidL.rotation.x = lid;
    lidR.rotation.x = lid;
    const up = acc.brow_up * 0.012 - 0.006 * shut, frown = acc.brow_frown;
    browL.position.set(rest.browL.x - 0.006 * frown, rest.browL.y + up - 0.008 * frown, rest.browL.z);
    browR.position.set(rest.browR.x + 0.006 * frown, rest.browR.y + up - 0.008 * frown, rest.browR.z);
    browL.rotation.z = -0.3 * frown + 0.12 * acc.brow_up;
    browR.rotation.z = 0.3 * frown - 0.12 * acc.brow_up;
    // the moustache breathes, huffs and bristles
    const puff = 0.05 * Math.sin(t * 1.5 + 1.1) + 0.16 * acc.stache;
    stacheL.rotation.set(0.1 * acc.stache, 0, puff + 0.04 * flut);
    stacheR.rotation.set(0.1 * acc.stache, 0, -puff - 0.04 * flut);
    if (cigar) cigar.rotation.set(0.05 * Math.sin(t * 1.1) - 0.16 * smoothstep(0.75, 1, Math.sin(t * 0.9)), 0.04 * Math.sin(t * 0.7), 0);

    // the carried stack: rides the hips' bounce and the lean of the upper body, stays upright
    const cw = (weights[CARRY_I] + weights[CARRYRUN_I]) / sum;
    const lean = (acc.hips_rx + acc.spine_rx + acc.chest_rx * 0.5) * cw;
    const ry = CARRY_Y - LEAN_PIVOT_Y;
    anchors.carry.position.set(
      CARRY_X,
      LEAN_PIVOT_Y + acc.hips_py * cw + ry * Math.cos(lean) - CARRY_Z * Math.sin(lean),
      acc.hips_pz * cw + ry * Math.sin(lean) + CARRY_Z * Math.cos(lean),
    );
  }

  update(0, 0, { pose: 'idle' });
  started = false;
  root.updateMatrixWorld(true);
  return { root, update, anchors, extras };
}
