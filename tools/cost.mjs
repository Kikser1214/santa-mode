// What does a frame draw?  node tools/cost.mjs "<page?query>" [depth=2] [rows=40]
// Counts every draw call and triangle of one frame, split into picture and shadow, by where the thing hangs in the scene.
import { chromium } from 'playwright-core';

const [url = 'workshop.html?view=late&quality=medium', depth = '2', rows = '40'] = process.argv.slice(2);
const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:5191/';
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('ERROR', e.message.slice(0, 200)));
await page.goto(BASE + url);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 40000 }).catch(() => console.log('never ready'));
await page.waitForTimeout(+(process.env.WAIT ?? 2500));
// BUILT=3: the town with every building at that level
if (process.env.BUILT) {
  await page.evaluate((n) => {
    const p = window.__game.town();
    p.s.town.schedule = [];
    for (const k of Object.keys(p.s.buildings)) p.s.buildings[k] = n;
    p.viewChanged();
  }, +process.env.BUILT);
  await page.waitForTimeout(4000);
}
const r = await page.evaluate(async (depth) => {
  const renderer = (window.__game?.stage?.() ?? window.__workshop?.scene?.kit?.stage ?? window.__night?.stage?.())?.renderer;
  if (!renderer) return null;
  const real = renderer.renderBufferDirect;
  const rows = {};
  const frame = () => new Promise((d) => requestAnimationFrame(d));
  await frame();
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    const chain = [];
    for (let o = object; o; o = o.parent) chain.push(o.name || o.type);
    chain.reverse();
    const key = chain.slice(0, depth + 1).join(' / ');
    const row = (rows[key] ??= { draws: 0, tris: 0, sDraws: 0, sTris: 0, leaf: {} });
    const all = geometry.index?.count ?? geometry.attributes.position?.count ?? 0;
    const n = (Math.min(all - geometry.drawRange.start, geometry.drawRange.count) / 3) * (object.isInstancedMesh ? object.count : 1);
    const shadow = scene === null;
    row[shadow ? 'sDraws' : 'draws']++;
    row[shadow ? 'sTris' : 'tris'] += n;
    const leaf = chain.at(-1) + ':' + (material.name || material.type);
    row.leaf[leaf] = (row.leaf[leaf] ?? 0) + 1;
    return real.apply(this, arguments);
  };
  // a page may skip a frame: wait for one that draws
  for (let i = 0; i < 60 && !Object.keys(rows).length; i++) await frame();
  renderer.renderBufferDirect = real;
  return rows;
}, +depth);
await browser.close();
if (!r) {
  console.log('no renderer on this page');
  process.exit(1);
}
const list = Object.entries(r).sort((a, b) => b[1].draws + b[1].sDraws - a[1].draws - a[1].sDraws);
const sum = (k) => list.reduce((n, [, v]) => n + v[k], 0);
console.log(`total: ${sum('draws')} + ${sum('sDraws')} shadow draws, ${Math.round(sum('tris') / 1000)}k + ${Math.round(sum('sTris') / 1000)}k shadow triangles`);
for (const [k, v] of list.slice(0, +rows))
  console.log(`${String(v.draws).padStart(4)} +${String(v.sDraws).padStart(3)}  ${String(Math.round(v.tris / 1000)).padStart(4)}k +${String(Math.round(v.sTris / 1000)).padStart(3)}k  ${k}${process.env.LEAF ? '\n        ' + Object.entries(v.leaf).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([n, c]) => `${n} x${c}`).join('\n        ') : ''}`);
