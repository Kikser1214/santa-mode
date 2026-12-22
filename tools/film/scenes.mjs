// All the shots of the explainer and the loops: node tools/film/scenes.mjs <scene ...|all> [--jobs 2] [--peek "0.5,2" (only those seconds, into shots/film/work/peek-<scene>.jpg)]
// Each one becomes numbered pictures in shots/film/work/<scene>/. A scene is a page, an `init` that sets the stage and leaves a window.__each(t) behind, and a length.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { ffmpeg, flags, open, WORK } from './rig.mjs';
import { SCENES } from './stage.mjs';

export const FPS = 30;
const f = flags();
const names = f._[0] === 'all' ? Object.keys(SCENES) : f._;
const peek = f.peek ? String(f.peek).split(',').map(Number) : null;

async function film(name) {
  const c = SCENES[name];
  if (!c) throw new Error('no scene ' + name + '; there are ' + Object.keys(SCENES).join(' '));
  const t0 = Date.now();
  const o = await open(c.url, { w: c.w, h: c.h, scale: c.scale ?? 2, seed: c.seed ?? 7 });
  try {
    if (c.before) await c.before(o);
    await o.freeze();
    await o.page.evaluate(c.init, c.args ?? {});
    const tick = 1000 / FPS;
    const pre = (c.pre ?? 1.5) + (c.lead ?? 0);
    await o.page.evaluate(([n, tick, pre]) => { for (let i = 0; i < n; i++) { window.__each?.(-pre + (i * tick) / 1000); window.__film.step(tick); } }, [Math.round((c.pre ?? 1.5) * FPS), tick, pre]);
    const dir = `${WORK}/${name}`;
    if (!peek) rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const lead = c.lead ?? 0; // loops: a little before the start, to melt the end into
    const n = Math.round((c.sec + lead) * FPS);
    const want = peek ? new Set(peek.map((s) => Math.round((s + lead) * FPS))) : null;
    let k = 0;
    for (let i = 0; i < n; i++) {
      await o.page.evaluate((t) => window.__each?.(t), i / FPS - lead);
      if (want && !want.has(i)) { await o.step(tick); continue; }
      const b = c.hud ? await o.shot(tick, { quality: 92 }) : await o.canvas(tick, 0.93);
      writeFileSync(want ? `${WORK}/peek-${name}-${k++}.jpg` : `${dir}/${String(i).padStart(4, '0')}.jpg`, b);
      if (want && k === want.size) break;
    }
    const log = await o.page.evaluate(() => window.__log ?? null);
    if (log) console.log(name, JSON.stringify(log));
    if (want) {
      const ins = Array.from({ length: k }, (_, i) => ['-i', `${WORK}/peek-${name}-${i}.jpg`]).flat();
      const cols = Math.min(3, k);
      const lay = Array.from({ length: k }, (_, i) => `${(i % cols) * 640}_${Math.floor(i / cols) * Math.round((640 * c.h) / c.w)}`).join('|');
      if (k > 1) await ffmpeg(...ins, '-filter_complex', Array.from({ length: k }, (_, i) => `[${i}]scale=640:${Math.round((640 * c.h) / c.w)}[v${i}]`).join(';') + ';' + Array.from({ length: k }, (_, i) => `[v${i}]`).join('') + `xstack=inputs=${k}:layout=${lay}:fill=black`, `${WORK}/peek-${name}.jpg`);
      else await ffmpeg(...ins, '-vf', 'scale=1280:-2', `${WORK}/peek-${name}.jpg`);
    }
    console.log(`${name}: ${k || n} pictures, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  } finally {
    await o.close();
  }
}

const queue = [...names];
await Promise.all(Array.from({ length: Math.min(Number(f.jobs ?? 2), 3) }, async () => {
  for (let n; (n = queue.shift()); ) await film(n).catch((e) => { console.log(n, 'FAILED', e.message.slice(0, 600)); process.exitCode = 1; });
}));
