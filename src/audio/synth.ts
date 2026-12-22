/**
 * Synth primitives. Every function takes a BaseAudioContext so the exact same graph code runs on a
 * live AudioContext and on an OfflineAudioContext (used by measure.ts to verify levels).
 * Voices create their nodes, schedule them at time `t`, and stop their sources themselves.
 */
export type Ctx = BaseAudioContext;
export type Rng = () => number;

export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Small seeded PRNG (mulberry32). Audio is not gameplay, but determinism makes measurement stable. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'C#4' / 'Eb3' / 'A-1' -> midi number. */
export function n(s: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(s);
  if (!m) throw new Error('bad note ' + s);
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

export interface PNote { m: number; len: number }
/** Parse "D5 - A5 . G5": a note token starts a note, '-' holds the previous one, '.' is a rest. */
export function pattern(s: string): (PNote | null)[] {
  const toks = s.trim().split(/\s+/);
  const out: (PNote | null)[] = toks.map(() => null);
  for (let i = 0; i < toks.length; i++) {
    const tk = toks[i];
    if (tk === '-' || tk === '.') continue;
    let len = 1;
    while (toks[i + len] === '-') len++;
    out[i] = { m: n(tk), len };
  }
  return out;
}

// ---------- caches per context ----------
const noiseCache = new WeakMap<Ctx, AudioBuffer>();
export function noiseBuf(ctx: Ctx): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * 2);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    const r = rng(1234);
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}

const satCache = new WeakMap<Ctx, Float32Array<ArrayBuffer>>();
function satCurve(ctx: Ctx): Float32Array<ArrayBuffer> {
  let c = satCache.get(ctx);
  if (!c) {
    c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      c[i] = Math.tanh(2.2 * x) / Math.tanh(2.2);
    }
    satCache.set(ctx, c);
  }
  return c;
}
export function saturator(ctx: Ctx): WaveShaperNode {
  const s = ctx.createWaveShaper();
  s.curve = satCurve(ctx);
  return s;
}

// ---------- tiny node helpers ----------
export function gain(ctx: Ctx, v = 1, to?: AudioNode | AudioParam): GainNode {
  const g = ctx.createGain();
  g.gain.value = v;
  if (to instanceof AudioParam) g.connect(to);
  else if (to) g.connect(to);
  return g;
}
export function osc(ctx: Ctx, type: OscillatorType, f: number, t: number, stop: number, to?: AudioNode | AudioParam, detune = 0): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (detune) o.detune.setValueAtTime(detune, t);
  if (to instanceof AudioParam) o.connect(to);
  else if (to) o.connect(to);
  o.start(t);
  o.stop(stop);
  return o;
}
export function filter(ctx: Ctx, type: BiquadFilterType, f: number, q = 0.7, to?: AudioNode): BiquadFilterNode {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  if (to) b.connect(to);
  return b;
}
export function noise(ctx: Ctx, t: number, dur: number, to?: AudioNode, r: Rng = Math.random): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf(ctx);
  s.loop = true;
  if (to) s.connect(to);
  s.start(t, r() * 1.8);
  s.stop(t + dur + 0.02);
  return s;
}

/** Attack to `peak`, then exponential decay with time-constant `tau`. Optional release at `relAt`. */
export function env(p: AudioParam, t: number, a: number, peak: number, tau: number, relAt?: number, relTau = 0.05) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + Math.max(0.001, a));
  p.setTargetAtTime(0, t + Math.max(0.001, a), tau);
  if (relAt !== undefined && relAt > t + a) p.setTargetAtTime(0, relAt, relTau);
}
/** Attack, hold near `peak * sus` and release at `relAt`. */
export function hold(p: AudioParam, t: number, a: number, peak: number, relAt: number, relTau = 0.06, sus = 1, susTau = 0.2) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + Math.max(0.001, a));
  if (sus !== 1) p.setTargetAtTime(peak * sus, t + a, susTau);
  p.setTargetAtTime(0, Math.max(relAt, t + a + 0.001), relTau);
}

// ---------- voices ----------

/** Music-box tine: sine body, octave, and a short inharmonic tine click. */
export function musicBox(ctx: Ctx, dest: AudioNode, t: number, m: number, vel: number, detune = 0, decay = 0.9) {
  const f = mtof(m);
  const g = gain(ctx, 0, dest);
  env(g.gain, t, 0.002, vel, decay);
  const end = t + decay * 6;
  osc(ctx, 'sine', f, t, end, g, detune);
  const g2 = gain(ctx, 0, dest);
  env(g2.gain, t, 0.002, vel * 0.28, decay * 0.35);
  osc(ctx, 'sine', f * 2, t, t + decay * 2.5, g2, detune);
  const g3 = gain(ctx, 0, dest);
  env(g3.gain, t, 0.001, vel * 0.12, 0.03);
  osc(ctx, 'sine', f * 5.43, t, t + 0.25, g3, detune);
}

