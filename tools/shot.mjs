// Headless screenshot of a page on the dev server, so agents can look at their own work.
//
//   node tools/shot.mjs "<path?query>" [out.png] [--w 1280] [--h 720] [--wait 800]
//                       [--eval "js run in the page before the shot"]
//                       [--keys "KeyW:1500,Space,KeyV"]   hold KeyW 1500 ms, tap Space, tap V
//                       [--click "640,360"]               click first (focus / start screens)
//                       [--frames 3 --every 700]          several shots: out-1.png, out-2.png ...
//
// Waits for window.__ready === true (max 20 s), then --wait ms, then shoots.
// Prints console errors and page errors so a broken page is obvious.
// Uses the installed Microsoft Edge; nothing is downloaded.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { slot } from './slots.mjs';

const args = process.argv.slice(2);
const flags = {};
const pos = [];
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) flags[args[i].slice(2)] = args[++i];
  else pos.push(args[i]);
}
if (!pos[0]) {
  console.error('usage: node tools/shot.mjs "<path?query>" [out.png] [--w --h --wait --eval --keys --click --frames --every]');
  process.exit(2);
}
const base = process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/';
const url = /^https?:/.test(pos[0]) ? pos[0] : base + pos[0].replace(/^\//, '');
const out = resolve(pos[1] ?? `shots/shot-${Date.now()}.png`);
mkdirSync(dirname(out), { recursive: true });
const w = Number(flags.w ?? 1280);
const h = Number(flags.h ?? 720);

const free = await slot('browser', 4);
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
const problems = [];
page.on('console', (m) => {
  if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push('console.error: ' + m.text());
});
page.on('response', (r) => {
  if (r.status() >= 400 && !/favicon/.test(r.url())) problems.push('HTTP ' + r.status() + ': ' + r.url());
});
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));

try {
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page
    .waitForFunction(() => window.__ready === true, null, { timeout: 20000 })
    .catch(() => problems.push('window.__ready never became true (20 s)'));
  if (flags.click) {
    const [x, y] = flags.click.split(',').map(Number);
    await page.mouse.click(x, y);
  }
  if (flags.eval) {
    const got = await page.evaluate(flags.eval);
    if (got !== undefined && got !== null) console.log(JSON.stringify(got));
  }
  if (flags.keys) {
    for (const k of flags.keys.split(',')) {
      const [key, ms] = k.split(':');
      if (ms) {
        await page.keyboard.down(key);
        await page.waitForTimeout(Number(ms));
        await page.keyboard.up(key);
      } else await page.keyboard.press(key);
    }
  }
  await page.waitForTimeout(Number(flags.wait ?? 800));
  const frames = Number(flags.frames ?? 1);
  for (let i = 1; i <= frames; i++) {
    const file = frames === 1 ? out : out.replace(/\.png$/i, `-${i}.png`);
    await page.screenshot({ path: file });
    console.log('saved ' + file);
    if (i < frames) await page.waitForTimeout(Number(flags.every ?? 700));
  }
} finally {
  if (problems.length) console.log('PAGE PROBLEMS:\n  ' + [...new Set(problems)].slice(0, 20).join('\n  '));
  else console.log('no console errors');
  await browser.close();
  free();
}
