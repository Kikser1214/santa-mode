/** The Reckoning: grade, title, three numbers, badges, then the people who lied to you. */
import * as sim from '../sim';
import { badgeById, type LetterOutcome, type OutcomeKind } from '../sim';
import type { Change } from '../app/game';
import type { Ctx, Screen } from './ctx';
import { fmt, h, signed } from './dom';
import { art, big, burst, clock, countUp, handle, link, onFocusedButton, plural, reduced, round, shake, stamp, unit, type StampTone, type StatName } from './simple';

const KIND: Record<OutcomeKind, string> = {
  delivered: 'Delivered',
  played: 'Played you',
  broken: 'Never arrived',
  coal: 'Coal, deserved',
  'coal-wrong': 'Coal, wrong person',
  'coal-missed': 'Coal never landed',
  ignored: 'Skipped',
  unread: 'Never opened',
};

const TONE: Record<string, StampTone> = { S: 'gold', A: 'green', B: 'green', C: 'grey', D: 'red', F: 'red' };
/** Heat going up is bad news; the other two are good news. */
const goodNews = (k: StatName, v: number) => (k === 'heat' ? v <= 0 : v >= 0);

export function badgeChip(id: string, isNew: boolean) {
  const b = badgeById(id);
  return h('div', { class: `sx-badge ${b?.kind ?? 'style'}`, title: b?.description ?? '' }, art('trophy'), h('span', null, b?.name ?? id), isNew ? h('em', null, 'new') : null);
}

interface Moment {
  title: string;
  cards: { from: string; claim: string; truth: string; line: string; tone: 'bad' | 'good' }[];
  more: number;
}

const MAX_CARDS = 6;

/** The best story of the year: the liars, or failing that the innocent people who got coal. */
function bestMoment(all: LetterOutcome[]): Moment | null {
  const read = all.filter((o) => o.kind !== 'unread');
  const liars = read.filter((o) => o.disguised).sort((a, b) => Number(b.kind === 'played') - Number(a.kind === 'played'));
  if (liars.length) {
    const fooled = liars.filter((o) => o.kind === 'played').length;
    const line = (o: LetterOutcome) => (o.kind === 'played' ? 'You sent a gift' : o.kind === 'coal' ? 'You sent coal' : o.kind === 'broken' ? 'Your gift got lost' : o.kind === 'coal-missed' ? 'Your coal missed' : 'You skipped them');
    return {
      title: fooled ? `${plural(liars.length, 'person', 'people')} lied to you` : liars.length === 1 ? 'One liar. You did not fall for it' : `${liars.length} liars. You fell for none`,
      cards: liars.slice(0, MAX_CARDS).map((o) => ({ from: o.from, claim: 'Nice?', truth: 'Liar', line: line(o), tone: o.kind === 'played' ? 'bad' : 'good' })),
      more: Math.max(0, liars.length - MAX_CARDS),
    };
  }
  const wrong = read.filter((o) => o.kind === 'coal-wrong');
  if (wrong.length)
    return {
      title: `You gave coal to ${plural(wrong.length, 'good person', 'good people')}`,
      cards: wrong.slice(0, MAX_CARDS).map((o) => ({ from: o.from, claim: 'Got coal', truth: 'Was nice', line: 'They will tell everyone', tone: 'bad' })),
      more: Math.max(0, wrong.length - MAX_CARDS),
    };
  return null;
}

