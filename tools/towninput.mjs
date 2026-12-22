// Real key presses and clicks on the first minute of the game, from the title screen.
//   node tools/towninput.mjs [mouse|keys|touch]
import { chromium } from 'playwright-core';

const mode = process.argv[2] ?? 'mouse';
const phone = mode === 'touch';
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
page.on('pageerror', (e) => problems.push('pageerror ' + (e.stack ?? e.message)));
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/') + 'play.html?seed=11');
await page.waitForFunction(() => window.__ready === true);
await page.waitForTimeout(600);
if (phone) await page.screenshot({ path: 'shots/town/in-touch-title.png' });

const t0 = Date.now();
const sec = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's';
const play = page.locator('button.play').first();
if (phone) await play.tap();
else await play.click();

const info = () => page.evaluate(() => {
  const p = window.__game.town();
  if (!p) return null;
  const at = (v) => p.screen(v);
  const goal = p.goal();
  const w = p.s.town;
  return { x: p.pos.x, z: p.pos.z, bags: Math.floor(p.s.bags), guide: w.guide, bench: w.bench, carry: w.carry, sold: w.sold, stashed: w.stashed, blds: p.s.buildings, elves: p.s.elves.crafter, text: goal.text, goal: goal.at ? { ...at(goal.at), wx: goal.at.x, wz: goal.at.z } : null };
});

const marks = new Set();
const mark = (k, s) => {
  if (marks.has(k)) return;
  marks.add(k);
  console.log(sec(), k, s ?? '');
};
let held = '';
const hold = async (k) => {
  if (k === held) return;
  for (const c of held) await page.keyboard.up('Key' + c);
  for (const c of k) await page.keyboard.down('Key' + c);
  held = k;
};
let lastGoal = '';
let clicks = 0;
while (Date.now() - t0 < 42000) {
  const s = await info();
  if (s) {
    if (s.bags > 0) mark('first cash', '$' + s.bags);
    if (s.blds.workshop) mark('workshop built');
    if (s.elves) mark('first elf');
    if (s.carry) mark('first gift in arms');
    if (s.sold) mark('first sale');
    if (s.stashed) mark('first gift in the sleigh');
    if (s.elves > 1) mark('second elf');
    if (s.text !== lastGoal) console.log(sec(), '   goal:', s.text);
    if (s.goal) {
      const dx = s.goal.wx - s.x;
      const dz = s.goal.wz - s.z;
      const far = Math.hypot(dx, dz);
      if (mode === 'keys') await hold(far < 2.2 ? '' : (dz < -1.4 ? 'W' : dz > 1.4 ? 'S' : '') + (dx < -1.4 ? 'A' : dx > 1.4 ? 'D' : ''));
      else if (s.text !== lastGoal || far > 6) {
        // click the thing itself, or as far toward it as the screen reaches
        const W = phone ? 390 : 1280;
        const H = phone ? 844 : 720;
        const x = Math.max(30, Math.min(W - 30, s.goal.x));
        const y = Math.max(170, Math.min(H - 150, s.goal.y));
        if (phone) await page.touchscreen.tap(x, y);
        else await page.mouse.click(x, y);
        clicks++;
      }
    }
    lastGoal = s.text;
    if (marks.size === 2 && !marks.has('shot')) {
      marks.add('shot');
      await page.screenshot({ path: 'shots/town/in-' + mode + '.png' });
    }
  }
  await page.waitForTimeout(mode === 'keys' ? 60 : 450);
}
await page.screenshot({ path: 'shots/town/in-' + mode + '-end.png' });
console.log('clicks', clicks, problems.length ? 'PROBLEMS\n' + problems.slice(0, 5).join('\n') : 'no console errors');
await browser.close();
