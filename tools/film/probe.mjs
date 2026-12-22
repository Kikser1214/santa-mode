// Look through the film camera once: node tools/film/probe.mjs "<url>" out.png [--w --h --scale --js "code run each time" --pre 60 --hud]
import { writeFile } from 'node:fs/promises';
import { flags, open } from './rig.mjs';
const f = flags();
const o = await open(f._[0], { w: +(f.w ?? 1600), h: +(f.h ?? 900), scale: +(f.scale ?? 1) });
await o.freeze();
const jobs = (f.js ?? '').split('@@');
for (let i = 0; i < jobs.length; i++) {
  if (jobs[i]) { const r = await o.page.evaluate(jobs[i]); if (r != null) console.log(JSON.stringify(r)); }
  const t = Date.now();
  await o.step(1000 / 30, +(f.pre ?? 60));
  const b = f.hud ? await o.shot(33.3) : await o.canvas(33.3);
  console.log(((Date.now() - t) / (+(f.pre ?? 60))).toFixed(0), 'ms a frame');
  await writeFile(jobs.length > 1 ? f._[1].replace(/(\.\w+)$/, `-${i}$1`) : f._[1], b);
}
await o.close();
