/** Game over (bankrupt, indicted, fired) and the end of the five-Christmas campaign. */
import * as sim from '../sim';
import type { Change } from '../app/game';
import type { Ctx, Screen } from './ctx';
import { fmt, h } from './dom';
import { big, burst, clock, link, onFocusedButton, plural, reduced, round, shake, stamp } from './simple';
import { badgeChip } from './reckoning';

/** Career numbers, for the details sheet. */
export function careerPanel(s: sim.GameState) {
  const c = s.career;
  const rows: [string, string | number][] = [
    ['Christmases', c.christmases],
    ['Nice deliveries', c.niceDelivered],
    ['Naughty deliveries', c.naughtyDelivered],
    ['Fooled by liars', c.played],
    ['Coal delivered', c.coal],
    ['Coal to good people', c.coalWrong],
    ['Broken promises', c.broken],
    ['Tips earned', `$${fmt(c.tipsEarned)}`],
    ['Saucers downed', c.ufosDowned],
    ['Total score', c.totalScore],
  ];
  const ids = Object.keys(c.badges).sort((a, b) => c.badges[a].firstYear - c.badges[b].firstYear);
  return h(
    'div',
    null,
    h('table', null, rows.map(([k, v]) => h('tr', null, h('td', null, k), h('td', null, typeof v === 'number' ? fmt(v) : v)))),
    ids.length
      ? h(
          'div',
          { class: 'badges' },
          ids.map((id) => {
            const b = badgeChip(id, false);
            b.classList.add('on');
            return b;
          }),
        )
      : null,
  );
}

const STAMPS: Record<sim.GameOver['reason'], string> = { bankrupt: 'Bankrupt', indicted: 'Arrested', fired: 'Fired' };

/** The first couple of sentences of a longer blurb. */
function short(text: string, max = 130) {
  if (text.length <= max) return text;
  let out = '';
  for (const p of text.match(/[^.!?]+[.!?]+["”]?\s*/g) ?? [text]) {
    if (out && out.length + p.length > max) break;
    out += p;
  }
  return out.trim();
}

export function endingScreen(ctx: Ctx): Screen {
  const s = ctx.game.state!;
  const win = s.phase === 'victory';
  const over = s.gameOver;
  const blurb = (win ? s.ending?.blurb : over?.blurb) ?? '';
  const time = clock();
  const mark = stamp(win ? 'Retired' : over ? STAMPS[over.reason] : 'Game over', win ? 'gold' : 'red', 'end');
  let sheet: HTMLElement | null = null;
  const closeSheet = () => {
    sheet?.remove();
    sheet = null;
  };
  const openSheet = () => {
    if (sheet) return closeSheet();
    ctx.sfx('letter-open');
    sheet = h(
      'div',
      { class: 'sx-scrim', onclick: (e: Event) => e.target === e.currentTarget && closeSheet() },
      h('section', { class: 'sx-sheet', role: 'dialog', 'aria-label': 'Details' }, h('header', null, h('h2', null, 'Your career'), round('close', 'Close (Esc)', closeSheet)), h('div', { class: 'scroll' }, h('p', null, blurb), careerPanel(s))),
    );
    el.append(sheet);
  };
  const root = h(
    'div',
    { class: `sx sx-center sx-end ${win ? 'win' : 'over'}` },
    mark,
    h('h1', null, (win ? s.ending?.title : over?.title) ?? 'The end'),
    h('p', { class: 'line' }, short(blurb)),
    h('div', { class: 'grades' }, s.career.grades.length ? s.career.grades.map((g) => h('b', { class: `g${g}` }, g)) : h('span', null, over ? `${sim.MONTH_NAMES[over.month]}, year ${over.year}` : '')),
    s.career.grades.length ? h('small', { class: 'eyebrow' }, plural(s.career.christmases, 'Christmas', 'Christmases')) : null,
    big({ cls: 'red giant again', label: 'Again', key: 'Enter', title: 'Start a new game', onclick: () => ctx.newGame() }),
    h('div', { class: 'links' }, link('Details', openSheet, 'D'), link('Badges', () => ctx.overlay('badges')), link('Title', () => ctx.goTitle())),
  );
  const el = h('div', { class: 'screen' }, root);
  const bornAt = performance.now();
  time.after(reduced() ? 0 : 300, () => {
    mark.classList.add('slam');
    ctx.sfx(win ? 'win' : 'fail');
    time.after(90, () => {
      shake(root, 2);
      if (win) burst(root, root.clientWidth / 2, root.clientHeight * 0.25, { n: 30, power: 2 });
    });
  });
  return {
    el,
    update(_c: Change) {},
    key(e) {
      if (sheet) {
        if (e.key === 'Escape' || e.key === 'Enter' || e.key.toLowerCase() === 'd') return closeSheet(), true;
        return false;
      }
      if (onFocusedButton(e)) return false;
      if (e.key === 'Enter' && !e.repeat && performance.now() - bornAt > 700) return ctx.newGame(), true;
      if (e.key.toLowerCase() === 'd') return openSheet(), true;
      return false;
    },
    destroy: () => time.clear(),
  };
}
