/**
 * Generative music: a step sequencer plus five original tracks. Steps are scheduled ahead of time
 * on any BaseAudioContext, so the same code plays live and renders offline for measurement.
 */
import type { Chain } from './chain';
import type { MusicTrack } from './types';
import {
  bell, brush, clap, crackle, env, epiano, filter, gain, k808, kick, musicBox, noise, pad, pattern, pluck,
  rng, sleigh, snare, subBass, supersaw, sweep, timpani, upright, woodblock, brass,
  type Ctx, type PNote, type Rng,
} from './synth';

export interface MusicParams { urgency: number }
export interface Out { dry: AudioNode; wet: AudioNode }
export interface TC { ctx: Ctx; o: Out; p: MusicParams; r: Rng }

export interface TrackDef {
  bpm(p: MusicParams): number;
  /** Steps per beat (2 = eighths, 4 = sixteenths). */
  spb: number;
  /** Overall trim so tracks sit at similar loudness. */
  trim: number;
  step(x: TC, i: number, t: number, sd: number): void;
}

export class Sequencer {
  i = 0;
  next: number;
  readonly x: TC;
  constructor(readonly def: TrackDef, ctx: Ctx, o: Out, p: MusicParams, startAt: number, seed = 1) {
    this.next = startAt;
    this.x = { ctx, o, p, r: rng(seed) };
  }
  /** Schedule every step that starts before `until`. Steps already in the past are skipped. */
  scheduleUntil(until: number, now: number) {
    if (this.next < now - 0.05) {
      // timers were throttled (background tab): skip ahead instead of firing a burst
      const sd = this.stepDur();
      const missed = Math.ceil((now - this.next) / sd);
      this.i += missed;
      this.next += missed * sd;
    }
    let guard = 0;
    while (this.next < until && guard++ < 256) {
      const sd = this.stepDur();
      try {
        this.def.step(this.x, this.i, this.next, sd);
      } catch {
        /* a bad step must never kill the music loop */
      }
      this.next += sd;
      this.i++;
    }
  }
  private stepDur() {
    return 60 / this.def.bpm(this.x.p) / this.def.spb;
  }
}

/** Two faders with identical automation: dry -> music bus, wet -> music bus + reverb send. */
export interface TrackOut extends Out { faders: GainNode[] }
export function createTrackOut(chain: Chain, trim: number): TrackOut {
  const ctx = chain.ctx;
  const dryF = gain(ctx, 0, chain.music);
  const wetF = gain(ctx, 0, chain.music);
  wetF.connect(chain.musicSend);
  const dry = gain(ctx, trim, dryF);
  const wet = gain(ctx, trim, wetF);
  return { dry, wet, faders: [dryF, wetF] };
}

const at = <T>(arr: T[], i: number) => arr[((i % arr.length) + arr.length) % arr.length];

// =====================================================================================
// TITLE: a music-box carol in D minor over a slow, heavy sub. Something is slightly off.
// Bars 1-4 briefly quote "God Rest Ye Merry, Gentlemen" (traditional, public domain).
// =====================================================================================
const TITLE_MEL = pattern([
  'D5 - D5 - A5 - A5 -', 'G5 - F5 - E5 - D5 -', 'C5 - D5 - E5 - F5 -', 'G5 - A5 - - - - -',
  'Bb5 - A5 G5 F5 - E5 -', 'D5 - E5 F5 G5 - - -', 'F5 - E5 D5 C#5 - E5 -', 'A4 - - - - - - -',
  'A5 - F5 - D5 - F5 A5', 'C6 - A5 - F5 - A5 -', 'D6 - - Bb5 F5 - D5 -', 'G5 - Bb5 - D6 - C6 Bb5',
  'Bb5 - G5 - Eb5 - G5 -', 'Bb5 - - - G5 - Eb5 -', 'C#6 - - A5 G5 - E5 -', 'E5 - - - A4 - - -',
].join(' '));
const TITLE_CH: [number, number[]][] = [
  [38, [50, 53, 57]], [34, [50, 53, 58]], [36, [48, 52, 55]], [33, [49, 52, 57]],
  [31, [50, 55, 58]], [34, [50, 53, 58]], [33, [49, 55, 57]], [38, [50, 53, 57]],
  [38, [50, 53, 57]], [29, [48, 53, 57]], [34, [50, 53, 58]], [31, [50, 55, 58]],
  [39, [51, 55, 58]], [33, [51, 55, 58]], [33, [49, 55, 57]], [33, [49, 52, 57]],
];
const title: TrackDef = {
  bpm: () => 68,
  spb: 2,
  trim: 0.18,
  step({ ctx, o, r }, i, t, sd) {
    const bar = Math.floor(i / 8) % 16;
    const s = i % 8;
    const loop = Math.floor(i / 128);
    const [root, ch] = TITLE_CH[bar];
    // the wrongness: the box drifts flat on the Eb bars and creeps back
    const detune = bar === 12 ? -18 : bar === 13 ? -38 : bar === 14 ? -15 : (r() - 0.5) * 8;
    if (s === 0) {
      subBass(ctx, o.dry, t, root, sd * 8, 0.5, 0.35);
      pad(ctx, o.wet, t, ch, sd * 8, 0.07, 650, 1.2);
      if (bar % 4 === 0) bell(ctx, o.wet, t, 50, 0.06, 2.5, 1.41, 2.2);
    }
    if (s === 1 || s === 3 || s === 5) {
      const m = ch[(s - 1) / 2] + 12;
      if (r() > 0.15) musicBox(ctx, o.wet, t, m, 0.07, detune, 0.7);
    }
    const nt = at(TITLE_MEL, i);
    if (nt) {
      musicBox(ctx, o.wet, t, nt.m, 0.3, detune, 0.6 + nt.len * 0.15);
      if (loop % 2 === 1) musicBox(ctx, o.wet, t + sd * 3, nt.m + 12, 0.09, detune - 6, 0.5);
      if (r() < 0.04) musicBox(ctx, o.wet, t + 0.02, nt.m - 1, 0.04, 0, 0.4);
    }
  },
};

