// Where the loading time goes, by function.  Needs readable names:
//   npx vite build --outDir shots/build --emptyOutDir false --minify false && node tools/bootprofile.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio', '--disable-gpu-shader-disk-cache'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
await cdp.send('Profiler.start');
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5191/') + 'play.html?seed=11');
await page.waitForFunction(() => window.__ready === true);
const { profile } = await cdp.send('Profiler.stop');
console.log(await page.evaluate(() => performance.getEntriesByType('mark').filter((m) => m.name.startsWith('boot:')).map((m) => m.name.slice(5) + ' ' + Math.round(m.startTime)).join('  ')));
await browser.close();
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const own = new Map();
profile.samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + profile.timeDeltas[i] / 1000));
const total = new Map();
const name = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop().replace(/-[\w-]{8}\.js/, '')}:${n.callFrame.lineNumber}`;
const walk = (n, open) => {
  const k = name(n);
  const mine = !open.has(k);
  if (mine) open.add(k);
  let t = own.get(n.id) ?? 0;
  for (const c of n.children ?? []) t += walk(byId.get(c), open);
  if (mine) {
    open.delete(k);
    total.set(k, (total.get(k) ?? 0) + t);
  }
  return t;
};
walk(profile.nodes[0], new Set());
const self = new Map();
for (const [id, t] of own) self.set(name(byId.get(id)), (self.get(name(byId.get(id))) ?? 0) + t);
const show = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v.toFixed(0).padStart(6)}  ${k}`).join('\n');
console.log('--- time inside, callees included\n' + show(total, 45));
console.log('--- own time\n' + show(self, 22));
