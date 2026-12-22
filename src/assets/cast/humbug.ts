/**
 * The Humbug: our original Christmas-hating villain. A tall, gaunt, moss-green goblin miser: crooked
 * stovepipe hat with the price still on it, coat full of moths, blood-red waistcoat, cracked monocle,
 * an underbite like a graveyard, a SHORT pin and a staff topped with a red down-arrow. He shorts Christmas.
 *
 * Model: art/cast_humbug.py -> public/models/cast_humbug.glb. Only the acting lives here.
 */
import * as THREE from 'three';
import type { Animated } from '../../core/model';
import { blink, hash, makePoser, smooth, type Pose } from './kit';
import { puppet } from './puppet';
import type { PersonState } from './mrsclaus';

const PI = Math.PI;

/** The Humbug's poses: the shared person poses plus his town routine. */
export interface HumbugState {
  /** `sneak` tiptoeing in, `steal` sprinting off with a sack of gifts, `dizzy` after a snowball. */
  pose: PersonState['pose'] | 'sneak' | 'steal' | 'dizzy';
}
type HumbugPose = HumbugState['pose'];

function poses(): Record<HumbugPose, (p: Pose, t: number) => void> {
  /** Eyes jump to a new spot every second or so; people who plot never look at one thing for long. */
  const dart = (t: number, k: number) => {
    const n = Math.floor(t * 0.8 + k);
    const f = smooth(((t * 0.8 + k) % 1) * 9);
    const at = (i: number) => hash(i * 3.7 + k) * 2 - 1;
    return at(n - 1) + (at(n) - at(n - 1)) * f;
  };
  /**
   * Hunch, breath, blink, face. `jaw` 0 shut .. 1 bellowing, `hunch` 1 = his usual stoop,
   * `scowl` pulls the brows into the nose (negative = startled).
   */
  const base = (p: Pose, t: number, jaw = 0, hunch = 1, extra: 'sack' | 'stars' | null = null, scowl = 0.4) => {
    const breath = Math.sin(t * 1.5);
    p.s('blink', blink(t, 5) ? 1 : 0.001);
    p.s('chest', 1, 1 + breath * 0.006, 1 + breath * 0.015);
    p.r('chest', 0.2 * hunch, 0, 0).r('neck', 0.42 * hunch, 0, 0).r('head', -0.4 * hunch, 0, 0);
    // he mutters figures to himself even with his mouth shut
    const mutter = Math.max(0, Math.sin(t * 0.37)) * Math.abs(Math.sin(t * 9)) * 0.05;
    p.r('jaw', jaw * 0.62 + mutter, 0, Math.sin(t * 2.1) * 0.02);
    const ex = dart(t, 0.3), ey = dart(t * 0.7, 4.1);
    p.r('eyeL', ey * 0.12, ex * 0.38, 0).r('eyeR', ey * 0.12, ex * 0.38, 0);
    p.p('browL', 0, -scowl * 0.012, 0).p('browR', 0, -scowl * 0.012, 0);
    p.r('browL', 0, 0, scowl * 0.22 + Math.sin(t * 0.8) * 0.04).r('browR', 0, 0, -scowl * 0.22 + Math.sin(t * 0.8 + 1) * 0.04);
    const flick = Math.pow(Math.max(0, Math.sin(t * 1.27)), 40) * 0.35;
    p.r('earL', 0, 0, -0.04 + breath * 0.02 - flick).r('earR', 0, 0, 0.04 - breath * 0.02);
    p.r('nose', breath * 0.02, 0, 0);
    // the crushed top of the hat is a beat behind the brim, the price ticket a beat behind that
    p.r('hat', breath * 0.01, 0, 0).r('hat2', Math.sin(t * 1.5 - 0.7) * 0.03, 0, Math.sin(t * 0.75) * 0.03);
    p.r('tag', Math.sin(t * 2.6) * 0.09, 0, Math.sin(t * 1.9) * 0.12);
    // pose scale multiplies, so the town extras are hidden here unless the pose asks for one
    p.s('sack', extra === 'sack' ? 1 : 0.001).s('stars', extra === 'stars' ? 1 : 0.001);
  };
  return {
    idle(p, t) {
      base(p, t);
      const twitch = Math.pow(Math.max(0, Math.sin(t * 0.9)), 30);
      p.p('hips', -0.01, Math.sin(t * 1.5) * 0.004, 0).r('hips', 0, -0.1, -0.02);
      p.r('chest', Math.sin(t * 0.7) * 0.02, 0.1 + Math.sin(t * 0.33) * 0.06, 0);
      p.r('neck', 0, Math.sin(t * 0.5) * 0.25, 0);
      p.r('head', twitch * 0.1, Math.sin(t * 0.5 - 0.5) * 0.25, 0.08 + twitch * 0.15);
      p.r('legL', -0.1, 0, 0.05).r('shinL', 0.12, 0, 0).r('legR', 0.06, 0, -0.07).r('shinR', 0.05, 0, 0);
      // staff planted in front, other hand drumming its fingers in the air
      p.r('armL', -0.15, 0, 0.42).r('foreL', -1.25, 0, 0);
      const drum = Math.sin(t * 11) * 0.12;
      p.r('armR', -0.35, 0, -0.12).r('foreR', -1.9, 0, 0.55).r('handR', 0.3, 0, 0).r('fing', 0, 0, -0.25 + drum * 2).r('idx', 0, 0, -0.1 - drum * 2);
      // a twitch lifts one brow: he has just thought of a new fee
      p.p('browL', 0, twitch * 0.022, 0).r('hat2', twitch * 0.12, 0, 0);
      p.r('tailL', 0.12 + Math.sin(t * 1.1) * 0.03, 0, 0).r('tailR', 0.12 + Math.sin(t * 1.1 + 1) * 0.03, 0, 0);
    },
    walk(p, t) {
      base(p, t, 0, 1.25);
      const w = t * 5.6;
      const s = Math.sin(w);
      const c = Math.cos(w);
      p.p('hips', 0, Math.abs(c) * 0.035 - 0.03, 0).r('hips', 0.05, s * 0.1, s * 0.03);
      p.r('chest', 0.06 + Math.abs(c) * 0.04, -s * 0.14, 0);
      p.r('head', -Math.abs(c) * 0.06, s * 0.06, 0);
      p.r('hat', -Math.abs(s) * 0.05, 0, 0).r('hat2', Math.abs(Math.sin(w - 0.9)) * 0.14 - 0.06, 0, -Math.sin(w - 0.9) * 0.07);
      p.r('tag', c * 0.35, 0, s * 0.3).r('nose', 0, 0, Math.sin(w - 0.6) * 0.06);
      p.r('earL', 0, 0, -Math.abs(c) * 0.1).r('earR', 0, 0, Math.abs(c) * 0.1);
      // long loping strides, knees high
      p.r('legL', s * 0.62 - 0.12, 0, 0).r('shinL', Math.max(0, c) * 1.0 + 0.15, 0, 0).r('footL', -Math.max(0, c) * 0.4 + s * 0.2, 0, 0);
      p.r('legR', -s * 0.62 - 0.12, 0, 0).r('shinR', Math.max(0, -c) * 1.0 + 0.15, 0, 0).r('footR', -Math.max(0, -c) * 0.4 - s * 0.2, 0, 0);
      // staff swings and stabs the ground in step
      p.r('armL', -0.3 - s * 0.3, 0, 0.15).r('foreL', -1.1, 0, 0);
      p.r('armR', s * 0.5, 0, -0.1).r('foreR', -0.7 - Math.max(0, -s) * 0.4, 0, 0.2).r('handR', 0.3, 0, 0);
      p.r('tailL', 0.4 + c * 0.2, 0, 0.05).r('tailR', 0.4 - c * 0.2, 0, -0.05);
    },
    point(p, t) {
      base(p, t, 0.35 + Math.abs(Math.sin(t * 8.5)) * 0.4, 0.8, null, 1);
      const jab = Math.pow(Math.max(0, Math.sin(t * 3)), 2);
      p.p('hips', 0, -0.03, 0.03).r('hips', 0.05, 0.12, 0);
      p.r('chest', 0.22 + jab * 0.05, 0.3, 0);
      p.r('neck', 0.1, -0.22, 0);
      p.r('head', 0.05, -0.12, 0.12 + Math.sin(t * 17) * 0.015);
      p.r('legL', 0.22, 0, 0.06).r('shinL', 0.1, 0, 0).r('legR', -0.42, 0, -0.05).r('shinR', 0.5, 0, 0).r('footR', -0.1, 0, 0);
      // the accusing finger
      p.r('armR', -1.72 - jab * 0.08, 0.25, 0).r('foreR', -0.05, 0, 0).r('handR', 0.1, 0, 0).r('fing', 0, 0, 1.9);
      p.r('hat2', -jab * 0.12, 0, 0).r('tag', jab * 0.5, 0, 0);
      // staff drawn back like a club
      p.r('armL', 0.45, 0, 0.55).r('foreL', -1.0, 0, 0);
      p.r('tailL', 0.45, 0, 0.1).r('tailR', 0.45, 0, -0.1);
    },
    rage(p, t) {
      const beat = t * 7;
      const sl = Math.sin(beat);
      const st = Math.abs(sl);
      base(p, t, 0.85 + Math.sin(beat * 2) * 0.2, 0.2, null, 1.4);
      p.p('hips', 0, st * 0.05 - 0.03, 0).r('hips', 0, 0, sl * 0.05);
      p.r('chest', -0.12, sl * 0.12, -sl * 0.05);
      p.r('neck', -0.1, 0, 0);
      p.r('head', -0.3, Math.sin(t * 16) * 0.14, Math.sin(t * 23) * 0.05);
      // the hat jumps off his head with every stomp
      p.p('hat', 0, st * 0.09, 0).r('hat', -st * 0.25, 0, sl * 0.15).r('hat2', st * 0.3 - 0.1, 0, -sl * 0.2).r('tag', st * 1.1, 0, sl * 0.8);
      p.r('earL', 0, 0, 0.35 + st * 0.2).r('earR', 0, 0, -0.35 - st * 0.2).r('fing', 0, 0, 0.9).r('idx', 0, 0, 0.9);
      p.p('eyeL', 0, 0, st * 0.006).p('eyeR', 0, 0, st * 0.006);
      p.r('legL', -Math.max(0, sl) * 0.8, 0, 0.08).r('shinL', Math.max(0, sl) * 1.3, 0, 0);
      p.r('legR', -Math.max(0, -sl) * 0.8, 0, -0.08).r('shinR', Math.max(0, -sl) * 1.3, 0, 0);
      const sh = Math.sin(t * 19) * 0.22;
      p.r('armL', -2.55 + sh * 0.5, 0, 0.4).r('foreL', -0.45, 0, 0);
      p.r('armR', -2.3 - sh, 0, -0.45).r('foreR', -1.1 + sh, 0, 0).r('handR', 0.9, 0, 0);
      p.r('tailL', 0.8 + sl * 0.4, 0, 0.2).r('tailR', 0.8 - sl * 0.4, 0, -0.2);
    },
    /** Tiptoe: knees up to his chin, shoulders round his ears, eyes everywhere. */
    sneak(p, t) {
      base(p, t, 0, 1.35, null, -0.25);
      const w = t * 3.3;
      const s = Math.sin(w);
      const c = Math.cos(w);
      // each foot hangs in the air, then is placed toe first
      const liftL = Math.pow(Math.max(0, c), 0.7), liftR = Math.pow(Math.max(0, -c), 0.7);
      p.p('hips', s * 0.02, -0.075 + Math.abs(s) * 0.03, 0).r('hips', 0.1, s * 0.12, -s * 0.04);
      p.r('chest', 0.16, -s * 0.1, s * 0.03);
      // looking over one shoulder, then the other, with a start now and then
      const look = Math.sin(t * 1.1) * 0.75 + Math.sin(t * 2.7) * 0.15;
      p.r('neck', -0.1, look * 0.5, 0).r('head', 0.05, look * 0.6, look * 0.08);
      p.r('hat', -0.05 - Math.abs(c) * 0.04, 0, 0).r('hat2', 0.05 * s, 0, -look * 0.12);
      // ears up like a guilty cat's, fingers walking on air
      p.r('earL', 0, look * 0.2, 0.28).r('earR', 0, look * 0.2, -0.28);
      p.r('eyeL', 0, look * 0.35, 0).r('eyeR', 0, look * 0.35, 0);
      p.r('fing', 0, 0, 0.5 + s * 0.3).r('idx', 0, 0, 0.3 - s * 0.35);
      p.r('legL', s * 0.32 - 0.3 - liftL * 0.75, 0, 0.06).r('shinL', 0.45 + liftL * 1.25, 0, 0).r('footL', 0.55 - liftL * 0.25, 0, 0);
      p.r('legR', -s * 0.32 - 0.3 - liftR * 0.75, 0, -0.06).r('shinR', 0.45 + liftR * 1.25, 0, 0).r('footR', 0.55 - liftR * 0.25, 0, 0);
      // elbows out, hands dangling in front of his chest; the staff hugged close
      const paw = Math.sin(w * 2) * 0.08;
      p.p('armL', 0, 0.035, 0).p('armR', 0, 0.035, 0);
      p.r('armL', -0.5 + paw, 0, 0.5).r('foreL', -1.75, 0, -0.35);
      p.r('armR', -0.6 - paw, 0, -0.55).r('foreR', -1.9, 0, 0.4).r('handR', 0.7 + paw * 2, 0, 0);
      p.r('tailL', 0.25 + c * 0.1, 0, 0.04).r('tailR', 0.25 - c * 0.1, 0, -0.04);
    },
    /** Running flat out with the sack over his shoulder. No staff. */
    steal(p, t) {
      // grinning: the jaw hangs open and bounces
      base(p, t, 0.45 + Math.abs(Math.sin(t * 11.5)) * 0.3, 1.1, 'sack', 0.1);
      p.s('propL', 0.001);
      const w = t * 11.5;
      const s = Math.sin(w);
      const c = Math.cos(w);
      p.p('hips', 0, Math.abs(c) * 0.06 - 0.05, 0).r('hips', 0.32, s * 0.16, s * 0.04);
      p.r('chest', 0.16, -s * 0.2, 0);
      p.r('neck', -0.3, 0, 0).r('head', 0.1, Math.sin(t * 2.3) * 0.5, 0);
      // the hat hangs on by a thread, the sack bounces
      p.p('hat', 0, 0.01 + Math.abs(s) * 0.02, 0).r('hat', -0.2 - Math.abs(c) * 0.1, 0, 0.1).r('hat2', -0.2 + Math.abs(s) * 0.25, 0, 0).r('tag', 1.2 + c * 0.3, 0, s * 0.5);
      p.r('earL', 0, 0.5, 0.15 + c * 0.12).r('earR', 0, -0.5, -0.15 - c * 0.12).r('fing', 0, 0, 0.9).r('idx', 0, 0, 0.9);
      p.r('sack', Math.abs(c) * 0.12 - 0.08, 0, s * 0.06);
      p.r('legL', s * 1.05 - 0.35, 0, 0).r('shinL', 0.25 + Math.max(0, c) * 1.7, 0, 0).r('footL', s * 0.4 - 0.1, 0, 0);
      p.r('legR', -s * 1.05 - 0.35, 0, 0).r('shinR', 0.25 + Math.max(0, -c) * 1.7, 0, 0).r('footR', -s * 0.4 - 0.1, 0, 0);
      // right fist clamps the sack at his shoulder, left arm pumps
      p.r('armR', -2.5, 0, -0.12).r('foreR', -2.05, 0, 0).r('handR', 0.3, 0, 0);
      p.r('armL', -s * 1.0 + 0.1, 0, 0.18).r('foreL', -1.5, 0, 0);
      p.r('tailL', 0.3 + c * 0.15, 0, 0.12).r('tailR', 0.2 - c * 0.12, 0, -0.06); // the sack holds them down
    },
    /** Hit: staggering on the spot, stars round his head. */
    dizzy(p, t) {
      base(p, t, 0.6 + Math.sin(t * 3) * 0.2, 0.5, 'stars', -0.7);
      // the eyes roll round, each on its own errand
      p.r('eyeL', Math.sin(t * 6) * 0.4, Math.cos(t * 6) * 0.4, 0).r('eyeR', Math.sin(t * 4.7 + 2) * 0.4, -Math.cos(t * 4.7 + 2) * 0.4, 0);
      p.r('stars', 0.12, t * 5.5, 0);
      p.s('blink', Math.sin(t * 9) > 0.2 ? 1 : 0.001);
      const w = t * 2.6;
      const sx = Math.sin(w), cz = Math.cos(w);
      // the whole man describes a slow cone over his feet
      p.p('hips', sx * 0.07, -0.05 + Math.sin(w * 2) * 0.012, cz * 0.05).r('hips', cz * 0.1, 0, -sx * 0.12);
      p.r('chest', cz * 0.14, Math.sin(w * 0.5) * 0.2, -sx * 0.16);
      p.r('neck', -cz * 0.2, 0, sx * 0.22).r('head', Math.sin(w + 0.9) * 0.28, Math.sin(w * 0.5) * 0.3, Math.cos(w + 0.9) * 0.3);
      p.p('hat', 0, 0.01, 0).r('hat', -0.3 + cz * 0.12, 0, 0.35 + sx * 0.14).r('hat2', cz * 0.2, 0, -sx * 0.25).r('tag', cz * 0.5, 0, sx * 0.7);
      p.r('earL', 0, 0, -0.3 + sx * 0.1).r('earR', 0, 0, 0.3 + sx * 0.1).r('nose', 0, 0, sx * 0.2);
      // knees knocking, feet shuffling to stay under him
      const stepL = Math.max(0, Math.sin(w * 2)), stepR = Math.max(0, -Math.sin(w * 2));
      p.r('legL', -0.2 - cz * 0.12 - stepL * 0.25, 0, -0.14 + sx * 0.14).r('shinL', 0.5 + stepL * 0.45, 0, 0).r('footL', -0.2, 0, 0);
      p.r('legR', -0.2 - cz * 0.12 - stepR * 0.25, 0, 0.14 + sx * 0.14).r('shinR', 0.5 + stepR * 0.45, 0, 0).r('footR', -0.2, 0, 0);
      // arms out for a balance he does not have
      p.r('armL', -0.3 + cz * 0.3, 0, 0.75 + sx * 0.3).r('foreL', -0.5, 0, 0);
      p.r('armR', -0.3 - cz * 0.3, 0, -0.95 + sx * 0.3).r('foreR', -0.6 + Math.sin(w * 2) * 0.3, 0, 0).r('handR', 0.5, 0, 0);
      p.r('tailL', 0.3 + cz * 0.2, 0, 0.1).r('tailR', 0.3 + cz * 0.2, 0, -0.1);
    },
  };
}

