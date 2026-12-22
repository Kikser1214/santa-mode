/**
 * Santa Mode audio. Everything is synthesised live with the Web Audio API: no files, no samples.
 * Every method is a harmless no-op when audio is unavailable or before init().
 */
import { createChain, setBus, type Chain } from './chain';
import { FlightBed } from './flight';
import { createTrackOut, Sequencer, TRACKS, type MusicParams, type TrackOut } from './music';
import { playSfx } from './sfx';
import type { FlightAudioState, GameAudio, MusicTrack, Sfx } from './types';

export type { FlightAudioState, GameAudio, MusicTrack, Sfx } from './types';
export { SFX_NAMES } from './sfx';
export { mountAudioTestPanel } from './panel';

const STORE = 'santa-mode.audio';
interface Settings { master: number; music: number; sfx: number; muted: boolean }
const DEFAULTS: Settings = { master: 0.85, music: 0.7, sfx: 0.85, muted: false };

function loadSettings(): Settings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORE) : null;
    if (raw) {
      const v = JSON.parse(raw) as Partial<Settings>;
      const num = (x: unknown, d: number) => (typeof x === 'number' && isFinite(x) ? Math.max(0, Math.min(1, x)) : d);
      return { master: num(v.master, DEFAULTS.master), music: num(v.music, DEFAULTS.music), sfx: num(v.sfx, DEFAULTS.sfx), muted: v.muted === true };
    }
  } catch {
    /* private mode etc. */
  }
  return { ...DEFAULTS };
}
function saveSettings() {
  try {
    localStorage.setItem(STORE, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

const settings = loadSettings();
const params: MusicParams = { urgency: 0 };
/** Perceptual-ish curve for sliders. */
const curve = (v: number) => v * v;

let ctx: AudioContext | null = null;
let chain: Chain | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let wantTrack: MusicTrack = 'off';
let flightState: FlightAudioState | null = null;
let bed: FlightBed | null = null;
let trackSeed = 1;

interface Playing { name: MusicTrack; seq: Sequencer; out: TrackOut; endAt: number }
let current: Playing | null = null;
const fading: Playing[] = [];
const lastSfx = new Map<Sfx, number>();

const LOOKAHEAD = 0.3;

function applyVolumes() {
  if (!ctx || !chain) return;
  const now = ctx.currentTime;
  setBus(chain, 'master', settings.muted ? 0 : curve(settings.master), now);
  setBus(chain, 'music', curve(settings.music), now);
  setBus(chain, 'sfx', curve(settings.sfx), now);
}

function tick() {
  if (!ctx) return;
  const now = ctx.currentTime;
  const until = now + LOOKAHEAD;
  if (current) current.seq.scheduleUntil(until, now);
  for (let k = fading.length - 1; k >= 0; k--) {
    const f = fading[k];
    if (now >= f.endAt) {
      for (const g of f.out.faders) {
        try {
          g.disconnect();
        } catch {
          /* already */
        }
      }
      fading.splice(k, 1);
    } else f.seq.scheduleUntil(Math.min(until, f.endAt), now);
  }
  if (bed) bed.tick(until, now);
}

function fade(p: Playing, to: number, now: number, tau: number) {
  for (const g of p.out.faders) {
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.setTargetAtTime(to, now, tau);
  }
}

function switchTrack(track: MusicTrack) {
  if (!ctx || !chain) return;
  if (current && current.name === track) return;
  const now = ctx.currentTime;
  const hard = track === 'reckoning' || track === 'night';
  if (current) {
    const tau = hard ? 0.12 : 0.6;
    fade(current, 0, now, tau);
    current.endAt = now + tau * 6;
    fading.push(current);
    current = null;
  }
  if (track === 'off') return;
  const def = TRACKS[track];
  const out = createTrackOut(chain, def.trim);
  if (track === 'night') params.urgency = flightState ? clamp01(flightState.urgency) : params.urgency;
  const seq = new Sequencer(def, ctx, out, params, now + 0.06, trackSeed++);
  const p: Playing = { name: track, seq, out, endAt: Infinity };
  for (const g of out.faders) {
    g.gain.setValueAtTime(0, now);
    g.gain.setTargetAtTime(1, now, track === 'reckoning' ? 0.005 : track === 'night' ? 0.15 : 0.5);
  }
  current = p;
  seq.scheduleUntil(now + LOOKAHEAD, now);
}

const clamp01 = (x: number) => (typeof x === 'number' && isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);

function resume() {
  if (ctx && ctx.state !== 'running' && ctx.state !== 'closed' && !(typeof document !== 'undefined' && document.hidden)) {
    ctx.resume().catch(() => {});
  }
}

let listening = false;
function listenForGesture() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  const onGesture = () => resume();
  for (const ev of ['pointerdown', 'keydown', 'touchend', 'mousedown']) window.addEventListener(ev, onGesture, { capture: true, passive: true });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) {
        if (ctx.state === 'running') ctx.suspend().catch(() => {});
      } else resume();
    });
  }
}

