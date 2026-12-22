/** Two small things to try on the page: where a gift goes, and what to do with a letter. Real rules, real letters. */
import { h } from '../ui/dom';
import { art, big, bump, burst, handle, payChip, reduced, shake, stamp } from '../ui/simple';
import { DEMO_LETTERS, outcome, type Choice, type DemoLetter } from './letters';

/** Numbers from TOWN in src/sim/config.ts (checked by site.test.ts). `want` is the first year's rough target. */
export const CHOOSE = { armful: 8, price: 5, heat: 0.34, startHeat: 5, armfuls: 6, want: 30 };

/** Six armfuls of gifts. Sleigh or van? */
export function chooseDemo(): HTMLElement {
  let sleigh = 0;
  let van = 0;
  const meter = (icon: 'sleigh' | 'bags' | 'heat', label: string, cls: string) => {
    const bar = h('i');
    const num = h('b');
    return { el: h('div', { class: `mt ${cls}` }, art(icon), h('span', null, label), num, h('div', { class: 'mt__bar' }, bar)), bar, num };
  };
  const mGifts = meter('sleigh', 'Packed for Christmas', 'gold');
  const mCash = meter('bags', 'Cash', 'green');
  const mHeat = meter('heat', 'Heat', 'hot');
  const say = h('p', { class: 'try__say', 'aria-live': 'polite' });
  const left = h('b', { class: 'try__left' });
  const go = (where: 'sleigh' | 'van') => (e: MouseEvent) => {
    if (sleigh + van >= CHOOSE.armfuls) return reset();
    if (where === 'sleigh') sleigh++;
    else van++;
    draw(where);
    bump(e.currentTarget as HTMLElement, 1.05);
  };
  const bSleigh = big({ cls: 'gold', icon: 'sleigh', label: 'Sleigh', sub: 'for good people', onclick: go('sleigh') });
  const bVan = big({ cls: 'ink', icon: 'bags', label: 'Van', sub: 'for other people', onclick: go('van') });
  const again = h('button', { class: 'sx-link try__again', type: 'button' }, h('span', null, 'Do it again'));
  again.addEventListener('click', reset);

  function verdict(): string {
    const gifts = sleigh * CHOOSE.armful;
    if (van === 0) return 'Everybody gets a gift. Nobody gets a wage. The elves are painting signs.';
    if (gifts >= CHOOSE.want) return 'Christmas is covered and payroll is paid. Suspiciously good at this.';
    if (sleigh === 0) return 'Rich, warm and wanted. Now explain the empty sleigh to the children.';
    return `${CHOOSE.want - gifts} gifts short for December. Somebody’s letter is not getting an answer.`;
  }
  function draw(last?: 'sleigh' | 'van') {
    const gifts = sleigh * CHOOSE.armful;
    const cash = van * CHOOSE.armful * CHOOSE.price;
    const heat = Math.round(CHOOSE.startHeat + van * CHOOSE.armful * CHOOSE.heat);
    mGifts.num.textContent = `${gifts} / ${CHOOSE.want}`;
    mGifts.bar.style.width = `${Math.min(100, (gifts / CHOOSE.want) * 100)}%`;
    mCash.num.textContent = `$${cash}`;
    mCash.bar.style.width = `${(cash / (CHOOSE.armfuls * CHOOSE.armful * CHOOSE.price)) * 100}%`;
    mHeat.num.textContent = `${heat} / 100`;
    mHeat.bar.style.width = `${heat}%`;
    const n = CHOOSE.armfuls - sleigh - van;
    left.textContent = n ? `${n} ${n === 1 ? 'trip' : 'trips'} left` : 'All gone';
    again.hidden = n > 0;
    bSleigh.classList.toggle('off', !n);
    bVan.classList.toggle('off', !n);
    say.textContent = !last
      ? 'You are holding 8 gifts. Where do they go?'
      : n === 0
        ? verdict()
        : last === 'sleigh'
          ? ['These ones are for the good kids.', 'Feel that? Principles. Itchy.', 'One for Christmas. None for the cabal.'][sleigh % 3]
          : ['Cash. No receipt. No eye contact.', 'I feel dirty. I feel solvent.', 'Don’t look at me like that. It’s payroll.'][van % 3];
    if (last && !reduced()) (last === 'sleigh' ? mGifts : mCash).el.animate([{ scale: '1' }, { scale: '1.04' }, { scale: '1' }], { duration: 240 });
  }
  function reset() {
    sleigh = van = 0;
    draw();
  }
  draw();
  return h('div', { class: 'try' }, h('div', { class: 'try__top' }, h('span', { class: 'try__tag' }, 'Try it'), left), say, h('div', { class: 'try__btns' }, bSleigh, bVan), h('div', { class: 'mts' }, mGifts.el, mCash.el, mHeat.el), again);
}

