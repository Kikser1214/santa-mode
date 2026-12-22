// The explainer, one command: node tools/film/explained.mjs   -> public/media/explained.mp4, .webp, .vtt
//   --film            film the game scenes again first (needs the build at SHOT_BASE); without it the pictures on disk are used
//   --from 61 --to 67 make only these seconds of picture new (e.g. when the era drawings changed), then sound and encode as always
//   --peek 3,12,40    only look: a contact sheet of these seconds in shots/film/work/peek.jpg     --sound   only sound, captions and encode
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
import { encode, ffmpeg, flags, open, ROOT, run, WORK } from './rig.mjs';
import { SCENES } from './stage.mjs';

const f = flags();
const FPS = 30;
const LEN = 72.3;
const OUT = `${ROOT}/public/media/explained`;
const file = (p) => 'file:///' + p.replace(/\\/g, '/').replace(/ /g, '%20');
const names = Object.keys(SCENES).filter((n) => n.startsWith('x-'));

// ------------------------------------------------------------ pictures of the game
const todo = names.filter((n) => f.film || !existsSync(`${WORK}/${n}/0000.jpg`));
if (todo.length) spawnSync('node', ['tools/film/scenes.mjs', ...todo, '--jobs', '3'], { cwd: ROOT, stdio: 'inherit' });
if (f.film || !existsSync(`${WORK}/hero/0001.jpg`)) {
  mkdirSync(`${WORK}/hero`, { recursive: true });
  await ffmpeg('-i', `${WORK}/builds-itself-loop.mp4`, '-vf', 'scale=1920:1080:flags=lanczos', '-q:v', 2, '-start_number', 0, `${WORK}/hero/%04d.jpg`);
}
const count = Object.fromEntries([...names, 'hero'].map((n) => [n, readdirSync(`${WORK}/${n}`).length]));
const eras = Object.fromEntries([2, 3, 4, 6].map((n) => [n, existsSync(`${ROOT}/public/site/era-${n}-blue.webp`)]));
const url = file(`${ROOT}/tools/film/explained.html`) + '#' + encodeURIComponent(JSON.stringify({ count, eras }));
console.log('era drawings:', Object.entries(eras).map(([n, ok]) => `${n} ${ok ? 'yes' : 'MISSING (a placeholder is drawn)'}`).join(', '));