export const audio: GameAudio = {
  init() {
    try {
      if (ctx) {
        resume();
        return;
      }
      if (typeof window === 'undefined') return;
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC({ latencyHint: 'interactive' });
      chain = createChain(ctx);
      applyVolumes();
      listenForGesture();
      resume();
      timer = setInterval(tick, 25);
      if (wantTrack !== 'off') switchTrack(wantTrack);
      if (flightState) audio.flight(flightState);
    } catch {
      ctx = null;
      chain = null;
      if (timer) clearInterval(timer);
      timer = null;
    }
  },

  music(track) {
    try {
      if (!(track in TRACKS) && track !== 'off') return;
      wantTrack = track;
      switchTrack(track);
    } catch {
      /* never throw into the game */
    }
  },

  sfx(name, opts) {
    try {
      if (!ctx || !chain || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const last = lastSfx.get(name);
      if (last !== undefined && now - last < 0.03) return; // same effect spammed in one frame
      lastSfx.set(name, now);
      playSfx(chain, name, now + 0.005, { volume: opts?.volume, pan: opts?.pan, semis: opts?.semis });
    } catch {
      /* ignore */
    }
  },

  flight(state) {
    try {
      flightState = state ? { speed: clamp01(state.speed), boost: !!state.boost, urgency: clamp01(state.urgency) } : null;
      if (state) params.urgency = flightState!.urgency;
      if (!ctx || !chain) return;
      const now = ctx.currentTime;
      if (flightState) {
        if (!bed) bed = new FlightBed(chain, now);
        bed.set(flightState, now);
      } else if (bed) {
        bed.stop(now);
        bed = null;
      }
    } catch {
      /* ignore */
    }
  },

  setVolume(kind, value) {
    try {
      if (kind !== 'master' && kind !== 'music' && kind !== 'sfx') return;
      if (typeof value !== 'number' || !Number.isFinite(value)) return;
      settings[kind] = clamp01(value);
      saveSettings();
      applyVolumes();
    } catch {
      /* ignore */
    }
  },

  mute(on) {
    try {
      settings.muted = !!on;
      saveSettings();
      applyVolumes();
    } catch {
      /* ignore */
    }
  },
};

/** Current volume settings (for options menus). */
export function getAudioSettings(): Readonly<Settings> {
  return { ...settings };
}

let debugAnalyser: AnalyserNode | null = null;
/** Dev/test helper: engine state plus the current master level (dBFS RMS over the last ~46 ms). */
export function audioDebugInfo() {
  if (!ctx || !chain) return { state: 'uninitialised', track: wantTrack, levelDb: -Infinity, fading: 0, flight: false };
  if (!debugAnalyser) {
    debugAnalyser = ctx.createAnalyser();
    debugAnalyser.fftSize = 2048;
    chain.master.connect(debugAnalyser);
  }
  const d = new Float32Array(debugAnalyser.fftSize);
  debugAnalyser.getFloatTimeDomainData(d);
  let s = 0;
  for (const v of d) s += v * v;
  const rms = Math.sqrt(s / d.length);
  return { state: ctx.state, track: current?.name ?? 'off', levelDb: rms > 0 ? 20 * Math.log10(rms) : -Infinity, fading: fading.length, flight: !!bed };
}
