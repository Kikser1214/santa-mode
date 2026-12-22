/**
 * Workshop elves: 1 m of attitude. Six roles, each readable by hat, belly and prop.
 *
 * Sculpted and baked in Blender (art/cast_elves.py -> cast_elves.glb: one skeleton, one texture, a light version
 * for the town camera). This file dresses them per seed (skin, hair, colours, beards, plasters, slogans, the size of
 * noses, ears and bellies) and moves them. One draw per elf, two for the roles with something that glows.
 */
import type { Animated } from '../../core/model';
import type { ElfRole } from '../../core/types';
import { createRng } from '../../core/rng';
import { type Pose, TAU, blink, hash, makePoser, smooth } from './kit';
import { type Dress, puppet } from './puppet';

export interface ElfState {
  pose: 'idle' | 'walk' | 'work' | 'strike' | 'cheer';
}

const PI = Math.PI;
const SKINS = [0xffd9b8, 0xf9cba0, 0xe6b184, 0xcd9468, 0xb27f5c, 0xffe2d0];
/** Loud colours for hats, scarves and ties. */
const LOUD = [0xd8263a, 0x2f9a62, 0xf2b441, 0x3a6ad8, 0xff4d8c, 0x8a55c8, 0x1fb0b6];
/** A crafter is the one in the green hat. Mostly. */
const GREENS = [0x2f9a5c, 0x3aa84a, 0x1f8a6a, 0x2f9a5c, 0xd8263a];
const HAIRS = [0x5a3a26, 0x8a4a22, 0xc8702a, 0xe4ded2, 0x3a3640, 0xd8522e];

/** Numbers of the optional pieces in the file. */
const OPT = { sign: 1, beard: 5, goatee: 6, ciggy: 7, plaster: 8 };

interface Shape {
  nose: number;
  ears: number;
  belly: number;
  /** Which way the hat has given up. */
  flop: number;
}

function look(role: ElfRole, seed: number): { dress: Dress; shape: Shape } {
  const rng = createRng((seed * 7919 + 13) >>> 0);
  // The fixer is the crook of the six: he stays out of the two darkest tones, so that the joke is the suit and not the skin.
  const pick = rng.pick(SKINS);
  const skin = role === 'fixer' && (pick === SKINS[3] || pick === SKINS[4]) ? SKINS[SKINS.indexOf(pick) - 3] : pick;
  const accent = rng.pick(LOUD);
  const hair = rng.pick(HAIRS);
  const opts = [OPT.sign + (((seed % 4) + 4) % 4)];
  const face = rng();
  if (role !== 'handler' && role !== 'fixer') {
    if (face < 0.3 && role !== 'quant') opts.push(OPT.beard);
    else if (face < 0.55) opts.push(OPT.goatee);
  }
  if (rng() < 0.45) opts.push(OPT.ciggy);
  if (rng() < 0.22) opts.push(OPT.plaster);
  return {
    dress: { key: role + '|' + seed, base: 'elves', glow: `elf_${role}_glow`, role, tints: { skin, hair, accent, hat: rng.pick(GREENS) }, opts, height: 1.15, far: 24 },
    shape: { nose: 0.86 + rng() * 0.42, ears: 0.86 + rng() * 0.34, belly: 0.94 + rng() * 0.2, flop: -0.3 + rng() * 1.3 },
  };
}

/* ------------------------------------------------------------------ poses */

type ElfPose = ElfState['pose'];

/** 0..1..0 over [a, b], with soft ends `e` seconds long. */
const win = (t: number, a: number, b: number, e = 0.3) => smooth((t - a) / e) * smooth((b - t) / e);

