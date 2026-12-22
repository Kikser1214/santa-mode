/** Every sound effect, built from synth primitives on any BaseAudioContext. */
import type { Sfx } from './types';
import type { Chain } from './chain';
import {
  bell, brass, env, filter, gain, hold, kick, musicBox, noise, osc, pluck, rng, sleigh, sweep, timpani, woodblock,
  type Ctx, type Rng,
} from './synth';

export interface S {
  ctx: Ctx;
  t: number;
  /** Straight to the sfx bus (after volume + pan). */
  dry: AudioNode;
  /** Same, plus a reverb send. */
  wet: AudioNode;
  /** Random pitch multiplier for this play and the same in semitones. */
  P: number;
  ps: number;
  r: Rng;
}

/** Thump: pitched sine drop + lowpassed noise. */
function thump(s: S, at: number, vel: number, f0: number, f1: number, tau = 0.08, nf = 900) {
  const { ctx } = s;
  const g = gain(ctx, 0, s.dry);
  env(g.gain, at, 0.002, vel, tau);
  const o = osc(ctx, 'sine', f0 * s.P, at, at + tau * 8, g);
  o.frequency.exponentialRampToValueAtTime(f1 * s.P, at + tau * 1.2);
  const ng = gain(ctx, 0, s.dry);
  env(ng.gain, at, 0.001, vel * 0.55, tau * 0.4);
  noise(ctx, at, tau * 4, filter(ctx, 'lowpass', nf, 0.7, ng), s.r);
}

function tink(s: S, at: number, f: number, vel: number, tau = 0.04, dest = s.wet) {
  const g = gain(s.ctx, 0, dest);
  env(g.gain, at, 0.0008, vel, tau);
  osc(s.ctx, 'sine', f, at, at + tau * 8, g);
}

/** Sine with a frequency path [t offset, f] and vibrato. */
function glideTone(s: S, at: number, path: [number, number][], vel: number, type: OscillatorType, vibHz: number, vibDepth: number, dest = s.dry, a = 0.03) {
  const { ctx } = s;
  const end = at + path[path.length - 1][0];
  const g = gain(ctx, 0, dest);
  hold(g.gain, at, a, vel, end - 0.04, 0.03);
  const o = osc(ctx, type, path[0][1] * s.P, at, end + 0.3, g);
  for (let i = 1; i < path.length; i++) o.frequency.exponentialRampToValueAtTime(path[i][1] * s.P, at + path[i][0]);
  if (vibDepth > 0) {
    const vg = gain(ctx, vibDepth);
    vg.connect(o.frequency);
    osc(ctx, 'sine', vibHz, at, end + 0.3, vg);
  }
  return o;
}

