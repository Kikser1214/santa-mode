// What a stranger waits for: time to the title, then the longest freezes after pressing PLAY in a fresh browser.
//   node tools/startup.mjs [profile]     profile = also list the functions the freeze is spent in
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio', '--disable-gpu-shader-disk-cache'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const cdp = await page.context().newCDPSession(page);
const t0 = Date.now();
await page.goto((process.env.SHOT_BASE ?? 'http://127.0.0.1:5191/') + 'play.html?seed=11' + (process.env.EXTRA ?? ''));
await page.waitForFunction(() => window.__ready === true);
console.log('title after', Date.now() - t0, 'ms;', await page.evaluate(() => window.__game.stage()?.renderer.info.programs.length), 'programs');
console.log('  ' + (await page.evaluate(() => performance.getEntriesByType('mark').filter((m) => m.name.startsWith('boot:')).map((m) => m.name.slice(5) + ' ' + Math.round(m.startTime)).join('  '))));
const settle = Number(process.env.SETTLE ?? 1500);
await page.evaluate(() => {
  window.__gaps = [];
  let last = performance.now();
  const f = () => {
    const n = performance.now();
    if (n - last > 60) window.__gaps.push([Math.round(last), Math.round(n - last)]);
    last = n;
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
await page.waitForTimeout(settle);
console.log('freezes on the title', JSON.stringify(await page.evaluate(() => window.__gaps.splice(0))));
if (process.argv[2]) {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await cdp.send('Profiler.start');
}
const at = await page.evaluate(() => {
  const t = performance.now();
  document.querySelector('button.play').click();
  return Math.round(t);
});
await page.waitForTimeout(process.argv[2] ? 700 : 5000);
const gaps = await page.evaluate(() => window.__gaps);
console.log('freezes after PLAY (ms after the click, length)', JSON.stringify(gaps.map(([a, b]) => [a - at, b])));
if (process.argv[2]) {
  const { profile } = await cdp.send('Profiler.stop');
  const self = new Map();
  const dt = profile.timeDeltas;
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  profile.samples.forEach((id, i) => {
    const n = byId.get(id).callFrame;
    const k = `${n.functionName || '(anon)'} ${n.url.split('/').pop()}:${n.lineNumber}:${n.columnNumber}`;
    self.set(k, (self.get(k) ?? 0) + dt[i] / 1000);
  });
  for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(v.toFixed(0).padStart(6), 'ms', k);
  // and the same with everything a function calls counted in
  const own = new Map();
  profile.samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + dt[i] / 1000));
  const total = new Map();
  const walk = (n, open) => {
    const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`;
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
  console.log('callees included:');
  for (const [k, v] of [...total].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(v.toFixed(0).padStart(6), 'ms', k);
}
await browser.close();
