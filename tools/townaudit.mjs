// With every building at every level: can Santa stand on every pad, and what does a frame cost?
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
const page = await browser.newPage({ viewport: process.argv[2] ? { width: 960, height: 540 } : { width: 1920, height: 1080 } });
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
page.on('pageerror', (e) => problems.push('pageerror ' + (e.stack ?? e.message)));
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5191/') + 'play.html?skipTitle=1&seed=7&goto=planning&month=5');
await page.waitForFunction(() => window.__ready === true && window.__game.town());

const PADS = {
  'build:workshop': [-11, -19], 'workshop upgrade': [-26, -14], 'build:mailroom': [13.9, -19.4], 'build:stable': [0, -50], 'build:lab': [30.7, 11.5],
  'build:vault': [-31, 11.5], 'build:lounge': [16.1, 42.5], 'build:barracks': [-16.1, 42.5], 'build:backroom': [-47.8, -20.5], 'hire:crafter': [-8.6, -19.6],
  'hire:handler': [-7, 41], 'hire:snitch': [22, -16.5], reindeer: [9, -50], sack: [8.5, 21.5], sleigh: [23.5, 13], bribe: [-8.5, 20.5], candy: [0, 24],
};
// node tools/townaudit.mjs [level ...]   (one process per level keeps it quick)
const levels = process.argv.slice(2).map(Number);
for (const level of levels.length ? levels : [1, 2, 3]) {
  const out = await page.evaluate(
    async ({ level, PADS }) => {
      const p = window.__game.town();
      p.s.town.schedule = [];
      for (const k of Object.keys(p.s.buildings)) p.s.buildings[k] = level;
      p.viewChanged();
      await new Promise((r) => setTimeout(r, 900));
      const bad = [];
      const REACH = 3.6;
      // walk him there for real, from the plaza, and see where he ends up
      const V = p.pos.constructor;
      const spots = { ...PADS, van: [p.spot.van.x, p.spot.van.z], sleighDrop: [p.spot.sleigh.x, p.spot.sleigh.z], bench: [p.spot.bench.x, p.spot.bench.z] };
      p.s.bags = 0;
      p.rate = 8;
      for (const [id, [x, z]] of Object.entries(spots)) {
        p.pos.set(9, 0, 9);
        p.walkTo(new V(x, 0, z));
        const t0 = performance.now();
        let d = 99;
        while (performance.now() - t0 < 2600) {
          await new Promise((r) => requestAnimationFrame(r));
          p.s.bags = 0;
          p.s.town.t = 60;
          d = Math.hypot(p.pos.x - x, p.pos.z - z);
          if (d < 0.7) break;
        }
        if (d > REACH * 0.8) bad.push(`${id} stops ${d.toFixed(1)} m short at ${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}`);
      }
      p.rate = 1;
      p.pos.set(0, 0, 22);
      let n = 0;
      const t1 = performance.now();
      while (performance.now() - t1 < 2000) {
        await new Promise((r) => requestAnimationFrame(r));
        n++;
      }
      const st = window.__game.sceneStats();
      return { bad, fps: Math.round((n / (performance.now() - t1)) * 1000), calls: st?.calls, tris: st?.triangles, quality: st?.quality };
    },
    { level, PADS },
  );
  console.log('level', level, out.bad.length ? out.bad.join('; ') : 'every spot reachable', '|', out.fps, 'fps', out.calls, 'draws', out.tris, 'tris', out.quality);
  await page.screenshot({ path: `shots/town/audit-${level}.png` });
}
console.log(problems.length ? 'PROBLEMS\n' + problems.slice(0, 5).join('\n') : 'no console errors');
await browser.close();