/** Where the staff points, in the model's own frame, per pose (XYZ euler; identity = finial toward +Z). */
function staffAim(pose: HumbugPose, t: number, e: THREE.Euler): void {
  switch (pose) {
    case 'idle': // planted upright beside him, a slight lean
      e.set(-PI / 2 + 0.06, 0, 0.05);
      break;
    case 'walk': // swinging forward and back, stabbing the ground
      e.set(-PI / 2 + Math.sin(t * 5.6) * 0.3, 0, 0.04);
      break;
    case 'point': // drawn back over the shoulder like a club
      e.set(-PI / 2 - 0.9, 0.3, 0);
      break;
    case 'sneak': // held upright against his chest, like a candle
      e.set(-PI / 2 + 0.12, 0, -0.12 + Math.sin(t * 3.3) * 0.04);
      break;
    case 'steal': // dropped (the bone is scaled away); keep it where the walk had it
      e.set(-PI / 2, 0, 0.04);
      break;
    case 'dizzy': // waving about as he tries to lean on it
      e.set(-PI / 2 + 0.3 + Math.cos(t * 2.6) * 0.3, 0, 0.35 + Math.sin(t * 2.6) * 0.3);
      break;
    default: {
      // rage: brandished at the sky
      const sh = Math.sin(t * 19) * 0.2;
      e.set(-PI / 2 + 0.25 + sh, 0, -0.3 + Math.cos(t * 17) * 0.2);
    }
  }
}

export function createHumbugModel(): Animated<HumbugState> {
  const rig = puppet('cast_humbug', { key: 'humbug', base: 'humbug', glow: 'humbug_glow', role: 'h', height: 2.15, far: 32 });
  const step = makePoser(rig, poses());
  const aim = new THREE.Euler();
  const target = new THREE.Quaternion();
  const cur = new THREE.Quaternion();
  let first = true;
  return {
    root: rig.root,
    update(dt, t, state) {
      const pose = state?.pose ?? 'idle';
      step(dt, t, pose);
      staffAim(pose, t, aim);
      target.setFromEuler(aim);
      if (first || dt <= 0) cur.copy(target);
      else cur.slerp(target, 1 - Math.exp(-dt * 10));
      first = false;
      rig.aim('propL', cur);
    },
    anchors: { head: rig.anchor('head', 0, 0.12, 0), hand: rig.anchor('handR', 0, -0.2, 0) },
  };
}
