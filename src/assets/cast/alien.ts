/**
 * A Grey on foot: 1.2 m, enormous veined head, enormous black eyes, a proud pot belly and a
 * runny nose. Funny and a little disgusting rather than scary.
 *
 * Sculpted and baked in Blender (art/cast_alien.py -> cast_alien.glb); this file only moves it.
 * The same file carries `pilot_head`, the head the saucer's pilot wears (see machines.ts).
 */
import type { Animated } from '../../core/model';
import { rigged } from '../../models';
import { type Pose, Rig, blink, makePoser, smooth } from './kit';
import type { PersonState } from './mrsclaus';

export const ACID = 0x7dff5a;

/** 0..1..0 over [a, b], with soft ends `e` seconds long. */
const win = (t: number, a: number, b: number, e = 0.25) => smooth((t - a) / e) * smooth((b - t) / e);

/** How long one round of his idle habits takes. */
const HABITS = 15;

function poses(): Record<PersonState['pose'], (p: Pose, t: number) => void> {
  /** Things he does whatever else he is doing: blink, breathe, wobble, drip. */
  const base = (p: Pose, t: number, mouth = 0.001, tongue = 0.001, jiggle = 0) => {
    p.s('blink', blink(t * 0.8, 17) ? 1 : 0.001);
    p.s('mouth', mouth);
    p.s('tongue', tongue);
    const br = Math.sin(t * 2.4);
    p.s('chest', 1, 1 + br * 0.012, 1 + br * 0.03);
    // the belly breathes a beat behind the chest and wobbles when he moves
    const wob = Math.sin(t * 11) * jiggle;
    p.s('belly', 1 + Math.sin(t * 2.4 - 0.9) * 0.035 - wob * 0.05, 1 + wob * 0.09, 1 + Math.sin(t * 2.4 - 0.9) * 0.07 - wob * 0.04);
    p.r('belly', wob * 0.12, 0, Math.cos(t * 11) * jiggle * 0.1);
    // the drip: grows, stretches, and gets sniffed back up
    const d = (t * 0.27) % 1;
    const hang = d < 0.9 ? d / 0.9 : 1 - (d - 0.9) / 0.1;
    p.s('drip', 0.7 + hang * 0.5, 0.5 + hang * hang * 2.6, 0.7 + hang * 0.5);
    // knock knees
    p.r('legL', 0, 0, -0.14).r('shinL', 0, 0, 0.24).r('footL', 0, 0.25, -0.1);
    p.r('legR', 0, 0, 0.14).r('shinR', 0, 0, -0.24).r('footR', 0, -0.25, 0.1);
    return d > 0.9 ? 1 - Math.abs((d - 0.95) / 0.05) : 0;
  };
  return {
    idle(p, t) {
      const c = t % HABITS;
      const pick = win(c, 4.2, 7.6, 0.45); // a finger up the nose slit
      const look = win(c, 7.4, 8.8, 0.3); // ...and a look at what came out
      const lick = win(c, 10.4, 11.9, 0.14); // the tongue cleans an eyeball
      const pat = win(c, 12.6, 14.4, 0.3); // a satisfied slap of the belly
      const slap = pat * Math.max(0, Math.sin((c - 12.6) * 9));
      const sniff = base(p, t, lick > 0.02 ? 1.1 : 0.001, 0.001 + lick, 0.25 * pat + 0.12 * pick);
      const busy = Math.max(pick, look);

      // curious head tilts, snapping from one side to the other
      const tilt = Math.tanh(Math.sin(t * 0.9) * 3) * 0.24 * (1 - busy) * (1 - lick);
      p.p('hips', 0, Math.sin(t * 2.4) * 0.004 - slap * 0.008, 0);
      p.r('chest', 0.05 - pat * 0.12, Math.sin(t * 0.45) * 0.12 * (1 - busy), 0);
      p.r(
        'head',
        0.05 + Math.sin(t * 1.9) * 0.03 - pick * 0.22 + look * 0.3 - sniff * 0.2 - lick * 0.1,
        Math.sin(t * 0.6) * 0.3 * (1 - busy) * (1 - lick) - pick * 0.12 + look * 0.25,
        tilt + pick * 0.1 + lick * 0.16 + Math.sin(t * 38) * 0.02 * lick,
      );
      if (lick > 0.02) p.r('tongue', Math.sin(t * 17) * 0.05, 0, Math.sin(t * 13) * 0.07);

      // steepled, twiddling fingers: plotting something
      const tw = Math.sin(t * 9) * 0.08;
      const restL = 1 - pat;
      const restR = 1 - busy;
      p.r('armL', -0.5 * restL, 0, 0.22 * restL).r('foreL', -1.45 * restL, 0, -0.85 * restL).r('handL', tw * 3 * restL, 0, (-0.35 + tw) * restL);
      p.r('armR', -0.5 * restR, 0, -0.22 * restR).r('foreR', -1.45 * restR, 0, 0.85 * restR).r('handR', -tw * 3 * restR, 0, (0.35 + tw) * restR);
      // right hand: up the nose, a good rummage, out, hold it up to the light, flick
      const dig = Math.sin(t * 13) * 0.05 * pick;
      p.r('armR', -0.95 * pick, 0, -0.16 * pick).r('foreR', (-2.3 + dig) * pick, 0, 0.36 * pick).r('handR', (0.25 + dig * 3) * pick, 0, -0.1 * pick);
      const flick = look * Math.max(0, Math.sin((c - 8.2) * 22)) * (c > 8.2 ? 1 : 0);
      p.r('armR', -1.35 * look, 0, -0.2 * look).r('foreR', -0.75 * look, 0, 0.45 * look).r('handR', (-0.5 + flick * 1.4) * look, 0, 0.2 * look);
      // left hand: pat pat pat
      p.r('armL', (-0.25 + slap * 0.12) * pat, 0, 0.3 * pat).r('foreL', (-1.1 + slap * 0.35) * pat, 0, -1.1 * pat).r('handL', 0.3 * pat, 0, -0.3 * pat);
    },
    walk(p, t) {
      base(p, t, 0.001, 0.001, 0.5);
      const w = t * 8.5;
      const s = Math.sin(w);
      const c = Math.cos(w);
      p.p('hips', 0, Math.abs(c) * 0.02 - 0.01, 0).r('hips', 0, s * 0.18, s * 0.1);
      p.r('chest', 0.12, -s * 0.2, -s * 0.06);
      // the belly arrives a moment after the rest of him
      p.p('belly', 0, -Math.abs(Math.cos(w - 0.7)) * 0.012, 0).r('belly', 0, 0, Math.sin(w - 0.7) * 0.14);
      // the head lags behind the body like a bobble-head
      p.r('head', -0.1 + Math.abs(c) * 0.08, s * 0.1, -Math.sin(w - 0.9) * 0.16);
      p.r('legL', s * 0.7, 0, 0).r('shinL', Math.max(0, c) * 0.9, 0, 0).r('footL', -Math.max(0, c) * 0.3, 0, 0);
      p.r('legR', -s * 0.7, 0, 0).r('shinR', Math.max(0, -c) * 0.9, 0, 0).r('footR', -Math.max(0, -c) * 0.3, 0, 0);
      // floppy dangling arms
      p.r('armL', -s * 0.5, 0, 0.18).r('foreL', -0.2 - Math.sin(w - 0.8) * 0.3, 0, 0).r('handL', Math.sin(w - 1.5) * 0.4, 0, 0);
      p.r('armR', s * 0.5, 0, -0.18).r('foreR', -0.2 + Math.sin(w - 0.8) * 0.3, 0, 0).r('handR', -Math.sin(w - 1.5) * 0.4, 0, 0);
    },
    point(p, t) {
      base(p, t, 0.8, 0.001, 0.1);
      const jab = Math.sin(t * 5) * 0.05;
      p.r('hips', 0, 0.15, 0.05);
      p.r('chest', 0.1, 0.3, 0);
      p.r('head', -0.05, -0.25, -0.22 + Math.sin(t * 2.2) * 0.05);
      p.r('armR', -1.5 + jab, 0.25, 0).r('foreR', -0.08, 0, 0).r('handR', 0, 0, 0);
      // the other hand scratches his behind while he gives orders
      const scr = Math.sin(t * 12) * 0.08;
      p.r('armL', 0.55, 0, 0.3).r('foreL', -0.75 + scr, 0, -0.9).r('handL', 0.4 + scr * 2, 0, -0.4);
      p.r('legR', -0.2, 0, 0);
    },
    rage(p, t) {
      const beat = t * 9;
      const j = Math.max(0, Math.sin(beat));
      // screaming, tongue flapping, belly going everywhere
      base(p, t, 1.15 + Math.sin(beat * 2) * 0.2, 0.55 + Math.sin(beat * 2) * 0.12, 0.9);
      p.r('tongue', 0.5 + Math.sin(t * 31) * 0.25, Math.sin(t * 23) * 0.3, -0.9 + Math.sin(t * 27) * 0.3);
      p.p('hips', 0, j * 0.09, 0);
      p.r('chest', -0.1, Math.sin(beat * 0.5) * 0.25, 0);
      p.r('head', -0.25, Math.sin(t * 31) * 0.1, Math.sin(t * 27) * 0.1);
      p.r('legL', -j * 0.5, 0, 0.2).r('shinL', j * 0.9, 0, 0);
      p.r('legR', -j * 0.3, 0, -0.2).r('shinR', j * 0.6, 0, 0);
      const sh = Math.sin(t * 22) * 0.3;
      p.r('armL', -2.7 + sh, 0, 0.45).r('foreL', -0.7 - sh, 0, 0).r('handL', 1.2, 0, 0);
      p.r('armR', -2.7 - sh, 0, -0.45).r('foreR', -0.7 + sh, 0, 0).r('handR', 1.2, 0, 0);
    },
  };
}

export function createAlienModel(): Animated<PersonState> {
  const src = rigged('cast_alien');
  // the pilot's spare head lives in the same file
  src.root.getObjectByName('pilot_head')?.removeFromParent();
  const rig = new Rig(src);
  const step = makePoser(rig, poses());
  // every Grey starts his habits somewhere else, so a crowd does not pick its noses in step
  const off = (serial++ * 5.37) % HABITS;
  return {
    root: rig.root,
    update(dt, t, state) {
      step(dt, t + off, state?.pose ?? 'idle');
    },
    anchors: { head: rig.anchor('head', 0, 0.25, 0), hand: rig.anchor('handR', 0, -0.08, 0) },
  };
}
let serial = 0;