// =====================================================================================
// PLANNING: lo-fi workshop. Rhodes 7ths, a ticking clock, crackle, sections that come and go.
// =====================================================================================
const PLAN_A: [number, number[]][] = [[41, [53, 57, 60, 64]], [40, [52, 55, 59, 62]], [38, [50, 53, 57, 60, 64]], [36, [48, 52, 55, 59]]];
const PLAN_B: [number, number[]][] = [[45, [57, 60, 64, 67, 71]], [41, [53, 57, 60, 64, 71]], [36, [48, 52, 55, 59, 62]], [43, [55, 59, 62, 64]]];
const PENTA = [72, 74, 76, 79, 81, 84, 86];
const planning: TrackDef = {
  bpm: () => 74,
  spb: 4,
  trim: 0.35,
  step({ ctx, o, r }, i, t, sd) {
    const bar = Math.floor(i / 16);
    const s = i % 16;
    const section = Math.floor(bar / 8) % 4;
    const prog = Math.floor(bar / 4) % 4 === 2 ? PLAN_B : PLAN_A;
    const [root, ch] = prog[bar % 4];
    const drums = section === 1 || section === 2;
    const melody = section >= 2;
    if (s === 0) {
      for (const m of ch) epiano(ctx, o.wet, t + r() * 0.012, m, sd * 15, 0.075);
      upright(ctx, o.dry, t, root, 0.26, sd * 6);
      if (section === 0 || section === 3) pad(ctx, o.wet, t, ch.slice(0, 3), sd * 16, 0.035, 550, 1.5);
    }
    if (s === 10 && r() < 0.5) for (const m of ch.slice(-3)) epiano(ctx, o.wet, t + r() * 0.01, m, sd * 5, 0.045);
    if (s === 10 && r() < 0.65) upright(ctx, o.dry, t, root + 7, 0.18, sd * 4);
    if (s === 14 && r() < 0.3) upright(ctx, o.dry, t, root + (r() < 0.5 ? -1 : 2), 0.14, sd * 2);
    // the workshop clock: tick... tock
    if (s % 4 === 0) woodblock(ctx, o.dry, t, 0.03, s % 8 === 0 ? 1500 : 1150);
    if (drums) {
      if (s === 0 || (s === 7 && r() < 0.5) || s === 10) kick(ctx, o.dry, t, 0.28, 120, 45);
      if (s === 4 || s === 12) brush(ctx, o.dry, t, 0.1);
      if (s % 2 === 1 && r() < 0.25) brush(ctx, o.dry, t, 0.025);
    }
    if (melody && s % 2 === 0 && r() < 0.13) musicBox(ctx, o.wet, t, at(PENTA, Math.floor(r() * PENTA.length)), 0.085, 0, 0.8);
    if (r() < 0.22) crackle(ctx, o.dry, t + r() * sd, 0.02 + r() * 0.04, r);
  },
};

