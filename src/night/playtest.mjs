// Play the Night with real mouse, key and touch events, the way a person would.
//
//   node src/night/playtest.mjs --pilot clumsy|practised|idle|auto --input mouse|keys|touch --seeds 1,2,3
//        [--query "year=1&deliveries=10"] [--shots shots/night/simple/run] [--every 12] [--w 1280 --h 720]
//
// "practised" has flown a few Nights: the same hands with about half the delay and half the error.
// "clumsy" is a new player: sees everything 0.4 s late, moves the hand only four times a second,
// aims beside the light by a drifting error of up to a sixth of the screen, wanders off now and
// then, presses the button 0.2 to 0.6 s after being told to, on one approach in five while the ring
// is still yellow, sometimes a second too late, and never boosts. It only reads what is on screen: the light, the prompt, the ring.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const flags = {};
for (let i = 2; i < process.argv.length; i += 2) flags[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const pilot = flags.pilot ?? 'clumsy';
const input = flags.input ?? 'mouse';
const human = pilot === 'clumsy' || pilot === 'practised';
/** 1 = clumsy, 0.5 = practised. */
const c = pilot === 'practised' ? 0.5 : 1;
const seeds = (flags.seeds ?? '1,2,3').split(',').map(Number);
const W = Number(flags.w ?? (input === 'touch' ? 844 : 1280));
const H = Number(flags.h ?? (input === 'touch' ? 390 : 720));
const base = process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/';

function rng(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});

