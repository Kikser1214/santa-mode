// Every bug a playtester ever got stuck on, replayed with real clicks and keys.
//   node tools/townbugs.mjs [name ...]
import { chromium } from 'playwright-core';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:5190/';
const only = process.argv.slice(2);
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-webgl', '--mute-audio'],
});
let bad = 0;
const problems = [];

/** A town in the given month with nothing scheduled, Santa where we want him. */
async function town(opts = {}, set = {}) {
  const page = await browser.newPage({ viewport: opts.view ?? { width: 1280, height: 720 }, hasTouch: !!opts.touch, isMobile: !!opts.touch });
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push('pageerror ' + (e.stack ?? e.message)));
  await page.goto(BASE + `play.html?skipTitle=1&seed=7&goto=planning&month=${opts.month ?? 4}`);
  await page.waitForFunction(() => window.__ready === true && window.__game.town());
  await page.evaluate((o) => {
    const p = window.__game.town();
    const w = p.s.town;
    w.schedule = [];
    w.guide = -1;
    Object.assign(w, o.town ?? {});
    Object.assign(p.s, o.state ?? {});
    if (o.pos) p.pos.set(o.pos[0], 0, o.pos[1]);
    p.viewChanged();
  }, set);
  await page.waitForTimeout(1900);
  return page;
}
const get = (page, fn) => page.evaluate(`(() => { const p = window.__game.town(), s = p.s, w = s.town; return (${fn}); })()`);
const click = async (page, x, z) => {
  const q = await page.evaluate(([x, z]) => {
    const p = window.__game.town();
    return p.screen(p.pos.clone().set(x, 0, z));
  }, [x, z]);
  await page.mouse.click(q.x, q.y);
};
const until = async (page, fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await get(page, fn)) return (Date.now() - t0) / 1000;
    await page.waitForTimeout(100);
  }
  return null;
};
const ok = (name, good, note = '') => {
  if (!good) bad++;
  console.log(`${good ? 'ok  ' : 'BAD '} ${name}${note ? '  ' + note : ''}`);
};
const hintOn = (page) => page.evaluate(() => document.querySelector('.tw-keys').classList.contains('on'));

