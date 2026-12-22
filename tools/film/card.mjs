// The link preview, public/media/card.jpg (1200x630, under 200 KB): node tools/film/card.mjs
import { statSync, writeFileSync } from 'node:fs';
import { ffmpeg, open, ROOT, WORK } from './rig.mjs';
const o = await open('play.html?skipTitle=1&seed=21&goto=planning&quality=high', { w: 1200, h: 630, scale: 1.5 });
await o.page.evaluate(() => {
  const p = F.hands();
  F.town(p, { buildings: F.FULL, elves: { crafter: 14, handler: 2, snitch: 3 }, reindeer: 8, month: 11, spirit: 120, town: { t: 230, sleigh: 60 } });
  F.cam = { at: F.orbit([2, 10, -6], 0.02, 0.27, 84), to: [2, 10, -6], fov: 42, sx: 0.2 };
  const up = p.update;
  p.update = (dt, t) => { up(dt, t); p.month = 11.75; F.dog(p); };
});
await o.freeze();
await o.step(1000 / 30, 150);
writeFileSync(`${WORK}/card-town.jpg`, await o.canvas(33, 0.96));
await o.close();
const c = await open('file:///' + `${ROOT}/tools/film/card.html`.replace(/\\/g, '/').replace(/ /g, '%20'), { w: 1200, h: 630, scale: 2 });
writeFileSync(`${WORK}/card.png`, await c.shot(0, { format: 'png' }));
await c.close();
for (let q = 3; q < 14; q++) {
  await ffmpeg('-i', `${WORK}/card.png`, '-vf', 'scale=1200:630:flags=lanczos', '-pix_fmt', 'yuvj420p', '-q:v', q, `${ROOT}/public/media/card.jpg`);
  if (statSync(`${ROOT}/public/media/card.jpg`).size < 195000) break;
}
console.log('card.jpg', statSync(`${ROOT}/public/media/card.jpg`).size);
