// Raw pictures for the "How to play" book, from the real game.   node tools/guide/cap.mjs <scene ...> [--tall]
// Saved in shots/guide/raw; tools/guide/bake.py cuts them to public/guide/*.webp.
import { chromium } from 'playwright-core';
import { slot } from '../../tools/slots.mjs';
const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/';
const args = process.argv.slice(2);
const tall = args.includes('--tall');
const names = args.filter((a) => !a.startsWith('--'));
const free = await slot('browser', 4);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'] });
const size = tall ? { width: 750, height: 840 } : { width: 1200, height: 675 };
const open = async (url, view = size, dsf = 1.5) => {
  const page = await browser.newPage({ viewport: view, deviceScaleFactor: dsf });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(BASE + url + '&quality=high');
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 40000 });
  return page;
};
const shot = async (page, name, o = {}) => {
  await page.screenshot({ path: `shots/guide/raw/${name}${tall ? '-t' : ''}.png`, ...o });
  console.log('saved', name);
};
/** A grown town, the HUD gone, the camera where we want it. */
const town = async (o) => {
  const page = await open('play.html?skipTitle=1&seed=21&goto=planning');
  await page.evaluate((o) => {
    const p = window.__game.town();
    const s = p.s;
    Object.assign(s.buildings, { workshop: 2, barracks: 1, stable: 1, mailroom: 1, lounge: 1, vault: 1 }, o.buildings ?? {});
    Object.assign(s.elves, { crafter: 6, handler: 1 }, o.elves ?? {});
    s.reindeer = 4; s.bags = 60; s.heat = o.heat ?? 12; s.spirit = 60;
    Object.assign(s.town, { guide: -1, sack: 1, t: 70, bench: 16, sleigh: 30, carry: 0, schedule: [], paid: {} }, o.town ?? {});
    s.month = Math.floor(s.town.t / 21);
    p.path = []; p.pos.set(...o.pos); p.yaw = o.yaw ?? 0;
    p.viewChanged();
    window.__cam = o.cam;
    const cam = p.kit.stage.camera;
    p.camera = () => { const c = window.__cam; cam.position.set(...c[0]); cam.lookAt(...c[1]); if (cam.fov !== (c[2] ?? 32)) { cam.fov = c[2] ?? 32; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); p.focus.set(...c[1]); };
    if (!o.hud) { const st = document.createElement('style'); st.textContent = '.tw{display:none!important}'; document.head.append(st); }
  }, o);
  return page;
};
const S = {
  async gifts() {
    const page = await town({ pos: [-13.5, 0, -9.5], yaw: 0.5, town: { bench: 18, carry: 6, t: 66 }, cam: tall ? [[-13, 13, 14], [-14.8, 4.2, -16], 38] : [[-12, 12, 13], [-14, 3.6, -16], 34] });
    await page.waitForTimeout(3500);
    await shot(page, 'gifts');
  },
  async choice() {
    const page = await town({ pos: [-1, 0, 17], yaw: 0, town: { carry: 5, sack: 3, bench: 0, t: 60 }, cam: tall ? [[-1, 25, 60], [-1, 3.4, 5], 50] : [[-1, 20, 50], [-1, 3.5, 6], 34] });
    await page.waitForTimeout(3000);
    await shot(page, 'choice');
  },
  async trouble() {
    const page = await town({ pos: [tall ? 1.5 : 0.5, 0, 21], yaw: -1.4, town: { bench: 16, t: 66, sack: 3 }, cam: tall ? [[0.5, 15, 56], [0.5, 6.4, 18], 34] : [[1, 12, 54], [1, 5.4, 18], 33] });
    await page.waitForTimeout(1200);
    await page.evaluate((tall) => {
      const p = window.__game.town();
      const V = (x, z) => p.pos.clone().set(x, 0, z);
      p.arrows.root.forEach((o) => (o.visible = false)); p.arrows.update = () => {};
      p.trouble('humbug');
      const h = p.foes[0];
      Object.assign(h, { phase: 'flee', loot: 6, urgent: true });
      h.feet.pos.copy(tall ? V(-3.5, 27.5) : V(-7, 27)); h.feet.go([V(-7, 27), tall ? V(-14, 30) : V(-20, 30)]);
      const a = p.kit.crowd.agents.find((x) => x.role === 'crafter');
      a.pos.copy(tall ? V(4.5, 13) : V(8.5, 15));
      p.trouble('ufo');
      const u = p.foes[1];
      u.elf = a; a.lift = 3.4; Object.assign(u, { phase: 'beam', t0: u.hold * 0.72 });
      p.trouble('visitor');
      const v = p.visitor;
      v.feet.pos.copy(tall ? V(7, 22) : V(13, 22)); v.feet.go([v.feet.pos.clone()]); v.feet.i = 9; v.feet.yaw = -0.5; window.__hum = () => h.feet.pos.copy(tall ? V(-5.6, 21.5) : V(-10, 21.5));
    }, tall);
    await page.waitForTimeout(450);
    await page.evaluate(() => { const p = window.__game.town(); window.__hum(); p.throwBall(p.foes[0]); });
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(170);
      await page.evaluate(() => window.__hum());
      await page.waitForTimeout(40);
      await page.evaluate(() => window.__game.town().setPaused(true));
      await page.waitForTimeout(250);
      await shot(page, 'trouble-' + i);
      await page.evaluate(() => window.__game.town().setPaused(false));
    }
  },
  async summer() {
    const page = await town({ pos: [2, 0, 26], town: { carry: 8, t: 100, bench: 20 }, buildings: { barracks: 2, vault: 1 }, elves: { crafter: 8, handler: 2 }, cam: [[0, 34, 66], [-1, 2, -4], 40] });
    await page.waitForTimeout(3500);
    await shot(page, 'summer');
  },
  /** The real letter screen: a "nice" one that can be sniffed. */
  async mail() {
    const page = await open('play.html?skipTitle=1&seed=21&goto=mailroom', tall ? { width: 536, height: 600 } : { width: 1067, height: 600 }, 1.5);
    await page.waitForTimeout(900);
    const list = await page.evaluate(() => window.__game.state().december.letters.map((l) => [l.id, l.from, l.apparent, l.units, l.text.length, l.offer.spirit, l.offer.bags, l.offer.heat]));
    console.log(JSON.stringify(list));
    await page.waitForTimeout(1200);
    await shot(page, 'mail');
  },
  async letter() {
    const page = await open('play.html?skipTitle=1&seed=21&goto=mailroom', { width: 1000, height: 720 }, 1.5);
    await page.waitForTimeout(1500);
    await shot(page, 'letter');
  },
  async grade() {
    const page = await open('play.html?skipTitle=1&seed=21&goto=reckoning', { width: 1000, height: 720 }, 1.5);
    for (let i = 0; i < 4; i++) { await page.waitForTimeout(900); await shot(page, 'grade-' + i); }
  },
  async numbers() {
    const page = await open('play.html?skipTitle=1&seed=21&goto=planning', tall ? { width: 375, height: 420 } : { width: 800, height: 450 }, 2);
    await page.evaluate(() => {
      const p = window.__game.town(); const s = p.s;
      Object.assign(s.buildings, { workshop: 2, barracks: 1, stable: 1, mailroom: 1 });
      Object.assign(s.elves, { crafter: 5 }); s.reindeer = 4; s.bags = 240; s.spirit = 84; s.heat = 47;
      Object.assign(s.town, { guide: -1, sack: 3, t: 66, bench: 16, sleigh: 31, carry: 6, schedule: [] }); s.month = 3;
      p.pos.set(3, 0, 27); p.yaw = 0.2; p.viewChanged();
      const st = document.createElement('style'); st.textContent = '.tw-world,.tw-top,.tw-tr,.tw-banner,.tw-bubble,.tw-keys,.tw-edge{display:none!important}'; document.head.append(st);
      p.arrows.root.forEach((o) => (o.visible = false)); p.arrows.update = () => {};
    });
    await page.waitForTimeout(3000);
    await shot(page, 'numbers');
  },
  async night() {
    const page = await open('play.html?skipTitle=1&seed=21&goto=night&auto=1', size, 2);
    await page.addStyleTag({ content: '.snh-bark, .snh-debug { opacity: 0 !important; }' });
    await page.keyboard.press('Enter');
    await page.waitForSelector('.night-host canvas', { timeout: 30000 });
    await page.waitForFunction(() => window.__ready === true && window.__night, null, { timeout: 30000 });
    await page.waitForTimeout(4000);
    let n = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 40000 && n < 14) {
      const s = await page.evaluate(() => window.__night.state());
      if (n === 4) await page.evaluate(() => window.__night.summonUfo());
      if (s.ready || (s.foe && s.act === 'coal')) { await shot(page, 'night-' + n); console.log(n, s.ready, s.foe, s.act, s.houseDist, JSON.stringify(s.house)); n++; await page.waitForTimeout(700); }
      await page.waitForTimeout(60);
    }
  },
};
for (const n of names) await S[n]();
await browser.close();
free();