const tests = {
  async oneGift() {
    const page = await town({}, { town: { guide: 3, carry: 1, bench: 0, sold: 0, stashed: 0 }, pos: [-12, 0] });
    await page.evaluate(() => window.__game.town().walkTo(window.__game.town().spot.van));
    ok('one gift can be sold', (await until(page, 'w.sold > 0', 5000)) !== null);
    await page.close();
  },
  async strike() {
    const page = await town({}, { town: { carry: 0, bench: 0 }, state: { strike: true, bags: 0, morale: 5 }, pos: [0, 12] });
    await page.evaluate(() => (window.__game.town().auto = true));
    await page.waitForTimeout(3500);
    await page.screenshot({ path: 'shots/town/strike-own-hands.png' });
    const t = await until(page, '!s.strike', 45000);
    ok('a broke strike ends by following the arrow', t !== null, t ? `${(t + 3.5).toFixed(0)} s` : '');
    await page.close();
  },
  async walls() {
    const page = await town({}, { pos: [-21, -38] });
    // zoom out until the bench is on screen
    await page.evaluate(() => (window.__game.town().zoom = 2.1));
    await page.waitForTimeout(900);
    await click(page, -17.6, -16.4);
    let t = await until(page, 'Math.hypot(p.pos.x + 17.6, p.pos.z + 16.4) < 7', 6000);
    ok('click the bench from behind the Workshop', t !== null, `${t} s`);
    await page.evaluate(() => {
      const p = window.__game.town();
      p.path = [];
      p.pos.set(-20, 0, -39);
    });
    await page.waitForTimeout(700);
    await page.keyboard.down('KeyS');
    t = await until(page, 'p.pos.z > -16', 6000);
    await page.keyboard.up('KeyS');
    ok('hold S behind the Workshop', t !== null, `${t} s`);
    await page.evaluate(() => {
      const p = window.__game.town();
      p.s.buildings.stable = 1;
      p.viewChanged();
      p.pos.set(1, 0, -73);
    });
    await page.waitForTimeout(900);
    await page.keyboard.down('KeyS');
    t = await until(page, 'p.pos.z > -50', 6000);
    await page.keyboard.up('KeyS');
    ok('hold S behind the Stable', t !== null, `${t} s`);
    await page.close();
  },
  async pads() {
    const page = await town({}, { town: { sack: 0, sold: 20 }, state: { bags: 0 }, pos: [8.5, 21.5] });
    const cost = await get(page, "[...p.pads.values()].find((x) => x.pad.id === 'sack').pad.cost");
    await page.evaluate((c) => (window.__game.town().s.bags = c + 15), cost);
    await page.waitForTimeout(3500);
    ok('a pad stops after a purchase', await get(page, 'w.sack === 1 && Math.floor(s.bags) === 15'), `$${await get(page, 's.bags')} left, sack ${await get(page, 'w.sack')}`);
    await page.close();
  },
  async hud() {
    const page = await town({}, { pos: [0, 12] });
    await page.mouse.click(90, 90);
    await page.waitForTimeout(150);
    ok('clicking the meters does not walk', await get(page, 'p.pathI >= p.path.length'));
    await page.evaluate(() => window.__game.town().trouble('humbug'));
    await page.waitForTimeout(400);
    const on = await hintOn(page);
    await page.evaluate(() => {
      const f = window.__game.town().foes[0];
      f.hp = 1;
      f.hit();
    });
    await page.waitForTimeout(2400);
    ok('the snowball hint leaves with the foe', on && !(await hintOn(page)));
    await page.evaluate(() => window.__game.town().trouble('ufo'));
    await page.waitForTimeout(200);
    const again = await page.evaluate(() => {
      const p = window.__game.town();
      const keep = p.o.commit;
      let got;
      p.o.commit = (s) => (got = s);
      p.save();
      p.o.commit = keep;
      return got.town.schedule[0]?.kind;
    });
    ok('a saucer survives a reload', again === 'ufo');
    await page.close();
  },
  async boom() {
    const page = await town({ month: 7 }, { town: { carry: 5, bench: 6 }, pos: [-6, 4] });
    await page.evaluate(() => window.__game.town().trouble('boom'));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: 'shots/town/boom.png' });
    ok('the August rush shows', await page.evaluate(() => /double/i.test(document.querySelector('.tw-label.sign.red').textContent)));
    await page.close();
  },
  async stray() {
    const buildings = { workshop: 2, barracks: 1, stable: 1, mailroom: 1, lounge: 0, backroom: 0, vault: 0, lab: 0 };
    const page = await town({ month: 5 }, { state: { reindeer: 4, year: 2, buildings }, pos: [0, -12] });
    await page.evaluate(() => {
      const p = window.__game.town();
      p.trouble('stray');
      p.auto = true;
    });
    await page.waitForTimeout(2600);
    await page.screenshot({ path: 'shots/town/stray.png' });
    let t = await until(page, '!p.foes.length', 25000);
    ok('a runaway reindeer can be caught', t !== null && (await get(page, 's.reindeer')) >= 4, `${t} s`);
    const had = await get(page, 's.reindeer');
    await page.evaluate(() => {
      const p = window.__game.town();
      p.auto = false;
      p.path = [];
      p.pos.set(-60, 0, 40);
      p.trouble('stray');
    });
    t = await until(page, '!p.foes.length', 40000);
    ok('ignored, it leaves', t !== null && (await get(page, 's.reindeer')) === had - 1, `${t} s`);
    await page.close();
  },
  async glass() {
    // the bench drawn behind the counters, seen from the sleigh
    const page = await town({}, { town: { carry: 0, bench: 14 }, state: { bags: 0 }, pos: [20, 5] });
    await page.evaluate(() => {
      const p = window.__game.town();
      p.pos.copy(p.spot.sleigh);
    });
    await page.waitForTimeout(900);
    await page.screenshot({ path: 'shots/town/glass.png' });
    for (const [x, y] of [[160, 95], [110, 60], [190, 120]]) {
      await page.evaluate(() => {
        const p = window.__game.town();
        p.path = [];
        p.s.town.bench = 14;
        p.s.town.carry = 0;
        p.pos.copy(p.spot.sleigh);
      });
      await page.waitForTimeout(900);
      const over = await page.evaluate(([x, y]) => window.__game.town().hud.over(x, y), [x, y]);
      await page.mouse.click(x, y);
      const t = await until(page, 'w.carry > 0', 5000);
      ok(`click the bench through the counters at ${x},${y}`, t !== null, `on ${over}, ${t} s`);
    }
    await page.close();
  },
  async steady() {
    const page = await town({}, { town: { carry: 0, bench: 0 }, state: { strike: true, bags: 0, morale: 5 }, pos: [0, 12] });
    await page.evaluate(() => (window.__game.town().auto = true));
    const seen = [];
    for (let i = 0; i < 90; i++) {
      const g = await page.evaluate(() => document.querySelector('.tw-goal span').textContent);
      if (g !== seen[seen.length - 1]) seen.push(g);
      await page.waitForTimeout(100);
    }
    ok('the goal line holds still in a strike', seen.length <= 4, seen.join(' > '));
    await page.close();
  },
  async words() {
    const page = await town({}, { town: { carry: 0, bench: 0 }, pos: [0, 12] });
    ok('few price tags in the first year', (await get(page, 'p.pads.size')) <= 5, `${await get(page, 'p.pads.size')} pads`);
    const goal = await page.evaluate(() => {
      const p = window.__game.town();
      const w = p.s.town;
      // wages nearly due, money for the cheapest pad but not for both
      w.t = 21 * 4 - 3;
      const c = Math.min(...[...p.pads.values()].map((x) => x.pad.cost - x.pad.paid));
      p.s.bags = c + 1;
      return p.goal().text;
    });
    ok('never "$0 more"', !/^\$0 /.test(goal), goal);
    await page.evaluate(() => {
      const p = window.__game.town();
      p.s.bags = 0;
      p.s.town.t = 21 * 5 + 1;
      p.trouble('visitor');
    });
    const t = await until(page, "/wants a word/.test(p.goal().text)", 16000);
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'shots/town/visitor-goal.png' });
    ok('a visitor gets the goal line', t !== null, `${t} s`);
    const gone = await until(page, "!/wants a word/.test(p.goal().text)", 20000);
    ok('and gives it back when ignored', gone !== null, `${gone} s`);
    await page.close();
  },
  async phone() {
    const page = await town({ view: { width: 390, height: 780 }, touch: true }, { town: { carry: 5, bench: 6 }, pos: [-8, 8] });
    await page.evaluate(() => window.__game.town().say('sell'));
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'shots/town/phone-bubble.png' });
    ok('the phone caption sits at the bottom', await page.evaluate(() => document.querySelector('.tw-bubble').getBoundingClientRect().top > innerHeight * 0.75));
    await page.close();
  },
};

// three pages at a time: more than that and the frame rate drops
const queue = Object.keys(tests).filter((n) => !only.length || only.includes(n));
const worker = async () => {
  for (let n = queue.shift(); n; n = queue.shift()) await tests[n]().catch((e) => ok(n, false, e.message.split('\n')[0]));
};
await Promise.all([worker(), worker(), worker()]);
console.log(problems.length ? 'PROBLEMS\n' + problems.slice(0, 5).join('\n') : 'no console errors');
console.log(bad ? `${bad} BAD` : 'all good');
await browser.close();
