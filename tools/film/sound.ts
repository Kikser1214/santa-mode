// The explainer's sound, rendered offline with the game's own instruments. explained.mjs bundles this file and calls window.__sound(plan).
import { createChain } from '../../src/audio/chain';
import { FlightBed } from '../../src/audio/flight';
import { createTrackOut, Sequencer, TRACKS } from '../../src/audio/music';
import { playSfx } from '../../src/audio/sfx';
import type { MusicTrack, Sfx } from '../../src/audio/types';

const SR = 48000;
type Music = { track: Exclude<MusicTrack, 'off'>; len: number; urgency?: number };
type Cue = [number, Sfx, number?, number?];

function pack(buf: AudioBuffer): string {
  const n = buf.length;
  const a = new Float32Array(n * 2);
  const l = buf.getChannelData(0);
  const r = buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    a[i * 2] = l[i];
    a[i * 2 + 1] = r[i];
  }
  const b = new Uint8Array(a.buffer);
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return btoa(s);
}

const api = {
  async music(m: Music) {
    const ctx = new OfflineAudioContext(2, Math.ceil(SR * m.len), SR);
    const chain = createChain(ctx);
    const def = TRACKS[m.track];
    const out = createTrackOut(chain, def.trim);
    for (const g of out.faders) g.gain.value = 1;
    new Sequencer(def, ctx, out, { urgency: m.urgency ?? 0 }, 0.02, 1).scheduleUntil(m.len, 0);
    return pack(await ctx.startRendering());
  },
  async sfx(cues: Cue[], len: number) {
    const ctx = new OfflineAudioContext(2, Math.ceil(SR * len), SR);
    const chain = createChain(ctx);
    cues.forEach(([t, name, volume = 1, semis = 0], i) => playSfx(chain, name, t, { volume, semis, seed: i + 1 }));
    return pack(await ctx.startRendering());
  },
  async flight(len: number) {
    const ctx = new OfflineAudioContext(2, Math.ceil(SR * len), SR);
    const bed = new FlightBed(createChain(ctx), 0);
    bed.set({ speed: 0.7, boost: false, urgency: 0.4 }, 0);
    bed.tick(len, 0);
    return pack(await ctx.startRendering());
  },
};
(window as unknown as { __sound: typeof api }).__sound = api;
