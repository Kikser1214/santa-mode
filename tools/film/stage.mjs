// The scenes themselves (see scenes.mjs). `init` runs in the page: `F` is tools/film/inpage.js, __game the game.
const TOWN = 'play.html?skipTitle=1&seed=21&goto=planning&quality=high';
const NIGHT = 'night.html?auto=1&quality=high';
const LOOP = { w: 960, h: 600, scale: 1.75, lead: 0.4 };

const FILM = { w: 1280, h: 720, scale: 1.5, seed: 7, pre: 1.5 };
const FLY = { url: NIGHT + '&year=3&seed=5', hud: true, scale: 1.5, before: (o) => o.page.waitForFunction(() => window.__night) };
function fly({ css = '', left, ufo } = {}) {
  F.css('.snh-debug,.snh-pausebtn,.snh-sub,.snh-prompt{display:none!important}.snh-pop b{font-size:64px!important}.snh-pop i{font-size:36px!important}' + css);
  const q = [];
  if (left) q.push([-1.5, () => window.__night.setTimeLeft(left)]);
  // nobody at the reins until the saucer has caught up, then the autopilot throws
  if (ufo !== undefined) q.push([ufo, () => { window.__night.setAuto(false); window.__night.summonUfo(); }], [0.75, () => window.__night.setAuto(true)]);
  window.__each = F.cues(q);
}

