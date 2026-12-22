// Which shader programs get built after the title? (each one is a hitch the first time)   node tools/shaders.mjs
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5191/') + 'play.html?seed=11' + (process.env.EXTRA ?? ''));
await page.waitForFunction(() => window.__ready === true);
await page.waitForTimeout(Number(process.env.SETTLE ?? 2500));
const list = () =>
  page.evaluate(() => {
    const r = window.__game.stage().renderer;
    return r.info.programs.map((p) => ({ id: p.id, name: p.name, key: p.cacheKey }));
  });
const title = await list();
console.log('programs on the title:', title.length);
const seen = new Set(title.map((p) => p.id));
const more = async (what) => {
  const now = await list();
  const fresh = now.filter((p) => !seen.has(p.id));
  fresh.forEach((p) => seen.add(p.id));
  console.log(what, 'new:', fresh.length, fresh.map((p) => p.name).join(' '));
  return fresh;
};
await page.click('button.play');
await page.waitForTimeout(2500);
const f = await more('after PLAY');
// is it a new kind of material, or an old one with different lights?
const strip = (k) => k.split(',').slice(0, 60);
for (const p of f.slice(0, 6)) {
  let best = null;
  for (const o of title) {
    if (o.name !== p.name) continue;
    const a = p.key.split(',');
    const b = o.key.split(',');
    const diff = a.map((x, i) => (x === b[i] ? null : `${i}:${(b[i] ?? '').slice(-24)}>${x.slice(-24)}`)).filter(Boolean);
    if (!best || diff.length < best.length) best = diff;
  }
  console.log(' ', p.name, 'closest title program differs in', best ? best.slice(0, 6).join(' | ') : 'everything (new kind)');
}
void strip;
// who wears the new ones?
if (f.length)
  console.log(
    (
      await page.evaluate((ids) => {
        const r = window.__game.stage().renderer;
        const out = new Set();
        let top = window.__game.town().kit.world;
        while (top.parent) top = top.parent;
        top.traverse((o) => {
          for (const m of [o.material].flat().filter(Boolean)) {
            const all = r.properties.get(m).programs;
            for (const p of all?.values() ?? []) if (ids.includes(p.id)) out.add(`${o.parent?.name}/${o.name || o.type}:${m.name || m.type} order ${o.renderOrder} color ${m.color?.getHexString()} fog ${m.fog} side ${m.side} attributes ${Object.keys(o.geometry.attributes)} visible ${o.visible} instanced ${!!o.isInstancedMesh} count ${o.count}`);
          }
        });
        return [...out].slice(0, 8);
      }, f.map((p) => p.id))
    ).map((x) => '   on ' + x).join('\n') || '   on nothing in the scene (post-processing?)',
  );
await page.evaluate(() => window.__game.town().trouble('humbug'));
await page.waitForTimeout(1500);
await more('Humbug');
await page.evaluate(() => window.__game.town().trouble('ufo'));
await page.waitForTimeout(1500);
await more('saucer');
await page.evaluate(() => window.__game.town().trouble('visitor'));
await page.waitForTimeout(1500);
await more('visitor');
await browser.close();
