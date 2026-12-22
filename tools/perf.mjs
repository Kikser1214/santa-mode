// How fast is every screen?  node tools/perf.mjs [medium|high|low] [name ...]
// What a drawn frame costs, draw calls and triangles. One page at a time, on a quiet machine:
// numbers taken while Blender renders are worthless.
import { chromium } from 'playwright-core';

const quality = ['low', 'medium', 'high'].includes(process.argv[2]) ? process.argv[2] : 'medium';
const only = process.argv.slice(quality === process.argv[2] ? 3 : 2);
const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:5191/';
const PAGES = {
  title: 'play.html',
  start: 'play.html?skipTitle=1&seed=7&auto=1',
  july: 'play.html?skipTitle=1&seed=7&goto=planning&month=6&auto=1',
  october: 'play.html?skipTitle=1&seed=7&goto=planning&month=9&auto=1',
  night1: 'night.html?year=1&deliveries=13&auto=1&seed=3',
  night5: 'night.html?year=5&deliveries=40&auto=1&seed=3&duration=200',
};
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
});
for (const [name, url] of Object.entries(PAGES)) {
  if (only.length && !only.includes(name)) continue;
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const t0 = Date.now();
  let bytes = 0;
  page.on('response', async (r) => (bytes += Number(r.headers()['content-length'] ?? 0)));
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
  await page.goto(BASE + url + (url.includes('?') ? '&' : '?') + 'quality=' + quality);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 40000 }).catch(() => errors.push('never ready'));
  const ready = Date.now() - t0;
  await page.waitForTimeout(2500);
  const r = await page.evaluate(async () => {
    // The town skips refreshes to hold 60 a second, so only frames that drew something count. Each is timed
    // from its start until the graphics card is really done (reading a pixel back waits for that).
    const renderer = (window.__game?.stage?.() ?? window.__night?.stage?.())?.renderer;
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const times = [];
    const cpu = [];
    await new Promise((done) => {
      const end = performance.now() + 5000;
      let seen = renderer.info.render.frame;
      const f = (n) => {
        if (renderer.info.render.frame !== seen) {
          seen = renderer.info.render.frame;
          cpu.push(performance.now() - n);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          times.push(performance.now() - n);
        }
        if (n < end) requestAnimationFrame(f);
        else done();
      };
      requestAnimationFrame(f);
    });
    cpu.sort((a, b) => a - b);
    times.sort((a, b) => a - b);
    const at = (k) => times[Math.min(times.length - 1, Math.floor(times.length * k))];
    const st = window.__night?.state?.() ?? window.__game?.stage?.()?.stats ?? {};
    return { n: times.length, cpu: cpu[cpu.length >> 1], p50: at(0.5), p95: at(0.95), max: times.at(-1), st };
  });
  const st = r.st.stats ?? r.st;
  const calls = st.calls ?? st.drawCalls ?? '?';
  const tris = st.triangles ?? st.tris ?? '?';
  console.log(`${name.padEnd(8)} ready ${(ready / 1000).toFixed(1)}s  ${(bytes / 1e6).toFixed(1)} MB  frame ${r.p50.toFixed(1)} ms (${r.cpu.toFixed(1)} of it script), p95 ${r.p95.toFixed(1)}, worst ${r.max.toFixed(0)}  draws ${calls}  tris ${typeof tris === 'number' ? Math.round(tris / 1000) + 'k' : tris}${errors.length ? '  ERRORS ' + errors[0] : ''}`);
  await page.close();
}
await browser.close();
