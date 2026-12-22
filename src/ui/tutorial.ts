/** A short, skippable first-month walkthrough: four pointers. */
import { h } from './dom';

const KEY = 'santa-mode:tutorial-done';

const STEPS: { sel: string; title: string; text: string; side: 'below' | 'right' | 'left' }[] = [
  { sel: '.stats-cells', side: 'below', title: 'Three numbers run your life', text: 'Bags pay the elves. Spirit is Christmas magic, and it fuels the sleigh. Heat is the law: at 100, Santa is indicted. Green and red chips show every change.' },
  { sel: '.dept', side: 'right', title: 'Departments', text: 'Hire, build, take side jobs, buy reindeer. Most actions cost one Focus, and you only get three a month. Greyed rows tell you why they are locked. Keys 1 to 7 switch tabs.' },
  { sel: '[data-tab=forecast]', side: 'right', title: 'December is fog', text: 'The letters only arrive in December. Quants and the Mailroom sharpen the forecast so you stock the right gifts. Whatever you do not make, you rush at triple the price.' },
  { sel: '.end-month', side: 'left', title: 'Close the month', text: 'Wages get paid, the line produces, Heat cools a little, and sometimes a memo lands on your desk. Two red month-ends in a row and the elves walk out. Press Enter.' },
];

export function tutorialDone() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
}

export function runTutorial(root: HTMLElement, onDone: () => void) {
  let i = 0;
  const block = h('div', { class: 'tut-block' });
  const hole = h('div', { class: 'tut-hole' });
  const card = h('div', { class: 'paper tut-card' });
  root.append(block, hole, card);
  const finish = () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* ignore */
    }
    block.remove();
    hole.remove();
    card.remove();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', place);
    onDone();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') finish();
    else if (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ') next();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const next = () => {
    i++;
    if (i >= STEPS.length) finish();
    else show();
  };
  function place() {
    const st = STEPS[i];
    const t = root.querySelector(st.sel) as HTMLElement | null;
    const rr = root.getBoundingClientRect();
    const r = t ? t.getBoundingClientRect() : new DOMRect(rr.width / 2 - 100, rr.height / 2 - 40, 200, 80);
    const pad = 6;
    Object.assign(hole.style, { left: `${r.left - rr.left - pad}px`, top: `${r.top - rr.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    const cw = 320;
    let x = 0;
    let y = 0;
    if (st.side === 'below') {
      x = r.left - rr.left;
      y = r.bottom - rr.top + 16;
    } else if (st.side === 'right') {
      x = r.right - rr.left + 18;
      y = Math.max(80, r.top - rr.top);
    } else {
      x = r.left - rr.left - cw - 18;
      y = r.bottom - rr.top + 16;
    }
    x = Math.max(12, Math.min(rr.width - cw - 12, x));
    y = Math.max(12, Math.min(rr.height - 220, y));
    Object.assign(card.style, { left: `${x}px`, top: `${y}px` });
  }
  function show() {
    const st = STEPS[i];
    card.innerHTML = '';
    card.style.animation = 'none';
    void card.offsetWidth;
    card.style.animation = '';
    card.append(
      h('div', { class: 'n' }, `ORIENTATION ${i + 1} / ${STEPS.length}`),
      h('h4', null, st.title),
      h('p', null, st.text),
      h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: finish }, 'Skip'), h('button', { class: 'btn primary', onclick: next }, i === STEPS.length - 1 ? 'Got it' : 'Next', h('span', { class: 'kbd' }, '⏎'))),
    );
    place();
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', place);
  show();
  return { cancel: finish };
}