// =====================================================================================
// MAILROOM: sly bureaucracy. Pizzicato plucks, a walking bass, brushes, stamps, a typewriter.
// =====================================================================================
const WALK = [
  [40, 43, 47, 46], [45, 48, 52, 51], [47, 51, 54, 57], [40, 43, 42, 41],
  [48, 47, 45, 43], [45, 40, 45, 48], [42, 45, 48, 51], [47, 45, 42, 39],
];
const MAIL_MEL = pattern([
  'B4 . E5 . F#5 G5 . .', 'A5 . G5 . E5 . C5 .', 'D#5 . F#5 . A5 . B5 .', 'G5 F#5 F5 E5 . . . .',
  'E5 . G5 . C6 . B5 A5', '. . E5 . A5 . C6 .', 'Eb6 . C6 . A5 . F#5 .', 'D#5 . F#5 . B4 . . .',
].join(' '));
const MAIL_CH = [[52, 55, 59], [57, 60, 64], [54, 57, 59, 63], [52, 55, 59], [52, 55, 60], [57, 60, 64], [54, 57, 60, 63], [54, 57, 59, 63]];
const mailroom: TrackDef = {
  bpm: () => 104,
  spb: 4,
  trim: 0.32,
  step({ ctx, o, r }, i, t, sd) {
    const bar = Math.floor(i / 16) % 8;
    const s = i % 16;
    const loop = Math.floor(i / 128);
    if (s % 4 === 0) upright(ctx, o.dry, t, WALK[bar][s / 4], 0.3, sd * 3.2);
    if (s % 2 === 0) {
      const nt = at(MAIL_MEL, bar * 8 + s / 2);
      if (nt) {
        if (loop % 2 === 0) pluck(ctx, o.wet, t, nt.m, 0.2, { decay: 0.17, bright: 3.5, type: 'sawtooth' });
        else pluck(ctx, o.wet, t, nt.m - 12, 0.16, { decay: 0.32, bright: 2.2, type: 'square', q: 3 });
      }
    }
    if (s === 4 || s === 12) {
      for (const m of MAIL_CH[bar]) pluck(ctx, o.dry, t + r() * 0.008, m, 0.055, { decay: 0.09, bright: 3, type: 'triangle' });
      brush(ctx, o.dry, t, 0.11);
    }
    if (s % 2 === 1 && r() < 0.2) woodblock(ctx, o.dry, t, 0.025, 2800 + r() * 600);
    if ((bar === 3 || bar === 7) && s === 14) {
      kick(ctx, o.dry, t, 0.4, 120, 50);
      brush(ctx, o.dry, t, 0.12);
    }
    if (bar === 7 && s === 8) bell(ctx, o.wet, t, 100, 0.05, 0.6, 3.0, 0.8);
  },
};

