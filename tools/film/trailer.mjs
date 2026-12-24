// The trailer for X, one command: node tools/film/trailer.mjs   -> shots/film/trailer/santa-slop-trailer.mp4 (1920x1080, words on the picture)
//   first, when something is missing: art/trailer_bear.py (the bear), the scenes t-* and x-* of scenes.mjs, explained.mjs (hero pictures)
//   --peek 1,4.2,7     only look: these moments on one sheet, shots/film/trailer/peek.jpg
//   --from 6 --to 11   make only these seconds of picture new, then sound and encode as always      --sound   only sound and encode
//   --site name.com    the address on the last picture; without it, `site` in src/site/links.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { encode, ffmpeg, flags, open, ROOT, run, WORK } from './rig.mjs';

const f = flags();
const FPS = 30;
const DIR = `${ROOT}/shots/film/trailer`;
const OUT = `${DIR}/santa-slop-trailer.mp4`;
const file = (p) => 'file:///' + p.replace(/\\/g, '/').replace(/ /g, '%20');

// ------------------------------------------------------------ the times: everything hangs on Santa's words
console.log((await run('python', ['tools/film/trailer_sound.py', 'voice'])).trim());
const { len, lines: L } = JSON.parse(readFileSync(`${DIR}/lines.json`, 'utf8'));
const w = (line, i) => L[line].words.at(i)[1];
const r = (x) => Math.round(x * 1000) / 1000;
const t = {
  broke: r(w('santa', -1) + 0.12), bull: r(L.bull.a - 0.05), genius: r(w('bull', -1)), stop: r(L.then.a - 0.05), bear: r(L.bear.a - 0.4), roar: r(L.bear.b - 0.1),
  dip: r(L.dip.a - 0.06), dip1: r(w('dip', -1) + 0.1), dip2: r(w('kept', 1) + 0.05), dip3: r(w('kept', 2) + 0.15), bet: r(L.bet.a - 0.05), lev: r(L.lev.a), boom: r(L.lev.b + 0.02),
  strike: r(L.wages.a - 0.06), b1: r(L.wages.a + 0.15), b2: r(L.wages.a + 0.85), b3: r(w('memes', 1)), b4: r(L.memes.b - 0.2),
  hat: r(L.hat.a - 0.06), so: r(L.so.a - 0.04), year: r(L.year.a - 0.06), good: r(L.good.a - 0.06), bad: r(L.bad.a - 0.06), raid: r(L.police.a - 0.06), sign: r(w('police', -1)),
  night: r(L.night.a - 0.05), game: r(L.game.a - 0.07), crew: r(L.crew.a - 0.05), zero: r(w('never', -1) + 0.1), mode: r(L.mode.a - 0.05),
};
t.press = [t.dip1, t.dip2, t.dip3, t.dip3 + 0.22, t.dip3 + 0.4];
t.own = [t.hat + 0.25, t.hat + 0.5, t.hat + 0.75, r(w('hat', -1))];
t.wipe = [r(L.itself.a), r(L.itself.a + 0.72)];
t.drop = r(t.night + 0.9);
t.saucer = r(t.drop + 0.85);
t.sun = r(t.saucer + 1.25);
const caps = [['santa'], ['bull'], ['then'], ['bear'], ['dip'], ['kept'], ['bet'], ['lev'], ['wages'], ['memes'], ['hat'], ['so'], ['year'], ['good'], ['bad', 'pay'], ['police'], ['night'], ['deliver'], ['game'], ['itself'], ['crew'], ['never'], ['none'], ['nfa'], ['obv']];
const names = ['x-tired', 't-rich', 't-bear', 't-boom', 't-strike', 't-hat', 'x-year', 'x-sleigh', 'x-van', 'x-raid', 'x-takeoff', 'x-drop', 'x-saucer', 'x-sunrise', 'hero'];
const count = Object.fromEntries(names.map((n) => [n, readdirSync(`${WORK}/${n}`).filter((x) => x.endsWith('.jpg')).length]));
const site = f.site ?? readFileSync(`${ROOT}/src/site/links.ts`, 'utf8').match(/site: 'https:\/\/([^']+)'/)[1];
const url = file(`${ROOT}/tools/film/trailer.html`) + '#' + encodeURIComponent(JSON.stringify({ site, len, lines: L, t, caps, count }));

