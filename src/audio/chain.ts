/** Master signal chain: buses, reverb, glue compressor, limiter and a soft clipper (peak < 1). */
import { filter, gain, rng, type Ctx } from './synth';

export interface Chain {
  ctx: Ctx;
  master: GainNode;
  music: GainNode;
  sfx: GainNode;
  /** Reverb-only sends, scaled by the music / sfx volume (connect to these in addition to the dry bus). */
  musicSend: GainNode;
  sfxSend: GainNode;
}

const impulseCache = new WeakMap<Ctx, AudioBuffer>();
function impulse(ctx: Ctx): AudioBuffer {
  let b = impulseCache.get(ctx);
  if (b) return b;
  const sr = ctx.sampleRate;
  const secs = 2.6;
  const len = Math.floor(sr * secs);
  b = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    const r = rng(77 + ch * 31);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const x = i / len;
      // darker as it decays: one-pole lowpass whose coefficient falls over time
      const k = 0.75 - 0.6 * x;
      lp += k * (r() * 2 - 1 - lp);
      const early = i < sr * 0.08 && r() < 0.004 ? (r() * 2 - 1) * 2 : 0;
      d[i] = (lp + early) * Math.pow(1 - x, 2.2) * Math.exp(-x * 3.2);
    }
  }
  // normalise to unit energy so the reverb has roughly unity RMS gain; send levels set the mix
  let e = 0;
  for (let ch = 0; ch < 2; ch++) for (const v of b.getChannelData(ch)) e += v * v;
  const k = 1 / Math.sqrt(e / 2);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] *= k;
  }
  impulseCache.set(ctx, b);
  return b;
}

const clipCache = new WeakMap<Ctx, Float32Array<ArrayBuffer>>();
/** Curve domain covers input -2..2 (fed through a 0.5 pre-gain). Linear to 0.7, soft knee to 0.98. */
function clipCurve(ctx: Ctx): Float32Array<ArrayBuffer> {
  let c = clipCache.get(ctx);
  if (c) return c;
  const N = 8193;
  c = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const s = ((i / (N - 1)) * 2 - 1) * 2;
    const a = Math.abs(s);
    const y = a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28);
    c[i] = Math.sign(s) * y;
  }
  clipCache.set(ctx, c);
  return c;
}

export function createChain(ctx: Ctx): Chain {
  const master = ctx.createGain();
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -14;
  glue.knee.value = 12;
  glue.ratio.value = 2.5;
  glue.attack.value = 0.01;
  glue.release.value = 0.25;
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -5;
  lim.knee.value = 0;
  lim.ratio.value = 20;
  lim.attack.value = 0.001;
  lim.release.value = 0.1;
  const pre = gain(ctx, 0.5);
  const clip = ctx.createWaveShaper();
  clip.curve = clipCurve(ctx);
  master.connect(glue);
  glue.connect(lim);
  lim.connect(pre);
  pre.connect(clip);
  clip.connect(ctx.destination);

  const music = gain(ctx, 1, master);
  const sfx = gain(ctx, 1, master);

  const conv = ctx.createConvolver();
  conv.normalize = false;
  conv.buffer = impulse(ctx);
  conv.connect(gain(ctx, 0.9, master));
  const verbIn = filter(ctx, 'highpass', 220, 0.7, conv);
  // reverb sends carry the bus volume too, so turning music down also turns its tails down
  const musicSend = gain(ctx, 1, gain(ctx, 0.35, verbIn));
  const sfxSend = gain(ctx, 1, gain(ctx, 0.3, verbIn));
  return { ctx, master, music, sfx, musicSend, sfxSend };
}

/** Set a bus volume (both its dry and wet halves). */
export function setBus(c: Chain, kind: 'master' | 'music' | 'sfx', v: number, now: number) {
  const ps = kind === 'master' ? [c.master.gain] : kind === 'music' ? [c.music.gain, c.musicSend.gain] : [c.sfx.gain, c.sfxSend.gain];
  for (const p of ps) {
    p.cancelScheduledValues(now);
    p.setTargetAtTime(v, now, 0.03);
  }
}
