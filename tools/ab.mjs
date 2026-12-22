// Old against new, turn by turn, so that a busy computer disturbs both the same.
//   node tools/ab.mjs <old base url> <new base url> [quality=medium] [page ...]
import { chromium } from 'playwright-core';

const [A, B, quality = 'medium', ...only] = process.argv.slice(2);
const PAGES = {
  january: 'play.html?skipTitle=1&seed=7&auto=1',
  october: 'play.html?skipTitle=1&seed=7&goto=planning&month=9&auto=1',
  flight: 'night.html?year=2&deliveries=13&auto=1&seed=3',
};
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
});
const measure = (page) =>
  page.evaluate(async () => {
    const r = (window.__game?.stage?.() ?? window.__night?.stage?.()).renderer;
    const gl = r.getContext();
    const px = new Uint8Array(4);
    const cpu = [];
    const all = [];
    let seen = r.info.render.frame;
    const end = performance.now() + 1800;
    await new Promise((done) => {
      const f = (n) => {
        if (r.info.render.frame !== seen) {
          seen = r.info.render.frame;
          cpu.push(performance.now() - n);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          all.push(performance.now() - n);
        }
        if (n < end) requestAnimationFrame(f);
        else done();
      };
      requestAnimationFrame(f);
    });
    return { cpu, all };
  });
for (const [name, url] of Object.entries(PAGES)) {
  if (only.length && !only.includes(name)) continue;
  const pages = [];
  for (const base of [A, B]) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await p.goto(base + url + '&quality=' + quality);
    await p.waitForFunction(() => window.__ready === true, null, { timeout: 40000 });
    await p.waitForTimeout(1200);
    pages.push({ p, cpu: [], all: [] });
  }
  for (let i = 0; i < 8; i++) {
    const o = pages[i % 2];
    await o.p.bringToFront();
    const r = await measure(o.p);
    o.cpu.push(...r.cpu);
    o.all.push(...r.all);
  }
  const at = (a, k) => [...a].sort((x, y) => x - y)[Math.floor(a.length * k)].toFixed(1);
  console.log(name.padEnd(8), pages.map((o, i) => `${i ? 'new' : 'old'}: script ${at(o.cpu, 0.3)} ms, frame ${at(o.all, 0.3)} ms, slow ones ${at(o.all, 0.95)}`).join('   '));
  for (const o of pages) await o.p.close();
}
await browser.close();
