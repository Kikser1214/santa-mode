// Then and now, for the before/after slider: node tools/film/thennow.mjs
// "now" is today's title screen from exactly the camera of the title on 21 December (measured off shots/before/title.png).
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { ffmpeg, open, WORK } from './rig.mjs';

const CAM = [0.0422, 0.3612, 108.38, 10.62, -10.34]; // yaw, pitch, distance, target y, target z
mkdirSync('public/site', { recursive: true });
const o = await open('play.html?quality=high', { w: 1280, h: 720, scale: 2, seed: 12 });
await o.freeze();
await o.page.evaluate(([yaw, pitch, dist, ty, tz]) => {
  const st = window.__game.stage();
  const draw = st.render.bind(st);
  F.cam = { at: F.orbit([0, ty, tz], yaw, pitch, dist), to: [0, ty, tz], fov: 42 };
  st.post.grain = 0;
  // the ground mirror looks through the camera before the frame is drawn: ours has to be in place by then
  const settle = st.camera.updateMatrixWorld.bind(st.camera);
  let placing = false;
  st.camera.updateMatrixWorld = (force) => {
    if (!placing) {
      placing = true;
      F.place(st.camera, F.cam);
      placing = false;
    }
    settle(force);
  };
  st.render = (dt) => (F.place(st.camera, F.cam), draw(dt));
}, CAM);
await o.step(1000 / 30, 100);
await writeFile(`${WORK}/now.png`, await o.shot(33.3, { format: 'png' }));
await o.close();
async function webp(src, out, kb) {
  for (let q = 88; q > 30; q -= 4) {
    await ffmpeg('-i', src, '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libwebp', '-preset', 'picture', '-compression_level', 6, '-quality', q, out);
    if (statSync(out).size <= kb * 1000) return console.log(out, q, statSync(out).size);
  }
}
if (existsSync('shots/app/planning.png')) {
  // the old news ticker at the bottom edge names someone else's character: cut above it
  await ffmpeg('-i', 'shots/app/planning.png', '-vf', 'crop=1219:686:0:0,scale=1280:720:flags=lanczos', 'shots/film/work/then-1.png');
  await webp('shots/film/work/then-1.png', 'public/site/then-1.webp', 108);
}
await webp('shots/before/title.png', 'public/site/then-2.webp', 108);
await webp(`${WORK}/now.png`, 'public/site/now.webp', 108);