export const SFX: Record<Sfx, (s: S) => number> = {
  click(s) {
    const { ctx, t } = s;
    const g = gain(ctx, 0, s.dry);
    env(g.gain, t, 0.001, 0.32, 0.012);
    const o = osc(ctx, 'sine', 1900 * s.P, t, t + 0.1, g);
    o.frequency.exponentialRampToValueAtTime(1100 * s.P, t + 0.03);
    const ng = gain(ctx, 0, s.dry);
    env(ng.gain, t, 0.0005, 0.18, 0.004);
    noise(ctx, t, 0.03, filter(ctx, 'highpass', 4000, 0.7, ng), s.r);
    return 0.08;
  },
  pop(s) {
    const { ctx, t } = s;
    const g = gain(ctx, 0, s.dry);
    env(g.gain, t, 0.001, 0.3, 0.03);
    const o = osc(ctx, 'sine', 420 * s.P, t, t + 0.18, g);
    o.frequency.exponentialRampToValueAtTime(820 * s.P, t + 0.05);
    tink(s, t + 0.012, 1680 * s.P, 0.06, 0.02);
    return 0.14;
  },
  coin(s) {
    tink(s, s.t, 2350 * s.P, 0.14, 0.03);
    tink(s, s.t + 0.035, 3130 * s.P, 0.12, 0.05);
    return 0.2;
  },
  throw(s) {
    const { ctx, t } = s;
    const g = gain(ctx, 0, s.dry);
    hold(g.gain, t, 0.03, 0.3, t + 0.09, 0.04);
    const bp = filter(ctx, 'bandpass', 700, 1.4, g);
    bp.frequency.setValueAtTime(500 * s.P, t);
    bp.frequency.exponentialRampToValueAtTime(2200 * s.P, t + 0.14);
    noise(ctx, t, 0.24, bp, s.r);
    return 0.24;
  },
  splat(s) {
    const { ctx, t } = s;
    thump(s, t, 0.5, 260, 90, 0.05, 1500);
    const g = gain(ctx, 0, s.wet);
    env(g.gain, t, 0.001, 0.34, 0.06);
    noise(ctx, t, 0.3, filter(ctx, 'bandpass', 2600 * s.P, 0.6, g), s.r);
    return 0.35;
  },
  firework(s) {
    const { ctx, t } = s;
    thump(s, t, 0.7, 120, 42, 0.12, 700);
    // the crackle that rains down after it
    const n = 9 + Math.floor(s.r() * 6);
    for (let i = 0; i < n; i++) {
      const at = t + 0.12 + s.r() * 0.75;
      const g = gain(ctx, 0, s.wet);
      env(g.gain, at, 0.0006, 0.05 + s.r() * 0.09, 0.012);
      noise(ctx, at, 0.05, filter(ctx, 'bandpass', 2600 + s.r() * 3800, 2, g), s.r);
    }
    return 1;
  },
  bark(s) {
    const { ctx, t } = s;
    for (const [d, k] of [[0, 1], [0.24, 0.93]] as const) {
      const at = t + d;
      const g = gain(ctx, 0, s.dry);
      env(g.gain, at, 0.006, 0.42, 0.045);
      // a throat: a rough tone falling through a mouth that shuts
      const mouth = filter(ctx, 'bandpass', 900 * s.P * k, 1.1, g);
      mouth.frequency.setValueAtTime(1300 * s.P * k, at);
      mouth.frequency.exponentialRampToValueAtTime(480 * s.P * k, at + 0.13);
      const o = osc(ctx, 'sawtooth', 330 * s.P * k, at, at + 0.3, mouth);
      o.frequency.exponentialRampToValueAtTime(150 * s.P * k, at + 0.14);
      noise(ctx, at, 0.12, mouth, s.r);
    }
    return 0.5;
  },
  whistle(s) {
    const { ctx, t } = s;
    for (const [d, len] of [[0, 0.22], [0.32, 0.6]] as const)
      for (const f of [622, 740, 932]) glideTone(s, t + d, [[0, f * 0.94], [0.06, f], [len, f * 0.97]], 0.1, 'triangle', 6, 5, s.wet, 0.03);
    const g = gain(ctx, 0, s.wet);
    hold(g.gain, t, 0.03, 0.07, t + 0.86, 0.06);
    noise(ctx, t, 1, filter(ctx, 'bandpass', 1900, 0.8, g), s.r);
    return 1.1;
  },
  hover(s) {
    const g = gain(s.ctx, 0, s.dry);
    env(g.gain, s.t, 0.002, 0.07, 0.01);
    osc(s.ctx, 'sine', 2600 * s.P, s.t, s.t + 0.06, g);
    return 0.04;
  },
  deny(s) {
    const { ctx, t } = s;
    [233, 185].forEach((f, i) => {
      const at = t + i * 0.12;
      const lp = filter(ctx, 'lowpass', 1300, 1);
      const g = gain(ctx, 0, s.dry);
      lp.connect(g);
      hold(g.gain, at, 0.005, 0.2, at + 0.09, 0.02);
      osc(ctx, 'square', f * s.P, at, at + 0.25, lp);
      osc(ctx, 'sawtooth', f * s.P * 1.007, at, at + 0.25, lp);
    });
    return 0.3;
  },
  cash(s) {
    const { ctx, t } = s;
    // mechanical clack, drawer
    for (const [dt, v] of [[0, 0.5], [0.045, 0.35]] as const) {
      const g = gain(ctx, 0, s.dry);
      env(g.gain, t + dt, 0.001, v, 0.018);
      noise(ctx, t + dt, 0.1, filter(ctx, 'bandpass', 2400 * s.P, 1.2, g), s.r);
    }
    const dg = gain(ctx, 0, s.dry);
    hold(dg.gain, t + 0.05, 0.05, 0.12, t + 0.22, 0.05);
    const bp = filter(ctx, 'bandpass', 900, 2, dg);
    bp.frequency.setValueAtTime(700, t + 0.05);
    bp.frequency.linearRampToValueAtTime(1600, t + 0.25);
    noise(ctx, t + 0.05, 0.4, bp, s.r);
    // the "ching"
    bell(ctx, s.wet, t + 0.07, 96 + s.ps, 0.22, 0.9, 3.01, 0.8);
    bell(ctx, s.wet, t + 0.075, 100 + s.ps, 0.16, 0.8, 3.01, 0.6);
    // coins
    for (let k = 0; k < 6; k++) tink(s, t + 0.12 + s.r() * 0.3, 3800 + s.r() * 3500, 0.06, 0.03);
    return 1.0;
  },
  spirit(s) {
    const { ctx, t } = s;
    [84, 86, 88, 91, 93, 96].forEach((m, i) => bell(ctx, s.wet, t + i * 0.055, m + s.ps, 0.16, 0.7, 2.0, 0.7));
    const g = gain(ctx, 0, s.wet);
    hold(g.gain, t, 0.25, 0.08, t + 0.5, 0.2);
    noise(ctx, t, 1.4, filter(ctx, 'highpass', 8000, 0.7, g), s.r);
    musicBox(ctx, s.wet, t + 0.33, 100 + s.ps, 0.12, 0, 0.5);
    return 1.3;
  },
  heat(s) {
    const { ctx, t } = s;
    const lp = filter(ctx, 'lowpass', 2600, 1);
    const g = gain(ctx, 0, s.dry);
    lp.connect(g);
    hold(g.gain, t, 0.01, 0.22, t + 0.47, 0.02);
    for (const [type, mul] of [['sawtooth', 1], ['square', 1.5]] as const) {
      const o = osc(ctx, type, 650 * s.P * mul, t, t + 0.65, type === 'square' ? gain(ctx, 0.35, lp) : lp);
      const f = o.frequency;
      f.linearRampToValueAtTime(1150 * s.P * mul, t + 0.12);
      f.linearRampToValueAtTime(650 * s.P * mul, t + 0.24);
      f.linearRampToValueAtTime(1150 * s.P * mul, t + 0.36);
      f.linearRampToValueAtTime(650 * s.P * mul, t + 0.48);
    }
    return 0.55;
  },
  build(s) {
    const { ctx, t } = s;
    for (let k = 0; k < 3; k++) {
      const at = t + k * 0.14;
      thump(s, at, 0.45, 230, 95, 0.05, 1200);
      const g = gain(ctx, 0, s.dry);
      env(g.gain, at, 0.0005, 0.32, 0.012);
      noise(ctx, at, 0.05, filter(ctx, 'bandpass', 1900 * s.P, 2.5, g), s.r);
    }
    for (let k = 0; k < 5; k++) woodblock(ctx, s.dry, t + 0.42 + k * 0.025, 0.1, 2400 * s.P);
    return 0.65;
  },
  hire(s) {
    const { ctx, t } = s;
    bell(ctx, s.wet, t, 79 + s.ps, 0.22, 0.6, 2.0, 0.8);
    bell(ctx, s.wet, t + 0.14, 83 + s.ps, 0.22, 0.8, 2.0, 0.8);
    glideTone(s, t + 0.3, [[0, 1500], [0.08, 2300], [0.16, 2100]], 0.07, 'sine', 0, 0, s.wet, 0.01);
    return 0.9;
  },
  month(s) {
    const { ctx, t } = s;
    for (const [dt, v] of [[0, 0.32], [0.09, 0.2]] as const) {
      const bp = filter(ctx, 'bandpass', 800, 1.2);
      bp.frequency.setValueAtTime(800, t + dt);
      bp.frequency.exponentialRampToValueAtTime(4200, t + dt + 0.16);
      const g = gain(ctx, 0, s.dry);
      bp.connect(g);
      hold(g.gain, t + dt, 0.02, v, t + dt + 0.12, 0.03);
      noise(ctx, t + dt, 0.35, bp, s.r);
    }
    bell(ctx, s.wet, t + 0.2, 60 + s.ps, 0.28, 1.1, 1.4, 1.6);
    return 1.3;
  },
  event(s) {
    const { ctx, t } = s;
    [76, 79, 83].forEach((m, i) => pluck(ctx, s.wet, t + i * 0.1, m + s.ps, 0.22, { type: 'triangle', decay: 0.4, bright: 6 }));
    bell(ctx, s.wet, t + 0.3, 88 + s.ps, 0.16, 0.9, 3.5, 1.2);
    return 0.95;
  },
  'letter-open'(s) {
    const { ctx, t } = s;
    const g = gain(ctx, 0, s.dry);
    const p = g.gain;
    p.setValueAtTime(0, t);
    for (let i = 0; i < 15; i++) p.setValueAtTime((0.15 + s.r() * 0.35) * (1 - i / 18), t + i * 0.02);
    p.setTargetAtTime(0, t + 0.3, 0.015);
    noise(ctx, t, 0.45, filter(ctx, 'bandpass', 2800 * s.P, 0.6, filter(ctx, 'highpass', 900, 0.7, g)), s.r);
    return 0.38;
  },
  'stamp-nice'(s) {
    const { ctx, t } = s;
    thump(s, t, 0.85, 150, 55, 0.08, 900);
    const g = gain(ctx, 0, s.dry);
    env(g.gain, t + 0.01, 0.01, 0.15, 0.05);
    noise(ctx, t, 0.3, filter(ctx, 'bandpass', 650, 1.5, g), s.r);
    bell(ctx, s.wet, t + 0.07, 88 + s.ps, 0.17, 0.5, 3.0, 1.0);
    return 0.6;
  },
  'stamp-naughty'(s) {
    const { ctx, t } = s;
    thump(s, t, 0.95, 115, 40, 0.11, 700);
    const lp = filter(ctx, 'lowpass', 1100, 1.2);
    const g = gain(ctx, 0, s.dry);
    lp.connect(g);
    hold(g.gain, t + 0.04, 0.01, 0.16, t + 0.3, 0.04);
    osc(ctx, 'square', 155 * s.P, t + 0.04, t + 0.5, lp);
    osc(ctx, 'square', 219 * s.P, t + 0.04, t + 0.5, lp);
    return 0.5;
  },
  investigate(s) {
    const { ctx, t } = s;
    glideTone(s, t, [[0, 480], [0.15, 690], [0.32, 590], [0.52, 820]], 0.18, 'triangle', 7, 14);
    const g = gain(ctx, 0, s.wet);
    env(g.gain, t, 0.002, 0.06, 0.05);
    const o = osc(ctx, 'sine', 3000 * s.P, t, t + 0.3, g);
    o.frequency.exponentialRampToValueAtTime(5200 * s.P, t + 0.1);
    return 0.6;
  },
  drop(s) {
    const { ctx, t } = s;
    glideTone(s, t, [[0, 2300], [0.48, 700]], 0.14, 'sine', 9, 25, s.dry, 0.02);
    thump(s, t + 0.5, 0.85, 160, 50, 0.09, 1200);
    const g = gain(ctx, 0, s.dry);
    env(g.gain, t + 0.51, 0.01, 0.2, 0.1);
    noise(ctx, t + 0.5, 0.6, filter(ctx, 'bandpass', 800, 0.8, g), s.r);
    return 0.9;
  },
  deliver(s) {
    const { ctx, t } = s;
    sweep(ctx, s.dry, t, 0.3, 0.3, 500, 3200, 1);
    [84, 88, 91].forEach((m, i) => bell(ctx, s.wet, t + 0.18 + i * 0.045, m + s.ps, 0.18, 1.2, 3.5, 1.2));
    musicBox(ctx, s.wet, t + 0.32, 96 + s.ps, 0.1, 0, 0.6);
    return 1.5;
  },
  miss(s) {
    const { ctx, t } = s;
    const notes = [55, 54, 53, 52];
    notes.forEach((m, i) => {
      const at = t + i * 0.32;
      const last = i === notes.length - 1;
      const dur = last ? 0.95 : 0.26;
      const f = 440 * Math.pow(2, (m + s.ps - 69) / 12);
      const lp = filter(ctx, 'lowpass', 400, 4);
      lp.frequency.setValueAtTime(350, at);
      lp.frequency.linearRampToValueAtTime(1500, at + 0.08);
      lp.frequency.setTargetAtTime(600, at + 0.1, last ? 0.4 : 0.1);
      const g = gain(ctx, 0, s.dry);
      lp.connect(g);
      hold(g.gain, at, 0.03, 0.26, at + dur, 0.06);
      const a = osc(ctx, 'sawtooth', f, at, at + dur + 0.4, lp);
      const b = osc(ctx, 'sawtooth', f, at, at + dur + 0.4, lp, 7);
      if (last) {
        const vg = gain(ctx, 0);
        vg.gain.setValueAtTime(0, at);
        vg.gain.linearRampToValueAtTime(45, at + 0.3);
        vg.connect(a.detune);
        vg.connect(b.detune);
        osc(ctx, 'sine', 5.5, at, at + dur + 0.4, vg);
      }
    });
    return 2.0;
  },
  boost(s) {
    const { ctx, t } = s;
    sweep(ctx, s.dry, t, 0.5, 0.42, 300 * s.P, 5000 * s.P, 1.4);
    const g = gain(ctx, 0, s.dry);
    hold(g.gain, t, 0.05, 0.3, t + 0.4, 0.12);
    const o = osc(ctx, 'sine', 55 * s.P, t, t + 1, g);
    o.frequency.linearRampToValueAtTime(85 * s.P, t + 0.4);
    const lp = filter(ctx, 'lowpass', 2000, 1);
    const zg = gain(ctx, 0, s.wet);
    lp.connect(zg);
    hold(zg.gain, t, 0.15, 0.05, t + 0.45, 0.08);
    const z = osc(ctx, 'sawtooth', 400 * s.P, t, t + 0.9, lp);
    z.frequency.exponentialRampToValueAtTime(1600 * s.P, t + 0.45);
    return 0.9;
  },
  'time-slow'(s) {
    const { ctx, t } = s;
    const lp = filter(ctx, 'lowpass', 4000, 1);
    lp.frequency.setValueAtTime(4000, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 0.8);
    const g = gain(ctx, 0, s.dry);
    lp.connect(g);
    hold(g.gain, t, 0.01, 0.3, t + 0.74, 0.05);
    for (const m of [60, 63, 67, 72]) {
      const f = 440 * Math.pow(2, (m + s.ps - 69) / 12);
      const o = osc(ctx, 'sawtooth', f, t, t + 1, lp);
      o.frequency.setValueAtTime(f, t + 0.04);
      o.frequency.exponentialRampToValueAtTime(f * 0.04, t + 0.8);
    }
    const ng = gain(ctx, 0, s.dry);
    hold(ng.gain, t, 0.01, 0.08, t + 0.7, 0.08);
    const bp = filter(ctx, 'bandpass', 3000, 0.8, ng);
    bp.frequency.exponentialRampToValueAtTime(200, t + 0.8);
    noise(ctx, t, 1, bp, s.r);
    return 0.9;
  },
  hit(s) {
    const { ctx, t } = s;
    thump(s, t, 0.95, 100, 40, 0.09, 2500);
    const g = gain(ctx, 0, s.dry);
    env(g.gain, t, 0.0005, 0.45, 0.02);
    noise(ctx, t, 0.15, filter(ctx, 'bandpass', 1200 * s.P, 2.5, g), s.r);
    return 0.4;
  },
  crash(s) {
    const { ctx, t } = s;
    thump(s, t, 1.0, 75, 30, 0.25, 1800);
    const g = gain(ctx, 0, s.wet);
    env(g.gain, t, 0.002, 0.5, 0.3);
    const lp = filter(ctx, 'lowpass', 5000, 0.7, g);
    lp.frequency.setValueAtTime(5000, t);
    lp.frequency.exponentialRampToValueAtTime(500, t + 1);
    noise(ctx, t, 1.5, lp, s.r);
    for (const f of [523, 1170, 1837, 2593]) tink(s, t + s.r() * 0.02, f * s.P * (0.97 + s.r() * 0.06), 0.06, 0.35);
    for (let k = 0; k < 8; k++) {
      const at = t + 0.15 + s.r() * 0.75;
      const dg = gain(ctx, 0, s.dry);
      env(dg.gain, at, 0.0005, 0.08 + s.r() * 0.1, 0.01);
      noise(ctx, at, 0.06, filter(ctx, 'bandpass', 1500 + s.r() * 3000, 2, dg), s.r);
    }
    return 1.4;
  },
  'coal-throw'(s) {
    const { ctx, t } = s;
    sweep(ctx, s.dry, t, 0.15, 0.25, 700 * s.P, 2200 * s.P, 1.2);
    thump(s, t + 0.16, 0.6, 120, 60, 0.06, 600);
    for (let k = 0; k < 3; k++) {
      const at = t + 0.19 + k * 0.035 + s.r() * 0.02;
      const g = gain(ctx, 0, s.dry);
      env(g.gain, at, 0.0005, 0.15, 0.012);
      noise(ctx, at, 0.06, filter(ctx, 'bandpass', 900 + s.r() * 900, 2, g), s.r);
    }
    return 0.45;
  },
  'ufo-beam'(s) {
    const { ctx, t } = s;
    const path: [number, number][] = [[0, 520], [0.4, 880], [0.8, 620], [1.2, 940], [1.5, 700]];
    glideTone(s, t, path, 0.2, 'sine', 5.5, 18, s.wet, 0.1);
    glideTone(s, t, path.map(([a, f]) => [a, f * 1.5] as [number, number]), 0.05, 'sine', 5.5, 27, s.wet, 0.1);
    const lp = filter(ctx, 'lowpass', 320, 1);
    const g = gain(ctx, 0, s.dry);
    lp.connect(g);
    hold(g.gain, t, 0.1, 0.14, t + 1.45, 0.05);
    const trem = gain(ctx, 0.07);
    trem.connect(g.gain);
    osc(ctx, 'sine', 8, t, t + 1.8, trem);
    osc(ctx, 'sawtooth', 60 * s.P, t, t + 1.8, lp);
    osc(ctx, 'sawtooth', 60.7 * s.P, t, t + 1.8, lp);
    return 1.6;
  },
  'ufo-down'(s) {
    const { ctx, t } = s;
    const g = gain(ctx, 0, s.wet);
    env(g.gain, t, 0.004, 0.75, 0.3);
    const lp = filter(ctx, 'lowpass', 3500, 0.8, g);
    lp.frequency.setValueAtTime(3500, t);
    lp.frequency.exponentialRampToValueAtTime(260, t + 0.9);
    noise(ctx, t, 1.6, lp, s.r);
    thump(s, t, 0.9, 65, 25, 0.35, 400);
    glideTone(s, t + 0.25, [[0, 1600], [1.1, 180]], 0.17, 'sine', 7, 30, s.wet, 0.03);
    woodblock(ctx, s.dry, t + 1.42, 0.35, 700 * s.P);
    return 1.8;
  },
  'turret-fire'(s) {
    const { ctx, t } = s;
    const lp = filter(ctx, 'lowpass', 3200, 1);
    const g = gain(ctx, 0, s.dry);
    lp.connect(g);
    env(g.gain, t, 0.001, 0.3, 0.05);
    const o = osc(ctx, 'square', 1400 * s.P, t, t + 0.3, lp);
    o.frequency.exponentialRampToValueAtTime(180 * s.P, t + 0.14);
    const ng = gain(ctx, 0, s.dry);
    env(ng.gain, t, 0.0005, 0.25, 0.015);
    noise(ctx, t, 0.08, filter(ctx, 'highpass', 3000, 0.7, ng), s.r);
    return 0.22;
  },
  alarm(s) {
    const { ctx, t } = s;
    const lp = filter(ctx, 'lowpass', 2400, 1);
    const g = gain(ctx, 0, s.dry);
    lp.connect(g);
    hold(g.gain, t, 0.01, 0.17, t + 0.9, 0.03);
    const a = osc(ctx, 'square', 880 * s.P, t, t + 1.1, lp);
    const b = osc(ctx, 'sawtooth', 440 * s.P, t, t + 1.1, gain(ctx, 0.5, lp));
    for (let k = 0; k < 6; k++) {
      const f = (k % 2 ? 660 : 880) * s.P;
      a.frequency.setValueAtTime(f, t + k * 0.15);
      b.frequency.setValueAtTime(f / 2, t + k * 0.15);
    }
    return 1.0;
  },
  bell(s) {
    const { ctx, t } = s;
    sleigh(ctx, s.wet, t, 0.32, s.r, true, 4, 0.06);
    sleigh(ctx, s.wet, t + 0.17, 0.26, s.r, true, 4, 0.06);
    sleigh(ctx, s.wet, t + 0.32, 0.2, s.r, true, 3, 0.05);
    return 0.7;
  },
  badge(s) {
    const { ctx, t } = s;
    [72, 76, 79, 84, 88].forEach((m, i) => bell(ctx, s.wet, t + i * 0.07, m + s.ps, 0.17, 0.7, 2.0, 0.8));
    bell(ctx, s.wet, t + 0.36, 96 + s.ps, 0.2, 1.4, 3.5, 1.0);
    const g = gain(ctx, 0, s.wet);
    hold(g.gain, t + 0.3, 0.1, 0.07, t + 0.8, 0.2);
    noise(ctx, t + 0.3, 1.4, filter(ctx, 'highpass', 7500, 0.7, g), s.r);
    return 1.6;
  },
  win(s) {
    const { ctx, t } = s;
    const chords: [number, number[], number][] = [
      [0, [60, 64, 67], 0.22], [0.25, [65, 69, 72], 0.22], [0.5, [67, 71, 74], 0.25], [0.8, [72, 76, 79, 84], 1.3],
    ];
    for (const [dt, ms, dur] of chords) brass(ctx, s.wet, t + dt, ms.map((m) => m + s.ps), dur, 0.3, 3200);
    timpani(ctx, s.dry, t, 36 + s.ps, 0.5, 0.4);
    timpani(ctx, s.dry, t + 0.8, 36 + s.ps, 0.6, 0.7);
    [96, 100, 103, 108].forEach((m, i) => bell(ctx, s.wet, t + 0.82 + i * 0.06, m + s.ps, 0.08, 1.0, 3.5, 1.0));
    kick(ctx, s.dry, t + 0.8, 0.4);
    return 2.6;
  },
  fail(s) {
    const { ctx, t } = s;
    const line: [number, number, number][] = [[0, 67, 0.3], [0.35, 63, 0.3], [0.7, 60, 0.3], [1.05, 59, 0.9]];
    for (const [dt, m, dur] of line) brass(ctx, s.wet, t + dt, [m + s.ps, m + s.ps - 12], dur, 0.26, 1500);
    timpani(ctx, s.dry, t + 1.05, 31 + s.ps, 0.55, 0.8);
    return 2.2;
  },
};

