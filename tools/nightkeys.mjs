// Do the keys always steer? Holds a turn key while the other hand does what hands do: rests on the mouse, throws, boosts.
//   node tools/nightkeys.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
page.on('pageerror', (e) => problems.push('pageerror ' + (e.stack ?? e.message)));
await page.routeWebSocket(/.*/, () => {});
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/') + 'night.html?fresh=1&seed=4&year=2&deliveries=10&debug=1');
await page.waitForFunction(() => window.__ready === true);
await page.waitForFunction(() => window.__night.state().phase === 'fly', null, { timeout: 20000 });

mkdirSync('shots/light', { recursive: true });
let bad = 0;
const say = (ok, what, more = '') => {
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'BAD ', what, more);
};
const yaw = () => page.evaluate(() => window.__night.state().yaw);
/** Degrees turned to the right while `during` runs (it gets a shaky hand at x). */
async function turned(during) {
  let last = await yaw();
  let sum = 0;
  const step = async () => {
    const y = await yaw();
    let d = last - y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    sum += d;
    last = y;
  };
  await during(step);
  await step();
  return Math.round((sum * 180) / Math.PI);
}
const shaky = async (x, ms, step) => {
  const t0 = Date.now();
  for (let i = 0; Date.now() - t0 < ms; i++) {
    await page.mouse.move(x + (i % 2 ? 9 : -9), 360 + (i % 3) * 4);
    await page.waitForTimeout(30);
    if (i % 4 === 0) await step();
  }
};
const rest = async () => {
  await page.keyboard.up('KeyD');
  await page.keyboard.up('KeyA');
  await page.waitForTimeout(500);
};

for (const [key, x, sign, name] of [['KeyD', 200, 1, 'right'], ['KeyA', 1080, -1, 'left'], ['ArrowRight', 200, 1, 'right (arrow)']]) {
  await page.mouse.move(x, 360);
  await page.keyboard.down(key);
  const plain = await turned((s) => page.waitForTimeout(900).then(s));
  const hand = await turned((s) => shaky(x, 1500, s));
  await page.keyboard.up(key);
  say(plain * sign > 15, `${name}: the key alone turns`, plain + '°');
  say(hand * sign > 25, `${name}: still turns with a hand on the mouse`, hand + '°');
  await rest();
}
await page.mouse.move(200, 360);
await page.keyboard.down('KeyD');
await page.waitForTimeout(150);
await page.keyboard.down('ShiftLeft');
const boost = await turned((s) => shaky(200, 1200, s));
await page.keyboard.up('ShiftLeft');
say(boost > 20, 'right: still turns while boosting', boost + '°');
await page.keyboard.press('Space');
const thrown = await turned((s) => shaky(200, 1200, s));
say(thrown > 20, 'right: still turns after a throw', thrown + '°');
await page.keyboard.up('KeyD');
await rest();
// the mouse does nothing at all in the flight: not when it rests, not when it is thrown about, not when it is clicked
const gifts = () => page.evaluate(() => { const s = window.__night.state(); return [s.pending, s.total, s.wrongDrops].join(); });
const had = await gifts();
const resting = await turned(async (s) => {
  await shaky(200, 900, s);
  await page.mouse.move(1240, 360, { steps: 6 });
  await page.mouse.click(1240, 360);
  await page.waitForTimeout(900);
});
say(Math.abs(resting) < 25 && (await gifts()) === had, 'the mouse neither steers nor throws', resting + '°');
// the page lost the keyboard to something else (address bar, another window): say so, and stop saying so
const told = () => page.evaluate(() => /keys work again/.test(document.querySelector('.snh-prompt.on')?.textContent ?? ''));
const before = await told();
await page.evaluate(() => (document.hasFocus = () => false));
await page.waitForTimeout(400);
const during = await told();
await page.screenshot({ path: 'shots/light/deaf.png' });
await page.evaluate(() => delete document.hasFocus);
await page.waitForTimeout(400);
say(!before && during && !(await told()), 'without the keyboard the game asks for a click', [before, during, await told()].join(' '));
console.log(problems.length ? problems.join('\n') : 'no console errors');
console.log(bad ? `${bad} BAD` : 'all good');
await browser.close();
process.exit(bad || problems.length ? 1 : 0);
