// Film the game canvas (no HUD) in real time, for the website.
//   node tools/film.mjs <town|night> <out.mp4> [--w 1280] [--h 720] [--mbps 5]
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { chromium } from 'playwright-core';

const [what = 'town', out = 'shots/site/town.mp4', ...rest] = process.argv.slice(2);
const flag = (n, d) => (rest.includes('--' + n) ? Number(rest[rest.indexOf('--' + n) + 1]) : d);
const W = flag('w', 1280);
const H = flag('h', 720);
const mbps = flag('mbps', 5);

/** What happens on camera. Each step: seconds to let it run, then what to change (runs in the page). */
const REELS = {
  town: {
    url: 'play.html?skipTitle=1&seed=21&goto=planning',
    steps: [
      [0, () => { const p = window.__game.town(); p.s.town.schedule = []; p.auto = true; p.zoom = 0.74; }],
      // cash, workshop, elves, first gifts
      [12.5, () => {
        // cut: a grown town in summer
        const p = window.__game.town();
        const s = p.s;
        Object.assign(s.buildings, { workshop: 2, barracks: 2, stable: 1, mailroom: 1, lounge: 1, vault: 1 });
        s.elves.crafter = 8;
        s.elves.handler = 2;
        s.reindeer = 5;
        s.bags = 60;
        s.town.guide = -1;
        s.town.sack = 2;
        s.town.t = 105;
        s.month = 5;
        s.town.bench = 24;
        s.town.sleigh = 40;
        s.town.schedule = [];
        p.path = [];
        p.pos.set(-13, 0, -12);
        p.zoom = 0.86;
        p.viewChanged();
      }],
      [5, () => window.__game.town().trouble('ufo')],
      [8, null],
    ],
  },
  night: {
    url: 'play.html?skipTitle=1&seed=21&goto=night&auto=1',
    // press FLY like a player, and let the countdown pass
    before: async (page) => {
      await page.keyboard.press('Enter');
      await page.waitForSelector('.night-host canvas', { timeout: 30000 });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
      await page.waitForTimeout(flag('skip', 9) * 1000);
    },
    steps: [[0, null], [flag('sec', 20), null]],
  },
};

const reel = REELS[what];
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/') + reel.url);
await page.waitForFunction(() => window.__ready === true);
await page.waitForTimeout(1200);
await reel.before?.(page);
const type = await page.evaluate((bps) => {
  const night = document.querySelectorAll('.night-host canvas');
  const canvas = [...(night.length ? night : document.querySelectorAll('canvas'))].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const type = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9'].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: bps });
  const parts = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  window.__film = {
    stop: () =>
      new Promise((done) => {
        rec.onstop = async () => {
          const url = await new Promise((r) => {
            const f = new FileReader();
            f.onload = () => r(f.result);
            f.readAsDataURL(new Blob(parts, { type }));
          });
          done(url.slice(url.indexOf(',') + 1));
        };
        rec.stop();
      }),
  };
  rec.start(500);
  return type + ' ' + canvas.width + 'x' + canvas.height;
}, mbps * 1e6);
console.log(type);
let at = 0;
for (const [sec, fn] of reel.steps) {
  for (let left = sec; left > 0; left -= 4) {
    await page.waitForTimeout(Math.min(4, left) * 1000);
    at += Math.min(4, left);
    await page.screenshot({ path: out.replace(/\.\w+$/, `-${at.toFixed(0)}.png`), scale: 'css' }).catch(() => {});
  }
  if (fn) await page.evaluate(fn);
}
const data = Buffer.from(await page.evaluate(() => window.__film.stop()), 'base64');
await mkdir(dirname(out), { recursive: true });
await writeFile(out, data);
console.log(`${out}  ${(data.length / 1e6).toFixed(1)} MB`);
await browser.close();
