/**
 * Offline verification: renders effects, music and the flight bed through the real master chain on an
 * OfflineAudioContext and reports peak / RMS / duration. Buses at unity (the worst case for clipping).
 * Usage from the browser console or a headless page: (await import('/src/audio/measure.ts')).measureAll()
 */
import { createChain } from './chain';
import { FlightBed } from './flight';
import { createTrackOut, Sequencer, TRACKS } from './music';
import { playSfx, SFX_NAMES } from './sfx';
import type { FlightAudioState, MusicTrack, Sfx } from './types';

export interface Stats {
  name: string;
  /** Rendered length (s). */
  seconds: number;
  peak: number;
  /** RMS over the audible region. */
  rms: number;
  /** Loudest 300 ms window RMS: the fairest number for balancing short effects. */
  rmsMax300: number;
  peakDb: number;
  rmsDb: number;
  /** First to last sample above -40 dB below the peak (s), reverb tail included. */
  audible: number;
  nominal?: number;
  nonFinite: boolean;
}

const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const SR = 44100;

export function analyse(name: string, buf: AudioBuffer, nominal?: number): Stats {
  const chs = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
  const len = buf.length;
  let peak = 0;
  let first = -1;
  let last = -1;
  let nonFinite = false;
  for (const d of chs) for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
  const thr = Math.max(0.0005, peak * 0.01);
  const mono = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    let sq = 0;
    for (const d of chs) {
      const v = d[i];
      if (!Number.isFinite(v)) nonFinite = true;
      const a = Math.abs(v);
      if (a > thr) {
        if (first < 0) first = i;
        last = i;
      }
      sq += v * v;
    }
    mono[i] = sq / chs.length;
  }
  let sum = 0;
  if (first >= 0) for (let i = first; i <= last; i++) sum += mono[i];
  const rms = first >= 0 ? Math.sqrt(sum / (last - first + 1)) : 0;
  const W = Math.floor(buf.sampleRate * 0.3);
  let acc = 0;
  let best = 0;
  for (let i = 0; i < len; i++) {
    acc += mono[i];
    if (i >= W) acc -= mono[i - W];
    if (i >= W - 1 || i === len - 1) best = Math.max(best, acc / Math.min(W, i + 1));
  }
  const r3 = Math.sqrt(Math.max(0, best));
  const round = (x: number, k = 4) => Math.round(x * 10 ** k) / 10 ** k;
  return {
    name,
    seconds: round(len / buf.sampleRate, 2),
    peak: round(peak),
    rms: round(rms),
    rmsMax300: round(r3),
    peakDb: round(db(peak), 1),
    rmsDb: round(db(rms), 1),
    audible: first >= 0 ? round((last - first) / buf.sampleRate, 2) : 0,
    nominal,
    nonFinite,
  };
}

export async function renderSfx(name: Sfx, seed = 1): Promise<Stats> {
  // probe duration with a throwaway context so the render length fits the effect
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * 4.5), SR);
  const chain = createChain(ctx);
  const nominal = playSfx(chain, name, 0.02, { seed });
  const buf = await ctx.startRendering();
  return analyse(name, buf, nominal);
}

export async function renderTrack(track: Exclude<MusicTrack, 'off'>, secs: number, urgency = 0, label?: string): Promise<Stats> {
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * secs), SR);
  const chain = createChain(ctx);
  const def = TRACKS[track];
  const out = createTrackOut(chain, def.trim);
  for (const g of out.faders) g.gain.value = 1;
  const seq = new Sequencer(def, ctx, out, { urgency }, 0.02, 1);
  seq.scheduleUntil(secs, 0);
  const buf = await ctx.startRendering();
  return analyse(label ?? track, buf);
}

export async function renderFlight(state: FlightAudioState, secs = 4, label?: string): Promise<Stats> {
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * secs), SR);
  const chain = createChain(ctx);
  const bed = new FlightBed(chain, 0);
  bed.set(state, 0);
  bed.tick(secs, 0);
  const buf = await ctx.startRendering();
  return analyse(label ?? `flight s=${state.speed} boost=${state.boost}`, buf);
}

export interface MeasureReport { sfx: Stats[]; music: Stats[]; flight: Stats[]; ms: number }

export async function measureAll(opts: { musicSeconds?: number } = {}): Promise<MeasureReport> {
  const t0 = performance.now();
  const ms = opts.musicSeconds ?? 16;
  const sfx: Stats[] = [];
  for (const n of SFX_NAMES) sfx.push(await renderSfx(n));
  const music: Stats[] = [];
  music.push(await renderTrack('title', ms * 1.5));
  music.push(await renderTrack('planning', ms * 2));
  music.push(await renderTrack('mailroom', ms));
  music.push(await renderTrack('night', ms, 0, 'night u=0'));
  music.push(await renderTrack('night', ms, 0.5, 'night u=0.5'));
  music.push(await renderTrack('night', ms, 1, 'night u=1'));
  music.push(await renderTrack('reckoning', ms));
  const flight: Stats[] = [];
  flight.push(await renderFlight({ speed: 0.1, boost: false, urgency: 0 }));
  flight.push(await renderFlight({ speed: 0.6, boost: false, urgency: 0 }));
  flight.push(await renderFlight({ speed: 1, boost: false, urgency: 0 }));
  flight.push(await renderFlight({ speed: 1, boost: true, urgency: 0 }));
  return { sfx, music, flight, ms: Math.round(performance.now() - t0) };
}

/** Plain-text table for humans. */
export function formatReport(r: MeasureReport): string {
  const row = (s: Stats) =>
    `${s.name.padEnd(20)} peak ${s.peak.toFixed(3)} (${s.peakDb.toFixed(1)} dB)  rms ${s.rmsDb.toFixed(1)} dB  max300 ${db(s.rmsMax300).toFixed(1)} dB  audible ${s.audible.toFixed(2)}s${s.nominal !== undefined ? ` / ${s.nominal}s` : ''}${s.nonFinite ? '  NaN!' : ''}`;
  return ['SFX', ...r.sfx.map(row), '', 'MUSIC', ...r.music.map(row), '', 'FLIGHT', ...r.flight.map(row), '', `${r.ms} ms`].join('\n');
}
