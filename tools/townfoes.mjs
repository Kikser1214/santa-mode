// Do the thief and the saucer work with real key presses, and what if you ignore them?
//   node tools/townfoes.mjs <humbug|ufo|stray> <fight|ignore|tap>
import { chromium } from 'playwright-core';

const [kind = 'humbug', how = 'fight'] = process.argv.slice(2);
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
page.on('pageerror', (e) => problems.push('pageerror ' + (e.stack ?? e.message)));
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/') + 'play.html?skipTitle=1&seed=7&goto=planning&month=4');
await page.waitForFunction(() => window.__ready === true && window.__game.town());
await page.waitForTimeout(1500);
const snap = () =>
  page.evaluate(() => {
    const p = window.__game.town();
    const f = p.foes[0];
    const w = p.s.town;
    const q = f ? p.screen(f.aim) : null;
    return { bags: Math.floor(p.s.bags), bench: w.bench, sleigh: w.sleigh, elves: p.s.elves.crafter, foe: f ? (f.phase ?? "loose") : 'gone', on: q && q.on, x: q && q.x, y: q && q.y };
  });
await page.evaluate((k) => {
  const p = window.__game.town();
  p.s.town.schedule = [];
  p.pos.set(-9, 0, -9);
  p.trouble(k);
}, kind);
const before = await snap();
console.log(kind, how, 'before', JSON.stringify(before));
const t0 = Date.now();
let phase = '';
let shots = 0;
while (Date.now() - t0 < 26000) {
  const s = await snap();
  if (s.foe !== phase) {
    console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', s.foe, 'bench', s.bench, 'sleigh', s.sleigh, 'elves', s.elves, '$' + s.bags);
    phase = s.foe;
    await page.screenshot({ path: `shots/town/${kind}-${how}-${phase}.png` });
  }
  if (s.foe === 'gone') break;
  if (how !== 'ignore' && s.on) {
    if (how === 'tap') await page.mouse.click(s.x, s.y);
    else await page.keyboard.press('Space');
    shots++;
  }
  await page.waitForTimeout(250);
}
console.log('throws', shots, 'after', JSON.stringify(await snap()));
console.log(problems.length ? 'PROBLEMS\n' + problems.slice(0, 5).join('\n') : 'no console errors');
await browser.close();