export const SFX_NAMES = Object.keys(SFX) as Sfx[];

let seedCounter = 1;
/** Global effect level and per-effect balance, tuned from measure.ts numbers. */
const SFX_TRIM = 0.55;
const BALANCE: Partial<Record<Sfx, number>> = {
  click: 2.2, hover: 4, 'turret-fire': 2.2, 'letter-open': 1.8,
  cash: 1.4, heat: 1.25, build: 1.3, hire: 1.2, month: 1.1, event: 1.2, 'stamp-nice': 1.1, 'stamp-naughty': 0.8,
  investigate: 1.5, 'time-slow': 0.75, crash: 0.8, 'coal-throw': 1.1, 'ufo-down': 0.8, alarm: 1.1, bell: 1.6,
  win: 0.7, fail: 0.7, pop: 1.5, coin: 1.6, throw: 1.5, splat: 1.1, bark: 2.4, firework: 1.2, whistle: 0.8,
};
/** Musical effects get less pitch wobble than noisy ones. */
const TUNED = new Set<Sfx>(['spirit', 'hire', 'event', 'badge', 'win', 'fail', 'deliver', 'cash', 'month', 'stamp-nice', 'miss', 'time-slow', 'pop', 'coin']);

/**
 * Build one effect on `chain` at time `t`. Returns its nominal duration in seconds.
 * `seed` makes it deterministic (for measuring); otherwise every play differs slightly.
 */