async function capture(times, name) {
  const o = await open(url, { w: 1280, h: 720, scale: 1.5 });
  for (const [k, t] of times) {
    await o.page.evaluate((t) => window.__frame(t), t);
    writeFileSync(name(k), await o.shot(0, { quality: 95 }));
  }
  await o.close();
}
if (f.peek) {
  const ts = String(f.peek).split(',').map(Number);
  const third = Math.ceil(ts.length / 3);
  await Promise.all([0, 1, 2].map((j) => ts.map((t, i) => [i, t]).slice(j * third, (j + 1) * third)).filter((x) => x.length).map((x) => capture(x, (k) => `${WORK}/pk-${String(k).padStart(3, '0')}.jpg`)));
  const ins = ts.flatMap((_, i) => ['-i', `${WORK}/pk-${String(i).padStart(3, '0')}.jpg`]);
  const cols = ts.length > 6 ? 4 : 3;
  const w = cols === 4 ? 480 : 640;
  const h = (w * 9) / 16;
  await ffmpeg(...ins, '-filter_complex', ts.map((_, i) => `[${i}]scale=${w}:${h}[v${i}]`).join(';') + ';' + ts.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${ts.length}:fill=black:layout=${ts.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|')}`, `${WORK}/peek.jpg`);
  process.exit(0);
}

const dir = `${WORK}/explained`;
mkdirSync(dir, { recursive: true });
if (!f.sound) {
  const a = Math.round(Number(f.from ?? 0) * FPS);
  const b = Math.min(Math.round(LEN * FPS), Math.round(Number(f.to ?? LEN) * FPS));
  const all = Array.from({ length: b - a }, (_, i) => [a + i, (a + i) / FPS]);
  const part = Math.ceil(all.length / 3);
  const t0 = Date.now();
  await Promise.all([0, 1, 2].map((j) => capture(all.slice(j * part, (j + 1) * part), (k) => `${dir}/${String(k).padStart(4, '0')}.jpg`)));
  console.log(`${all.length} pictures in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

// ------------------------------------------------------------ sound: the game's own music and effects, under the recorded voice
const MUSIC = [
  { track: 'title', at: 0, len: 7.6, level: -25, lowpass: 700, fin: 1.2, fout: 0.5 },
  { track: 'planning', at: 7.45, len: 24.3, level: -21, fin: 0.05, fout: 0.5 },
  { track: 'mailroom', at: 31.5, len: 7.9, level: -21, fin: 0.05, fout: 0.3 },
  { track: 'night', at: 39.2, len: 7.6, level: -20, urgency: 0.6, fin: 0.05, fout: 0.4 },
  { track: 'title', at: 46.65, len: 20.5, level: -20, fin: 0.1, fout: 0.35 },
  { track: 'title', at: 70.0, len: 2.3, level: -19, fin: 0.05, fout: 1.0 },
];
const CUES = [
  [2.72, 'stamp-naughty', 0.9], [4.51, 'stamp-naughty', 0.8],
  [7.5, 'bell', 0.8], [7.7, 'build', 0.9], [8.2, 'build', 0.8, 2], [8.65, 'build', 0.7, 4], [9.0, 'build', 0.7, 5], [9.3, 'build', 0.7, 7], [9.85, 'month', 0.7],
  ...Array.from({ length: 11 }, (_, i) => [10.35 + i * 0.2, 'pop', 0.5, [0, 2, 4, 7, 9][i % 5]]),
  [13.78, 'throw', 0.5], [14.41, 'event', 0.6],
  ...Array.from({ length: 12 }, (_, i) => [16.1 + i * 0.1, 'pop', 0.45, i]), [17.55, 'spirit', 0.7], [19.27, 'spirit', 1], [21.65, 'badge', 0.7],
  [22.35, 'throw', 0.5], ...Array.from({ length: 14 }, (_, i) => [23.1 + i * 0.1, 'coin', 0.5, i % 7]), [26.67, 'cash', 1], [28.16, 'heat', 1], [29.45, 'heat', 0.9, 4], [30.05, 'alarm', 0.8], [30.92, 'stamp-naughty', 1.1],
  [31.55, 'bell', 0.9], [32.2, 'letter-open', 0.7], [32.6, 'letter-open', 0.6, 2], [33.1, 'letter-open', 0.6, 4], [33.95, 'letter-open', 0.8], [34.55, 'stamp-nice', 1], [35.25, 'letter-open', 0.8], [35.95, 'stamp-naughty', 1],
  [36.94, 'stamp-nice', 1], [37.79, 'stamp-naughty', 1], [38.76, 'throw', 1], [38.95, 'pop', 0.7, -5],
  [39.3, 'boost', 0.8], [41.95, 'drop', 0.8], [42.72, 'deliver', 1], [44.15, 'drop', 0.6], [44.55, 'ufo-beam', 0.5], [45.25, 'coal-throw', 0.7], [45.62, 'ufo-down', 1],
  [46.68, 'bell', 0.9], [47.4, 'build', 0.6], [47.9, 'build', 0.6, 2], [48.4, 'build', 0.6, 4], [48.9, 'build', 0.6, 5], [49.4, 'build', 0.7, 7], [50.17, 'firework', 1], [50.6, 'firework', 0.8],
  [52.25, 'throw', 0.7], [53.45, 'throw', 0.7], [54.6, 'badge', 0.9],
  [55.45, 'pop', 0.8], [56.9, 'pop', 0.8, 4], [57.3, 'pop', 0.8, 7], [57.75, 'pop', 0.8, 12], ...Array.from({ length: 20 }, (_, i) => [58.5 + i * 0.1, 'coin', 0.38, i % 9]), [60.05, 'build', 0.8], [60.6, 'build', 0.7, 5],
  [61.3, 'throw', 0.8], [62.3, 'throw', 0.7], [63.35, 'throw', 0.7], [64.65, 'throw', 0.7], [65.63, 'time-slow', 0.4],
  [68.06, 'stamp-naughty', 0.7], [68.95, 'stamp-nice', 0.8], [70.2, 'bell', 1.1], [70.85, 'win', 0.7],
];
{
  await build({ entryPoints: [`${ROOT}/tools/film/sound.ts`], bundle: true, format: 'iife', outfile: `${WORK}/sound.js`, logLevel: 'error' });
  writeFileSync(`${WORK}/blank.html`, '<script>window.__ready=true</script>');
  const o = await open(file(`${WORK}/blank.html`));
  await o.page.addScriptTag({ path: `${WORK}/sound.js` });
  const save = (name, b64) => (writeFileSync(`${WORK}/${name}`, Buffer.from(b64, 'base64')), `${WORK}/${name}`);
  for (const [i, m] of MUSIC.entries()) m.file = save(`music-${i}.f32`, await o.page.evaluate((m) => window.__sound.music(m), m));
  const wind = { at: 39.2, len: 7.5, level: -29, fin: 0.3, fout: 0.4 };
  wind.file = save('wind.f32', await o.page.evaluate((n) => window.__sound.flight(n), wind.len));
  const sfx = save('sfx.f32', await o.page.evaluate(([c, n]) => window.__sound.sfx(c, n), [CUES, LEN]));
  await o.close();
  const plan = { len: LEN, voice: `${ROOT}/shots/film/voice/santa.mp3`, voiceLevel: 1.5, voiceFilter: ['-af', 'highpass=f=70,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=1.6'], music: [...MUSIC, wind], sfx, sfxLevel: -4 };
  writeFileSync(`${WORK}/plan.json`, JSON.stringify(plan));
  console.log((await run('python', ['tools/film/mix.py', `${WORK}/plan.json`, `${WORK}/explained.wav`])).trim());
}

// ------------------------------------------------------------ captions, from the word times
{
  const words = JSON.parse(readFileSync(`${ROOT}/shots/film/voice/words.json`, 'utf8'));
  const list = (Array.isArray(words) ? words : words.words).map(([w, a, b]) => [w.replace(/A\.I\./g, 'AI'), a, b]);
  // one line of captions each, word for word what is said
  const LINES = `I'm Santa.
Last year I lost the workshop.
And the elves.
Long story.
Now I have one year to build it back.
The elves make gifts.
I carry them. Then I choose.
In the sleigh, they go to good people.
That gives me Spirit.
Magic, for the big night.
In the van, they go to... other people.
That gives me cash. And Heat.
Too much Heat, and I'm arrested.
In December, the letters come.
Some are honest. Some are lying.
Gift. Coal. Or the bin.
Then, one night. One city.
Everything delivered before sunrise.
Easy.
And this game is not finished.
It builds itself.
An AI crew writes it, models it, and tests it.
The coin's trading fees pay for the work.
More comes in, more gets built.
New enemies. New cities.
Other Santas. Even the moon.
So. Naughty, or nice?`.split('\n');
  const time = (t) => `00:${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(3).padStart(6, '0')}`;
  let i = 0;
  const cues = [];
  for (const n of LINES) {
    const part = list.slice(i, (i += n.split(' ').length));
    if (part.map((x) => x[0]).join(' ') !== n) throw new Error(`captions: "${n}" is not what is said (${part.map((x) => x[0]).join(' ')})`);
    cues.push([part[0][1], part.at(-1)[2], n]);
  }
  if (i !== list.length) throw new Error(`captions cover ${i} of ${list.length} words`);
  cues.forEach((c, k) => (c[1] = Math.min(c[1] + 0.5, cues[k + 1]?.[0] ?? c[1] + 0.5)));
  // while the letters are on, captions sit at the top: Coal, Skip and Gift are at the bottom
  writeFileSync(`${OUT}.vtt`, 'WEBVTT\n\n' + cues.map(([a, b, x], k) => `${k + 1}\n${time(a)} --> ${time(b)}${a > 33.9 && a < 39 ? ' line:0' : ''}\n${x}\n`).join('\n'));
  console.log(cues.map((c) => c[2]).join(' | '));
}

// ------------------------------------------------------------ one film
await ffmpeg('-framerate', FPS, '-i', `${dir}/%04d.jpg`, '-frames:v', Math.round(LEN * FPS), '-vf', 'scale=1280:720:flags=lanczos:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', 8, `${WORK}/explained-raw.mp4`);
await encode(`${WORK}/explained-raw.mp4`, `${OUT}.mp4`, Number(f.mb ?? 11.5), LEN, { audio: `${WORK}/explained.wav`, abr: 160 });
// a still made for it: a round red play button fits in the middle
await ffmpeg('-i', `${WORK}/x-poster/0000.jpg`, '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libwebp', '-quality', 84, `${OUT}.webp`);
console.log('explained.mp4 done');
