/**
 * Picks the graphics by itself. It guesses from the machine, then watches the real frame rate and steps down until the
 * game runs well. It never climbs back while somebody plays (that would pop), and what it found is remembered for a day,
 * for the town and the flight together.
 */
import type { Quality, Stage } from './types';

export type Graphics = 'auto' | Quality;

/** From beautiful to fast: tier and share of the tier's resolution. */
const LADDER: { q: Quality; k: number }[] = [
  { q: 'high', k: 1 },
  { q: 'medium', k: 1 },
  { q: 'medium', k: 0.8 },
  { q: 'low', k: 1 },
  { q: 'low', k: 0.78 },
  { q: 'low', k: 0.62 },
];
const STORE = 'santa-mode:auto:v1';
const DAY = 864e5;
/** Below this many frames a second it steps down; far below it takes two steps at once. */
const GOOD = 46;
const AWFUL = 24;

/** `null` until measured once. */
let found: number | null = null;
try {
  const v = JSON.parse(localStorage.getItem(STORE) ?? 'null') as { rung: number; at: number } | null;
  if (v && LADDER[v.rung] && Date.now() - v.at < DAY) found = v.rung;
} catch {
  /* private mode: measure every time */
}

export function queryQuality(): Quality | undefined {
  try {
    const v = new URLSearchParams(location.search).get('quality');
    return v === 'low' || v === 'medium' || v === 'high' ? v : undefined;
  } catch {
    return undefined;
  }
}

const isPhone = () => typeof matchMedia !== 'undefined' && matchMedia('(hover: none) and (pointer: coarse)').matches;

function guess(stage: Stage, rich: boolean): number {
  if (isPhone()) return Math.max(3, found ?? 3);
  let gpu = '';
  try {
    const gl = stage.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  } catch {
    /* unknown machine */
  }
  if (/swiftshader|llvmpipe|basic render/i.test(gpu)) return found ?? 4;
  const strong = /RTX|GTX 1[06]|RX ?[5-9]\d{2}|Apple M\d/i.test(gpu);
  const weak = /Intel(?!.*Arc)|UHD|Iris|Mali|Adreno|Vega \d\b/i.test(gpu);
  if (found !== null && found > 1) return found;
  return strong && rich ? 0 : weak ? 2 : 1;
}

export interface AutoQuality {
  /** Once per drawn frame: the real seconds since the last one, and how many of them the game itself was busy. */
  tick(dt: number, busy: number): void;
  /** The player's choice from the settings. */
  set(g: Graphics): void;
}

/** `rich`: this stage may start on 'high' where the graphics card is known to be a strong one. */
export function autoQuality(stage: Stage, graphics: Graphics = 'auto', rich = false): AutoQuality {
  const forced = queryQuality();
  let rung = 1;
  let first = 1;
  let on = false;
  let rest = 1.5;
  let time = 0;
  let n = 0;
  let work = 0;
  let fpsFirst = 0;

  const go = (r: number) => {
    rung = r;
    stage.setScale(LADDER[r].k);
    stage.setQuality(LADDER[r].q);
    rest = 1;
    time = n = work = 0;
  };
  const keep = () => {
    found = rung;
    try {
      localStorage.setItem(STORE, JSON.stringify({ rung, at: Date.now() }));
    } catch {
      /* fine */
    }
  };
  const api: AutoQuality = {
    set(g) {
      on = !forced && g === 'auto';
      if (on) {
        go((first = guess(stage, rich)));
        fpsFirst = 0;
        return;
      }
      stage.setScale(1);
      stage.setQuality(forced ?? (g as Quality));
    },
    tick(dt, busy) {
      // a hitch, a hidden tab or a loading pause says nothing about the graphics card
      if (!on || dt > 0.2) return;
      if ((rest -= dt) > 0) return;
      time += dt;
      work += busy;
      n++;
      if (time < 1.4 || n < 20) return;
      const fps = n / time;
      const idle = work / time < 0.6;
      time = n = work = 0;
      fpsFirst ||= fps;
      if (fps >= GOOD) return;
      if (rung < LADDER.length - 1) {
        go(Math.min(LADDER.length - 1, rung + (fps < AWFUL ? 2 : 1)));
        keep();
      } else if (idle && fps < fpsFirst * 1.15 && first < rung) {
        // nothing helped although the game has time to spare: the screen or the battery saver holds the rate down, so at
        // least let it look good
        go(first);
        keep();
        on = false;
      } else on = false;
    },
  };
  api.set(graphics);
  return api;
}
