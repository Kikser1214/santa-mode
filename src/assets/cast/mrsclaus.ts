/**
 * Baba Mrazica, grandmother of winter and chief operating officer: red headscarf, half-moon glasses,
 * a vest with every rose her mother knew, felt boots, the list in one hand and the rolling pin in the other.
 * She has buried two governments and a yeti. Her look ends arguments.
 *
 * Model: art/cast_baba.py -> public/models/cast_baba.glb. Only the acting lives here.
 */
import type { Animated } from '../../core/model';
import { blink, hash, makePoser, smooth, type Pose } from './kit';
import { puppet } from './puppet';

export interface PersonState {
  pose: 'idle' | 'walk' | 'point' | 'rage';
}

/** 0 → 1 → 0 once every `every` seconds, lasting `len`; `at` shifts it. */
function now(t: number, every: number, len: number, at = 0): number {
  const x = (((t + at) % every) + every) % every;
  return x > len ? 0 : smooth(Math.min(x, len - x) / Math.min(0.35, len / 2));
}

function poses(): Record<PersonState['pose'], (p: Pose, t: number) => void> {
  /** Breath, blink, eyes. `glare` drops the brows onto the glasses. */
  const base = (p: Pose, t: number, mouth = 0.001, glare = 0.3) => {
    const b = Math.sin(t * 1.7);
    p.s('chest', 1, 1 + b * 0.006, 1 + b * 0.012);
    p.s('bust', 1, 1 + Math.sin(t * 1.7 - 0.4) * 0.012, 1 + Math.sin(t * 1.7 - 0.4) * 0.02);
    p.s('blink', blink(t, 41) ? 1 : 0.001);
    p.s('mouth', mouth);
    const n = Math.floor(t * 0.55), f = smooth(((t * 0.55) % 1) * 8);
    const at = (i: number) => hash(i * 5.1 + 2) * 2 - 1;
    const ex = (at(n - 1) + (at(n) - at(n - 1)) * f) * 0.3;
    p.r('eyeL', 0, ex, 0).r('eyeR', 0, ex, 0);
    p.p('browL', 0, -glare * 0.01, 0).p('browR', 0, -glare * 0.01, 0);
    p.r('browL', 0, 0, glare * 0.16).r('browR', 0, 0, -glare * 0.16);
    p.r('knot', -0.03 + Math.sin(t * 1.7 - 0.8) * 0.03, 0, 0);
  };
  return {
    /** Weight on one hip, pin on her shoulder, reading the list. Now and then the look. */
    idle(p, t) {
      const look = now(t, 9, 2.6, 2); // over the glasses, straight at you
      const lick = now(t, 13, 1.5, 7); // a sniff that settles the matter
      base(p, t, 0.001, 0.25 + look * 1.1);
      const sway = Math.sin(t * 0.55);
      p.p('hips', 0.016 * sway, Math.sin(t * 1.7) * 0.003 - Math.abs(sway) * 0.004, 0).r('hips', 0, 0, 0.03 * sway);
      p.r('skirt', 0, Math.sin(t * 0.55 - 0.5) * 0.03, -0.03 * sway);
      p.r('chest', -0.04, Math.sin(t * 0.5) * 0.05, -0.03 * sway);
      p.r('head', 0.17 - look * 0.02 - lick * 0.1, 0.22 * (1 - look) + Math.sin(t * 0.42) * 0.06, -0.03 + look * 0.08);
      p.r('eyeL', 0.12 - look * 0.3, 0.1 * (1 - look), 0).r('eyeR', 0.12 - look * 0.3, 0.1 * (1 - look), 0);
      p.p('nose', 0, lick * 0.006, 0).r('nose', 0, 0, lick * Math.sin(t * 22) * 0.05);
      // the list, held out far enough to read
      p.r('armL', -0.28, 0, 0.16).r('foreL', -1.05, -0.35, 0).r('propL', 0.45, 0.2, 0.1);
      // the pin taps her shoulder: a metronome for other people's nerves
      const tap = Math.pow(Math.max(0, Math.sin(t * 3.6)), 4) * (1 - look);
      p.r('armR', -0.2, 0, -0.16).r('foreR', -1.75 + tap * 0.12, 0.2, 0).r('propR', -0.25 - tap * 0.3 + look * 0.5, 0, 0);
      const toe = Math.pow(Math.max(0, Math.sin(t * 5.5)), 6) * look;
      p.r('footR', -0.4 * toe, -0.25, 0).r('footL', 0, 0.2, 0);
      p.r('bun', Math.sin(t * 1.7) * 0.02, 0, sway * 0.03);
    },
    /** An icebreaker: short steps, wide roll, the skirt always half a beat behind. */
    walk(p, t) {
      base(p, t, 0.001, 0.7);
      const w = t * 8.2;
      const s = Math.sin(w), c = Math.cos(w);
      const late = Math.sin(w - 0.8);
      const drop = Math.abs(c);
      p.p('hips', -s * 0.02, drop * 0.022 - 0.014, 0).r('hips', 0.02, s * 0.07, s * 0.045);
      p.r('skirt', 0.02 + Math.abs(late) * 0.03, -late * 0.06, -late * 0.07);
      p.r('chest', 0.06, -s * 0.14, -s * 0.05);
      p.p('bust', 0, -Math.abs(Math.cos(w - 0.6)) * 0.008, 0);
      p.r('head', 0.02 - drop * 0.02, s * 0.06, s * 0.012);
      p.r('bun', Math.cos(w - 0.9) * 0.08, 0, late * 0.08).r('knot', -drop * 0.15, 0, late * 0.08);
      p.p('footL', 0, Math.max(0, c) * 0.055, s * 0.17).r('footL', -Math.max(0, c) * 0.4 + Math.max(0, s) * 0.12, 0, 0);
      p.p('footR', 0, Math.max(0, -c) * 0.055, -s * 0.17).r('footR', -Math.max(0, -c) * 0.4 + Math.max(0, -s) * 0.12, 0, 0);
      p.r('armL', -0.2 - s * 0.12, 0, 0.18).r('foreL', -1.25, -0.4, 0).r('propL', 0.25, 0.2, 0.1);
      p.r('armR', s * 0.6, 0, -0.16).r('foreR', -0.45 - Math.max(0, s) * 0.45, 0, 0).r('propR', 0.35, 0, 0);
    },
    /** The rolling pin picks somebody out. */
    point(p, t) {
      const jab = Math.pow(Math.max(0, Math.sin(t * 2.4)), 3);
      base(p, t, 0.35 + Math.abs(Math.sin(t * 9)) * 0.5, 1.2);
      p.p('hips', -0.012, -jab * 0.008, 0.01 + jab * 0.025);
      p.r('skirt', -0.03 - jab * 0.03, 0, 0.02);
      p.r('chest', 0.07 + jab * 0.07, 0.32, 0.03);
      p.r('head', -0.06 + jab * 0.05, -0.3, 0.08);
      p.r('knot', -jab * 0.2, 0, 0).r('bun', jab * 0.12, 0, 0);
      p.r('armR', -1.42 - jab * 0.1, 0.1, 0.05).r('foreR', -0.12, 0, 0).r('propR', PI_2 - 0.1 - jab * 0.12, 0, 0);
      // the list on her hip: your name is on it
      p.r('armL', 0.2, 0, 0.5).r('foreL', -0.7, 0, -0.85).r('propL', 0.2, 0, 0.6);
      p.r('footR', 0, -0.3, 0).p('footR', 0, 0, 0.06).r('footL', 0, 0.25, 0);
    },
    /** Beating the air flat. The floor feels it. */
    rage(p, t) {
      const beat = t * 8.5;
      const slam = Math.pow(Math.max(0, Math.sin(beat)), 2);
      const late = Math.pow(Math.max(0, Math.sin(beat - 0.5)), 2);
      base(p, t, 0.85 + Math.sin(beat * 2) * 0.25, 1.6);
      const tremble = Math.sin(t * 43) * 0.01;
      p.p('hips', tremble, -0.025 * slam, 0);
      p.r('skirt', 0.05 - late * 0.06, 0, Math.sin(beat) * 0.03);
      p.r('chest', 0.16 + slam * 0.2, Math.sin(beat * 0.5) * 0.12, tremble * 2);
      p.p('bust', 0, -late * 0.012, 0);
      p.r('head', -0.2 + slam * 0.08, Math.sin(t * 15) * 0.12, tremble * 3);
      p.r('bun', Math.sin(t * 19) * 0.16, 0, Math.cos(t * 16) * 0.16).r('knot', -late * 0.45, 0, Math.sin(t * 17) * 0.2);
      p.r('armL', -2.5 + Math.sin(beat) * 0.25, 0, 0.45).r('foreL', -0.55, 0, 0).r('propL', 0.9, 0, 0.3 + Math.sin(t * 21) * 0.15);
      p.r('armR', -2.5 + slam * 1.5, 0, -0.25).r('foreR', -1.1 + slam * 0.75, 0, 0).r('propR', -0.3 + slam * 0.8, 0, 0);
      p.p('footR', 0, (1 - slam) * 0.07, 0.05).r('footR', -(1 - slam) * 0.4, -0.2, 0).r('footL', 0, 0.2, 0);
    },
  };
}
const PI_2 = Math.PI / 2;

export function createMrsClausModel(): Animated<PersonState> {
  const rig = puppet('cast_baba', { key: 'baba', base: 'baba', role: 'b', height: 1.8, far: 30 });
  const step = makePoser(rig, poses());
  return {
    root: rig.root,
    update(dt, t, state) {
      step(dt, t, state?.pose ?? 'idle');
    },
    anchors: { head: rig.anchor('head', 0, 0.13, 0), hand: rig.anchor('handR', 0, -0.04, 0) },
  };
}