async function play(seed) {
  const touch = input === 'touch';
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load/.test(m.text()) && problems.push(m.text()));
  // Other people's edits must not reload the page in the middle of a run.
  await page.routeWebSocket(/.*/, () => {});
  const q = `night.html?fresh=1&seed=${seed}&debug=1&${flags.query ?? 'year=1'}${pilot === 'auto' ? '&auto=1' : ''}`;
  await page.goto(base + q, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  const finger = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });

  const rand = rng(seed * 7919 + 3);
  const log = { prompts: [], presses: 0, wander: 0, fps: [], allCalls: [], allTris: [], calls: 0, tris: 0, act: 0 };
  const seen = [];
  let held = '';
  let stick = null;
  let pressAt = 0;
  let nextShot = 0;
  let shot = 0;
  let wanderUntil = 0;
  let wanderX = 0;
  let drift = 0;
  let eager = 0;
  let noticed = null;
  let nextMove = 0;
  const t0 = Date.now();
  let last = null;
  for (;;) {
    const st = await page.evaluate(() => (window.__nightResult ? { over: true } : window.__night ? window.__night.state() : null)).catch(() => null);
    if (!st) {
      await page.waitForTimeout(100);
      if (Date.now() - t0 > 400000) break;
      continue;
    }
    if (st.over) break;
    last = st;
    const now = Date.now() - t0;
    seen.push({ now, st });
    while (seen.length > 40) seen.shift();
    if (st.fps) log.fps.push(st.fps);
    log.calls = Math.max(log.calls, st.drawCalls);
    log.allCalls.push(st.drawCalls);
    log.allTris.push(st.triangles);
    log.tris = Math.max(log.tris, st.triangles);
    if (st.prompt && log.prompts[log.prompts.length - 1]?.text !== st.prompt) log.prompts.push({ s: Math.round(now / 1000), text: st.prompt });
    if (flags.shots && now > nextShot) {
      nextShot = now + Number(flags.every ?? 12) * 1000;
      const file = resolve(`${flags.shots}-s${seed}-${String(++shot).padStart(2, '0')}.png`);
      mkdirSync(dirname(file), { recursive: true });
      await page.screenshot({ path: file });
    }
    if (human && st.phase === 'fly') {
      // What the player perceives is a third of a second old.
      const old = [...seen].reverse().find((x) => now - x.now > 150 + 250 * c)?.st ?? seen[0].st;
      if (now > wanderUntil && rand() < 0.016 * c * c) {
        wanderUntil = now + 900 + rand() * 1200;
        wanderX = rand() < 0.5 ? -0.5 : 0.5;
        log.wander++;
      }
      let x = 0; // where the light is, -1..1 across the screen
      if (now < wanderUntil) x = wanderX;
      else if (old.house) x = old.house.on ? old.house.x / W * 2 - 1 : old.house.x < W / 2 ? -0.85 : 0.85;
      drift = Math.max(-0.32 * c, Math.min(0.32 * c, drift + (rand() - 0.5) * 0.12 * c));
      x += drift;
      const move = now >= nextMove;
      if (move) nextMove = now + 100 + 150 * c;
      if (!move) {
        /* the hand is still */
      } else if (input === 'mouse') {
        await page.mouse.move(W / 2 + Math.max(-0.95, Math.min(0.95, x)) * W / 2, H * (0.42 + (rand() - 0.5) * 0.16));
      } else if (input === 'keys') {
        const want = x < -0.14 ? 'KeyA' : x > 0.14 ? 'KeyD' : '';
        if (want !== held) {
          if (held) await page.keyboard.up(held);
          if (want) await page.keyboard.down(want);
          held = want;
        }
      } else {
        const px = { x: 150 + Math.max(-1, Math.min(1, x * 1.6)) * 60, y: H * 0.65, id: 1 };
        if (!stick) {
          await finger('touchStart', [{ x: 150, y: H * 0.65, id: 1 }]);
          stick = px;
        }
        await finger('touchMove', [px]);
      }
      // Press when told to, a little late; now and then jump the gun or miss the moment.
      // Once a prompt has done its teaching there are only the green ring and the red one to go by:
      // a new player always sees the green one, the red one about every other time, and slowly.
      if (old.act !== 'coal') noticed = null;
      else if (noticed === null) noticed = rand() < 0.5 ? now + rand() * 1200 : Infinity;
      const told = /drop|throw/i.test(old.prompt) || old.ready || (old.act === 'coal' && now > noticed);
      if (old.houseDist > 90) eager = rand() < 0.2 * c * c ? 27 + rand() * 20 : 0; // on one approach in five the thumb is too quick
      const early = eager && !told && old.grade === 'close' && old.houseDist < eager;
      if (early) eager = 0;
      if ((told || early) && !pressAt) pressAt = now + 100 + 100 * c + rand() * 400 * c + (rand() < 0.15 * c * c ? 1000 : 0);
      if (pressAt && now >= pressAt) {
        pressAt = 0;
        log.presses++;
        if (input === 'mouse') await page.mouse.click(W / 2 + x * W / 2, H * 0.42);
        else if (input === 'keys') await page.keyboard.press('Space');
        else {
          const b = { x: W - 80, y: H - 80, id: 2 };
          const s = { x: 150, y: H * 0.65, id: 1 };
          await finger('touchStart', [s, b]);
          await finger('touchEnd', [b]); // lifts the button thumb, the steering one stays down
        }
        // People do not machine-gun the button.
        seen.length = 0;
      }
    }
    await page.waitForTimeout(70);
    if (Date.now() - t0 > 420000) break;
  }
  const result = await page.evaluate(() => window.__nightResult ?? null).catch(() => null);
  await ctx.close();
  const n = result ? result.delivered.length + result.missed.length + result.stolen.length : 0;
  const mid = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const fps = log.fps.length ? Math.round(log.fps.reduce((a, b) => a + b, 0) / log.fps.length) : 0;
  console.log(
    `seed ${seed} ${pilot}/${input}: ` +
      (result
        ? `${result.delivered.length}/${n} = ${Math.round((100 * result.delivered.length) / n)}%  stolen ${result.stolen.length} wrong ${result.wrongDrops} hits ${result.hitsTaken} ufos ${result.ufosDowned} snowballs ${last?.snowballs} timeLeft ${result.timeLeftSec} magicUsed ${result.magicUsed}`
        : 'no result') +
      `  | perfect ${last?.perfects} score ${last?.score} | wandered ${log.wander} pressed ${log.presses} | fps ${fps} calls ${mid(log.allCalls)} (max ${log.calls}) tris ${Math.round(mid(log.allTris) / 1000)}k (max ${Math.round(log.tris / 1000)}k)` +
      `\n   prompts: ${log.prompts.map((p) => `${p.s}s "${p.text}"`).join(', ')}` +
      (problems.length ? `\n   PROBLEMS: ${[...new Set(problems)].slice(0, 5).join(' | ')}` : ''),
  );
  return result ? result.delivered.length / n : 0;
}

try {
  const scores = flags.serial ? [] : await Promise.all(seeds.map(play));
  if (flags.serial) for (const s of seeds) scores.push(await play(s));
  console.log(`average ${Math.round((100 * scores.reduce((a, b) => a + b, 0)) / scores.length)}%`);
} finally {
  await browser.close();
}