/** Why this grade, in two short lines: what landed, what hurt most, and how far the next one was. */
export function whyGrade(r: sim.Reckoning, capacity: number): [string, string] {
  const n = r.night.delivered.length;
  const all = n + r.night.missed.length + r.night.stolen.length;
  const P = sim.BAL.points;
  const count = (k: OutcomeKind) => r.outcomes.filter((o) => o.kind === k);
  const big = (list: LetterOutcome[], v: number) => list.reduce((a, o) => a + o.tier * v, 0);
  const broken = count('broken');
  const played = count('played');
  const wrong = count('coal-wrong');
  const empty = Math.max(0, capacity - all);
  const hurt = [
    { v: big(broken, P.nice - P.broken), t: `${plural(broken.length, 'promise')} broken` },
    { v: big(played, P.coal), t: `${plural(played.length, 'liar')} got a gift` },
    { v: big(wrong, P.nice - P.coalWrong), t: `${plural(wrong.length, 'good person', 'good people')} got coal` },
    { v: empty * P.nice * 1.5, t: `${plural(empty, 'seat')} left empty` },
  ]
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v)
    .slice(0, 2)
    .map((x) => x.t);
  const pct = (x: number) => Math.round(x * 100);
  const i = sim.BAL.grades.findIndex(([g]) => g === r.grade);
  const next = i < 0 ? sim.BAL.grades[sim.BAL.grades.length - 1] : sim.BAL.grades[i - 1];
  return [
    [all ? `${n} of ${all} landed` : 'Nothing was delivered', ...hurt].join(', '),
    next ? `${pct(r.ratio)} points. ${next[0]} starts at ${pct(next[1])}` : `${Math.min(100, pct(r.ratio))} points. It does not get better than this`,
  ];
}