async function capture(times, name) {
  // the page is laid out at 1280x720 and zoomed, because rig's shot() gives the size of the window and ignores a device scale
  const o = await open(url, { w: 1920, h: 1080 });
  await o.page.evaluate(() => (document.documentElement.style.zoom = 1.5));
  for (const [k, at] of times) {
    await o.page.evaluate((x) => window.__frame(x), at);
    writeFileSync(name(k), await o.shot(0, { quality: 95 }));
  }
  await o.close();
}
const split = (all) => [0, 1, 2].map((j) => all.slice(j * Math.ceil(all.length / 3), (j + 1) * Math.ceil(all.length / 3))).filter((x) => x.length);

if (f.peek) {
  const ts = String(f.peek).split(',').map(Number);
  const pk = (k) => `${WORK}/tpk-${String(k).padStart(3, '0')}.jpg`;
  await Promise.all(split(ts.map((x, i) => [i, x])).map((x) => capture(x, pk)));
  const cols = 3, wd = 640, h = 360;
  await ffmpeg(...ts.flatMap((_, i) => ['-i', pk(i)]), '-filter_complex', ts.map((_, i) => `[${i}]scale=${wd}:${h}[v${i}]`).join(';') + ';' + ts.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${ts.length}:fill=black:layout=${ts.map((_, i) => `${(i % cols) * wd}_${Math.floor(i / cols) * h}`).join('|')}`, `${DIR}/peek.jpg`);
  process.exit(0);
}

const dir = `${WORK}/trailer`;
mkdirSync(dir, { recursive: true });
const pictures = (async () => {
  if (f.sound) return;
  const a = Math.round(Number(f.from ?? 0) * FPS), b = Math.min(Math.round(len * FPS), Math.round(Number(f.to ?? len) * FPS));
  const t0 = Date.now();
  await Promise.all(split(Array.from({ length: b - a }, (_, i) => [a + i, (a + i) / FPS])).map((x) => capture(x, (k) => `${dir}/${String(k).padStart(4, '0')}.jpg`)));
  console.log(`${b - a} pictures in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
})();