/** FM bell. ratio 3.5 = churchy, 2 = celesta, 1.4 = gong-ish. */
export function bell(ctx: Ctx, dest: AudioNode, t: number, m: number, vel: number, decay = 1.2, ratio = 3.5, index = 1.5) {
  const f = mtof(m);
  const g = gain(ctx, 0, dest);
  env(g.gain, t, 0.002, vel, decay * 0.45);
  const end = t + decay * 3;
  const car = osc(ctx, 'sine', f, t, end, g);
  const mg = gain(ctx, 0);
  mg.gain.setValueAtTime(f * index, t);
  mg.gain.setTargetAtTime(f * index * 0.08, t, decay * 0.25);
  const mod = osc(ctx, 'sine', f * ratio, t, end, mg);
  void mod;
  mg.connect(car.frequency);
}

/** Electric piano (2-op FM, ratio 1): warm with a soft bark on the attack. */
export function epiano(ctx: Ctx, dest: AudioNode, t: number, m: number, dur: number, vel: number) {
  const f = mtof(m);
  const g = gain(ctx, 0, dest);
  env(g.gain, t, 0.004, vel, 1.1, t + dur, 0.25);
  const end = t + Math.min(dur + 1.2, 5);
  const car = osc(ctx, 'sine', f, t, end, g);
  const mg = gain(ctx, 0);
  mg.gain.setValueAtTime(f * 1.4, t);
  mg.gain.setTargetAtTime(f * 0.15, t, 0.12);
  osc(ctx, 'sine', f, t, end, mg);
  mg.connect(car.frequency);
  const g2 = gain(ctx, 0, dest);
  env(g2.gain, t, 0.002, vel * 0.08, 0.15);
  osc(ctx, 'sine', f * 7, t, t + 0.6, g2);
}

export interface PluckOpts { decay?: number; bright?: number; type?: OscillatorType; q?: number }
/** Filtered pluck: pizzicato strings, arps. */
export function pluck(ctx: Ctx, dest: AudioNode, t: number, m: number, vel: number, o: PluckOpts = {}) {
  const f = mtof(m);
  const decay = o.decay ?? 0.25;
  const lp = filter(ctx, 'lowpass', f * (o.bright ?? 5), o.q ?? 1.5);
  lp.frequency.setValueAtTime(Math.min(f * (o.bright ?? 5), 18000), t);
  lp.frequency.setTargetAtTime(f * 1.1, t, decay * 0.4);
  const g = gain(ctx, 0, dest);
  lp.connect(g);
  env(g.gain, t, 0.003, vel, decay * 0.45);
  osc(ctx, o.type ?? 'sawtooth', f, t, t + decay * 3, lp);
}

/** Upright / walking bass. */
export function upright(ctx: Ctx, dest: AudioNode, t: number, m: number, vel: number, dur = 0.5) {
  const f = mtof(m);
  const lp = filter(ctx, 'lowpass', 900, 1);
  lp.frequency.setValueAtTime(1400, t);
  lp.frequency.setTargetAtTime(500, t, 0.08);
  const g = gain(ctx, 0, dest);
  lp.connect(g);
  env(g.gain, t, 0.008, vel, 0.28, t + dur, 0.06);
  osc(ctx, 'triangle', f, t, t + dur + 0.5, lp);
  osc(ctx, 'sine', f, t, t + dur + 0.5, lp);
}

/** Sustained sub bass with gentle saturation so small speakers still hear it. */
export function subBass(ctx: Ctx, dest: AudioNode, t: number, m: number, dur: number, vel: number, a = 0.25) {
  const f = mtof(m);
  const sat = saturator(ctx);
  const g = gain(ctx, 0, dest);
  sat.connect(g);
  hold(g.gain, t, a, vel, t + dur, 0.25, 0.8, 1.2);
  const pre = gain(ctx, 0.9, sat);
  osc(ctx, 'sine', f, t, t + dur + 1.5, pre);
  const p2 = gain(ctx, 0.25, sat);
  osc(ctx, 'sine', f * 2, t, t + dur + 1.5, p2);
}