export function playSfx(chain: Chain, name: Sfx, t: number, opts: { volume?: number; pan?: number; seed?: number; semis?: number } = {}): number {
  const ctx = chain.ctx;
  const build = SFX[name];
  if (!build) return 0;
  const r = rng(opts.seed ?? (seedCounter++ * 2654435761) >>> 0);
  const v0 = typeof opts.volume === 'number' && Number.isFinite(opts.volume) ? opts.volume : 1;
  const vol = Math.max(0, Math.min(2, v0)) * SFX_TRIM * (BALANCE[name] ?? 1);
  const pan = typeof opts.pan === 'number' && Number.isFinite(opts.pan) ? Math.max(-1, Math.min(1, opts.pan)) : 0;
  const spread = TUNED.has(name) ? 0.012 : 0.07;
  const P = (1 + (r() - 0.5) * spread) * 2 ** ((opts.semis ?? 0) / 12);
  const ps = 12 * Math.log2(P);

  const panner = ctx.createStereoPanner();
  panner.pan.value = pan;
  panner.connect(chain.sfx);
  const dry = gain(ctx, vol, panner);
  // wet: dry signal + the reverb send (post-volume, pre-pan)
  const wet = gain(ctx, 1, dry);
  wet.connect(gain(ctx, vol, chain.sfxSend));
  return build({ ctx, t, dry, wet, P, ps, r });
}
