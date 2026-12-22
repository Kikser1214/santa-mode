/** A visitor's offer: a speech bubble with two big answers. */
import * as sim from '../sim';
import type { GameState, PendingEvent } from '../sim';
import type { Ctx } from './ctx';
import { effectTone, h } from './dom';
import { nope } from './simple';

/** The first two sentences. Good enough for "3 a.m." because a new sentence starts with a capital. */
function twoSentences(text: string) {
  const parts = text.match(/.+?[.!?]+["”']?(?=\s+["“'A-Z0-9]|$)/g);
  return parts && parts.length > 2 ? parts.slice(0, 2).join('').trim() : text;
}

/** "50% chance: -6 Heat; otherwise +20 Heat" becomes two chips. */
function chips(text: string, tone: string): [string, string][] {
  const m = /^(\d+)% chance: (.+); otherwise (.+)$/.exec(text);
  if (!m) return [[text, tone]];
  const odds = Number(m[1]);
  return [
    [`${odds}%: ${m[2]}`, 'up'],
    [`${100 - odds}%: ${m[3]}`, 'down'],
  ];
}

/**
 * Mount `el` in any positioned, full-size layer over the town: it places itself in the lower part
 * of the screen with its tail pointing up at the visitor (set `el.dataset.tail = 'down' | 'none'` to
 * change that). `onChoose` is only called for a choice that is possible.
 */
export function visitorCard(pending: PendingEvent, onChoose: (i: 0 | 1) => void): { el: HTMLElement; key(e: KeyboardEvent): boolean } {
  let done = false;
  const buttons = pending.choices.map((c, i) => {
    const fx = c.effects.flatMap((e) => chips(e.text, effectTone(e) === 'pos' ? 'up' : effectTone(e) ? 'down' : ''));
    const b = h(
      'button',
      { class: `sx-btn answer ${i ? 'pale' : 'gold'} ${c.enabled ? '' : 'off'}`, type: 'button', title: c.description },
      h('span', { class: 'tx' }, h('span', { class: 'lb' }, c.label), h('span', { class: 'fx' }, !c.enabled && c.reason ? h('i', { class: 'down' }, c.reason) : fx.length ? fx.map(([t, tone]) => h('i', { class: tone }, t)) : h('i', null, 'nothing happens'))),
      h('span', { class: 'sx-key' }, String(i + 1)),
    );
    b.addEventListener('click', () => choose(i as 0 | 1));
    return b;
  });
  const el = h('section', { class: 'sx sx-visitor', role: 'dialog', 'aria-label': pending.title }, h('h2', null, pending.title), h('p', null, twoSentences(pending.text)), h('div', { class: 'answers' }, buttons));

  function choose(i: 0 | 1) {
    if (done) return;
    if (!pending.choices[i].enabled) return nope(buttons[i]);
    done = true;
    buttons[i].classList.add('hit');
    onChoose(i);
  }

  return {
    el,
    key(e) {
      if (e.key !== '1' && e.key !== '2') return false;
      if (!e.repeat) choose(e.key === '1' ? 0 : 1);
      return true;
    },
  };
}

/** The same card as a modal over the old month-by-month planning screen. */
export function eventModal(ctx: Ctx, _s: GameState, ev: PendingEvent) {
  const card = visitorCard(ev, (i) => ctx.act((st) => sim.resolveEvent(st, i), { kind: 'event', label: `${ev.title}: ${ev.choices[i].label}`, sfx: 'stamp-naughty' }));
  return {
    el: h('div', { class: 'sx-scrim' }, card.el),
    key(e: KeyboardEvent) {
      card.key(e);
      return true; // modal swallows other keys
    },
  };
}
