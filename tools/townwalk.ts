// Can Santa walk from everywhere to everywhere, in every month, and does he bump into what looks solid?
//   npx tsx tools/townwalk.ts [month ...]      (0 = January; default all eleven, three pages at a time)
// Steps his real movement code without drawing, so a month takes a few seconds.
import { chromium } from 'playwright-core';
import { PAD_AT, START, WORKSHOP_UPGRADE_AT } from '../src/sim/townmap';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/';
const months = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [...Array(11).keys()];
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
let bad = 0;
async function run(month: number) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.goto(`${BASE}play.html?skipTitle=1&seed=7&quality=low&goto=planning&month=${month}`);
  await page.waitForFunction(() => (window as any).__ready === true && (window as any).__game.town(), null, { timeout: 45000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate((pads: any) => {
    const T = (window as any).__game.town();
    const kit = T.kit;
    kit.trails.stamp = () => {};
    T.fx.kick = () => {};
    T.railway = () => {};
    const train = kit.train;
    if (train) train.push = () => null;
    T.keys.clear();
    T.auto = false;
    T.syncSolids();
    const V = T.pos.constructor;
    const V2 = T.vel.constructor;
    const dt = 1 / 60;
    const out = { posts: T.posts.length, dropped: kit.posts.length - T.posts.length, walks: 0, slow: [] as string[], inside: [] as string[] };
    // 1. put him in the middle of everything solid: is he pushed out?
    for (const o of T.posts) {
      T.pos.set(o.x + 0.05, 0, o.z);
      T.vel.set(0, 0);
      T.path = [];
      for (let i = 0; i < 150; i++) T.move(dt);
      const gap = Math.hypot(T.pos.x - o.x, T.pos.z - o.z) - o.r;
      if (gap < 0.2) out.inside.push([o.x.toFixed(1), o.z.toFixed(1), o.r.toFixed(1), gap.toFixed(2)].join());
    }
    // 2. every pad to every pad, and the far places too
    const spots = [...pads, ...['bench', 'sleigh', 'van'].map((k) => [T.spot[k].x, T.spot[k].z]), [31, 36], [-31, 34], [0, 47], [14, -44], [-14, -50], [44, 0], [-44, 0]];
    for (const a of spots)
      for (const b of spots) {
        if (a === b) continue;
        T.pos.set(a[0], 0, a[1]);
        T.vel = new V2();
        T.wall = null;
        for (let i = 0; i < 20; i++) T.move(dt);
        T.walkTo(new V(b[0], 0, b[1]));
        let len = 0;
        let q = { x: T.pos.x, z: T.pos.z };
        for (const p of T.path) {
          len += Math.hypot(p.x - q.x, p.z - q.z);
          q = p;
        }
        if (!T.path.length) continue;
        const goal = { x: q.x, z: q.z };
        let t = 0;
        while (t < 25 && T.pathI < T.path.length) {
          T.move(dt);
          t += dt;
        }
        out.walks++;
        const left = Math.hypot(T.pos.x - goal.x, T.pos.z - goal.z);
        const ideal = len / 14 + 0.6;
        if (left > 2 || t > ideal * 1.6 + 0.6) out.slow.push(`${a} > ${b}: ${t.toFixed(1)}s instead of ${ideal.toFixed(1)}s, ${left.toFixed(1)} m short at ${T.pos.x.toFixed(1)},${T.pos.z.toFixed(1)}`);
      }
    return out;
  }, [...Object.values(PAD_AT), WORKSHOP_UPGRADE_AT, START] as any);
  await page.close();
  bad += r.slow.length + r.inside.length + errors.length;
  console.log(`month ${month}: ${r.posts} posts (${r.dropped} left out), ${r.walks} walks, ${r.slow.length} bad, ${r.inside.length} stuck inside${errors.length ? ', ERRORS ' + errors[0] : ''}`);
  for (const l of [...r.slow.slice(0, 6), ...r.inside.slice(0, 6).map((x) => 'inside ' + x)]) console.log('   ' + l);
}
const queue = [...months];
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await run(queue.shift()!); }));
await browser.close();
console.log(bad ? `${bad} problems` : 'all good');
process.exit(bad ? 1 : 0);