export const SCENES = {
  // -------------------------------------------------- the five loops for "how it plays"
  'play-build': {
    ...LOOP, url: TOWN, sec: 7, pre: 1.2, hud: true,
    init() {
      F.santa = true;
      const p = F.hands({ still: false, bare: false });
      F.css('.tw-tl,.tw-top,.tw-tr,.tw-banner,.tw-keys,.tw-bubble,.tw-edge,.tw-label.tip,.tw-label.sign{display:none!important}.tw-pop{font-size:44px!important}.tw-label.count{font-size:44px!important}');
      F.town(p, { buildings: { barracks: 1 }, elves: { crafter: 0 }, bags: 25, spirit: 60, town: { t: 30, sold: 0 } });
      p.pos.set(-1, 0, -6);
      p.s.month = 1;
      p.arrows.root.forEach((a) => (a.scale.setScalar(0.001)));
      const door = p.pos.clone().set(-13, 0, -21);
      const step = F.cues([
        [0.05, () => p.walkTo(p.pos.clone().set(-11, 0, -19))],
        [2.6, () => { p.s.elves.crafter = 2; p.kit.spawnAt = door; p.viewChanged(); }],
        [2.95, () => { p.s.elves.crafter = 4; p.kit.spawnAt = door; p.viewChanged(); p.walkTo(p.pos.clone().set(-8, 0, -14)); }],
        [2.9, () => { p.s.elves.handler = 3; p.viewChanged(); }],
        [3.0, () => p.fx.burst(door.clone().setY(2), 20, [0xffffff, 0xffc83d], { speed: 6, up: 8, size: 0.4 })],
      ]);
      window.__each = (t) => {
        step(t);
        const w = p.s.town;
        w.t = 30;
        if (t > 3.1) { const n = Math.floor((t - 3.1) * 3); if ((w.made ?? 0) < n) { w.made = n; w.bench++; p.on({ type: 'gift', n: 1 }); } }
        const k = F.ramp(t, 0, 7);
        const c = F.lerp([-13.5, 5, -21], [-13.5, 4.4, -19], F.ramp(t, 2.6, 5));
        F.cam = { at: F.orbit(c, F.lerp(0.3, 0.12, k), 0.4, F.lerp(27, 25, k)), to: c, fov: 42 };
      };
    },
  },
  'play-choose': {
    ...LOOP, url: TOWN, sec: 8, pre: 1.2, hud: true,
    init() {
      F.santa = true;
      const p = F.hands({ still: false, bare: false });
      F.css('.tw-tl,.tw-top,.tw-tr,.tw-banner,.tw-keys,.tw-bubble,.tw-edge,.tw-label.tip,.tw-label.count{display:none!important}.tw-pop{font-size:52px!important}.tw-label.sign{font-size:28px!important}.tw-label.sign small{font-size:24px!important}');
      F.town(p, { buildings: { ...F.GROWN, lounge: 0, barracks: 0 }, elves: { crafter: 6, handler: 0 }, reindeer: 4, bags: 0, spirit: 60, heat: 20, month: 1, town: { t: 28, sleigh: 20, sack: 1, carry: 12, bench: 0, sold: 50, stashed: 20 } });
      p.pos.set(-1, 0, 24);
      p.arrows.root.forEach((a) => (a.scale.setScalar(0.001)));
      const V = (x, z) => p.pos.clone().set(x, 0, z);
      const go = F.cues([
        [0.75, () => p.walkTo(p.spot.sleigh)],
        [3.6, () => { p.s.town.carry = 0; p.walkTo(V(0, 20)); }],
        [3.9, () => { p.s.town.carry = 12; }],
        [4.5, () => p.walkTo(p.spot.van)],
      ]);
      window.__each = (t) => {
        go(t);
        p.s.town.t = 28;
        p.s.town.bench = 0;
        F.dog(p);
        const x = F.lerp(F.lerp(-1.9, -1.5, F.ramp(t, 0.6, 1.8)), -2.4, F.ramp(t, 3.6, 5.2));
        F.cam = { at: F.orbit([x, 5.6, 7], 0, 0.33, 41), to: [x, 5.6, 7], fov: 42 };
      };
    },
  },
  'play-trouble': {
    ...LOOP, url: TOWN, sec: 7, pre: 2.2, hud: true,
    init() {
      F.santa = true;
      const p = F.hands({ still: false, bare: false });
      F.css('.tw-tl,.tw-top,.tw-tr,.tw-banner,.tw-keys,.tw-bubble,.tw-edge,.tw-label.tip,.tw-label.sign,.tw-flash{display:none!important}.tw-pop{font-size:52px!important}.tw-label.count{font-size:52px!important;color:#ff5a68!important}');
      F.town(p, { buildings: F.GROWN, elves: { crafter: 7 }, reindeer: 4, bags: 0, spirit: 60, month: 10, town: { t: 215, sleigh: 30, sold: 50, stashed: 30, bench: 0 } });
      p.pos.set(3.4, 0, 29.5);
      p.arrows.root.forEach((a) => (a.scale.setScalar(0.001)));
      let foe;
      const go = F.cues([
        [-2, () => { p.trouble('ufo'); foe = p.foes[0]; foe.from.set(-50, 50, -40); foe.elf.pos.set(-6, 0, 19); }],
        [2.6, () => p.throwBall(foe)], [3.2, () => p.throwBall(foe)], [3.8, () => p.throwBall(foe)],
      ]);
      window.__each = (t) => {
        go(t);
        p.s.town.t = 215;
        p.s.town.bench = p.s.bags = 0;
        F.dog(p);
        if (foe && foe.phase === 'in') foe.elf.pos.set(-6, 0, 19);
        F.cam = { at: F.orbit([-1, 6.4, 21], F.lerp(0.12, 0, F.ramp(t, 0, 7)), 0.17, 30), to: [-1, 6.4, 21], fov: 42 };
        window.__log = [foe?.phase, foe?.hp];
      };
    },
  },
  'play-letters': {
    w: 800, h: 500, scale: 2, lead: 0.4, hud: true, seed: 4, url: 'play.html?skipTitle=1&seed=4&goto=mailroom', sec: 7.4, pre: 1.6,
    init() {
      const key = (code, k) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true }));
      window.__each = F.cues([[1.4, () => key('Space', ' ')], [3.4, () => key('KeyC', 'c')], [5.9, () => key('KeyG', 'g')]]);
    },
  },
  'play-night': {
    ...LOOP, hud: true, url: NIGHT + '&year=3&seed=5', sec: 5.6, pre: 2.6, before: (o) => o.page.waitForFunction(() => window.__night),
    init() {
      F.css('.snh-clock,.snh-gifts,.snh-hearts,.snh-coal,.snh-combo,.snh-sub,.snh-magic,.snh-debug,.snh-pausebtn,.snh-title,.snh-prompt{display:none!important}.snh-tag .who{font-size:26px!important}.snh-tag .far{font-size:22px!important}.snh-tag.go .who{font-size:44px!important}.snh-pop b{font-size:76px!important}.snh-pop i{font-size:44px!important}');
    },
  },
  // -------------------------------------------------- the explainer, in the order of the words (see explained.mjs for the cut)
  // Santa alone in the January rubble
  'x-ruin': {
    ...FILM, url: TOWN, sec: 4.2,
    init() {
      F.santa = true;
      const p = F.hands();
      F.town(p, { month: 0, spirit: 10 });
      p.pos.set(-13, 0, -23);
      p.kit.baba(false);
      window.__each = (t) => {
        F.dog(p);
        p.yaw = Math.PI - 0.22;
        const c = [-15.6, 3.6, -25];
        F.cam = { at: F.orbit(c, F.lerp(0.3, 0.16, t / 4.2), 0.23, F.lerp(19, 15.5, F.ramp(t, -1, 5))), to: c, fov: 42 };
      };
    },
  },
  'x-tired': {
    ...FILM, url: TOWN, sec: 4,
    init() {
      F.santa = true;
      const p = F.hands();
      F.town(p, { month: 0, spirit: 10 });
      p.pos.set(-13, 0, -23);
      p.kit.baba(false);
      window.__each = (t) => {
        F.dog(p);
        p.yaw = 0.25 + 0.5 * F.ramp(t, 1.9, 2.8);
        const c = [-11.9, 2.9, -23];
        F.cam = { at: F.orbit(c, F.lerp(0.42, 0.3, t / 4), 0.1, F.lerp(9.6, 8.2, t / 4)), to: c, fov: 40 };
      };
    },
  },
  // the whole village comes back
  'x-year': {
    ...FILM, url: TOWN, sec: 3, pre: 1,
    init() {
      const p = F.hands();
      F.town(p, { month: 0, spirit: 30 });
      const V = (x, z) => p.pos.clone().set(x, p.kit.heightAt(x, z), z);
      const put = (k, x, z, n) => () => { p.s.buildings[k] = n; p.s.elves.crafter += 2; p.kit.spawnAt = V(x + 7, z + 10); p.viewChanged(); p.fx.assemble(V(x, z), 7.5, 9); p.fx.burst(V(x, z).setY(4), 30, [0xffc83d, 0xe0283d, 0xffffff], { speed: 11, up: 16, size: 0.6, life: 1.1 }); };
      const go = F.cues([[0.25, put('workshop', -21, -30, 2)], [0.75, put('mailroom', 17.5, -30, 2)], [1.2, put('stable', 0, -62, 1)], [1.55, put('lab', 35, 0, 1)], [1.85, put('vault', -35, 0, 1)]]);
      window.__each = (t) => {
        go(t);
        const c = [0, 7, -14];
        F.cam = { at: F.orbit(c, F.lerp(-0.1, 0.06, t / 3), 0.33, F.lerp(72, 66, t / 3)), to: c, fov: 42 };
      };
    },
  },
  // the elves at the bench
  'x-make': {
    ...FILM, url: TOWN, sec: 2.8, pre: 4,
    init() {
      const p = F.hands();
      F.town(p, { buildings: { workshop: 3, barracks: 2 }, elves: { crafter: 0 }, month: 1, spirit: 60, town: { t: 28, bench: 4 } });
      let k = 4;
      const come = F.cues([-3.2, -2.7, -2.2, -1.6, -1, -0.4].map((at, i) => [at, () => { p.s.elves[i % 3 === 2 ? 'handler' : 'crafter']++; p.kit.spawnAt = p.pos.clone().set([-10, -21, -12][i % 3], 0, [-20, -21, -17][i % 3]); p.viewChanged(); }]));
      window.__each = (t) => {
        F.dog(p);
        come(t);
        const n = 4 + Math.max(0, Math.floor(t * 5));
        while (k < n) { k++; p.s.town.bench++; p.on({ type: 'gift', n: 1 }); }
        const c = [-16.6, 3.4, -18.5];
        F.cam = { at: F.orbit(c, F.lerp(0.36, 0.2, t / 2.8), 0.2, F.lerp(17.5, 15, t / 2.8)), to: c, fov: 42 };
      };
    },
  },
  // the stack in his arms, coming at us
  'x-carry': {
    ...FILM, url: TOWN, sec: 1.8, pre: 1.2,
    init() {
      F.santa = true;
      const p = F.hands({ still: false });
      F.town(p, { buildings: { ...F.GROWN, lounge: 0, barracks: 0 }, elves: { crafter: 7 }, month: 1, spirit: 60, town: { t: 28, sack: 1, carry: 12, bench: 9 } });
      p.pos.set(-11, 0, -14);
      const go = F.cues([[-0.35, () => p.walkTo(p.pos.clone().set(-3, 0, 12))]]);
      window.__each = (t) => {
        go(t);
        F.dog(p);
        p.s.town.t = 28;
        const c = [p.pos.x + 0.5, 4.1, p.pos.z];
        F.cam = { at: F.orbit(c, 0.42, 0.16, F.lerp(15, 13.5, t / 1.8)), to: c, fov: 42 };
      };
    },
  },
  // two places, one stack
  'x-choose': {
    ...FILM, url: TOWN, sec: 1.8, pre: 1.6, hud: true, scale: 1.5,
    init() {
      F.santa = true;
      const p = F.hands({ still: false, bare: false });
      F.css(F.CLEAN + '.tw-tl,.tw-gifts{display:none!important}.tw-label.sign{font-size:34px!important}.tw-label.sign small{font-size:26px!important}');
      F.town(p, { buildings: { ...F.GROWN, lounge: 0, barracks: 0 }, elves: { crafter: 6 }, reindeer: 4, bags: 0, spirit: 60, heat: 20, month: 1, town: { t: 28, sleigh: 20, sack: 1, carry: 12, sold: 50, stashed: 20 } });
      p.pos.set(-1, 0, 19);
      window.__each = (t) => {
        F.dog(p);
        p.arrows.root.forEach((a) => a.scale.setScalar(0.001));
        p.s.town.t = 28;
        p.s.town.bench = 0;
        p.yaw = Math.PI + 0.75 * Math.sin((t + 0.35) * 3.3);
        F.signs(t < 0.62);
        const c = [-1.7, 5.4, 7];
        F.cam = { at: F.orbit(c, 0, 0.3, F.lerp(41, 39, t / 1.8)), to: c, fov: 40 };
      };
    },
  },
  // into the sleigh: Spirit goes up
  'x-sleigh': {
    ...FILM, url: TOWN, sec: 7.4, pre: 1.2, hud: true, scale: 2,
    init() {
      F.santa = true;
      const p = F.hands({ still: false, bare: false });
      F.css(F.CLEAN + '.tw-label.sign{font-size:30px!important}.tw-label.sign small{font-size:23px!important}.tw-pop{font-size:46px!important}');
      F.town(p, { buildings: { ...F.GROWN, lounge: 0, barracks: 0 }, elves: { crafter: 6 }, reindeer: 4, bags: 60, spirit: 25, heat: 12, month: 1, town: { t: 28, sleigh: 20, sack: 2, carry: 16, sold: 50, stashed: 20 } });
      p.pos.set(3, 0, 18);
      const go = F.cues([[-0.1, () => p.walkTo(p.spot.sleigh)], [3.6, () => (p.s.town.carry = 16)]]);
      window.__each = (t) => {
        go(t);
        F.dog(p);
        p.arrows.root.forEach((a) => a.scale.setScalar(0.001));
        p.s.town.t = 28;
        p.s.town.bench = 0;
        p.s.spirit = 25 + 80 * F.ramp(t, 1.4, 6);
        // film second = t + 15.3
        F.counters(1 + 0.85 * (F.ramp(t, 3.1, 3.5) - F.ramp(t, 5.1, 5.45)), t > 3.4 && t < 5.1 ? 'spirit' : '');
        F.signs(t < 1.5);
        const k = F.ramp(t, -0.5, 7);
        const c = F.lerp([12, 5, 6], [15, 4.6, 3], k);
        F.cam = { at: F.orbit(c, F.lerp(-0.12, -0.3, k), 0.27, F.lerp(27, 21, k)), to: c, fov: 42 };
        window.__log = [p.s.town.carry, p.s.town.sleigh, p.s.spirit];
      };
    },
  },
  // into the van: cash, then Heat, then the raid
  'x-van': {
    ...FILM, url: TOWN, sec: 9.4, pre: 1.2, hud: true, scale: 2,
    init() {
      F.santa = true;
      const p = F.hands({ still: false, bare: false });
      F.css(F.CLEAN + '.tw-label.sign{font-size:30px!important}.tw-label.sign small{font-size:23px!important}.tw-pop{font-size:50px!important}');
      F.town(p, { buildings: { ...F.GROWN, lounge: 0, barracks: 0 }, elves: { crafter: 6 }, reindeer: 4, bags: 60, spirit: 80, heat: 22, month: 1, town: { t: 28, sleigh: 30, sack: 2, carry: 16, sold: 50, stashed: 30 } });
      p.pos.set(-4, 0, 19);
      const go = F.cues([[-0.1, () => p.walkTo(p.spot.van)], [3.0, () => (p.s.town.carry = 18)], [5.4, () => (p.s.town.carry = 18)],
      ]);
      window.__each = (t) => {
        go(t);
        F.dog(p);
        p.arrows.root.forEach((a) => a.scale.setScalar(0.001));
        p.s.town.t = 28;
        p.s.town.bench = 0;
        p.s.heat = Math.min(100, 22 + 20 * F.ramp(t, 1.5, 5) + 58 * F.ramp(t, 5.2, 7.9));
        // film second = t + 22.35
        F.counters(1 + 0.85 * F.ramp(t, 3.75, 4.15), t > 4.1 && t < 5.4 ? 'bags' : t > 5.6 ? 'heat' : '');
        F.signs(t < 2);
        const k = F.ramp(t, -0.5, 7);
        const b = F.ramp(t, 7.4, 8.6) * 0;
        const c = F.lerp(F.lerp([-13, 5, 7], [-16, 4.6, 5.5], k), [-9, 5, 6], b);
        F.cam = { at: F.orbit(c, F.lerp(F.lerp(0.12, 0.32, k), 0.05, b), 0.27, F.lerp(F.lerp(27, 21, k), 33, b)), to: c, fov: 42 };
        window.__log = [p.s.town.carry, p.s.bags, p.s.heat];
      };
    },
  },
  // Heat at the top: they come for him
  'x-raid': {
    ...FILM, url: TOWN, sec: 2, pre: 4,
    init() {
      F.santa = true;
      const p = F.hands();
      F.town(p, { buildings: { ...F.GROWN, lounge: 0, barracks: 0 }, elves: { crafter: 6 }, reindeer: 4, bags: 0, spirit: 80, heat: 100, month: 1, town: { t: 28 } });
      p.pos.set(-9, 0, 28);
      p.on({ type: 'raid', bags: 170, gifts: 8 });
      window.__each = (t) => {
        F.dog(p);
        p.raidT = 5;
        p.yaw = -0.1;
        const c = [-5.2, 3.5, 29];
        F.cam = { at: F.orbit(c, F.lerp(-0.4, -0.3, t / 2), 0.13, F.lerp(15.5, 13.2, t / 2)), to: c, fov: 42 };
      };
    },
  },
  // December, the mailroom
  'x-december': {
    ...FILM, url: TOWN, sec: 2.6, pre: 2,
    init() {
      const p = F.hands();
      F.town(p, { buildings: F.FULL, elves: { crafter: 9, snitch: 3 }, reindeer: 8, month: 11, spirit: 120, town: { t: 230, sleigh: 60 } });
      window.__each = (t) => {
        F.dog(p);
        const c = [17, 6, -28];
        F.cam = { at: F.orbit(c, F.lerp(-0.34, -0.2, t / 2.6), 0.2, F.lerp(31, 26, t / 2.6)), to: c, fov: 42 };
      };
    },
  },
  'x-honest': {
    ...FILM, url: 'play.html?skipTitle=1&seed=4&goto=mailroom', seed: 4, w: 960, h: 540, sec: 1.6, pre: 3.2, hud: true,
    init() { window.__each = F.cues([[-2, () => F.key('KeyS', 's')], [0.12, () => F.key('Space', ' ')]]); },
  },
  'x-liar': {
    ...FILM, url: 'play.html?skipTitle=1&seed=4&goto=mailroom', seed: 4, w: 960, h: 540, sec: 2, pre: 1.6, hud: true,
    init() { window.__each = F.cues([[0.18, () => F.key('Space', ' ')]]); },
  },
  'x-judge': {
    ...FILM, url: 'play.html?skipTitle=1&seed=21&goto=mailroom', seed: 21, w: 960, h: 540, sec: 3, pre: 3.4, hud: true,
    init() { window.__each = F.cues([[-2.4, () => F.key('KeyS', 's')], [0.1, () => F.key('KeyG', 'g')], [0.95, () => F.key('KeyC', 'c')], [1.92, () => F.key('KeyS', 's')]]); },
  },
  // the Night. `pre` = how far into the flight the shot starts
  'x-takeoff': { ...FILM, ...FLY, sec: 1.9, pre: 0.45, args: { css: '.snh-title,.snh-prompt{display:none!important}' }, init: fly },
  'x-drop': { ...FILM, ...FLY, sec: 2.4, pre: 4.75, init: fly },
  'x-saucer': { ...FILM, ...FLY, sec: 3.4, pre: 28, args: { left: 12, ufo: -3 }, init: fly },
  'x-sunrise': { ...FILM, ...FLY, sec: 2.4, pre: 24.2, args: { left: 14 }, init: fly },
  // -------------------------------------------------- the trailer for X (tools/film/trailer.mjs)
  // the good old days: sunglasses, a full town, money from the sky
  't-rich': {
    ...FILM, url: TOWN, sec: 3.2, pre: 3,
    init() {
      F.santa = true;
      const p = F.hands();
      F.town(p, { buildings: F.FULL, elves: { crafter: 12, snitch: 3, handler: 4 }, reindeer: 8, month: 11, spirit: 120, heat: 70, town: { t: 230, sleigh: 60 } });
      p.pos.set(2.6, 0, 17);
      p.makeSanta();
      let k = 0;
      window.__each = (t) => {
        F.dog(p);
        p.month = 11.7;
        p.yaw = 0.1 + 0.22 * Math.sin(t * 7);
        while (k < (t + 3) * 14) { k++; const a = k * 2.4; p.fx.burst(p.pos.clone().set(2.6 + Math.sin(a) * (4 + (k % 6)), 8 + (k % 4), 10.5 + Math.cos(a) * 2.5), 5, [0xffc83d, 0xffe07a, 0x35c46a], { speed: 3, up: 5, size: 0.42, life: 1.3 }); }
        const c = [2.4, 3.7, 17];
        F.cam = { at: F.orbit(c, F.lerp(-0.12, 0.1, t / 3.2), 0.04, F.lerp(10.2, 8.2, F.ramp(t, 0, 3.2))), to: c, fov: 44 };
      };
    },
  },
  // the bear market comes over the mountains (needs bear.png next to the build: trailer.mjs puts it there)
  't-bear': {
    ...FILM, url: TOWN, sec: 2.6, pre: 3,
    async init() {
      F.santa = true;
      const p = F.hands();
      F.town(p, { buildings: { ...F.FULL, lounge: 0 }, elves: { crafter: 12, snitch: 3, handler: 4 }, reindeer: 8, month: 11, spirit: 120, heat: 70, town: { t: 230, sleigh: 60 } });
      p.pos.set(9, 0, 16);
      p.makeSanta();
      const bear = await F.card(p, 'bear.png', 150, 150, 0xd8b8c8);
      window.__each = (t) => {
        F.dog(p);
        p.month = 11.7;
        p.yaw = 0.2 + (Math.PI - 0.4) * F.ramp(t, 0.75, 1.15);
        const up = F.ramp(t, 0.1, 1.25);
        const s = F.ramp(t, 0.1, 0.3) * 0.12 + (t > 1.2 ? 0.55 * Math.exp(-(t - 1.2) * 1.5) : 0);
        bear.position.set(46, F.lerp(-160, -44, up) + Math.sin(t * 9) * 1.2, -150);
        bear.rotation.z = Math.sin(t * 5) * 0.03;
        const c = [9 + Math.sin(t * 61) * s * 0.4, 9.5 + Math.cos(t * 73) * s * 0.4, 6];
        F.cam = { at: F.orbit(c, F.lerp(-0.16, -0.12, t / 2.6), 0.01, F.lerp(30, 27, t / 2.6)), to: c, fov: 50 };
      };
    },
  },
  // the workshop goes on margin, and then it is gone (at 2.0)
  't-boom': {
    ...FILM, url: TOWN, sec: 3.6, pre: 3,
    init() {
      F.santa = true;
      const p = F.hands();
      F.town(p, { buildings: { ...F.GROWN, workshop: 3 }, elves: { crafter: 5 }, month: 1, spirit: 60, town: { t: 28, bench: 6 } });
      p.pos.set(-10.6, 0, -14.5);
      const V = (x, y, z) => p.pos.clone().set(x, y, z);
      const go = F.cues([
        [2.0, () => { for (let i = 0; i < 9; i++) p.fx.burst(V(-21 + (i % 3) * 5 - 5, 0.5 + ((i / 3) | 0) * 1.5, -27 + ((i / 3) | 0) * 3), 34, [0xffffff, 0xff7a2a, 0xffc83d, 0xe0283d, 0x7a4a24], { speed: 13, up: 9, size: 0.7, life: 1.3 }); }],
        [2.06, () => { p.s.buildings.workshop = 0; p.s.elves.crafter = 0; p.s.town.bench = 0; p.viewChanged(); }],
      ]);
      F.solid(p); const wild = p.kit.stage.scene.getObjectByName('wildlife'); if (wild) wild.visible = false;
      window.__each = (t) => {
        F.dog(p);
        go(t);
        p.yaw = Math.PI - 0.5 + 3.3 * F.ramp(t, 2.7, 3.15);
        const s = t > 2 ? Math.exp(-(t - 2) * 4) * 0.5 : 0;
        const c = [-18 + Math.sin(t * 70) * s, 5 + Math.cos(t * 83) * s, -24];
        F.cam = { at: F.orbit(c, F.lerp(0.34, 0.22, t / 3.6), 0.16, F.lerp(27, 23, F.ramp(t, 0, 2))), to: c, fov: 42 };
      };
    },
  },
  // the elves find out what a meme is worth
  't-strike': {
    ...FILM, url: TOWN, sec: 3.8, pre: 9,
    init() {
      const p = F.hands();
      F.town(p, { buildings: F.GROWN, elves: { crafter: 11, snitch: 3, handler: 3 }, reindeer: 4, month: 9, spirit: 40, strike: 3, town: { t: 200 } });
      p.kit.spawnAt = p.pos.clone().set(0, 0, 16);
      p.viewChanged();
      window.__each = (t) => {
        F.dog(p);
        const c = [0, 2.6, 9];
        F.cam = { at: F.orbit(c, F.lerp(-0.16, 0.06, t / 3.8), 0.1, F.lerp(15, 12, t / 3.8)), to: c, fov: 42 };
      };
    },
  },
  // everything he has left, close up
  't-hat': {
    ...FILM, url: TOWN, sec: 3, pre: 2.2,
    init() {
      F.santa = true;
      const p = F.hands();
      F.town(p, { month: 0, spirit: 10 });
      p.pos.set(-13, 0, -23);
      p.kit.baba(false);
      window.__each = (t) => {
        F.dog(p);
        p.yaw = 0.18;
        const c = F.lerp([-12.9, 3.9, -23], [-12.9, 4.15, -23], F.ramp(t, 0.3, 1.6));
        F.cam = { at: F.orbit(c, 0.2, F.lerp(0.04, 0.12, F.ramp(t, 0.3, 1.6)), F.lerp(8.4, 5.6, F.ramp(t, 0.2, 1.8))), to: c, fov: 40 };
      };
    },
  },
  // the last look
  'x-end': {
    ...FILM, url: TOWN, sec: 5.4, pre: 2,
    init() {
      F.santa = true;
      const p = F.hands();
      F.town(p, { buildings: F.FULL, elves: { crafter: 9, snitch: 3 }, reindeer: 8, month: 11, spirit: 120, town: { t: 230, sleigh: 60 } });
      p.pos.set(5, 0, 17);
      window.__each = (t) => {
        F.dog(p);
        p.month = 11.7;
        p.yaw = 0.12;
        const c = [3.2, 3.5, 17];
        F.cam = { at: F.orbit(c, F.lerp(0.02, 0.1, t / 5), 0.07, F.lerp(9.4, 8, F.ramp(t, 0, 4))), to: c, fov: 42 };
      };
    },
  },
  // behind the round play button: he on the left, the tree on the right, nothing in the middle
  'x-poster': {
    ...FILM, url: TOWN, sec: 0.1, pre: 5, scale: 2,
    init() {
      F.santa = true;
      const p = F.hands();
      F.town(p, { buildings: F.FULL, elves: { crafter: 9, snitch: 3 }, reindeer: 8, month: 11, spirit: 120, town: { t: 230, sleigh: 60 } });
      p.pos.set(-6.6, 0, 19.6);
      window.__each = () => {
        F.dog(p);
        p.month = 11.7;
        p.yaw = 0.3;
        const c = [-1.6, 3.9, 17];
        F.cam = { at: F.orbit(c, -0.02, 0.08, 10.8), to: c, fov: 50 };
      };
    },
  },
};
