// The whole game with no shortcuts: town, letters, FLY, the real Night, Reckoning, next year's town.
//   node tools/fullrun.mjs [seed] [maxSec]
// The town runs fast; letters are answered with the keyboard; the Night is flown by its autopilot in real time.
import { chromium } from 'playwright-core';

const [seed = '7', max = '330'] = process.argv.slice(2);
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
page.on('pageerror', (e) => problems.push('pageerror ' + (e.stack ?? e.message)));
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/') + `play.html?skipTitle=1&seed=${seed}&auto=1&rate=10`);
await page.waitForFunction(() => window.__ready === true);

const t0 = Date.now();
const sec = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';
const where = () =>
  page.evaluate(() => {
    const g = window.__game;
    const p = g.town();
    if (p?.card) p.card.key({ key: '2' });
    const s = g.state();
    if (document.querySelector('.night-host')) return { at: 'flying', year: s?.year };
    if (p) return { at: 'town', year: p.s.year, sleigh: p.s.town.sleigh, bags: Math.round(p.s.bags) };
    const r = s?.lastReckoning ?? s?.reckoning ?? null;
    return { at: s?.phase, year: s?.year, sleigh: s?.town?.sleigh, bags: Math.round(s?.bags ?? 0), grade: r?.grade };
  });
let last = '';
let shot = 0;
let done = false;
while ((Date.now() - t0) / 1000 < Number(max)) {
  const w = await where();
  const key = w.at + w.year;
  if (key !== last) {
    last = key;
    console.log(sec(), JSON.stringify(w));
    await page.waitForTimeout(w.at === 'flying' ? 6000 : 900);
    await page.screenshot({ path: `shots/app/full-${seed}-${shot++}-${w.at}.png` });
  }
  if (w.at === 'town' && w.year === 2) {
    if (done) break;
    done = true;
    await page.waitForTimeout(2500);
    continue;
  }
  if (w.at === 'mailroom') {
    // deliver; what does not fit gets skipped; Enter when the pile is done
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(250);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(250);
    await page.keyboard.press('Enter');
  } else if (w.at === 'night' || w.at === 'reckoning') {
    await page.waitForTimeout(800);
    await page.keyboard.press('Enter');
  } else if (w.at === 'gameover' || w.at === 'victory') break;
  await page.waitForTimeout(w.at === 'flying' ? 1000 : 400);
}
console.log(done ? `reached year 2 after ${sec()}` : `STOPPED at ${last} after ${sec()}`);
console.log(problems.length ? 'PROBLEMS\n' + problems.slice(0, 8).join('\n') : 'no console errors');
await browser.close();
