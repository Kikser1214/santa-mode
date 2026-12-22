// Paints the ground of the town once and saves it, so the game does not have to (src/assets/northpole/world-ground.ts).
//
//   node tools/bakeground.mjs [quality of the colour picture] [quality of the height picture]
//
// Run it when the console says "ground picture is out of date": a street, a plot, a pad, the railway or the painter
// changed. Needs the dev server. Writes public/tex/ground_c.webp, ground_h.webp and src/assets/northpole/world-ground.json.
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slot } from './slots.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [qc = 0.92, qh = 0.96] = process.argv.slice(2).map(Number);
const free = await slot('browser', 4);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/') + 'workshop.html?view=empty&quality=low', { timeout: 60000 });
  await page.waitForFunction(() => window.__ground, null, { timeout: 60000 });
  const out = await page.evaluate(
    async ([qc, qh]) => {
      const { plan, hash, paint } = window.__ground;
      const t = performance.now();
      const maps = paint(plan);
      const ms = Math.round(performance.now() - t);
      const save = (tex, q) =>
        new Promise((done) =>
          tex.image.toBlob(
            (b) => {
              const r = new FileReader();
              r.onload = () => done(r.result.slice(r.result.indexOf(',') + 1));
              r.readAsDataURL(b);
            },
            'image/webp',
            q,
          ),
        );
      return { hash, ms, c: await save(maps.map, qc), h: await save(maps.bump, qh) };
    },
    [qc, qh],
  );
  for (const k of ['c', 'h']) {
    const data = Buffer.from(out[k], 'base64');
    writeFileSync(`${root}/public/tex/ground_${k}.webp`, data);
    console.log(`public/tex/ground_${k}.webp  ${Math.round(data.length / 1024)} KB`);
  }
  // last: from here on the game trusts the pictures
  writeFileSync(`${root}/src/assets/northpole/world-ground.json`, `{ "hash": "${out.hash}" }\n`);
  console.log(`painted in ${out.ms} ms, plan ${out.hash}`);
} finally {
  await browser.close();
  free();
}
