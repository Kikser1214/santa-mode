/**
 * Shared bits for the simple screens (title, letters, briefing, reckoning, endings, visitors):
 * chunky art drawn in code, big buttons, stamps, shake, confetti, count-ups. Styles: simple.css.
 */
import './simple.css';
import { artSvg, INK, type ArtName } from './art';
import { h, type Kid } from './dom';

export { HAT, type ArtName } from './art';

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------------ art

export function art(name: ArtName, cls = ''): HTMLElement {
  return h('span', { class: `sx-i ${cls}`, 'aria-hidden': 'true', html: artSvg(name) });
}

const BOX = ['#e0283d', '#35b86b', '#f6c35a', '#4fb7f2', '#ff5a9a'];
const ROWS = [5, 5, 4, 3, 2];

/** The sleigh with everything stamped so far piled up in it. */
export function sleighArt(load: ('gift' | 'coal')[], popLast = false): string {
  let k = 0;
  let pile = '';
  ROWS.forEach((n, r) => {
    for (let i = 0; i < n && k < load.length; i++, k++) {
      const x = 124 - (n * 21) / 2 + i * 21;
      const y = 70 - r * 20;
      const pop = popLast && k === load.length - 1 ? ' class="pop"' : '';
      pile +=
        load[k] === 'coal'
          ? `<g${pop}><path d="M${x + 1} ${y + 13}l4-10 8-3 7 6-1 11-9 4-8-3z" fill="#39425f" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></g>`
          : `<g${pop}><rect x="${x}" y="${y}" width="20" height="20" rx="3" fill="${BOX[(k * 3 + r) % BOX.length]}" stroke="${INK}" stroke-width="3"/><path d="M${x + 10} ${y + 1.5}v17" stroke="#fff3d0" stroke-width="4"/></g>`;
    }
  });
  return `<svg viewBox="0 0 240 180" aria-hidden="true">${pile}<g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round"><path d="M70 130v26M170 130v26M20 160h176c18 0 28-9 28-24" fill="none" stroke-width="15"/><path d="M70 130v26M170 130v26M20 160h176c18 0 28-9 28-24" fill="none" stroke="#f6c35a" stroke-width="7"/><path d="M30 78c-8 34 10 58 46 58h96c30 0 42-24 42-74l-22-4c-2 26-10 38-30 38H82c-18 0-22-10-20-26 2-20-26-18-32 8z" fill="#e0283d" stroke-width="5"/><path d="M36 82c0 24 12 40 40 40h96" fill="none" stroke="#ff7a88" stroke-width="6"/><path d="M190 60l26 5" stroke="#fff" stroke-width="10"/></g></svg>`;
}

/** An oil drum with a fire in it. Coal letters go here. */
export const FIRE = `<svg viewBox="0 0 160 200" aria-hidden="true"><g class="flame"><path d="M84 8c6 28 42 44 42 84 0 26-20 42-46 42S32 116 32 90c0-24 14-34 22-48 4 14 10 22 20 24-6-24 0-44 10-58z" fill="#ff5a3d" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M82 62c4 16 22 24 22 42 0 16-10 26-24 26s-24-10-24-24c0-12 8-18 12-26 4 6 6 10 10 10-2-10 0-20 4-28z" fill="#ffd05a"/></g><g stroke="${INK}" stroke-width="5" stroke-linejoin="round"><path d="M24 104h112l-6 86H30z" fill="#46527a"/><path d="M20 98h120v14H20zM27 144h106v10H27z" fill="#6d7a9e"/></g><circle cx="56" cy="128" r="5" fill="#ff8a3d"/><circle cx="80" cy="128" r="5" fill="#ffd05a"/><circle cx="104" cy="128" r="5" fill="#ff8a3d"/></svg>`;

export const BIN = `<svg viewBox="0 0 130 150" aria-hidden="true"><g stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M22 44h86l-9 98H31z" fill="#8fa3c8"/><path d="M48 62l3 62M65 62v62M82 62l-3 62" fill="none"/><g class="lid"><rect x="12" y="28" width="106" height="18" rx="9" fill="#b9c8e4"/><path d="M50 28c0-16 30-16 30 0" fill="none"/></g></g></svg>`;

// ------------------------------------------------------------------ pieces

export interface BtnOpts {
  cls?: string;
  icon?: ArtName;
  label: Kid;
  sub?: Kid;
  key?: string;
  title?: string;
  onclick: (e: MouseEvent) => void;
}

/** The one button of this game: thick, with an edge you can push in. */
export function big(o: BtnOpts): HTMLButtonElement {
  const b = h(
    'button',
    { class: `sx-btn ${o.cls ?? ''}`, type: 'button', title: o.title },
    o.icon ? art(o.icon) : null,
    h('span', { class: 'tx' }, h('span', { class: 'lb' }, o.label), o.sub !== undefined && o.sub !== null ? h('span', { class: 'sb' }, o.sub) : null),
    o.key ? h('span', { class: 'sx-key' }, o.key) : null,
  );
  b.addEventListener('click', (e) => {
    if (e.detail) b.blur(); // keep Space and Enter for the game after a mouse click
    o.onclick(e);
  });
  return b;
}

export function link(label: Kid, onclick: () => void, key?: string): HTMLButtonElement {
  const b = h('button', { class: 'sx-link', type: 'button' }, h('span', null, label), key ? h('span', { class: 'sx-key' }, key) : null);
  b.addEventListener('click', (e) => {
    if (e.detail) b.blur();
    onclick();
  });
  return b;
}

