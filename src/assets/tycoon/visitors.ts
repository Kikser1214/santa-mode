/**
 * People who turn up in the town with an offer.
 *
 *  suit    the auditor: grey, damp, briefcase stamped OVERDUE, one festive sock he hopes nobody notices
 *  kol     the influencer: pale under a bad spray tan, puffer jacket, phone and ring light on a stick, FOLLOW ME on the back
 *  lawyer  somebody's last working day in a good coat, CEASE & DESIST clutched to the chest, already filled in
 *  hoodie  the anonymous dev: hood up, two lit lenses in the dark, pyjama trousers, socks in slides
 *
 * The prop is always on their left, so everyone waves with the right hand.
 * Models: art/cast_visitors.py -> public/models/cast_visitors.glb. Only the acting lives here.
 */
import type { Animated } from '../../core/model';
import { blink, hash, makePoser, smooth, type Pose, type Rig } from '../cast/kit';
import { puppet } from '../cast/puppet';

export type VisitorKind = 'suit' | 'kol' | 'lawyer' | 'hoodie';
export interface VisitorState {
  pose: 'idle' | 'walk' | 'wave';
}

const PI = Math.PI;
/** Metres, top of the head. The skeleton is shared (1.86 m) and scaled at the root bone. */
const HEIGHT: Record<VisitorKind, number> = { suit: 1.84, kol: 1.8, lawyer: 1.9, hoodie: 1.74 };

type PoseName = VisitorState['pose'];

