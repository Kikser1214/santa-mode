// The film camera: opens a page of the game, stops its clock and hands out one perfectly timed frame after another.
// Not run by itself; used by the scripts next to it. The game must run at SHOT_BASE (default http://127.0.0.1:5191/, a frozen build).
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { slot } from '../slots.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:5191/';
export const WORK = resolve(ROOT, 'shots/film/work');
mkdirSync(WORK, { recursive: true });

/** Runs in the page before any script: a clock that can be stopped and stepped by hand, and dice that always fall the same. */
function clockwork(seed) {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const real = { raf: window.requestAnimationFrame.bind(window), caf: window.cancelAnimationFrame.bind(window), now: performance.now.bind(performance), date: Date.now, st: window.setTimeout.bind(window), ct: window.clearTimeout.bind(window) };
  let frozen = false;
  let vt = 0;
  let id = 1e8;
  let rafs = new Map();
  const timers = new Map();
  // the last callback asked for before the clock stopped has to come along
  const early = new Map();
  window.requestAnimationFrame = (fn) => {
    const n = ++id;
    if (frozen) rafs.set(n, fn);
    else {
      early.set(n, { fn, r: real.raf((t) => { if (early.delete(n)) fn(t); }) });
    }
    return n;
  };
  window.cancelAnimationFrame = (n) => {
    const e = early.get(n);
    if (e) { real.caf(e.r); early.delete(n); }
    rafs.delete(n);
  };
  performance.now = () => (frozen ? vt : real.now());
  Date.now = () => (frozen ? 1.79e12 + vt : real.date());
  window.setTimeout = (fn, ms = 0, ...args) => {
    if (!frozen) return real.st(fn, ms, ...args);
    const n = ++id;
    timers.set(n, { at: vt + (Number(ms) || 0), fn: () => fn(...args) });
    return n;
  };
  window.clearTimeout = (n) => { timers.delete(n); real.ct(n); };
  const clocks = new WeakMap();
  window.__film = {
    real,
    get t() { return vt; },
    freeze() {
      if (frozen) return;
      vt = real.now();
      frozen = true;
      for (const [n, e] of early) { real.caf(e.r); rafs.set(n, e.fn); }
      early.clear();
    },
    step(ms) {
      vt += ms;
      for (const [n, t] of [...timers].sort((x, y) => x[1].at - y[1].at)) if (t.at <= vt && timers.delete(n)) t.fn();
      const now = rafs;
      rafs = new Map();
      for (const fn of now.values()) fn(vt);
      // CSS animations and transitions keep our time too
      for (const an of document.getAnimations()) {
        let c = clocks.get(an);
        if (c === undefined) { c = 0; }
        else c += ms;
        clocks.set(an, c);
        try {
          an.pause();
          const end = an.effect?.getComputedTiming().endTime ?? Infinity;
          if (c >= end) an.finish();
          else an.currentTime = c;
        } catch { /* gone already */ }
      }
    },
    canvas() {
      const night = document.querySelectorAll('.night-host canvas');
      return [...(night.length ? night : document.querySelectorAll('canvas'))].sort((x, y) => y.width * y.height - x.width * x.height)[0];
    },
    grab(ms, q) {
      this.step(ms);
      const u = this.canvas().toDataURL('image/jpeg', q);
      return u.slice(u.indexOf(',') + 1);
    },
  };
}

export async function open(path, { w = 1280, h = 720, scale = 1, seed = 7, transparent = false, args = [] } = {}) {
  const free = await slot('browser', 4);
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio', '--force-color-profile=srgb', '--autoplay-policy=no-user-gesture-required', ...args],
  });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) console.log('console', m.text().slice(0, 300)); });
  await page.addInitScript(clockwork, seed);
  await page.goto(/^(https?|file):/.test(path) ? path : BASE + path, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await page.addScriptTag({ path: resolve(ROOT, 'tools/film/inpage.js') });
  const cdp = await page.context().newCDPSession(page);
  if (transparent) await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  return {
    page,
    freeze: () => page.evaluate(() => window.__film.freeze()),
    step: (ms, n = 1) => page.evaluate(([ms, n]) => { for (let i = 0; i < n; i++) window.__film.step(ms); }, [ms, n]),
    /** The canvas alone. */
    async canvas(ms, q = 0.95) {
      return Buffer.from(await page.evaluate(([ms, q]) => window.__film.grab(ms, q), [ms, q]), 'base64');
    },
    /** The whole page, HUD and all. */
    async shot(ms, { format = 'jpeg', quality = 95 } = {}) {
      if (ms) await page.evaluate((ms) => window.__film.step(ms), ms);
      const r = await cdp.send('Page.captureScreenshot', format === 'png' ? { format, optimizeForSpeed: true } : { format, quality, optimizeForSpeed: true });
      return Buffer.from(r.data, 'base64');
    },
    async close() {
      await browser.close();
      free();
    },
  };
}

export function run(cmd, args) {
  return new Promise((ok, no) => {
    const p = spawn(cmd, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (c) => (c ? no(new Error(cmd + ' failed\n' + out.slice(-2500))) : ok(out)));
  });
}
export const ffmpeg = (...args) => run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args.map(String)]);

/** Frames go in one by one, a nearly lossless film comes out. */
export function recorder(out, { fps = 30, crf = 10, type = 'mjpeg', vf } = {}) {
  mkdirSync(dirname(resolve(ROOT, out)), { recursive: true });
  const alpha = type === 'png';
  const p = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', type, '-framerate', String(fps), '-i', '-', ...(vf ? ['-vf', vf] : []), ...(alpha ? ['-c:v', 'qtrle'] : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-pix_fmt', 'yuv444p']), '-r', String(fps), out], { cwd: ROOT, stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((ok, no) => p.on('close', (c) => (c ? no(new Error('ffmpeg ' + c)) : ok())));
  return {
    add: (buf) => new Promise((r) => (p.stdin.write(buf) ? r() : p.stdin.once('drain', r))),
    end: () => (p.stdin.end(), done),
  };
}

/** Command line flags: --name value */
export function flags(argv = process.argv.slice(2)) {
  const f = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) f[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
    else f._.push(argv[i]);
  }
  return f;
}

/** Final encode for the web, two passes, to a size in MB. `audio` = extra input to take the sound from. */
export async function encode(src, out, mb, sec, { audio, abr = 128, vf, preset = 'veryslow' } = {}) {
  const kbps = Math.floor((mb * 8000) / sec - (audio ? abr : 0));
  const log = `${WORK}/2pass-${out.replace(/\W+/g, '-')}`;
  const v = ['-c:v', 'libx264', '-preset', preset, '-b:v', `${kbps}k`, '-maxrate', `${Math.round(kbps * 2.2)}k`, '-bufsize', `${kbps * 4}k`, '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-g', 90, ...(vf ? ['-vf', vf] : []), '-passlogfile', log];
  await ffmpeg('-i', src, '-map', '0:v', ...v, '-pass', 1, '-an', '-f', 'null', '-');
  await ffmpeg('-i', src, ...(audio ? ['-i', audio] : []), '-map', '0:v', ...(audio ? ['-map', '1:a', '-c:a', 'aac', '-b:a', `${abr}k`, '-ar', 48000] : ['-an']), ...v, '-pass', 2, '-movflags', '+faststart', out);
}