// ------------------------------------------------------------ sound: the game's music and effects, plus a bear
const MUSIC = [
  { track: 'title', at: 0, len: t.bull, level: -25, lowpass: 650, fin: 0.4, fout: 0.1 },
  { track: 'title', at: t.bull, len: t.stop - t.bull, level: -18, fin: 0.03, fout: 0.03 },
  { track: 'night', at: t.bear, len: t.boom - t.bear, level: -21, urgency: 0.9, fin: 0.3, fout: 0.03 },
  { track: 'mailroom', at: t.strike, len: t.so - t.strike, level: -21, fin: 0.1, fout: 0.12 },
  { track: 'planning', at: t.year, len: t.night - t.year + 0.1, level: -18, fin: 0.03, fout: 0.2 },
  { track: 'night', at: t.night, len: t.game - t.night, level: -19, urgency: 0.6, fin: 0.05, fout: 0.25 },
  { track: 'title', at: t.game, len: len - t.game, level: -19, fin: 0.05, fout: 1.1 },
].map((m) => ({ ...m, at: r(m.at), len: r(m.len) }));
const many = (n, at, step, name, vol, tone = (i) => i) => Array.from({ length: n }, (_, i) => [r(at + i * step), name, vol, tone(i)]);
const CUES = [
  [t.broke, 'stamp-naughty', 1],
  ...many(Math.floor((t.stop - t.bull) / 0.11), t.bull, 0.11, 'coin', 0.45, (i) => i % 9), [t.genius, 'win', 0.6],
  ...t.press.flatMap((x, i) => [[x, 'click', 1], [x + 0.03, 'coin', 0.7, 6 - i * 3]]), [t.dip2, 'deny', 0.7], [t.dip3, 'deny', 0.8, -4], [t.dip3 + 0.25, 'fail', 0.6],
  ...many(8, t.lev - 0.3, 0.12, 'pop', 0.7, (i) => i * 2), [t.boom + 0.32, 'stamp-naughty', 1.1],
  [t.strike, 'throw', 0.5], [t.b1, 'pop', 0.9], [t.b2, 'pop', 1, 4], [t.b3, 'pop', 0.9, 9], ...many(3, t.b4, 0.14, 'deny', 0.5, (i) => -i * 2),
  ...t.own.slice(0, 3).map((x, i) => [x, 'deny', 0.7, -i * 2]), [t.own[3], 'stamp-nice', 1],
  [t.year, 'bell', 1], ...many(12, t.year + 0.2, 0.13, 'pop', 0.5, (i) => [0, 2, 4, 7, 9, 12][i % 6]),
  [t.good, 'throw', 0.4], [t.good + 0.55, 'spirit', 0.9], [t.bad + 0.95, 'coin', 0.8], [t.bad + 1.5, 'cash', 1.1],
  [t.raid, 'alarm', 0.9], [t.sign, 'event', 0.8],
  [t.night, 'boost', 1], [t.drop + 0.1, 'drop', 0.8], [t.drop + 0.6, 'deliver', 0.9], [t.saucer, 'ufo-beam', 0.7], [t.saucer + 0.5, 'coal-throw', 0.9], [t.saucer + 0.8, 'ufo-down', 1], [t.sun + 0.1, 'firework', 0.8],
  [t.game, 'throw', 0.6], [t.wipe[0], 'build', 1], [t.wipe[1], 'build', 1, 5], ...many(4, t.crew + 0.12, 0.36, 'pop', 0.8, (i) => i * 4), [t.zero, 'stamp-naughty', 1],
  [t.mode, 'bell', 1.1], [t.mode + 0.05, 'firework', 0.7], [t.mode + 0.75, 'pop', 0.7], [L.none.b - 0.1, 'deny', 0.6], [L.obv.a + 0.1, 'badge', 0.6],
].map(([a, ...x]) => [r(a), ...x]);
{
  await build({ entryPoints: [`${ROOT}/tools/film/sound.ts`], bundle: true, format: 'iife', outfile: `${WORK}/sound.js`, logLevel: 'error' });
  writeFileSync(`${WORK}/blank.html`, '<script>window.__ready=true</script>');
  const o = await open(file(`${WORK}/blank.html`));
  await o.page.addScriptTag({ path: `${WORK}/sound.js` });
  const save = (name, b64) => (writeFileSync(`${WORK}/${name}`, Buffer.from(b64, 'base64')), `${WORK}/${name}`);
  for (const [i, m] of MUSIC.entries()) m.file = save(`t-music-${i}.f32`, await o.page.evaluate((x) => window.__sound.music(x), m));
  const sfx = save('t-sfx.f32', await o.page.evaluate(([c, n]) => window.__sound.sfx(c, n), [CUES, len]));
  await o.close();
  writeFileSync(`${WORK}/t-boom.json`, JSON.stringify([['scratch', t.stop, 0.55], ['growl', t.bear + 0.15, 0.6], ['roar', t.roar, 1.0], ['boom', t.boom, 0.95]]));
  await run('python', ['tools/film/trailer_sound.py', 'boom', `${WORK}/t-boom.json`]);
  writeFileSync(`${WORK}/t-plan.json`, JSON.stringify({ len, lufs: -14, voice: `${DIR}/voice-cut.wav`, voiceLevel: 1.5, voiceFilter: ['-af', 'highpass=f=70,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=1.6'], music: MUSIC, sfx, sfxLevel: -4 }));
  console.log((await run('python', ['tools/film/mix.py', `${WORK}/t-plan.json`, `${WORK}/trailer.wav`])).trim());
}

// ------------------------------------------------------------ one film
await pictures;
await ffmpeg('-framerate', FPS, '-i', `${dir}/%04d.jpg`, '-frames:v', Math.round(len * FPS), '-vf', 'scale=1920:1080:flags=lanczos:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', 8, `${WORK}/trailer-raw.mp4`);
await encode(`${WORK}/trailer-raw.mp4`, OUT, Number(f.mb ?? 28), len, { audio: `${WORK}/trailer.wav`, abr: 192, preset: 'slow' });
console.log('trailer done:', OUT);
