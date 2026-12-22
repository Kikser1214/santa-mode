// Plays the real 3D town on autopilot and prints a timeline.
//   node tools/townrun.mjs [seed] [rate] [maxSec] [extra query, e.g. "&goto=nextyear"]
import { chromium } from 'playwright-core';

const [seed = '7', rate = '6', max = '55', extra = ''] = process.argv.slice(2);
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const problems = [];
page.on('console', (m) => {
  if (m.type() === 'error') problems.push(m.text());
});
page.on('pageerror', (e) => problems.push('pageerror ' + (e.stack ?? e.message)));
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/') + 'play.html?skipTitle=1&seed=' + seed + '&auto=1&rate=' + rate + extra);
await page.waitForFunction(() => window.__ready === true);

const read = () => {
  const p = window.__game.town();
  if (!p) return { done: window.__game.screen() };
  if (p.card) p.card.key({ key: Math.random() < 0.5 ? '1' : '2' });
  const s = p.s;
  const w = s.town;
  const built = Object.entries(s.buildings).filter((x) => x[1]).map((x) => x[0].slice(0, 5) + x[1]).join(' ');
  const goal = document.querySelector('.tw-goal span');
  return {
    line: [
      Math.round(w.t) + 's',
      '$' + Math.round(s.bags),
      'sleigh ' + w.sleigh,
      'bench ' + w.bench,
      'arms ' + w.carry,
      'heat ' + Math.round(s.heat),
      'mood ' + Math.round(s.morale),
      'elves ' + s.elves.crafter,
      'deer ' + s.reindeer,
      built,
      Math.round(p.pos.x) + ',' + Math.round(p.pos.z),
      goal ? goal.textContent : '',
    ].join(' | '),
  };
};

const start = Date.now();
while (Date.now() - start < Number(max) * 1000) {
  const r = await page.evaluate(read);
  if (r.done) {
    console.log('-> screen ' + r.done + ' after ' + Math.round((Date.now() - start) / 1000) + 's');
    break;
  }
  console.log(r.line);
  await page.waitForTimeout(1500);
}
await page.screenshot({ path: 'shots/town/run-' + seed + '.png' });
console.log(problems.length ? 'PROBLEMS\n' + problems.slice(0, 8).join('\n') : 'no console errors');
await browser.close();
