// Which shader programs, textures and geometries appear after the start of a flight? (each program is a hitch)
//   node src/night/shaders.mjs "year=3&auto=1"        SHOT_BASE as in tools/shot.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/') + 'night.html?quality=medium&' + (process.argv[2] ?? 'year=3&auto=1'));
await page.waitForFunction(() => window.__ready === true);
const list = () => page.evaluate(() => window.__night?.gpu());
let was = await list();
console.log('at the start:', was.programs.length, 'programs,', was.geometries, 'geometries,', was.textures, 'textures');
let worst = { calls: 0, tris: 0 };
const end = Date.now() + Number(process.argv[3] ?? 60) * 1000;
while (Date.now() < end) {
  await page.waitForTimeout(500);
  const now = await list();
  if (!now) break;
  const seen = new Set(was.programs.map((p) => p.id));
  for (const p of now.programs) if (!seen.has(p.id)) console.log('new program', p.name);
  worst = { calls: Math.max(worst.calls, now.calls), tris: Math.max(worst.tris, now.tris) };
  was = now;
}
console.log('at the end:', was.programs.length, 'programs,', was.geometries, 'geometries,', was.textures, 'textures; worst seen', worst.calls, 'draws,', Math.round(worst.tris / 1000) + 'k triangles');
await browser.close();