/** Saw pad through one lowpass. */
export function pad(ctx: Ctx, dest: AudioNode, t: number, ms: number[], dur: number, vel: number, cutoff = 900, a = 0.6) {
  const lp = filter(ctx, 'lowpass', cutoff, 0.5);
  const g = gain(ctx, 0, dest);
  lp.connect(g);
  hold(g.gain, t, Math.min(a, dur * 0.5), vel / Math.sqrt(ms.length), t + dur, 0.35);
  const end = t + dur + 1.8;
  for (const m of ms) {
    const f = mtof(m);
    osc(ctx, 'sawtooth', f, t, end, lp, -9);
    osc(ctx, 'sawtooth', f, t, end, lp, 9);
  }
}

export function kick(ctx: Ctx, dest: AudioNode, t: number, vel: number, top = 160, bottom = 48) {
  const g = gain(ctx, 0, dest);
  env(g.gain, t, 0.002, vel, 0.11);
  const o = osc(ctx, 'sine', top, t, t + 0.7, g);
  o.frequency.exponentialRampToValueAtTime(bottom, t + 0.1);
  const cg = gain(ctx, 0, dest);
  env(cg.gain, t, 0.0005, vel * 0.25, 0.004);
  noise(ctx, t, 0.03, filter(ctx, 'highpass', 3000, 0.7, cg));
}

/** 808: pitched sine with a pitch drop, saturated, optional glide into the next root. */
export function k808(ctx: Ctx, dest: AudioNode, t: number, m: number, dur: number, vel: number, glideTo?: number) {
  const f = mtof(m);
  const sat = saturator(ctx);
  const g = gain(ctx, 0, dest);
  sat.connect(g);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.003);
  g.gain.setTargetAtTime(vel * 0.55, t + 0.01, 0.35);
  g.gain.setTargetAtTime(0, t + dur, 0.05);
  const pre = gain(ctx, 1.3, sat);
  const o = osc(ctx, 'sine', f * 3.5, t, t + dur + 0.4, pre);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.045);
  if (glideTo !== undefined && dur > 0.2) {
    o.frequency.setValueAtTime(f, t + dur - 0.14);
    o.frequency.exponentialRampToValueAtTime(mtof(glideTo), t + dur);
  }
}

export function snare(ctx: Ctx, dest: AudioNode, t: number, vel: number, tau = 0.07) {
  const g = gain(ctx, 0, dest);
  env(g.gain, t, 0.001, vel, tau);
  noise(ctx, t, tau * 8, filter(ctx, 'highpass', 1100, 0.7, filter(ctx, 'peaking', 3500, 1, g)));
  const tg = gain(ctx, 0, dest);
  env(tg.gain, t, 0.001, vel * 0.5, 0.035);
  const o = osc(ctx, 'triangle', 210, t, t + 0.3, tg);
  o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
}

export function clap(ctx: Ctx, dest: AudioNode, t: number, vel: number) {
  const bp = filter(ctx, 'bandpass', 1300, 1.1);
  const g = gain(ctx, 0, dest);
  bp.connect(g);
  const p = g.gain;
  p.setValueAtTime(0, t);
  for (let k = 0; k < 3; k++) {
    const tk = t + k * 0.011;
    p.setValueAtTime(vel, tk);
    p.setTargetAtTime(vel * 0.15, tk + 0.001, 0.004);
  }
  p.setValueAtTime(vel * 0.8, t + 0.034);
  p.setTargetAtTime(0, t + 0.035, 0.075);
  noise(ctx, t, 0.6, bp);
}

export function brush(ctx: Ctx, dest: AudioNode, t: number, vel: number) {
  const g = gain(ctx, 0, dest);
  env(g.gain, t, 0.012, vel, 0.07);
  noise(ctx, t, 0.5, filter(ctx, 'bandpass', 4200, 0.5, filter(ctx, 'lowpass', 7000, 0.7, g)));
}

/**
 * Sleigh bells: a cluster of micro-hits of high-passed noise plus two ringing bell partials.
 * `hits` micro-hits spread over `spread` seconds; `open` lengthens the ring.
 */
