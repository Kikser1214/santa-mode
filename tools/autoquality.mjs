// Does the game find the right graphics by itself? A fast computer must stay pretty, a slow one must get faster, and a
// screen that is held at 30 pictures a second must not be punished for it.   node tools/autoquality.mjs
import { chromium } from 'playwright-core';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:5191/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--mute-audio'] });
let bad = 0;
const say = (ok, what, more) => {
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'BAD ', what, more);
};
const looks = (p) => p.evaluate(() => { const s = window.__game?.stage?.() ?? window.__night?.stage?.(); return { q: s.quality, w: s.canvas.width }; });
async function run(what, url, { rate = 1, hold = 0, wait = 6000 }, check) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  if (hold)
    await p.addInitScript((ms) => {
      // a screen (or battery saver) that only refreshes every `ms`: one real loop, and cancelling works
      const real = window.requestAnimationFrame.bind(window);
      let queue = new Map();
      let id = 0;
      let last = -1e9;
      window.requestAnimationFrame = (f) => (queue.set(++id, f), id);
      window.cancelAnimationFrame = (n) => void queue.delete(n);
      real(function loop(t) {
        real(loop);
        if (t - last < ms - 4) return;
        last = t;
        const now = queue;
        queue = new Map();
        for (const f of now.values()) f(t);
      });
    }, hold);
  await p.goto(BASE + url);
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 40000 });
  const first = await looks(p);
  if (rate > 1) await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate });
  const seen = [];
  for (let t = 0; t < wait; t += 500) {
    await p.waitForTimeout(500);
    const l = await looks(p);
    const k = l.q + ' ' + l.w;
    if (seen.at(-1) !== k) seen.push(k);
  }
  say(check(first, await looks(p)), what, seen.join(' > '));
  await ctx.close();
}
const TOWN = 'play.html?skipTitle=1&seed=7&auto=1';
const FLIGHT = 'night.html?year=2&deliveries=13&auto=1&seed=3';
await run('fast computer, village: stays', TOWN, { wait: 4500 }, (a, b) => b.q === a.q && b.q !== 'low');
await run('fast computer, flight: stays', FLIGHT, { wait: 4500 }, (a, b) => b.q === a.q && b.q !== 'low');
await Promise.all([
  run('slow computer, village: steps down', TOWN, { rate: 9, wait: 13000 }, (a, b) => b.q === 'low'),
  run('slow computer, flight: steps down', FLIGHT, { rate: 14, wait: 13000 }, (a, b) => b.q === 'low' || b.w < a.w),
  run('screen held at 30: ends as pretty as it began', TOWN, { hold: 33, wait: 17000 }, (a, b) => b.q === a.q && b.w === a.w),
]);
console.log(bad ? `${bad} BAD` : 'all good');
await browser.close();
process.exit(bad ? 1 : 0);