export function reckoningScreen(ctx: Ctx): Screen {
  const s = ctx.game.state!;
  const r = s.reckoning!;
  const time = clock();
  const bad = r.grade === 'D' || r.grade === 'F';
  const moment = bestMoment(r.outcomes);

  // ---------------------------------------------------------------- pieces
  const grade = stamp(r.grade, TONE[r.grade] ?? 'red', 'grade');
  const title = h('h1', { class: 'title' }, r.title);
  // the Board forgives one bad year, and gets harder to please
  const strict = r.year >= 2 ? 'D or F' : 'F';
  const warn = !s.town || r.final ? '' : sim.badYear(r.grade, r.year) ? `One more ${strict} and the Board fires you.` : r.year === 2 ? 'From next year the Board counts a D as a failure too.' : '';
  const why = whyGrade(r, s.december?.capacity ?? 0);
  const stats = (['bags', 'spirit', 'heat'] as StatName[]).map((k) => {
    const d = Math.round(r.after[k] - r.before[k]);
    const n = h('b', { class: goodNews(k, d) ? 'up' : 'down' }, '0');
    return { k, d, n, el: h('div', { class: `num ${k}` }, art(k), n, h('span', null, { bags: 'Cash', spirit: 'Spirit', heat: 'Heat' }[k]), h('small', null, `now ${unit(k)}${fmt(r.after[k])}`)) };
  });
  const order = [...r.badges].sort((a, b) => Number(r.newBadges.includes(b)) - Number(r.newBadges.includes(a)));
  const badges = order.map((id) => badgeChip(id, r.newBadges.includes(id)));
  const flips =
    moment?.cards.map((c) =>
      h(
        'div',
        { class: `sx-flip ${c.tone}` },
        h('div', { class: 'in' }, h('div', { class: 'front' }, art('letter'), h('b', null, handle(c.from)), h('span', null, c.claim)), h('div', { class: 'back' }, art(c.truth === 'Liar' ? 'devil' : 'angel'), h('b', null, handle(c.from)), h('em', null, c.truth), h('small', null, c.line))),
      ),
    ) ?? [];

  const nextLabel = !r.final ? 'Next year' : s.phase === 'victory' ? 'See how it ends' : 'Face the music';
  const nextBtn = big({ cls: 'red huge next', label: nextLabel, key: 'Enter', onclick: () => next() });
  const detailsBtn = link('Details', () => openDetails(), 'D');
  const foot = h('div', { class: 'foot' }, nextBtn, detailsBtn);
  const main = h('div', { class: 'main' }, h('div', { class: 'hero' }, grade, title, h('p', { class: 'why' }, why[0], h('br'), h('span', null, why[1])), warn ? h('p', { class: 'warn1' }, warn) : null), h('div', { class: 'nums' }, stats.map((x) => x.el)), badges.length ? h('div', { class: 'badges' }, badges) : null);
  const side = moment ? h('div', { class: 'moment' }, h('h2', null, moment.title), h('div', { class: `cards n${flips.length}` }, flips), moment.more ? h('small', null, `and ${moment.more} more`) : null) : null;
  const root = h('div', { class: `sx sx-reck ${moment ? 'has-moment' : ''}`, 'data-beat': '0' }, h('div', { class: 'body' }, main, side), foot, h('div', { class: 'hurry' }, 'press anything to skip'));
  const el = h('div', { class: 'screen' }, root);

  /** Give things up one by one (big grade, badge names, badges) until everything fits above the button. */
  function fit() {
    const body = root.querySelector<HTMLElement>('.body')!;
    const kids = [...body.children].map((x) => x as HTMLElement);
    for (let i = 0; i <= 5; i++) {
      if (i) root.classList.add(`tight${i}`);
      const col = getComputedStyle(body).flexDirection === 'column';
      const hs = kids.map((k) => k.offsetHeight);
      const need = col ? hs.reduce((a, b) => a + b, 0) + (hs.filter(Boolean).length - 1) * parseFloat(getComputedStyle(body).rowGap) : Math.max(...hs);
      if (need <= body.clientHeight) return;
    }
  }
  const refit = () => {
    for (let i = 1; i <= 5; i++) root.classList.remove(`tight${i}`);
    fit();
  };
  window.addEventListener('resize', refit);
  requestAnimationFrame(refit);

  // ---------------------------------------------------------------- the show
  let doneAt = 0;
  let leaving = false;
  const enders: (() => void)[] = [];
  const beat = (n: number) => {
    root.dataset.beat = String(n);
    if (n >= 4) fit();
  };
  let t = 250;
  time.after(t, () => {
    beat(1);
    grade.classList.add('slam');
    ctx.sfx(bad ? 'stamp-naughty' : 'stamp-nice');
    time.after(90, () => {
      shake(root, 2.2);
      if (!bad) {
        const a = grade.getBoundingClientRect();
        const b = root.getBoundingClientRect();
        burst(root, a.left - b.left + a.width / 2, a.top - b.top + a.height / 2, { n: 26, power: 1.7 });
      }
    });
  });
  time.after((t += 750), () => {
    beat(2);
    ctx.sfx(bad ? 'fail' : 'win');
  });
  t += 650;
  stats.forEach((x, i) =>
    time.after(t + i * 320, () => {
      beat(3);
      x.el.classList.add('on');
      enders.push(countUp(x.n, x.d, 620, (v) => signed(v).replace(/\d/, (c) => unit(x.k) + c)));
      ctx.sfx(x.k === 'bags' ? 'cash' : x.k);
    }),
  );
  t += 1500;
  badges.forEach((b, i) =>
    time.after(t + i * 230, () => {
      b.classList.add('on');
      if (i < 6) ctx.sfx('badge');
    }),
  );
  t += badges.length * 230 + 450;
  if (moment) {
    time.after(t, () => beat(4));
    t += 850;
    flips.forEach((f, i) =>
      time.after(t + i * 520, () => {
        f.classList.add('on');
        ctx.sfx('stamp-naughty');
        time.after(170, () => shake(f, 0.7));
      }),
    );
    t += flips.length * 520 + 200;
  }
  time.after(t, () => finish());

  function finish() {
    if (doneAt) return;
    doneAt = performance.now();
    beat(5);
  }

  /** Jump to the end of the show. */
  function skip() {
    if (doneAt) return;
    time.clear();
    enders.forEach((f) => f());
    root.classList.add('skip');
    grade.classList.add('slam');
    stats.forEach((x) => {
      x.el.classList.add('on');
      x.n.textContent = signed(x.d);
    });
    [...badges, ...flips].forEach((x) => x.classList.add('on'));
    finish();
    ctx.sfx(bad ? 'stamp-naughty' : 'stamp-nice');
  }
  if (reduced()) skip();

  function next() {
    // a key mashed through the show must not also start the next year
    if (!doneAt || performance.now() - doneAt < 350 || leaving) return;
    leaving = true;
    if (r.final) return ctx.finishCampaign();
    const ok = ctx.act((x) => (x.town ? sim.openTownYear(sim.startNextYear(x)) : sim.startNextYear(x)), { kind: 'year', label: `Christmas ${s.year + 1}`, sfx: 'month' });
    if (!ok) leaving = false;
  }

  // ---------------------------------------------------------------- details
  let sheet: HTMLElement | null = null;
  function closeDetails() {
    sheet?.remove();
    sheet = null;
  }
  function openDetails() {
    if (sheet) return closeDetails();
    if (!doneAt) skip();
    ctx.sfx('letter-open');
    const n = (v: number, k: StatName) => h('td', { class: v ? (goodNews(k, v) ? 'up' : 'down') : 'zero' }, v ? signed(v) : '·');
    const head = (first: string) => h('tr', null, h('th', null, first), (['bags', 'spirit', 'heat'] as StatName[]).map((k) => h('th', { title: k }, art(k))));
    const night = r.night;
    const flown = night.delivered.length + night.missed.length + night.stolen.length;
    sheet = h(
      'div',
      { class: 'sx-scrim', onclick: (e: Event) => e.target === e.currentTarget && closeDetails() },
      h(
        'section',
        { class: 'sx-sheet', role: 'dialog', 'aria-label': 'Details' },
        h('header', null, h('h2', null, `Christmas ${r.year}`), round('close', 'Close (Esc)', closeDetails)),
        h(
          'div',
          { class: 'scroll' },
          h('p', null, r.blurb),
          h('p', { class: 'fine' }, `${night.delivered.length} of ${flown} drops landed, ${night.stolen.length} stolen, ${plural(night.ufosDowned, 'saucer')} down, ${plural(night.hitsTaken, 'hit')} taken. Score ${fmt(r.score)} of ${fmt(r.potential)}.`),
          h('table', null, head('The year'), r.ledger.map((l) => h('tr', null, h('td', null, l.label), n(l.bags, 'bags'), n(l.spirit, 'spirit'), n(l.heat, 'heat')))),
          h(
            'table',
            null,
            head('The letters'),
            r.outcomes.map((o) => h('tr', { class: o.kind }, h('td', null, h('b', null, handle(o.from)), h('small', null, `${KIND[o.kind]}${o.disguised ? ' · liar' : ''}`)), n(o.bags, 'bags'), n(o.spirit, 'spirit'), n(o.heat, 'heat'))),
          ),
        ),
      ),
    );
    el.append(sheet);
  }

  root.addEventListener('pointerdown', (e) => {
    if (!doneAt && !(e.target as HTMLElement).closest('button')) skip();
  });

  return {
    el,
    update(_c: Change) {},
    key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      if (sheet) {
        if (e.key === 'Escape' || e.key.toLowerCase() === 'd' || e.key === 'Enter') closeDetails();
        return e.key !== 'Tab' && !e.key.startsWith('Arrow') && !e.key.startsWith('Page');
      }
      if (!doneAt) {
        if (['Shift', 'Tab', 'Control', 'Alt', 'Meta'].includes(e.key)) return false;
        skip();
        return true;
      }
      if (onFocusedButton(e)) return false;
      if (e.key === 'Enter' && !e.repeat) return next(), true;
      if (e.key.toLowerCase() === 'd') return openDetails(), true;
      return false;
    },
    destroy() {
      window.removeEventListener('resize', refit);
      time.clear();
    },
  };
}
