/**
 * December: one letter at a time. GIFT, COAL or SKIP, stamp, next. Works with keys, clicks and swipes.
 * Only for town games (one pool of gifts in the sleigh).
 */
import * as sim from '../sim';
import type { Decision, GameState, Letter } from '../sim';
import type { Change } from '../app/game';
import type { Ctx, Screen } from './ctx';
import { h } from './dom';
import { BIN, FIRE, art, big, bump, burst, clock, handle, link, nope, onFocusedButton, payChip, plural, reduced, round, shake, sleighArt, stamp, type ArtName, type StampTone } from './simple';

interface Past {
  id: string;
  prev?: Decision;
  /** Gifts bought in the same press, and what they cost (undo gives the Bags back). */
  bought: number;
  cost: number;
}

type Side = 'right' | 'left' | 'down';
const SIDE: Record<Decision, Side> = { deliver: 'right', coal: 'left', ignore: 'down' };
const STAMP: Record<Decision, { text: string; tone: StampTone }> = {
  deliver: { text: 'GIFT!', tone: 'green' },
  coal: { text: 'COAL!', tone: 'ink' },
  ignore: { text: 'SKIP', tone: 'grey' },
};

/** Where a gift decision stands: fine, fixable with Bags, or blocked. */
type GiftState = { kind: 'ok' } | { kind: 'buy'; short: number; price: number } | { kind: 'poor'; short: number; price: number } | { kind: 'no'; why: string };

function giftState(s: GameState, l: Letter): GiftState {
  const ok = sim.canDecide(s, l.id, 'deliver');
  if (ok.ok) return { kind: 'ok' };
  const g = sim.getMailroomSummary(s).gifts;
  const short = g ? l.units - (g.have - g.need) : 0;
  if (!s.town || short <= 0) return { kind: 'no', why: ok.reason ?? 'Not possible' };
  // Would it work with enough gifts? If not, something else is in the way (a missing building).
  const stocked = sim.canDecide({ ...s, town: { ...s.town, sleigh: s.town.sleigh + short } }, l.id, 'deliver');
  if (!stocked.ok) return { kind: 'no', why: stocked.reason ?? 'Not possible' };
  const price = short * sim.rushGiftPrice(s);
  return { kind: s.bags < price ? 'poor' : 'buy', short, price };
}

/** Take one decision back, with the Bags of any gifts bought for it. Sniffing is never refunded. */
function takeBack(s: GameState, p: Past): GameState {
  const decisions = { ...s.december!.decisions };
  if (p.prev) decisions[p.id] = p.prev;
  else delete decisions[p.id];
  const out: GameState = { ...s, december: { ...s.december!, decisions, rushed: s.december!.rushed - p.bought } };
  if (p.bought && s.town) {
    out.bags = s.bags + p.cost;
    out.town = { ...s.town, sleigh: s.town.sleigh - p.bought };
    out.yearStats = { ...s.yearStats, rushUnits: s.yearStats.rushUnits - p.bought };
  }
  return out;
}

const undecided = (s: GameState) => s.december!.letters.filter((l) => !s.december!.decisions[l.id]).map((l) => l.id);
const history = (s: GameState): Past[] => Object.keys(s.december!.decisions).map((id) => ({ id, bought: 0, cost: 0 }));