// =====================================================================================
// NIGHT: driving C minor. Sleigh-bell hats, 808, supersaw lead. `urgency` adds layers and tempo.
// The arp at high urgency borrows the "Shchedryk" (Carol of the Bells, 1914, public domain) ostinato.
// =====================================================================================
const NIGHT_CH = [[60, 63, 67], [56, 60, 63], [55, 58, 63], [58, 62, 65], [60, 63, 67], [56, 60, 63], [53, 56, 60], [55, 59, 62]];
const NIGHT_ROOT = [36, 32, 39, 34, 36, 32, 41, 31];
const NIGHT_LEAD = pattern([
  'G4 - C5 - D5 Eb5 - D5', 'C5 - - - Ab4 - Bb4 C5', 'Bb4 - Eb5 - F5 G5 - F5', 'D5 - - - Bb4 - - -',
  'G5 - - F5 Eb5 - D5 Eb5', 'C5 - - - Eb5 - Ab5 -', 'G5 - F5 - Eb5 - C5 -', 'B4 - - - D5 - G5 -',
].join(' '));
const OSTINATO: (number | null)[] = [75, null, 74, 75, 72, null];
const night: TrackDef = {
  bpm: (p) => 140 + 16 * p.urgency,
  spb: 4,
  trim: 0.24,
  step({ ctx, o, p, r }, i, t, sd) {
    const u = Math.max(0, Math.min(1, p.urgency));
    const barAbs = Math.floor(i / 16);
    const bar = barAbs % 8;
    const s = i % 16;
    const ch = NIGHT_CH[bar];
    const root = NIGHT_ROOT[bar];
    const intro = barAbs < 2;
    // drums
    const kicks = [0, 10];
    if (u > 0.45) kicks.push(3);
    if (u > 0.7) kicks.push(7, 13);
    if (!intro && kicks.includes(s)) kick(ctx, o.dry, t, 0.5, 170, 50);
    if (!intro && (s === 8 || (u > 0.8 && s === 12 && bar % 2 === 1))) clap(ctx, o.wet, t, 0.32);
    // 808 on the two main hits
    if (s === 0) k808(ctx, o.dry, t, root, sd * 9.5, 0.42);
    if (s === 10) k808(ctx, o.dry, t, root, sd * 5.6, 0.38, NIGHT_ROOT[(bar + 1) % 8]);
    // sleigh bells as hats
    if (s % 2 === 0) sleigh(ctx, o.dry, t, s % 4 === 2 ? 0.13 : 0.09, r, s % 8 === 6, 3, 0.015);
    else if (u > 0.3) sleigh(ctx, o.dry, t, 0.05 + u * 0.03, r, false, 2, 0.01);
    if (u > 0.75 && (s === 14 || s === 15)) sleigh(ctx, o.dry, t + sd / 2, 0.06, r, false, 2, 0.008);
    // pad
    if (s === 0) pad(ctx, o.wet, t, ch, sd * 16, 0.05, 450 + u * 1400, 0.3);
    // arp
    const cut = 1300 + u * 4200;
    if (u > 0.2) {
      let m: number | null;
      if (u > 0.6) m = at(OSTINATO, i);
      else m = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 12][s % 4];
      if (m !== null) pluck(ctx, o.wet, t, m, 0.07 + u * 0.03, { decay: 0.14, bright: 2 + u * 3, type: 'sawtooth' });
    }
    // lead
    const leadOn = !intro && (barAbs % 16 >= 8 || u > 0.5);
    if (leadOn && s % 2 === 0) {
      const nt: PNote | null = at(NIGHT_LEAD, bar * 8 + s / 2);
      if (nt) {
        const dur = nt.len * 2 * sd * 0.92;
        supersaw(ctx, o.wet, t, nt.m, dur, 0.13, cut);
        if (u > 0.75) supersaw(ctx, o.wet, t, nt.m + 12, dur, 0.06, cut, 3);
      }
    }
    // riser into each 8-bar phrase
    if (bar === 7 && s === 0 && u > 0.35) sweep(ctx, o.wet, t, sd * 16, 0.07 + u * 0.05, 300, 6000, 1.5);
    // cymbal on the downbeat of a phrase
    if (bar === 0 && s === 0 && !intro && u > 0.4) {
      const g = gain(ctx, 0, o.wet);
      env(g.gain, t, 0.002, 0.08, 0.6);
      noise(ctx, t, 3, filter(ctx, 'highpass', 5000, 0.7, g), r);
    }
    // the clock is running out
    if (u > 0.85 && s % 4 === 0) woodblock(ctx, o.dry, t, 0.05, 2100);
  },
};

// =====================================================================================
// RECKONING: one dry stinger, then a quiet bed.
// =====================================================================================
const RECK_CH: [number, number[]][] = [[32, [56, 60, 63, 67]], [29, [53, 56, 60, 63, 67]], [36, [48, 55, 60, 63]], [31, [55, 59, 62]]];
const reckoning: TrackDef = {
  bpm: () => 66,
  spb: 4,
  trim: 0.3,
  step({ ctx, o, r }, i, t, sd) {
    if (i === 0) {
      timpani(ctx, o.dry, t, 36, 0.7, 0.5);
      kick(ctx, o.dry, t, 0.6, 140, 40);
      brass(ctx, o.dry, t, [48, 55, 60, 63, 67], 0.45, 0.4, 2400);
      snare(ctx, o.dry, t, 0.25, 0.09);
      bell(ctx, o.wet, t, 84, 0.12, 1.4, 3.5, 1.2);
      return;
    }
    if (i === 6) bell(ctx, o.wet, t, 100, 0.05, 0.6, 3.0, 0.8);
    if (i < 8) return;
    const bb = Math.floor((i - 8) / 16);
    const s = (i - 8) % 16;
    const [root, ch] = RECK_CH[Math.floor(bb / 2) % 4];
    if (s === 0 && bb % 2 === 0) {
      pad(ctx, o.wet, t, ch, sd * 32, 0.06, 700, 2.5);
      subBass(ctx, o.dry, t, root, sd * 30, 0.22, 1.5);
    }
    if (s % 8 === 0 && r() < 0.4) musicBox(ctx, o.wet, t, at(ch, Math.floor(r() * ch.length)) + 12, 0.08, 0, 0.9);
    if (r() < 0.08) crackle(ctx, o.dry, t, 0.02, r);
  },
};

export const TRACKS: Record<Exclude<MusicTrack, 'off'>, TrackDef> = { title, planning, mailroom, night, reckoning };