/** How each role walks: bob of the hips, roll, swing of the legs, lean, how far the knees stick out. */
const GAIT: Record<ElfRole, { bob: number; roll: number; stride: number; lean: number; bow: number; knee: number }> = {
  crafter: { bob: 0.02, roll: 0.09, stride: 0.66, lean: 0.1, bow: 0.04, knee: 0.9 }, // stomps
  quant: { bob: 0.012, roll: 0.03, stride: 0.5, lean: 0.24, bow: 0, knee: 0.6 }, // shuffles, reading
  snitch: { bob: 0.026, roll: 0.02, stride: 0.55, lean: 0.2, bow: 0.02, knee: 1.35 }, // tiptoes
  handler: { bob: 0.014, roll: 0.13, stride: 0.6, lean: -0.05, bow: 0.13, knee: 0.7 }, // saunters
  fixer: { bob: 0.01, roll: 0.06, stride: 0.62, lean: 0.02, bow: 0.05, knee: 0.55 }, // glides, like bad news
  accountant: { bob: 0.018, roll: 0.17, stride: 0.48, lean: 0.03, bow: 0.05, knee: 0.7 }, // waddles
};

/** One round of idle habits, seconds. */
const HABITS = 17;

function makePoses(role: ElfRole, seed: number, shape: Shape): Record<ElfPose, (p: Pose, t: number) => void> {
  const ph = hash(seed * 3.7 + 1) * 20;
  const rate = 0.9 + hash(seed * 2.1) * 0.25;

  /** Shared underlay: the shape of this elf, breathing, hat, eyes, ears, hidden extras. */
  const base = (p: Pose, t: number, bounce = 0, mouth = 0.001, sign = 0.001, shut = 0) => {
    p.s('nose', shape.nose);
    p.s('earL', shape.ears).s('earR', shape.ears);
    const br = Math.sin(t * 2.1);
    p.s('chest', 1, 1 + br * 0.01, 1 + br * 0.014);
    // the belly breathes late and keeps moving after the elf has stopped
    p.s('belly', shape.belly * (1 - bounce * 0.03), shape.belly * (1 + bounce * 0.06), shape.belly * (1 + Math.sin(t * 2.1 - 0.8) * 0.03));
    p.r('belly', bounce * 0.09, 0, 0);
    p.r('hat1', -0.05 + bounce * 0.12, shape.flop, 0.06 + Math.sin(t * 1.7) * 0.03);
    p.r('hat2', bounce * 0.3, 0, Math.sin(t * 1.7 - 0.6) * 0.09 - bounce * 0.28);
    const b = blink(t, seed);
    p.s('blink', b || shut > 0.5 ? 1 : 0.001);
    p.s('mouth', mouth);
    p.s('sign', sign);
    // eyes jump, they do not glide; brows follow them up
    const k = Math.floor(t * 0.9);
    const hop = smooth((t * 0.9 - k) / 0.12);
    const at = (n: number, o: number) => hash(n * 1.7 + seed * 0.37 + o) - 0.5;
    const ex = at(k - 1, 1) + (at(k, 1) - at(k - 1, 1)) * hop;
    const ey = at(k - 1, 5) + (at(k, 5) - at(k - 1, 5)) * hop;
    p.r('eyeL', ey * 0.24, ex * 0.6, 0).r('eyeR', ey * 0.24, ex * 0.6, 0);
    const brow = -ey * 0.012 - b * 0.004;
    p.p('browL', 0, brow + 0.004 * Math.sin(t * 0.7), 0).p('browR', 0, brow - 0.004 * Math.sin(t * 0.7), 0);
    // ears twitch now and then, one at a time
    const tw = (t * 0.31 + hash(seed) * 3) % 1;
    const flick = tw < 0.07 ? Math.sin((tw / 0.07) * TAU * 1.5) * 0.28 : 0;
    p.r('earL', 0, -bounce * 0.1, bounce * 0.16 + (k % 2 ? flick : 0)).r('earR', 0, bounce * 0.1, -bounce * 0.16 - (k % 2 ? 0 : flick));
  };

  /** How each role carries its props when not working. */
  const carry = (p: Pose, swing = 0, free = 1) => {
    switch (role) {
      case 'crafter': // hammer resting on the shoulder
        p.r('armR', -0.75 + swing * 0.2, 0, -0.25).r('foreR', -1.85, 0, 0).r('propR', 1.25, 0, -0.35);
        p.r('armL', (0.1 - swing * 0.5) * free, 0, 0.42 * free).r('foreL', -0.45 * free, 0, -0.5 * free);
        break;
      case 'quant': // a phone in each hand, the left one matters
        p.r('armL', -0.35, 0, 0.12).r('foreL', -1.3, 0, -0.4).r('propL', 0.9, 0, 0.35);
        p.r('armR', (-0.3 + swing * 0.12) * free, 0, -0.12 * free).r('foreR', -1.15 * free, 0, 0.35 * free).r('propR', 0.95, 0, -0.3);
        break;
      case 'snitch': // magnifier half-raised, other hand in pocket
        p.r('armR', -0.5 + swing * 0.2, 0, -0.3).r('foreR', -1.5, 0, 0).r('propR', 0.4, 0, 0);
        p.r('armL', (0.2 - swing * 0.3) * free, 0, 0.3 * free).r('foreL', -0.55 * free, 0, -0.65 * free);
        break;
      case 'handler': // carrot down at the side, thumb in the bib
        p.r('armR', 0.05 + swing * 0.5, 0, -0.22).r('foreR', -0.35, 0, 0).r('propR', -0.4, 0, 0);
        p.r('armL', (-0.3 - swing * 0.2) * free, 0, 0.5 * free).r('foreL', -1.3 * free, 0, -1.2 * free);
        break;
      case 'fixer': // briefcase at the side, free hand ready
        p.r('armL', 0.02 - swing * 0.22, 0, 0.16).r('foreL', -0.06, 0, 0).r('propL', 0.04 + swing * 0.14, 0, -0.14);
        p.r('armR', (0.1 + swing * 0.45) * free, 0, -0.24 * free).r('foreR', -0.4 * free, 0, 0);
        break;
      case 'accountant': // abacus on the forearm, pencil hand hovering
        p.r('armL', -0.3, 0, 0.2).r('foreL', -1.25, 0, -0.45).r('propL', 1.2, 0, 0.4);
        p.r('armR', (-0.1 + swing * 0.4) * free, 0, -0.25 * free).r('foreR', -0.7 * free, 0, 0).r('propR', -0.6 * free, 0, 0);
        break;
    }
  };

  /** Bend both knees by `k` (radians) without lifting the feet off the floor. */
  const crouch = (p: Pose, k: number) => {
    for (const s of ['L', 'R']) p.r('leg' + s, -k, 0, 0).r('shin' + s, k * 2, 0, 0).r('foot' + s, -k, 0, 0);
    p.p('hips', 0, -0.235 * (1 - Math.cos(k)), 0);
  };

  const idle = (p: Pose, t0: number) => {
    const t = t0 * rate + ph;
    const c = t % HABITS;
    const yawn = win(c, 3.4, 6.2, 0.55); // nobody here has slept
    const own = win(c, 8.6, 11.8, 0.35); // the habit of the trade
    const sigh = win(c, 13.6, 15.4, 0.5);
    const calm = 1 - Math.max(yawn, own);
    base(p, t, 0, 0.001 + yawn * (0.85 + Math.sin(t * 9) * 0.05), 0.001, yawn > 0.75 ? 1 : 0);
    // the left hand is the free one, except for those who hold something in it
    const freeR = role === 'quant' || role === 'fixer' || role === 'accountant';
    carry(p, 0, 1 - Math.max(yawn, own));

    // weight on one leg, then the other: hips over, knee soft, shoulders against it
    const sway = Math.tanh(Math.sin(t * 0.55) * 2.6);
    p.p('hips', sway * 0.016, -0.004 + Math.sin(t * 2.1) * 0.002, 0);
    p.r('hips', 0, Math.sin(t * 0.4) * 0.07, sway * 0.055);
    p.r('chest', 0.05 + Math.sin(t * 2.1) * 0.015 - yawn * 0.24 + sigh * 0.1, 0, -sway * 0.085);
    p.r('legL', 0, 0, 0.05 - sway * 0.1).r('legR', 0, 0, -0.05 - sway * 0.1);
    const softL = Math.max(0, -sway) * 0.3;
    const softR = Math.max(0, sway) * 0.3;
    p.r('legL', -softL, 0.1, 0).r('shinL', softL * 1.9, 0, 0).r('footL', -softL * 0.9, 0.12, 0);
    p.r('legR', -softR, -0.1, 0).r('shinR', softR * 1.9, 0, 0).r('footR', -softR * 0.9, -0.12, 0);
    // impatient toe tap with the leg that carries nothing
    const tap = Math.max(0, Math.sin(t * 9)) * win(c, 0.3, 2.6, 0.2) * softR * 1.6;
    p.r('footR', -tap, 0, 0);

    p.r('head', 0.05 + Math.sin(t * 0.9) * 0.04 - yawn * 0.42 + sigh * 0.24, Math.tanh(Math.sin(t * 0.47) * 2.2) * 0.34 * calm, sway * 0.05 + Math.sin(t * 0.61) * 0.05);
    p.p('browL', 0, yawn * 0.014, 0).p('browR', 0, yawn * 0.014, 0);
    p.p('chest', 0, yawn * 0.012 - sigh * 0.012, 0);

    // the yawn takes the free arm with it: a stretch, elbow out, hand to the mouth
    const S = freeR ? 'R' : 'L';
    const s = freeR ? -1 : 1;
    p.r('arm' + S, -1.55 * yawn, 0, s * 0.75 * yawn).r('fore' + S, -1.7 * yawn, 0, -s * 0.55 * yawn);

    const w = own;
    switch (role) {
      case 'crafter': { // scratches the belly through the apron
        const scr = Math.sin(t * 15) * 0.09 * w;
        p.r('armL', -0.3 * w, 0, 0.55 * w).r('foreL', -1.25 * w + scr, 0, -1.35 * w + scr);
        p.r('head', 0.2 * w, 0, 0.12 * w).p('belly', 0, scr * 0.06, 0);
        break;
      }
      case 'quant': { // the chart did something. Look closer. Do not look. Look again
        const jit = Math.sin(t * 31) * 0.03 * w;
        const no = Math.sin(c * 4.2);
        p.r('armL', -0.55 * w, 0, 0).r('foreL', -0.45 * w, 0, 0).r('propL', 0.3 * w, 0, 0);
        p.r('armR', -0.3 * w, 0, -0.12 * w).r('foreR', -1.15 * w, 0, 0.35 * w);
        p.r('head', 0.12 * w + jit, no * 0.3 * w, jit).r('chest', 0.1 * w + jit, 0, 0);
        p.p('browL', 0, 0.012 * w, 0).p('browR', 0, 0.012 * w, 0);
        break;
      }
      case 'snitch': { // looks left, looks right, leans in, has seen nothing
        const peek = Math.tanh(Math.sin((c - 8.6) * 2.1) * 4);
        p.r('head', 0.06 * w, peek * 0.85 * w, 0).r('chest', 0.14 * w, peek * 0.22 * w, 0);
        p.r('armL', 0.2 * w, 0, 0.3 * w).r('foreL', -0.55 * w, 0, -0.65 * w).r('armR', -0.3 * w, 0, 0);
        p.p('head', 0, -0.012 * w, 0.01 * w);
        break;
      }
      case 'handler': { // tips the hat to nobody
        p.r('armL', -1.9 * w, 0, 0.5 * w).r('foreL', -1.35 * w, 0, -0.5 * w);
        p.r('head', 0.22 * w, 0.1 * w, -0.08 * w).r('chest', 0.06 * w, 0, 0);
        break;
      }
      case 'fixer': { // cracks his neck, one side, then the other
        const side = c < 10.2 ? 1 : -1;
        const snap = Math.pow(Math.abs(Math.sin((c - 8.6) * 1.96)), 0.5);
        p.r('head', 0, 0, side * 0.42 * snap * w).p('chest', 0, 0.006 * snap * w, 0);
        p.r('armR', 0.1 * w, 0, -0.42 * w).r('foreR', -0.4 * w, 0, 0);
        break;
      }
      case 'accountant': { // a bead moved, a figure was found, the figure is bad
        const flick = Math.sin(t * 13) * 0.07 * w;
        p.r('armR', -0.75 * w, 0, 0).r('foreR', (-1.0 + flick) * w, 0, 0.7 * w).r('propR', -1.2 * w, 0, 0);
        p.r('head', 0.3 * w + Math.max(0, Math.sin((c - 8.6) * 3)) * 0.05 * w, 0.16 * w, 0);
        break;
      }
    }
  };

  const G = GAIT[role];
  const walk = (p: Pose, t0: number) => {
    const t = t0 + ph;
    const w = t * 9.5;
    const s = Math.sin(w);
    const c = Math.cos(w);
    // down as the weight lands, up as the legs pass, with a little drop right after contact
    const up = Math.abs(c);
    const land = Math.max(0, Math.sin(2 * w - 0.7));
    base(p, t, up - 0.5 - land * 0.3);
    carry(p, s);
    p.p('hips', -s * 0.014, up * G.bob - 0.012 - land * 0.006, 0);
    p.r('hips', 0, s * 0.16, c * G.roll);
    p.r('chest', G.lean + land * 0.03, -s * 0.22, -c * G.roll * 0.8);
    p.r('head', -G.lean * 0.55 + up * 0.05 + (role === 'quant' ? 0.3 : 0), s * 0.07 + (role === 'snitch' ? Math.sin(t * 1.3) * 0.5 : 0), -c * G.roll * 0.35);
    // positive swings back; the knee folds while the leg comes forward, the heel lands first, the toe pushes off
    const leg = (S: 'L' | 'R', a: number, da: number) => {
      const side = S === 'L' ? 1 : -1;
      const lift = Math.max(0, -da);
      const knee = 0.12 + lift * lift * G.knee + Math.max(0, a) * 0.25;
      const thigh = a * G.stride - lift * G.knee * 0.42 - 0.06;
      p.r('leg' + S, thigh, 0, side * G.bow).r('shin' + S, knee, 0, -side * G.bow * 1.5);
      const flat = -(thigh + knee);
      const toe = Math.max(0, a - 0.35) * 0.75 - Math.max(0, -a - 0.45) * 0.55;
      p.r('foot' + S, flat * (1 - lift * 0.45) + toe + (role === 'snitch' ? 0.25 : 0), side * 0.14, 0);
    };
    leg('L', s, c);
    leg('R', -s, -c);
  };

  const work = (p: Pose, t0: number) => {
    const t = t0 * rate + ph;
    base(p, t);
    p.r('legL', 0, 0, 0.08).r('legR', 0, 0, -0.08);
    switch (role) {
      case 'crafter': {
        // wind up slowly, slam down fast
        const c = (t * 1.9) % 1;
        const up = c < 0.6 ? Math.sin((c / 0.6) * PI * 0.5) : 1 - Math.pow((c - 0.6) / 0.16, 2);
        const k = Math.max(-0.15, Math.min(1, c < 0.76 ? up : -0.15 + (c - 0.76) * 0.6));
        const hit = c > 0.74 && c < 0.86 ? 1 - Math.abs(c - 0.8) / 0.06 : 0;
        p.r('armR', -0.75 - k * 1.25, 0, -0.2).r('foreR', -0.55 - k * 0.95, 0, 0).r('propR', 0.25 - k * 0.35, 0, 0);
        p.r('armL', -0.85, 0, 0.1).r('foreL', -0.75, 0, -0.5);
        p.r('chest', 0.3 - k * 0.22, -0.18 + k * 0.2, 0);
        p.r('head', 0.18 - k * 0.1, 0.05, 0);
        crouch(p, 0.16 + hit * 0.22 - k * 0.1);
        p.r('hat2', hit * 0.4, 0, 0).r('belly', hit * 0.2, 0, 0);
        p.p('browL', 0, -0.006 + k * 0.012, 0).p('browR', 0, -0.006 + k * 0.012, 0);
        // the tongue-out face of concentration, only at the top of the swing
        p.s('mouth', 1 + Math.max(0, k - 0.6) * 900);
        break;
      }
      case 'quant': {
        const tapT = (t * 3.2) % 1;
        const tap = tapT < 0.3 ? Math.sin((tapT / 0.3) * PI) : 0;
        const glance = smooth((Math.sin(t * 0.6) - 0.75) * 8);
        p.r('armL', -0.6, 0, 0.12).r('foreL', -1.05, 0, -0.45).r('propL', 1.05, 0, 0.4);
        p.r('armR', -0.7 + tap * 0.1, 0, -0.1).r('foreR', -1.05 - tap * 0.12, 0, 0.4).r('propR', 1.05, 0, -0.35);
        p.r('chest', 0.16, 0, Math.sin(t * 0.9) * 0.03);
        p.r('head', 0.38 - glance * 0.5, 0.12 + Math.sin(t * 1.3) * 0.2 * (1 - glance) - glance * 0.3, 0);
        p.r('footR', -Math.max(0, Math.sin(t * 18)) * 0.22, 0, 0); // the leg that never stops
        break;
      }
      case 'snitch': {
        const sweep = Math.sin(t * 0.9);
        p.r('hips', 0, sweep * 0.25, 0);
        p.r('chest', 0.42, sweep * 0.3, 0);
        p.r('head', -0.12, sweep * 0.2, 0.12);
        p.r('armR', -1.25, 0, -0.1).r('foreR', -1.15, 0.2, 0).r('propR', 1.1 + Math.sin(t * 2.3) * 0.05, 0, 0);
        p.r('armL', 0.75, 0, 0.3).r('foreL', -0.3, 0, -1.2);
        crouch(p, 0.34 + Math.sin(t * 1.8) * 0.05);
        p.p('browL', 0, 0.012, 0).p('browR', 0, -0.006, 0);
        break;
      }
      case 'handler': {
        const wig = Math.sin(t * 6);
        const beck = Math.sin(t * 3.2);
        p.r('chest', -0.12, 0.2, 0);
        p.r('head', -0.1, -0.15 + Math.sin(t * 0.8) * 0.1, 0.1);
        p.r('armR', -1.25 + Math.sin(t * 1.2) * 0.08, 0, -0.1).r('foreR', -0.35, 0, 0).r('propR', 0.1 + wig * 0.12, wig * 0.2, 0);
        p.r('armL', -0.5, 0, 0.5).r('foreL', -1.2 - beck * 0.4, 0, -0.3);
        crouch(p, 0.14 + Math.abs(wig) * 0.03);
        break;
      }
      case 'fixer': {
        const scan = Math.tanh(Math.sin(t * 0.8) * 2);
        p.r('hips', 0, scan * 0.12, 0);
        p.r('chest', 0.05, scan * 0.15, 0);
        p.r('head', 0.08, scan * 0.55, -0.12);
        // finger to the earpiece
        p.r('armR', -0.55, 0, -1.25).r('foreR', -0.2, 0, 2.25 + Math.sin(t * 5) * 0.03);
        p.r('armL', 0.04, 0, 0.16).r('foreL', -0.06, 0, 0).r('propL', 0, 0, -0.14);
        break;
      }
      case 'accountant': {
        const scr = Math.sin(t * 17);
        const row = (t * 0.7) % 1;
        const glance = smooth((Math.sin(t * 0.5) - 0.8) * 10);
        p.r('armL', -0.5, 0, 0.2).r('foreL', -1.1, 0, -0.5).r('propL', 1.15, 0, 0.45);
        p.r('armR', -0.7, 0, -0.1 + row * 0.1).r('foreR', -1.05 + scr * 0.05, 0, 0.6 + scr * 0.07).r('propR', -1.3, 0, 0);
        p.r('chest', 0.14, 0, 0);
        p.r('head', 0.36 - glance * 0.45, 0.1 + Math.sin(t * 2.6) * 0.07 * (1 - glance), 0);
        break;
      }
    }
  };

  const strike = (p: Pose, t0: number) => {
    const t = t0 + ph;
    const beat = t * 5.4;
    const a = Math.sin(beat);
    const stomp = Math.abs(a);
    base(p, t, stomp - 0.5, 0.75 + Math.sin(beat * 2) * 0.3, 1);
    p.s('propL', 0.001).s('propR', 0.001);
    p.p('hips', -a * 0.014, stomp * 0.02 - 0.006, 0);
    p.r('hips', 0, 0, -a * 0.07);
    p.r('chest', -0.1, a * 0.08, a * 0.06);
    p.r('head', -0.22, Math.sin(t * 1.1) * 0.3, a * 0.05);
    const kl = Math.max(0, a);
    const kr = Math.max(0, -a);
    p.r('legL', -kl * 0.95, 0, 0.08).r('shinL', kl * 1.25, 0, 0).r('footL', -kl * 0.2, 0.15, 0);
    p.r('legR', -kr * 0.95, 0, -0.08).r('shinR', kr * 1.25, 0, 0).r('footR', -kr * 0.2, -0.15, 0);
    // sign arm up, pole kept upright and shaken
    const ax = -2.15 + Math.sin(beat * 2) * 0.1;
    const fx = -0.45;
    p.r('armR', ax, 0, -0.2).r('foreR', fx, 0, 0);
    p.r('sign', -PI / 2 - ax - fx - 0.12, Math.sin(t * 13) * 0.16, 0);
    // fist pump
    p.r('armL', -2.5 + Math.sin(beat * 2 + 1) * 0.45, 0, 0.5).r('foreL', -0.9 + Math.sin(beat * 2 + 1) * 0.4, 0, 0);
    p.p('browL', 0.004, -0.008, 0).p('browR', -0.004, -0.008, 0).r('browL', 0, 0, 0.3).r('browR', 0, 0, -0.3);
  };

  const cheer = (p: Pose, t0: number) => {
    const t = t0 + ph;
    const j = Math.max(0, Math.sin(t * 7.5));
    const gather = Math.max(0, -Math.sin(t * 7.5));
    base(p, t, j - 0.4, 0.9);
    crouch(p, gather * 0.45);
    p.p('hips', 0, j * 0.1, 0);
    p.r('chest', -0.18 + gather * 0.14, Math.sin(t * 3.7) * 0.12, 0);
    p.r('head', -0.3, 0, Math.sin(t * 7.5) * 0.08);
    p.r('legL', -j * 0.5, 0, 0.1 + j * 0.25).r('legR', j * 0.25, 0, -0.1 - j * 0.25);
    p.r('shinL', j * 0.8, 0, 0).r('shinR', j * 0.5, 0, 0).r('footL', j * 0.4, 0, 0).r('footR', j * 0.4, 0, 0);
    const wave = Math.sin(t * 11);
    p.r('armL', -2.75, 0, 0.5 + wave * 0.22).r('foreL', -0.25, 0, -wave * 0.3);
    p.r('armR', -2.75, 0, -0.5 + wave * 0.22).r('foreR', -0.25, 0, -wave * 0.3);
    p.r('propR', 1.1, 0, 0).r('propL', role === 'fixer' ? 0 : 1.4, 0, 0);
    p.p('browL', 0, 0.012, 0).p('browR', 0, 0.012, 0);
  };

  return { idle, walk, work, strike, cheer };
}

/* ------------------------------------------------------------------ factory */

export function createElfModel(opts: { role?: ElfRole; seed?: number } = {}): Animated<ElfState> {
  const role = opts.role ?? 'crafter';
  const seed = Math.floor(opts.seed ?? 1);
  const { dress, shape } = look(role, seed);
  const rig = puppet('cast_elves', dress);
  const step = makePoser(rig, makePoses(role, seed, shape));
  const head = rig.anchor('head', 0, 0.2, 0);
  const hand = rig.anchor('handR', 0, -0.02, 0);
  return {
    root: rig.root,
    update(dt, t, state) {
      step(dt, t, state?.pose ?? 'idle');
    },
    anchors: { head, hand },
  };
}
