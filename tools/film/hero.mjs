// The hero loop, "The Santa game that builds itself": node tools/film/hero.mjs wide|tall [--from 0 --to 15 --still 3.2,9 (only those moments, as jpg)]
// Films a whole year frame by frame, then flurry.py closes the loop and ffmpeg makes public/media/builds-itself(-tall).mp4 and the posters.
import { writeFile } from 'node:fs/promises';
import { encode, ffmpeg, flags, open, recorder, run, WORK } from './rig.mjs';

const f = flags();
const kind = f._[0] ?? 'wide';
const FPS = 30;
export const LEN = 15.6;
/** Seconds of January filmed before the film begins; they are the end of the flurry, so the loop has no seam. */
const PRE = 0.7;
const CUT = {
  wide: { w: 1600, h: 900, scale: 1.5, out: 'builds-itself', mb: 4.6,
    cam: { to: [1, 12.5, -8], pitch: [0.31, 0.272], yaw: [-0.17, 0.1], dist: [112, 107], fov: 42, sx: 0.172, sy: 0.045 } },
  tall: { w: 720, h: 1280, scale: 1.5, out: 'builds-itself-tall', mb: 2.35,
    cam: { to: [0, 8, -4], pitch: [0.335, 0.315], yaw: [-0.12, 0.1], dist: [146, 136], fov: 46, sx: 0, sy: 0.17 } },
}[kind];

const o = await open('play.html?skipTitle=1&seed=21&goto=planning&quality=high', { w: CUT.w, h: CUT.h, scale: CUT.scale, seed: 5 });
await o.page.evaluate(({ cam, LEN }) => {
  const p = F.hands();
  const s = p.s;
  s.town.guide = -1;
  s.spirit = 12;
  p.kit.stage.post.grain = 0;
  const lerp = (a, b, k) => a + (b - a) * k;
  const at = { workshop: [-23, -30], mailroom: [17, -30], stable: [0, -62], lab: [35, 0], vault: [-35, 0], lounge: [17.5, 30], barracks: [-17.5, 30], backroom: [-54, -31] };
  const door = { workshop: [-11, -19], mailroom: [13, -19], stable: [2, -50], lab: [28, 10], vault: [-28, 10], lounge: [15, 40], barracks: [-15, 40], backroom: [-46, -20] };
  // second, building, level
  const plan = [
    [0.9, 'workshop', 1], [1.9, 'barracks', 1], [2.75, 'stable', 1], [3.5, 'mailroom', 1], [4.25, 'lounge', 1], [4.95, 'workshop', 2], [5.6, 'vault', 1], [6.2, 'lab', 1],
    [6.8, 'barracks', 2], [7.3, 'backroom', 1], [7.8, 'lounge', 2], [8.25, 'mailroom', 2], [8.7, 'lab', 2], [9.1, 'workshop', 3], [9.5, 'vault', 2], [9.85, 'stable', 2],
    [10.2, 'barracks', 3], [10.55, 'lounge', 3], [10.9, 'lab', 3], [11.2, 'mailroom', 3], [11.5, 'vault', 3], [11.8, 'stable', 3],
  ];
  const hire = [[1.6, 'crafter', 'workshop'], [1.8, 'crafter', 'workshop'], [2.5, 'crafter', 'barracks'], [2.7, 'crafter', 'barracks'], [2.9, 'handler', 'barracks'], [3.4, 'crafter', 'barracks'], [4.2, 'snitch', 'mailroom'], [4.5, 'crafter', 'workshop'],
    [5.2, 'crafter', 'workshop'], [5.5, 'crafter', 'lounge'], [6.6, 'quant', 'lab'], [7, 'crafter', 'barracks'], [7.2, 'snitch', 'mailroom'], [7.6, 'fixer', 'vault'], [8, 'crafter', 'barracks'], [8.4, 'crafter', 'lounge'], [8.9, 'quant', 'lab'],
    [9.3, 'crafter', 'workshop'], [9.7, 'handler', 'stable'], [10.3, 'snitch', 'mailroom'], [10.5, 'crafter', 'barracks'], [10.8, 'handler', 'barracks']];
  const deer = [3.3, 5.3, 6.4, 7.9, 9.9, 11.9];
  const show = [];
  for (let i = 0, t = 11.2; t < LEN - 1.9; t += [0.2, 0.31, 0.13, 0.36][i % 4], i++) show.push([t, (((i * 37) % 11) - 4) * 13, -84 - ((i * 53) % 5) * 12]);
  let t = -10;
  const V = (x, y, z) => p.pos.clone().set(x, y, z);
  const due = (list, i = 0) => { while (list.length && (Array.isArray(list[0]) ? list[0][i] : list[0]) <= t) return list.shift(); };
  // no ring bursts: from up here they are flat dashes
  const fire = p.kit.fireworks.update.bind(p.kit.fireworks);
  p.kit.fireworks.update = (...a) => { const r = Math.random; Math.random = () => 0.31 + 0.69 * r(); fire(...a); Math.random = r; };
  const put = p.update;
  p.update = (dt, now) => {
    let x;
    while ((x = due(plan))) {
      const [, k, lv] = x;
      s.buildings[k] = lv;
      p.viewChanged();
      const [bx, bz] = at[k];
      const y = p.kit.heightAt(bx, bz);
      p.fx.assemble(V(bx, y, bz), 7.5, 9);
      p.fx.burst(V(bx, y + 3, bz), 34, [0xffc83d, 0xe0283d, 0x2fae6a, 0xffffff], { speed: 11, up: 17, size: 0.62, life: 1.1 });
      p.kit.crowd.cheer(V(...[door[k][0], 0, door[k][1]]), 34, 1.6);
    }
    while ((x = due(hire))) { s.elves[x[1]]++; p.kit.spawnAt = V(door[x[2]][0], 0, door[x[2]][1]); p.viewChanged(); break; }
    while (due(deer) !== undefined) { s.reindeer++; p.viewChanged(); }
    while ((x = due(show))) p.kit.fireworks.launch(V(x[1], p.kit.heightAt(x[1], x[2]), x[2]), { h: 44 + Math.abs((x[1] * 7) % 13), size: 2.1 });
    // January for a breath, then a month a second, then Christmas stays
    const k = Math.max(0, Math.min(1, (t - 0.5) / 11.1));
    const m = k * 11.75;
    if (Math.min(11, Math.floor(m)) !== s.month) { s.month = Math.min(11, Math.floor(m)); p.viewChanged(); }
    s.spirit = 12 + 100 * Math.min(1, Math.max(0, t) / 12);
    s.town.sleigh = Math.round(60 * Math.min(1, Math.max(0, t - 2) / 9));
    s.town.bench = t > 1.5 ? 6 + Math.round(12 * k) : 0;
    const e = (t + 0.7) / (LEN + 0.7);
    const yaw = lerp(cam.yaw[0], cam.yaw[1], e);
    const pitch = lerp(cam.pitch[0], cam.pitch[1], e);
    F.cam = { at: F.orbit(cam.to, yaw, pitch, lerp(cam.dist[0], cam.dist[1], e)), to: cam.to, fov: cam.fov, sx: cam.sx, sy: cam.sy };
    put(dt, now);
    p.month = m;
    p.dawn = 0.05 + 0.68 * Math.pow(Math.sin(Math.PI * Math.min(1, m / 11.75)), 1.4);
    t += dt;
  };
  window.__start = (x) => (t = x);
}, { cam: CUT.cam, LEN });
await o.freeze();
await o.step(1000 / FPS, 150);
await o.page.evaluate((x) => window.__start(x), -PRE);

