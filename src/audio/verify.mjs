// Headless audio check (dev server must be running):  node src/audio/verify.mjs [measure|api|all]
// Renders every effect / track / flight state offline through the real master chain and prints
// peak, RMS and audible duration; then calls every API method before and after init().
import { chromium } from 'playwright-core';
const mode = process.argv[2] ?? 'all';
const base = process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await browser.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
await page.goto(base + 'showcase.html', { waitUntil: 'load', timeout: 30000 });
if (mode !== 'api') {
  console.log(await page.evaluate(async () => {
    const m = await import('/src/audio/measure.ts');
    return m.formatReport(await m.measureAll());
  }));
}
if (mode !== 'measure') {
  console.log(await page.evaluate(async () => {
    const { audio, SFX_NAMES, audioDebugInfo } = await import('/src/audio/index.ts');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const all = () => {
      audio.music('title'); audio.music('night'); audio.music('bogus'); audio.music('off');
      for (const n of SFX_NAMES) audio.sfx(n, { volume: 0.5, pan: -0.3 });
      audio.sfx('nope'); audio.sfx('click', { volume: NaN, pan: 99 });
      audio.flight({ speed: 0.5, boost: true, urgency: 0.7 }); audio.flight({ speed: NaN, boost: false, urgency: 2 }); audio.flight(null);
      audio.setVolume('master', 0.85); audio.setVolume('bogus', 1); audio.setVolume('music', NaN); audio.mute(true); audio.mute(false);
    };
    const log = [];
    all(); log.push('every method before init(): ok');
    audio.init(); audio.init(); all(); log.push('every method after init() x2: ok');
    for (const t of ['title', 'planning', 'mailroom', 'night', 'reckoning']) {
      audio.music(t); await wait(1500); log.push(t + ' live: ' + JSON.stringify(audioDebugInfo()));
    }
    audio.music('off');
    return log.join('\n');
  }));
}
console.log('console/page errors:', problems.length ? problems.join('\n') : 'none');
await browser.close();
