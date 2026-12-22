// The five short loops of the website: node tools/film/loops.mjs [name ...] [--keep (use the pictures already on disk)]
// scenes.mjs takes the pictures; here the end melts into the beginning and each loop is squeezed under 900 KB.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { encode, ffmpeg, flags, ROOT, WORK } from './rig.mjs';
import { SCENES } from './stage.mjs';
const f = flags();
const POSTER = { 'play-build': 3.6, 'play-choose': 1.6, 'play-letters': 2.6, 'play-night': 3.0, 'play-trouble': 2.4 };
const names = f._.length ? f._ : Object.keys(POSTER);
if (!f.keep) spawnSync('node', ['tools/film/scenes.mjs', ...names, '--jobs', '3'], { cwd: ROOT, stdio: 'inherit' });
for (const n of names) {
  const { sec, lead } = SCENES[n];
  if (!existsSync(`${WORK}/${n}/0000.jpg`)) { console.log(n, 'has no pictures'); continue; }
  const k = Math.round(lead * 30);
  const seq = `${WORK}/${n}/%04d.jpg`;
  const raw = `${WORK}/${n}.mp4`;
  await ffmpeg('-framerate', '30', '-i', seq, '-framerate', '30', '-i', seq, '-filter_complex',
    `[0]scale=960:600:flags=lanczos,trim=start_frame=${k},setpts=PTS-STARTPTS,settb=1/30[a];[1]scale=960:600:flags=lanczos,trim=end_frame=${k},setpts=PTS-STARTPTS,settb=1/30[b];[a][b]xfade=transition=fade:duration=${lead}:offset=${(sec - lead).toFixed(3)},scale=out_range=tv:out_color_matrix=bt709,format=yuv420p`,
    '-c:v', 'libx264', '-crf', '10', '-preset', 'fast', raw);
  const out = `${ROOT}/public/media/${n}`;
  await encode(raw, `${out}.mp4`, 0.86, sec);
  // the poster is the loop's first picture: no jump when the film takes over
  await ffmpeg('-i', raw, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', `${out}.webp`);
  console.log(n, 'done');
}