const n = Math.round((LEN + PRE) * FPS);
const stills = f.still ? String(f.still).split(',').map((x) => Math.round((Number(x) + PRE) * FPS)) : null;
const raw = `shots/film/work/${CUT.out}-raw.mp4`;
if (stills) {
  for (let i = 0, k = 0; i <= Math.max(...stills); i++) {
    if (stills.includes(i)) await writeFile(`${WORK}/${kind}-${k++}.jpg`, await o.canvas(1000 / FPS));
    else await o.step(1000 / FPS);
  }
  await o.close();
} else {
  const rec = recorder(raw, { fps: FPS, crf: 9, vf: `scale=${CUT.w}:${CUT.h}:flags=lanczos` });
  const t0 = Date.now();
  for (let i = 0; i < n; i++) await rec.add(await o.canvas(1000 / FPS, 0.96));
  await rec.end();
  await o.close();
  console.log(`${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  const loop = `shots/film/work/${CUT.out}-loop.mp4`;
  console.log(await run('python', ['tools/film/flurry.py', raw, loop, String(PRE), String(LEN)]));
  const out = `public/media/${CUT.out}`;
  await encode(loop, `${out}.mp4`, CUT.mb, LEN);
  await ffmpeg('-i', loop, '-frames:v', 1, '-c:v', 'libwebp', '-quality', 84, `${out}.webp`);
  await ffmpeg('-ss', LEN - 1.7, '-i', loop, '-frames:v', 1, '-c:v', 'libwebp', '-quality', 84, `${out}-end.webp`);
}