function poses(kind: VisitorKind): Record<PoseName, (p: Pose, t: number) => void> {
  const seed = { suit: 1, kol: 2, lawyer: 3, hoodie: 4 }[kind];
  /** How much life each one has: the influencer never stands still, the dev barely moves. */
  const zest = { suit: 0.6, kol: 1.5, lawyer: 0.7, hoodie: 0.45 }[kind];
  const stoop = { suit: -0.03, kol: -0.05, lawyer: 0.06, hoodie: 0.2 }[kind];

  const tall = HEIGHT[kind] / 1.86;

  /** Breath, blink, eyes. `talk` 0..1 opens the mouth; the influencer smirks between the words. */
  const base = (p: Pose, t: number, talk = 0) => {
    p.s('root', tall);
    p.s('blink', blink(t, seed) ? 1 : 0.001);
    const br = Math.sin(t * 1.6 + seed);
    p.s('chest', 1, 1 + br * 0.006, 1 + br * 0.015);
    p.r('chest', stoop, 0, 0).r('neck', stoop * 0.8, 0, 0).r('head', -stoop * 1.2, 0, 0);
    const chew = Math.abs(Math.sin(t * 9.3)) * (0.55 + 0.45 * Math.sin(t * 3.1));
    if (kind === 'kol') p.s('mouth', 1, 0.75 + chew * 0.45, 1);
    else p.s('mouth', talk ? 0.25 + chew * talk * 0.8 : 0.001);
    const n = Math.floor(t * 0.7 + seed), f = smooth(((t * 0.7 + seed) % 1) * 9);
    const at = (i: number) => hash(i * 4.3 + seed) * 2 - 1;
    const ex = (at(n - 1) + (at(n) - at(n - 1)) * f) * 0.32;
    p.r('eyeL', 0, ex, 0).r('eyeR', 0, ex, 0);
    const lift = Math.max(0, Math.sin(t * 0.63 + seed)) ** 8;
    p.p('browL', 0, lift * 0.012 * zest, 0).p('browR', 0, lift * 0.006, 0);
    p.r('dangle', -0.01 - Math.abs(br) * 0.02, 0, Math.sin(t * 0.9 + seed) * 0.03 * zest);
  };
  /** The arm that owns the prop. `sw` is the walk swing (-1..1). */
  const propArm = (p: Pose, t: number, sw: number) => {
    switch (kind) {
      case 'suit': // briefcase hangs, swings a little
        p.r('armL', 0.04 - sw * 0.22, 0, 0.1).r('foreL', -0.12, 0, 0);
        break;
      case 'kol': { // the stick stands up out of his fist, screen and ring light turned on himself
        const bob = Math.sin(t * 2.3) * 0.05;
        p.r('armL', -0.5 + bob - sw * 0.05, 0, 0.42).r('foreL', -1.3 - bob, 0, 0).r('propL', 0.62 + bob * 0.6, 0.35, 0);
        break;
      }
      case 'lawyer': // forearm across the stack
        p.r('armL', -0.3, 0, 0.34).r('foreL', -1.12, 0, -0.75).r('handL', 0, 0, -0.3);
        break;
      default: // elbow clamped on the laptop
        p.r('armL', 0.18 - sw * 0.05, 0, 0.3).r('foreL', -0.75, 0, -0.25);
    }
  };
  return {
    idle(p, t) {
      base(p, t);
      const sway = Math.sin(t * 0.8 + seed) * zest;
      p.p('hips', sway * 0.012, Math.sin(t * 1.6 + seed) * 0.004, 0).r('hips', 0, sway * 0.05, sway * 0.02);
      p.r('chest', 0, -sway * 0.05, -sway * 0.015);
      p.r('legL', -0.03, 0, 0.05 - sway * 0.02).r('legR', 0.02, 0, -0.06 - sway * 0.02).r('shinR', 0.05, 0, 0);
      p.r('skirt', 0, -sway * 0.03, -sway * 0.03);
      propArm(p, t, 0);
      if (kind === 'suit') {
        // checks his watch, then pushes his glasses up
        const c = (t * 0.22 + 0.1) % 1;
        const up = Math.max(0, Math.sin(Math.min(1, c * 2.2) * PI));
        p.r('head', 0.14 * up, Math.sin(t * 0.6) * 0.2 * (1 - up), 0);
        p.r('armR', -0.15 - up * 0.75, 0, -0.08 + up * 0.25).r('foreR', -0.2 - up * 1.55, 0, up * 0.75);
        p.r('footL', -0.25 * Math.max(0, Math.sin(t * 7)) * (1 - up), 0, 0); // tapping
        p.p('browL', 0, up * 0.01, 0).p('browR', 0, up * 0.01, 0);
      } else if (kind === 'kol') {
        // talks to the phone with his whole body
        const g = Math.sin(t * 5.2), g2 = Math.sin(t * 3.1 + 1);
        p.p('hips', 0, Math.abs(Math.sin(t * 2.6)) * 0.02, 0);
        p.r('dangle', -Math.abs(g) * 0.12, 0, g2 * 0.12);
        p.p('browL', 0, Math.max(0, g2) * 0.012, 0).p('browR', 0, Math.max(0, g2) * 0.012, 0);
        p.r('neck', 0, 0.2, 0).r('head', -0.08 + g * 0.05, 0.12 + g2 * 0.12, g2 * 0.1);
        p.r('armR', -0.7 + g2 * 0.35, 0, -0.5 - g * 0.15).r('foreR', -1.5 - g * 0.4, 0, 0.3).r('handR', g * 0.5, 0, 0);
      } else if (kind === 'lawyer') {
        // peers over his glasses, taps the stack
        p.r('neck', 0.12, Math.sin(t * 0.45) * 0.3, 0).r('head', 0.12, Math.sin(t * 0.45 - 0.6) * 0.2, 0);
        const tap = Math.max(0, Math.sin(t * 6)) * (Math.sin(t * 0.7) > 0.3 ? 1 : 0);
        p.r('armR', -0.5, 0, -0.12).r('foreR', -2.05 + tap * 0.12, 0, 0.5).r('handR', 0.2 + tap * 0.3, 0, 0); // at the chin: billing
      } else {
        // hand in the pouch, hood turning slowly to look at things
        p.r('neck', 0.1, Math.sin(t * 0.5) * 0.4, 0).r('head', 0.05, Math.sin(t * 0.5 - 0.5) * 0.2, 0);
        p.r('armR', 0.22, 0, -0.26).r('foreR', -1.12, 0, 0.98);
        p.r('legL', 0, 0, 0.03).r('shinL', 0.12, 0, 0);
      }
    },
    walk(p, t) {
      base(p, t);
      const w = t * (kind === 'kol' ? 7.6 : kind === 'hoodie' ? 5.6 : 6.4);
      const s = Math.sin(w), c = Math.cos(w);
      const stride = { suit: 0.5, kol: 0.62, lawyer: 0.36, hoodie: 0.42 }[kind];
      const bounce = { suit: 0.02, kol: 0.05, lawyer: 0.015, hoodie: 0.02 }[kind];
      // the body drops onto each new foot and rises over it; everything loose arrives late
      const late = Math.sin(w - 0.7);
      p.p('hips', -s * 0.014, (Math.abs(c) - 0.8) * bounce * 1.3, 0).r('hips', 0.04, s * 0.09, s * 0.04);
      p.r('chest', 0.05 + Math.abs(c) * 0.02, -s * 0.13, -s * 0.035);
      p.r('head', -Math.abs(c) * 0.03, s * 0.05 + (kind === 'kol' ? 0.15 : 0), 0);
      p.r('dangle', -0.09 - Math.abs(Math.cos(w - 0.6)) * 0.14 * zest, 0, -late * 0.12).r('skirt', 0.05, -late * 0.05, -late * 0.05);
      const bend = kind === 'lawyer' ? 0.55 : 0.95;
      const slap = kind === 'hoodie' ? 0.35 : 0.18; // slides flop
      p.r('legL', s * stride - 0.08, 0, 0).r('shinL', Math.max(0, c) * bend + 0.1, 0, 0).r('footL', -Math.max(0, c) * 0.3 + s * slap, 0, 0);
      p.r('legR', -s * stride - 0.08, 0, 0).r('shinR', Math.max(0, -c) * bend + 0.1, 0, 0).r('footR', -Math.max(0, -c) * 0.3 - s * slap, 0, 0);
      propArm(p, t, s);
      if (kind === 'hoodie') p.r('armR', 0.22 + s * 0.06, 0, -0.26).r('foreR', -1.12, 0, 0.98); // hand stays in the pouch
      else if (kind === 'lawyer') p.r('armR', s * 0.3, 0, -0.08).r('foreR', -0.35 - Math.max(0, -s) * 0.3, 0, 0);
      else p.r('armR', s * 0.55, 0, -0.1).r('foreR', -0.4 - Math.max(0, -s) * 0.5, 0, 0);
    },
    wave(p, t) {
      base(p, t, kind === 'hoodie' ? 0 : 0.8);
      const wv = Math.sin(t * (kind === 'kol' ? 11 : 8));
      p.p('hips', 0, kind === 'kol' ? Math.abs(Math.sin(t * 5.5)) * 0.05 : 0, 0).r('hips', 0, 0.06, 0.02);
      p.r('chest', -0.03, 0.06, 0.04).r('head', -0.06, 0, wv * 0.04 * zest);
      p.r('legL', 0, 0, 0.06).r('legR', 0, 0, -0.06);
      propArm(p, t, 0);
      if (kind === 'hoodie') {
        // the least he can do: a hand lifted to shoulder height, two fingers' worth
        p.r('armR', -0.5, 0, -0.35).r('foreR', -2.0, 0, 0.1 + wv * 0.14).r('handR', 0, 0, wv * 0.3);
      } else if (kind === 'kol') {
        p.r('armR', 0, 0, -2.75 + wv * 0.22).r('foreR', 0, 0, -0.25 + wv * 0.55).r('handR', 0, 0, wv * 0.4);
      } else if (kind === 'lawyer') {
        // one finger raised: "a word, if I may"
        p.r('armR', -0.9, 0, -0.5).r('foreR', -1.75, 0, 0.1 + wv * 0.1).r('handR', -0.2, 0, wv * 0.2);
        p.r('head', 0.08, 0, 0);
      } else {
        p.r('armR', 0, 0, -2.35 + wv * 0.1).r('foreR', 0, 0, -0.5 + wv * 0.4).r('handR', 0, 0, wv * 0.3);
      }
    },
  };
}

/** People who turn up with an offer. Anchors: `head` (for a speech bubble), `hand` (right hand). */
export function createVisitor(kind: VisitorKind = 'suit'): Animated<VisitorState> {
  const k: VisitorKind = kind in HEIGHT ? kind : 'suit';
  const rig: Rig = puppet('cast_visitors', { key: k, base: 'visitors', glow: `visitor_${k}_glow`, role: k, height: HEIGHT[k] + 0.2, far: 28 });
  rig.root.name = 'visitor-' + k;
  const step = makePoser(rig, poses(k));
  return {
    root: rig.root,
    update(dt, t, state) {
      step(dt, t, state?.pose ?? 'idle');
    },
    anchors: { head: rig.anchor('head', 0, 0.42, 0), hand: rig.anchor('handR', 0, -0.1, 0) },
  };
}
