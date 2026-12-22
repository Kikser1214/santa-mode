// Which functions does a frame spend its script time in?   node tools/cpuprof.mjs "<page?query>" [seconds] [rows]
// Use the dev server (names are not shortened there): SHOT_BASE=http://127.0.0.1:5190/
import { chromium } from 'playwright-core';

const [url = 'night.html?year=5&deliveries=40&auto=1&seed=3&duration=200', secs = '6', rows = '28'] = process.argv.slice(2);
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/') + url);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
await page.waitForTimeout(6000);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
await cdp.send('Profiler.start');
await page.waitForTimeout(+secs * 1000);
const { profile } = await cdp.send('Profiler.stop');
await browser.close();
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const self = new Map(), total = new Map();
const name = (n) => `${n.callFrame.functionName || '(anonymous)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber + 1}`;
let all = 0;
profile.samples.forEach((id, i) => {
  const dt = profile.timeDeltas[i] / 1000;
  const n = byId.get(id);
  if (n.callFrame.functionName === '(idle)' || n.callFrame.functionName === '(program)') return;
  all += dt;
  self.set(name(n), (self.get(name(n)) ?? 0) + dt);
  const seen = new Set();
  for (let k = id; k !== undefined; k = parent.get(k)) {
    const nm = name(byId.get(k));
    if (seen.has(nm)) continue;
    seen.add(nm);
    total.set(nm, (total.get(nm) ?? 0) + dt);
  }
});
const print = (title, map) => {
  console.log(title);
  for (const [k, v] of [...map].sort((a, b) => b[1] - a[1]).slice(0, +rows)) console.log(`  ${((v / all) * 100).toFixed(1).padStart(5)} %  ${k}`);
};
console.log(`busy ${(all / +secs / 10).toFixed(0)} % of the time`);
print('own time', self);
print('with what it calls', total);