export function round(icon: ArtName, label: string, onclick: () => void, cls = ''): HTMLButtonElement {
  const b = h('button', { class: `sx-round ${cls}`, type: 'button', title: label, 'aria-label': label }, art(icon));
  b.addEventListener('click', (e) => {
    if (e.detail) b.blur();
    onclick();
  });
  return b;
}

export type StampTone = 'green' | 'red' | 'ink' | 'grey' | 'gold';

export function stamp(text: string, tone: StampTone, cls = '') {
  return h('div', { class: `sx-stamp ${tone} ${cls}` }, h('span', null, text));
}

export type StatName = 'bags' | 'spirit' | 'heat';
const STAT_LABEL: Record<StatName, string> = { bags: '', spirit: 'Spirit', heat: 'Heat' };

/** Bags are written as "$" on screen, like everywhere in the town. */
export const unit = (stat: StatName) => (stat === 'bags' ? '$' : '');

/** "+6 Spirit" or "+$90" as a dark pill with its icon. */
export function payChip(stat: StatName, n: number, cls = '') {
  return h('span', { class: `sx-pay ${stat} ${cls}` }, art(stat), h('b', null, `${n > 0 ? '+' : n < 0 ? '−' : ''}${unit(stat)}${Math.abs(Math.round(n)).toLocaleString('en-US')}`), STAT_LABEL[stat]);
}

/** Break long handles at their underscores instead of overflowing. */
export function handle(name: string): Kid {
  const parts = name.split(/(?<=[_\-.])/);
  return parts.map((p, i) => [i ? h('wbr') : null, p]);
}

/** True when the key event should be left to a focused button (keyboard and switch users). */
export function onFocusedButton(e: KeyboardEvent) {
  return (e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLButtonElement;
}

// ------------------------------------------------------------------ motion

export function shake(el: HTMLElement, power = 1) {
  if (reduced()) return;
  const p = 7 * power;
  el.animate(
    [
      { transform: 'translate(0,0)' },
      { transform: `translate(${-p}px,${p * 0.7}px) rotate(${-0.25 * power}deg)` },
      { transform: `translate(${p * 0.8}px,${-p * 0.5}px) rotate(${0.2 * power}deg)` },
      { transform: `translate(${-p * 0.45}px,${p * 0.3}px)` },
      { transform: `translate(${p * 0.2}px,0)` },
      { transform: 'translate(0,0)' },
    ],
    { duration: 260, easing: 'linear' },
  );
}

/** A "no" wobble for a button that cannot be pressed. */
export function nope(el: HTMLElement) {
  if (reduced()) return;
  el.animate([{ translate: '0' }, { translate: '-9px' }, { translate: '8px' }, { translate: '-5px' }, { translate: '3px' }, { translate: '0' }], { duration: 300 });
}

export function bump(el: HTMLElement, scale = 1.35) {
  if (reduced()) return;
  el.animate([{ scale: '1' }, { scale: String(scale) }, { scale: '1' }], { duration: 300, easing: 'cubic-bezier(.3,1.6,.5,1)' });
}

const PARTY = ['#e0283d', '#f6c35a', '#35e07a', '#5fe9f7', '#fff6e6'];

/** Paper confetti from a point inside `host` (host must be positioned). */
export function burst(host: HTMLElement, x: number, y: number, opts: { n?: number; colors?: string[]; power?: number } = {}) {
  if (reduced()) return;
  const { n = 16, colors = PARTY, power = 1 } = opts;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (i % 3) * 0.4;
    const d = (90 + ((i * 53) % 90)) * power;
    const c = h('i', { class: 'sx-bit', style: `left:${x}px;top:${y}px;background:${colors[i % colors.length]};width:${7 + (i % 3) * 4}px;height:${6 + (i % 2) * 5}px` });
    host.append(c);
    const dx = Math.cos(a) * d;
    const dy = Math.sin(a) * d * 0.8;
    c.animate(
      [
        { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
        { transform: `translate(${dx}px,${dy - 30}px) rotate(${200 + i * 40}deg)`, opacity: 1, offset: 0.45, easing: 'ease-in' },
        { transform: `translate(${dx * 1.25}px,${dy + 120 * power}px) rotate(${420 + i * 60}deg)`, opacity: 0 },
      ],
      { duration: 760 + (i % 4) * 90, easing: 'cubic-bezier(.1,.8,.4,1)', fill: 'forwards' },
    ).onfinish = () => c.remove();
  }
}

/** Count a number up. Returns a function that jumps to the end. */
export function countUp(el: HTMLElement, to: number, ms: number, show: (v: number) => string): () => void {
  let raf = 0;
  const end = () => {
    cancelAnimationFrame(raf);
    el.textContent = show(to);
  };
  if (reduced() || !to) {
    end();
    return end;
  }
  const t0 = performance.now();
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / ms);
    el.textContent = show(Math.round(to * (1 - (1 - k) ** 3)));
    if (k < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return end;
}

/** Timers that die with the screen. */
export function clock() {
  const ids = new Set<number>();
  return {
    after(ms: number, fn: () => void) {
      const id = window.setTimeout(() => {
        ids.delete(id);
        fn();
      }, ms);
      ids.add(id);
    },
    clear() {
      ids.forEach((i) => clearTimeout(i));
      ids.clear();
    },
  };
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
