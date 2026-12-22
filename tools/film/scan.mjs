// Flies the Night on autopilot and lists the moments worth filming: node tools/film/scan.mjs "night.html?auto=1&year=3&seed=11" [seconds 70]
import { open } from './rig.mjs';
const [url = 'night.html?auto=1&year=3&seed=11', sec = 70] = process.argv.slice(2);
const o = await open(url + '&quality=low', { w: 640, h: 400 });
await o.page.waitForFunction(() => window.__night, null, { timeout: 30000 });
await o.freeze();
const r = await o.page.evaluate((sec) => {
  const out = [];
  let was = {};
  for (let i = 0; i < sec * 30; i++) {
    window.__film.step(1000 / 30);
    if (!window.__night) break;
    const s = window.__night.state();
    const t = +(i / 30).toFixed(2);
    for (const k of ['phase', 'delivered', 'missed', 'stolen', 'hitsTaken', 'ufosDowned', 'perfects', 'foe', 'snowballs']) if (s[k] !== was[k]) out.push([t, k, s[k], k === 'perfects' ? s.position.map(Math.round).join(',') : '']);
    was = s;
  }
  return out;
}, Number(sec));
for (const x of r) console.log(x.join('  '));
await o.close();