export function sleigh(ctx: Ctx, dest: AudioNode, t: number, vel: number, r: Rng, open = false, hits = 3, spread = 0.02) {
  const tau = open ? 0.07 : 0.022;
  const ng = gain(ctx, 0, dest);
  const bg = gain(ctx, 0, dest);
  ng.gain.setValueAtTime(0, t);
  bg.gain.setValueAtTime(0, t);
  let last = t;
  for (let k = 0; k < hits; k++) {
    const tk = t + (k / Math.max(1, hits - 1)) * spread * (0.7 + r() * 0.6) + r() * 0.003;
    const v = vel * (1 - (k / hits) * 0.4) * (0.75 + r() * 0.25);
    ng.gain.setValueAtTime(v, tk);
    ng.gain.setTargetAtTime(0, tk + 0.0005, tau);
    bg.gain.setValueAtTime(v * 0.22, tk);
    bg.gain.setTargetAtTime(0, tk + 0.0005, tau * 1.6);
    last = Math.max(last, tk);
  }
  const end = last + tau * 8;
  noise(ctx, t, end - t, filter(ctx, 'highpass', 6500, 0.9, ng), r);
  osc(ctx, 'sine', 5400 + r() * 900, t, end, bg);
  osc(ctx, 'sine', 7900 + r() * 1300, t, end, bg);
}

export function woodblock(ctx: Ctx, dest: AudioNode, t: number, vel: number, f = 1200) {
  const g = gain(ctx, 0, dest);
  env(g.gain, t, 0.0008, vel, 0.025);
  osc(ctx, 'sine', f, t, t + 0.2, g);
  const g2 = gain(ctx, 0, dest);
  env(g2.gain, t, 0.0008, vel * 0.4, 0.012);
  osc(ctx, 'triangle', f * 2.7, t, t + 0.1, g2);
}

/** Vinyl crackle pop. */
export function crackle(ctx: Ctx, dest: AudioNode, t: number, vel: number, r: Rng) {
  const g = gain(ctx, 0, dest);
  env(g.gain, t, 0.0003, vel, 0.0015 + r() * 0.002);
  noise(ctx, t, 0.02, filter(ctx, 'highpass', 1800 + r() * 3000, 0.7, g), r);
}

/** Supersaw lead. */
export function supersaw(ctx: Ctx, dest: AudioNode, t: number, m: number, dur: number, vel: number, cutoff = 2500, voices = 5) {
  const f = mtof(m);
  const lp = filter(ctx, 'lowpass', cutoff, 1.2);
  lp.frequency.setValueAtTime(cutoff * 1.8, t);
  lp.frequency.setTargetAtTime(cutoff, t, 0.12);
  const g = gain(ctx, 0, dest);
  lp.connect(g);
  hold(g.gain, t, 0.012, vel, t + dur, 0.09, 0.75, 0.25);
  const end = t + dur + 0.6;
  const pre = gain(ctx, 1 / Math.sqrt(voices), lp);
  for (let k = 0; k < voices; k++) {
    const det = voices === 1 ? 0 : (k / (voices - 1) - 0.5) * 30;
    osc(ctx, 'sawtooth', f, t, end, pre, det);
  }
}

/** Brass stab / swell. */
export function brass(ctx: Ctx, dest: AudioNode, t: number, ms: number[], dur: number, vel: number, bright = 2600) {
  const lp = filter(ctx, 'lowpass', 300, 1.5);
  lp.frequency.setValueAtTime(300, t);
  lp.frequency.linearRampToValueAtTime(bright, t + 0.05);
  lp.frequency.setTargetAtTime(bright * 0.35, t + 0.06, 0.25);
  const g = gain(ctx, 0, dest);
  lp.connect(g);
  hold(g.gain, t, 0.025, vel / Math.sqrt(ms.length), t + dur, 0.08, 0.8, 0.3);
  const end = t + dur + 0.6;
  for (const m of ms) {
    const f = mtof(m);
    osc(ctx, 'sawtooth', f, t, end, lp, -6);
    osc(ctx, 'sawtooth', f, t, end, lp, 6);
  }
}

export function timpani(ctx: Ctx, dest: AudioNode, t: number, m: number, vel: number, decay = 0.6) {
  const f = mtof(m);
  const g = gain(ctx, 0, dest);
  env(g.gain, t, 0.003, vel, decay);
  const o = osc(ctx, 'sine', f * 1.12, t, t + decay * 6, g);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
  const ng = gain(ctx, 0, dest);
  env(ng.gain, t, 0.002, vel * 0.5, 0.08);
  noise(ctx, t, 0.5, filter(ctx, 'lowpass', 400, 0.8, ng));
}

/** Rising noise sweep (riser / whoosh). */
export function sweep(ctx: Ctx, dest: AudioNode, t: number, dur: number, vel: number, f0: number, f1: number, q = 1.2) {
  const bp = filter(ctx, 'bandpass', f0, q);
  bp.frequency.setValueAtTime(f0, t);
  bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = gain(ctx, 0, dest);
  bp.connect(g);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + dur * 0.85);
  g.gain.setTargetAtTime(0, t + dur * 0.85, dur * 0.08);
  noise(ctx, t, dur * 1.5, bp);
}