export function mailroomScreen(ctx: Ctx): Screen {
  const st = () => ctx.game.state!;
  const dec = () => st().december!;
  const letter = (id: string) => dec().letters.find((l) => l.id === id)!;
  const time = clock();

  let queue = undecided(st());
  let past = history(st()); // after a reload, Undo still walks back through what was stamped
  let paper: HTMLElement | null = null;
  let card: HTMLElement | null = null;
  let busy = false;
  const told = new Set<string>();

  // ---------------------------------------------------------------- frame
  const nGifts = h('b');
  const nSeats = h('b');
  const nSniffs = h('b');
  const nLetters = h('b');
  const cell = (cls: string, icon: ArtName, num: HTMLElement, label: string) => h('div', { class: `c ${cls}` }, art(icon), h('div', null, num, h('span', null, label)));
  const cGifts = cell('gifts', 'gift', nGifts, 'gifts left');
  const cSeats = cell('seats', 'sleigh', nSeats, 'seats');
  const cSniffs = cell('sniffs', 'nose', nSniffs, 'sniffs');
  const cLetters = cell('letters', 'letter', nLetters, 'letters');
  const undoBtn = round('undo', 'Undo (Z)', () => undo(), 'undo');
  const menuBtn = round('pause', 'Menu (Esc)', () => ctx.overlay('pause'), 'menu');
  const strip = h('div', { class: 'sx-strip' }, undoBtn, h('div', { class: 'cells' }, cGifts, cSeats, cSniffs, cLetters), menuBtn);
  const hint = h('div', { class: 'sx-hint', 'aria-live': 'polite' });

  const spot = {
    left: h('div', { class: 'sx-spot fire', html: `<div class="glow"></div>${FIRE}` }),
    right: h('div', { class: 'sx-spot sleigh' }),
    down: h('div', { class: 'sx-spot bin', html: BIN }),
  };
  const stage = h('div', { class: 'sx-stage' }, spot.left, spot.right, spot.down);
  const row = h('div', { class: 'sx-choices' });
  const root = h('div', { class: 'sx sx-mail' }, strip, hint, stage, row);
  const el = h('div', { class: 'screen' }, root);

  const giftsLeft = () => {
    const g = sim.getMailroomSummary(st()).gifts;
    return g ? g.have - g.need : 0;
  };

  function drawStrip(bumped: HTMLElement[] = []) {
    const sum = sim.getMailroomSummary(st());
    nGifts.textContent = String(giftsLeft());
    nSeats.textContent = `${sum.slotsUsed}/${sum.capacity}`;
    nSniffs.textContent = String(sum.snitchHours);
    nLetters.textContent = String(queue.length);
    cGifts.classList.toggle('low', giftsLeft() < 4);
    cSeats.classList.toggle('low', sum.capacity - sum.slotsUsed <= 2);
    cSniffs.classList.toggle('low', sum.snitchHours === 0);
    undoBtn.disabled = !past.length;
    bumped.forEach((c) => bump(c, 1.18));
  }

  function drawSleigh(pop = false) {
    const d = dec();
    const load = d.letters.map((l) => d.decisions[l.id]).filter((x) => x === 'deliver' || x === 'coal');
    spot.right.innerHTML = sleighArt(load.map((x) => (x === 'coal' ? 'coal' : 'gift')), pop);
  }

  /** Show one short line. With a key it is only ever said once. */
  function say(text: string, key?: string) {
    if (key) {
      if (told.has(key)) return false;
      told.add(key);
    }
    hint.textContent = text;
    hint.classList.toggle('on', !!text);
    return true;
  }

  function coach(l: Letter) {
    const s = st();
    const sum = sim.getMailroomSummary(s);
    const seats = sum.capacity - sum.slotsUsed;
    const first = s.year === 1;
    if (l.revealed?.disguised) return void say('Caught one. Give them coal.');
    if (giftState(s, l).kind === 'buy' && say('Not enough gifts. Buy, or skip.', 'short')) return;
    if (seats <= 3 && say(`Only ${plural(seats, 'seat')} left. Pick well.`, 'seats')) return;
    if (first && !past.length && say('Gift, coal or skip. You decide.', 'first')) return;
    if (first && l.apparent === 'naughty' && say('Naughty ones pay cash. And bring Heat.', 'naughty')) return;
    if (first && past.length && l.apparent === 'nice' && !l.investigated && sum.snitchHours >= l.investigateCost && say('Some nice ones lie. Sniff first.', 'sniff')) return;
    say('');
  }

  // ---------------------------------------------------------------- the letter
  function buildPaper(l: Letter): HTMLElement {
    const nice = l.apparent === 'nice';
    const rev = l.revealed;
    const pays = h('div', { class: 'pays' });
    if (rev?.disguised) pays.append(h('span', { class: 'lie' }, payChip('spirit', l.offer.spirit)), h('span', { class: 'nothing' }, 'pays nothing'));
    else {
      if (l.offer.spirit) pays.append(payChip('spirit', l.offer.spirit));
      if (l.offer.bags) pays.append(payChip('bags', l.offer.bags));
      if (l.offer.heat) pays.append(payChip('heat', l.offer.heat));
    }
    const dry = dec().snitchHours < l.investigateCost;
    const p = h(
      'article',
      { class: `sx-letter ${rev ? 'sniffed' : ''} ${rev?.disguised ? 'liar' : ''}`, 'data-id': l.id },
      h(
        'header',
        null,
        h('div', { class: 'who' }, h('small', null, 'From'), h('h2', { class: l.from.length > 17 ? 'long' : '' }, handle(l.from))),
        h('div', { class: `post ${l.apparent}` }, art(nice ? 'angel' : 'devil'), h('span', null, nice ? 'Nice?' : 'Naughty')),
      ),
      h('p', { class: `text ${l.text.length > 180 ? 'long' : ''}` }, l.text),
      rev ? h('ul', { class: 'tells' }, rev.tells.map((t) => h('li', null, t))) : null,
      h('div', { class: 'deal' }, h('div', { class: 'takes' }, h('small', null, 'takes'), h('b', null, l.units), art('gift'), l.units === 1 ? 'gift' : 'gifts'), h('i', { class: 'arrow' }), pays),
    );
    if (rev) p.append(stamp(rev.disguised ? 'LIAR' : 'HONEST', rev.disguised ? 'red' : 'green', 'verdict'));
    else if (nice)
      p.append(
        big({
          cls: `gold sniff ${dry ? 'off' : ''}`,
          icon: 'nose',
          label: 'Sniff',
          sub: dry ? 'no sniffs left' : l.investigateCost > 1 ? `uses ${l.investigateCost}` : undefined,
          key: 'space',
          title: 'Find out if they are lying',
          onclick: () => sniff(),
        }),
      );
    else p.append(h('div', { class: 'open' }, 'Not even hiding it'));
    p.append(stamp('GIFT!', 'green', 'peek right'), stamp('COAL!', 'ink', 'peek left'), stamp('SKIP', 'grey', 'peek down'));
    swipeable(p, l.id);
    return p;
  }

  /** Shrink the type until the whole letter fits the space there is. */
  function fit(p: HTMLElement) {
    const room = stage.clientHeight - 34;
    for (let k = 1; k > 0.6; k -= 0.05) {
      p.style.setProperty('--k', k.toFixed(2));
      if (p.offsetHeight <= room) return;
    }
  }

  function drawChoices(l: Letter) {
    row.innerHTML = '';
    const g = giftState(st(), l);
    const coalOk = sim.canDecide(st(), l.id, 'coal').ok;
    // the very first letter: each button says what it costs and what it gives
    const first = st().year === 1 && !past.length;
    row.classList.toggle('first', first);
    row.append(
      big({ cls: `ink coal ${coalOk ? '' : 'off'}`, icon: 'coal', label: 'Coal', sub: first ? 'no gifts, for bad ones' : 'for liars', key: '←', title: 'Give them coal (C)', onclick: () => choose('coal') }),
      big({ cls: 'pale skip', icon: 'skip', label: 'Skip', sub: first ? 'costs nothing, gives nothing' : 'next letter', key: '↓', title: 'Skip (S)', onclick: () => choose('ignore') }),
      big({
        cls: `green gift ${g.kind === 'buy' ? 'buy' : g.kind === 'ok' ? '' : 'off'}`,
        icon: 'gift',
        label: g.kind === 'buy' ? `Buy ${g.short}` : 'Gift',
        sub: g.kind === 'buy' ? `${g.short} short · $${g.price}` : g.kind === 'poor' ? `${g.short} short` : g.kind === 'no' ? g.why.replace(/\.$/, '') : first ? `costs ${plural(l.units, 'gift')}, you get paid` : `uses ${l.units}`,
        key: '→',
        title: g.kind === 'buy' ? `Buy ${plural(g.short, 'gift')} for $${g.price} and give` : 'Give them their wish (G)',
        onclick: () => choose('deliver'),
      }),
    );
  }
  const btn = (d: Decision) => row.querySelector<HTMLElement>(d === 'deliver' ? '.gift' : d === 'coal' ? '.coal' : '.skip');

  const isDone = () => {
    const sum = sim.getMailroomSummary(st());
    return !queue.length || sum.slotsUsed >= sum.capacity;
  };

  function show(from: 'top' | Side = 'top') {
    drawStrip();
    card?.remove();
    card = null;
    if (isDone()) return summary();
    root.classList.remove('done');
    const l = letter(queue[0]);
    paper = buildPaper(l);
    stage.append(paper);
    drawChoices(l); // before fit(): the buttons decide how much room the letter gets
    fit(paper);
    coach(l);
    if (reduced()) return;
    const start = { top: 'translateY(-110%) rotate(-7deg)', left: 'translateX(-90%) rotate(-24deg) scale(.4)', right: 'translateX(90%) rotate(24deg) scale(.4)', down: 'translateY(80%) scale(.4)' }[from];
    paper.animate([{ transform: start, opacity: from === 'top' ? 1 : 0.2 }, { transform: 'none', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.2,1.35,.45,1)' });
  }

  // ---------------------------------------------------------------- deciding
  function choose(d: Decision) {
    if (busy || !paper || !queue.length) return;
    const id = queue[0];
    const l = letter(id);
    const s = st();
    let bought = 0;
    let cost = 0;
    if (d === 'deliver') {
      const g = giftState(s, l);
      if (g.kind === 'no') return refuse(d, g.why);
      if (g.kind === 'poor') return refuse(d, `${plural(g.short, 'gift')} short. That costs $${g.price}, you have $${Math.floor(s.bags)}.`);
      if (g.kind === 'buy') {
        bought = g.short;
        cost = g.price;
      }
    } else {
      const ok = sim.canDecide(s, id, d);
      if (!ok.ok) return refuse(d, ok.reason ?? 'Not possible');
    }
    const prev = s.december!.decisions[id];
    busy = true;
    if (!ctx.act((x) => sim.decide(bought ? sim.rushGifts(x, bought) : x, id, d), { kind: 'letter', label: l.from, sfx: d === 'deliver' ? 'stamp-nice' : 'stamp-naughty' })) {
      busy = false;
      return;
    }
    if (bought) ctx.sfx('cash');
    past.push({ id, prev, bought, cost });
    queue.shift();
    say('');

    const p = paper;
    paper = null;
    p.classList.add('gone');
    p.append(stamp(STAMP[d].text, STAMP[d].tone, 'slam'));
    drawStrip(d === 'deliver' ? [cGifts, cSeats] : d === 'coal' ? [cSeats] : []);
    btn(d)?.classList.add('hit');
    time.after(70, () => shake(root, d === 'ignore' ? 0.5 : 1.2));
    // The next letter is up at a quarter of a second and takes input straight away: a fast player must not lose a press.
    time.after(200, () => fly(p, d));
    time.after(240, () => {
      show();
      busy = false;
    });
  }

  function refuse(d: Decision, why: string) {
    ctx.sfx('deny');
    const b = btn(d);
    if (b) nope(b);
    say(why);
  }

  /** Counts flights per side, so a landing never hides the target of the letter behind it. */
  const turns: Record<Side, number> = { left: 0, right: 0, down: 0 };

  /** The stamped letter tumbles into the sleigh, the fire or the bin. */
  function fly(p: HTMLElement, d: Decision) {
    const side = SIDE[d];
    const t = spot[side];
    const turn = ++turns[side];
    t.classList.add('show');
    const land = () => {
      p.remove();
      if (d !== 'ignore') drawSleigh(true);
      if (d === 'coal') t.classList.add('flare');
      bump(t, 1.12);
      if (d === 'deliver') {
        ctx.sfx('drop');
        const a = t.getBoundingClientRect();
        const b = stage.getBoundingClientRect();
        burst(stage, a.left - b.left + a.width / 2, a.top - b.top + a.height * 0.35, { n: 12, power: 0.7 });
      }
      time.after(420, () => turn === turns[side] && t.classList.remove('show', 'flare'));
    };
    if (reduced()) return land();
    const a = p.getBoundingClientRect();
    const b = t.getBoundingClientRect();
    const m = new DOMMatrix(getComputedStyle(p).transform);
    const tx = m.e + (b.left + b.width / 2 - (a.left + a.width / 2));
    const ty = m.f + (b.top + b.height * 0.45 - (a.top + a.height / 2));
    const lift = side === 'down' ? -30 : -70;
    const r = side === 'left' ? -38 : side === 'right' ? 30 : 12;
    p.animate(
      [
        { transform: m.toString() },
        { transform: `translate(${m.e + (tx - m.e) * 0.45}px,${m.f + (ty - m.f) * 0.3 + lift}px) rotate(${r * 0.5}deg) scale(.55)`, offset: 0.45 },
        { transform: `translate(${tx}px,${ty}px) rotate(${r}deg) scale(.1)` },
      ],
      { duration: 340, easing: 'cubic-bezier(.45,.05,.7,.6)', fill: 'forwards' },
    ).onfinish = land;
  }

  function undo() {
    const p = past[past.length - 1];
    if (busy || !p) return;
    const from = SIDE[dec().decisions[p.id] ?? 'ignore'];
    if (!ctx.act((s) => takeBack(s, p), { kind: 'letter', label: 'Undo', sfx: 'letter-open' })) return;
    past.pop();
    queue = [p.id, ...queue.filter((x) => x !== p.id)];
    paper?.remove();
    paper = null;
    drawSleigh();
    show(from);
  }

  function sniff() {
    if (busy || !paper || !queue.length) return;
    const l = letter(queue[0]);
    if (l.investigated) return;
    const b = paper.querySelector<HTMLElement>('.sniff');
    if (!b) {
      ctx.sfx('deny');
      say('Nothing to sniff. They admit it.');
      return;
    }
    if (dec().snitchHours < l.investigateCost) {
      ctx.sfx('deny');
      nope(b);
      say(dec().snitchHours ? `This one takes ${l.investigateCost} sniffs.` : 'No sniffs left. Hire a Snitch next year.');
      return;
    }
    busy = true;
    b.classList.add('sniffing');
    if (!ctx.act((s) => sim.investigate(s, l.id), { kind: 'letter', label: `Sniffed ${l.from}`, sfx: 'investigate' })) {
      busy = false;
      return;
    }
    drawStrip([cSniffs]);
    time.after(reduced() ? 0 : 420, () => {
      const now = letter(l.id);
      const old = paper;
      paper = buildPaper(now);
      old?.replaceWith(paper);
      fit(paper);
      paper.querySelector('.verdict')?.classList.add('slam');
      const bad = !!now.revealed?.disguised;
      ctx.sfx(bad ? 'stamp-naughty' : 'stamp-nice');
      shake(root, bad ? 1.6 : 0.8);
      if (bad) coach(now);
      else {
        burst(stage, stage.clientWidth / 2, stage.clientHeight * 0.4, { n: 10, power: 0.8 });
        say('They told the truth.');
      }
      time.after(260, () => (busy = false));
    });
  }

  // ---------------------------------------------------------------- swipe
  function swipeable(p: HTMLElement, id: string) {
    let x0 = 0;
    let y0 = 0;
    let t0 = 0;
    let on = -1;
    const sides: Side[] = ['left', 'right', 'down'];
    const sideOf = (dx: number, dy: number): Side | null => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : null);
    p.addEventListener('pointerdown', (e) => {
      if (busy || (e.target as HTMLElement).closest('button') || e.button > 0) return;
      on = e.pointerId;
      x0 = e.clientX;
      y0 = e.clientY;
      t0 = e.timeStamp;
      p.setPointerCapture(on);
      p.classList.add('held');
    });
    p.addEventListener('pointermove', (e) => {
      if (e.pointerId !== on) return;
      const dx = e.clientX - x0;
      const dy = e.clientY - y0;
      const s = sideOf(dx, dy);
      p.style.transform = `translate(${dx}px,${Math.max(-30, dy)}px) rotate(${dx * 0.045}deg)`;
      const f = Math.min(1, Math.max(0, (Math.hypot(dx, dy) - 24) / 90));
      p.style.setProperty('--peek', String(f));
      p.dataset.side = s ?? '';
      for (const k of sides) spot[k].classList.toggle('show', k === s && f > 0.25);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== on) return;
      on = -1;
      p.classList.remove('held');
      p.style.setProperty('--peek', '0');
      const dx = e.clientX - x0;
      const dy = e.clientY - y0;
      const s = sideOf(dx, dy);
      const dist = s === 'down' ? dy : Math.abs(dx);
      const flick = dist > 40 && dist / Math.max(1, e.timeStamp - t0) > 0.6;
      for (const k of sides) spot[k].classList.remove('show');
      const back = () => {
        const at = p.style.transform;
        p.style.transform = '';
        if (!reduced()) p.animate([{ transform: at || 'none' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,1.6,.4,1)' });
      };
      if (e.type !== 'pointerup' || !s || queue[0] !== id || !(dist > 105 || flick)) return back();
      const d: Decision = s === 'right' ? 'deliver' : s === 'left' ? 'coal' : 'ignore';
      const g = d === 'deliver' ? giftState(st(), letter(id)) : null;
      if (g?.kind === 'buy') {
        // a swipe never spends Bags: the button with the price on it does
        back();
        ctx.sfx('deny');
        const b = btn('deliver');
        if (b) bump(b, 1.12);
        say(`${plural(g.short, 'gift')} short. Tap Buy, or skip.`);
        return;
      }
      if ((g && g.kind !== 'ok') || !sim.canDecide(st(), id, d).ok) back();
      choose(d);
    };
    p.addEventListener('pointerup', end);
    p.addEventListener('pointercancel', end);
  }

  // ---------------------------------------------------------------- the last card
  function skipped() {
    const d = dec();
    return d.letters.filter((l) => d.decisions[l.id] !== 'deliver' && d.decisions[l.id] !== 'coal').map((l) => l.id);
  }

  function summary() {
    const s = st();
    const sum = sim.getMailroomSummary(s);
    const full = sum.slotsUsed >= sum.capacity;
    const left = skipped().length;
    const none = !sum.deliver && !sum.coal;
    const heat = Math.round(s.heat + sum.promisedHeat);
    const spare = sum.gifts ? sum.gifts.have - sum.gifts.need : 0;
    row.innerHTML = '';
    say('');
    root.classList.add('done');
    card = h(
      'section',
      { class: 'sx-card load', role: 'dialog', 'aria-label': 'Ready to fly?' },
      h('div', { class: 'art', html: sleighArt([...Array<'gift'>(sum.deliver).fill('gift'), ...Array<'coal'>(sum.coal).fill('coal')]) }),
      h('small', { class: 'eyebrow' }, full ? 'The sleigh is full' : 'That was the last letter'),
      h('h1', null, none ? 'Empty sleigh. Fly?' : `${plural(sum.deliver + sum.coal, 'house')}. Fly?`),
      none ? null : h('div', { class: 'pays' }, sum.promisedSpirit ? payChip('spirit', sum.promisedSpirit) : null, sum.promisedBags ? payChip('bags', sum.promisedBags) : null, sum.promisedHeat ? payChip('heat', sum.promisedHeat) : null),
      !none && (sum.coal || spare >= 5) ? h('p', { class: 'rest' }, [sum.coal ? `${plural(sum.coal, 'lump')} of coal on board` : '', spare >= 5 ? `${spare} gifts to spare, most keep until next year` : ''].filter(Boolean).join('. ')) : null,
      heat >= 65 ? h('p', { class: 'danger' }, art('heat'), heat >= 100 ? 'That much Heat gets Santa arrested.' : `Heat goes to ${heat}, and every searchlight and broken promise adds more. At 100 Santa is arrested.`) : null,
      big({ cls: 'red huge go', icon: 'sleigh', label: "Let's go", key: 'Enter', onclick: () => go() }),
      !full && left ? link(left === 1 ? 'Look at the skipped one again' : `Go through the ${left} skipped again`, () => again()) : null,
    );
    stage.append(card);
    if (!reduced()) card.animate([{ transform: 'translateY(60px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,1.5,.4,1)' });
    ctx.sfx('badge');
  }

  function again() {
    queue = skipped();
    if (!queue.length) return;
    ctx.sfx('letter-open');
    show();
  }

  function go() {
    if (busy || !card) return;
    const sum = sim.getMailroomSummary(st());
    if (!sum.canLock) {
      ctx.sfx('deny');
      nope(card);
      say(sum.reason ?? 'Not yet.');
      return;
    }
    busy = true;
    if (!ctx.act((x) => sim.lockManifest(x).state, { kind: 'lock', label: 'Manifest locked', sfx: 'bell' })) busy = false;
  }

  // ---------------------------------------------------------------- go
  drawStrip();
  drawSleigh();
  // the first letter needs the size of the stage, so it is dealt once the screen is on the page
  requestAnimationFrame(() => {
    if (el.isConnected && !paper && !card) show();
  });
  const onResize = () => paper && fit(paper);
  window.addEventListener('resize', onResize);

  return {
    el,
    update(c: Change) {
      // our own presses redraw themselves; anything else is a state loaded underneath us (tests)
      if (c.kind === 'letter' || c.after.phase !== 'mailroom' || !c.after.december) return;
      queue = undecided(c.after);
      past = history(c.after);
      paper?.remove();
      paper = null;
      drawSleigh();
      show();
    },
    key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || onFocusedButton(e)) return false;
      const k = e.key.toLowerCase();
      if (e.repeat) return k !== 'escape';
      if (k === 'z' || k === 'backspace') return undo(), true;
      if (card) return k === 'enter' ? (go(), true) : false;
      if (k === 'g' || k === 'arrowright') return choose('deliver'), true;
      if (k === 'c' || k === 'arrowleft') return choose('coal'), true;
      if (k === 's' || k === 'arrowdown') return choose('ignore'), true;
      if (k === ' ') return sniff(), true;
      return false;
    },
    destroy() {
      time.clear();
      window.removeEventListener('resize', onResize);
    },
  };
}