/** Four letters: gift, coal or skip. */
export function letterDemo(playHref: string): HTMLElement {
  let i = 0;
  let good = 0;
  let locked = false;
  const stage = h('div', { class: 'desk__stage' });
  const row = h('div', { class: 'desk__row' });
  const el = h('div', { class: 'desk' }, h('div', { class: 'try__top' }, h('span', { class: 'try__tag' }, 'Try it')), stage, row);
  const count = h('b', { class: 'try__left' });
  el.firstElementChild!.append(count);

  function chips(o: { bags: number; spirit: number; heat: number }) {
    const out = (['spirit', 'bags', 'heat'] as const).filter((k) => o[k]).map((k) => payChip(k, o[k]));
    return h('div', { class: 'pays' }, out.length ? out : h('span', { class: 'desk__none' }, 'Nothing changes'));
  }
  function paper(l: DemoLetter) {
    return h(
      'article',
      { class: 'desk__letter' },
      h('header', null, h('div', null, h('small', null, 'From'), h('h4', null, handle(l.from))), h('div', { class: `desk__face ${l.looks}` }, art(l.looks === 'nice' ? 'angel' : 'devil'), l.looks === 'nice' ? 'Nice?' : 'Naughty')),
      h('p', { class: 'desk__text' }, l.text),
      h('div', { class: 'desk__deal' }, h('span', { class: 'desk__takes' }, h('b', null, l.gifts), art('gift')), h('span', { 'aria-hidden': 'true' }, '→'), chips(l.offer)),
    );
  }
  function buttons() {
    const b = (cls: string, icon: 'coal' | 'skip' | 'gift', label: string, sub: string, c: Choice) => big({ cls, icon, label, sub, onclick: () => choose(c) });
    row.replaceChildren(b('ink', 'coal', 'Coal', 'for liars', 'coal'), b('pale', 'skip', 'Skip', 'let it go', 'skip'), b('green', 'gift', 'Gift', 'as they wish', 'gift'));
  }
  function show(slide = true) {
    locked = false;
    const l = DEMO_LETTERS[i];
    count.textContent = `Letter ${i + 1} of ${DEMO_LETTERS.length}`;
    const p = paper(l);
    stage.replaceChildren(p);
    buttons();
    if (slide && !reduced()) p.animate([{ transform: 'translateY(-40%) rotate(-5deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,1.35,.45,1)' });
  }
  function choose(c: Choice) {
    if (locked) return;
    locked = true;
    const l = DEMO_LETTERS[i];
    const o = outcome(l, c);
    if (o.good) good++;
    const p = stage.firstElementChild as HTMLElement;
    p.append(stamp(c === 'gift' ? 'Gift!' : c === 'coal' ? 'Coal!' : 'Skip', c === 'gift' ? 'green' : c === 'coal' ? 'ink' : 'grey', 'slam'));
    shake(el, c === 'skip' ? 0.4 : 1);
    if (c === 'gift' && l.truth === 'nice') burst(el, el.clientWidth / 2, el.clientHeight * 0.4, { n: 14 });
    const more = i < DEMO_LETTERS.length - 1;
    const next = big({ cls: more ? 'gold' : 'red', label: more ? 'Next letter' : 'See how you did', onclick: () => (more ? (i++, show()) : done()) });
    const truth = l.truth === 'nice' ? stamp('Honest', 'green') : l.truth === 'liar' ? stamp('Liar', 'red') : stamp('Naughty', 'red');
    row.replaceChildren(h('div', { class: 'desk__result', role: 'status' }, truth, h('div', null, h('p', null, h('b', null, o.say), l.tell ? ` The snitch elf found this: “${l.tell}”` : ''), chips(o))), next);
  }
  function done() {
    count.textContent = 'Four letters';
    const say = ['The cabal would like to offer you a job.', 'You have a kind heart and no nose.', 'Not bad. Not Santa either.', 'Good nose. One got past you.', 'All four. Nobody lies to you.'][good];
    stage.replaceChildren(h('div', { class: 'desk__end' }, art('trophy'), h('b', null, `${good} of ${DEMO_LETTERS.length}`), h('p', null, say), h('p', { class: 'desk__small' }, 'In the game you get about 20 in one December, not enough gifts for all of them, and a sunrise that will not wait.')));
    const again = big({ cls: 'pale', label: 'Again', onclick: () => ((i = 0), (good = 0), show()) });
    row.replaceChildren(again, h('a', { class: 'sx-btn red', href: playHref }, h('span', { class: 'tx' }, h('span', { class: 'lb' }, 'Play now'))));
  }
  show(false);
  return el;
}
