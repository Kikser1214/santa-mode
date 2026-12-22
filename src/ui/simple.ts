/**
 * Shared bits for the simple screens (title, letters, briefing, reckoning, endings, visitors):
 * chunky art drawn in code, big buttons, stamps, shake, confetti, count-ups. Styles: simple.css.
 */
import './simple.css';
import { h, type Kid } from './dom';

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------------ art

const INK = '#0a1026';
const O = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

/** 64x64 icons with a thick outline. */
const ART = {
  gift: `<g ${O}><rect x="10" y="29" width="44" height="28" rx="4" fill="#e0283d"/><rect x="26" y="29" width="12" height="28" fill="#f6c35a"/><rect x="6" y="18" width="52" height="13" rx="4" fill="#ff4a5c"/><rect x="26" y="18" width="12" height="13" fill="#ffd97a"/><path d="M32 18C22 18 14 14 17 8c3-5 12-1 15 10zM32 18c10 0 18-4 15-10-3-5-12-1-15 10z" fill="#f6c35a"/></g>`,
  coal: `<g ${O}><path d="M12 40l6-17 14-9 15 5 8 16-5 15-16 6-16-4z" fill="#39425f"/><path d="M18 23l12 9 17-13M30 32l-2 21M30 32l25 3" fill="none"/></g><path d="M22 24l9-6 8 3-9 7z" fill="#6d7a9e"/><circle cx="22" cy="43" r="3" fill="#ff8a3d"/><circle cx="42" cy="45" r="3.4" fill="#ffb14d"/>`,
  skip: `<g ${O}><path d="M15 21h34l-4 35H19z" fill="#8fa3c8"/><rect x="10" y="13" width="44" height="9" rx="4" fill="#b9c8e4"/><path d="M26 13c0-6 12-6 12 0" fill="none"/><path d="M26 29l1 20M38 29l-1 20" fill="none"/></g>`,
  nose: `<g ${O}><path d="M32 7c-3 15-18 24-18 36 0 9 9 11 14 7 2 3 6 3 8 0 5 4 14 2 14-7C50 31 35 22 32 7z" fill="#ffb08a"/></g><ellipse cx="25" cy="44" rx="4" ry="2.8" fill="${INK}"/><ellipse cx="39" cy="44" rx="4" ry="2.8" fill="${INK}"/><path d="M29 20c-2 6-6 10-8 15" stroke="#ffe0cf" stroke-width="3.4" stroke-linecap="round" fill="none"/>`,
  letter: `<g ${O}><rect x="6" y="14" width="52" height="37" rx="5" fill="#f7eed9"/><path d="M8 17l24 19 24-19" fill="none"/></g><circle cx="32" cy="38" r="6" fill="#e0283d" stroke="${INK}" stroke-width="2.6"/>`,
  sleigh: `<g ${O}><path d="M9 24c-3 14 3 22 13 22h24c8 0 12-8 12-24l-7-1c-1 8-4 11-10 11H25c-6 0-7-4-7-9 0-6-8-6-9 1z" fill="#e0283d"/></g><path d="M7 55h42c6 0 9-3 9-7M20 46v8M42 46v8" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M7 55h42c6 0 9-3 9-7M20 46v8M42 46v8" fill="none" stroke="#f6c35a" stroke-width="3.4" stroke-linecap="round"/>`,
  bags: `<g ${O}><path d="M24 19h16c11 8 16 18 16 27 0 8-6 12-13 12H21C14 58 8 54 8 46c0-9 5-19 16-27z" fill="#f6c35a"/><path d="M23 7h18l-5 11h-8z" fill="#ffd97a"/><path d="M22 19h20" /></g><text x="32" y="50" text-anchor="middle" font-size="27" font-weight="900" fill="${INK}" font-family="Arial Black,Arial">$</text>`,
  spirit: `<path d="M32 5l8 18 20 2-15 13 4 20-17-10-17 10 4-20L4 25l20-2z" fill="#5fe9f7" ${O}/><path d="M31 15l-5 11-11 2" fill="none" stroke="#e6fdff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  heat: `<path d="M34 4c2 12 16 18 16 34 0 12-8 21-18 21S13 51 13 39c0-9 5-14 9-19 1 5 3 9 7 10-2-11 0-19 5-26z" fill="#ff5a3d" ${O}/><path d="M33 31c1 6 8 9 8 16 0 5-4 9-9 9s-9-4-9-9c0-5 3-7 5-10 1 2 2 4 4 4-1-4-1-7 1-10z" fill="#ffd05a"/>`,
  house: `<g ${O}><path d="M43 12h8v12h-8z" fill="#b5485a"/><path d="M12 30h40v27H12z" fill="#3d5aa8"/><path d="M5 33L32 9l27 24-5 4-22-19-22 19z" fill="#f4f8ff"/><rect x="18" y="38" width="12" height="10" fill="#ffd05a"/><path d="M37 57V40h10v17z" fill="#e0283d"/></g>`,
  sun: `<g ${O}><path d="M13 44a19 19 0 0 1 38 0z" fill="#ffc53d"/><path d="M4 45h56M12 54h40" fill="none"/><path d="M32 8v9M9 20l7 6M55 20l-7 6" stroke-width="4" fill="none" stroke="#f2b441"/></g>`,
  ufo: `<g ${O}><path d="M19 29a13 13 0 0 1 26 0z" fill="#b9f7ff"/><ellipse cx="32" cy="34" rx="28" ry="10" fill="#7dff5a"/></g><circle cx="16" cy="35" r="2.6" fill="${INK}"/><circle cx="32" cy="38" r="2.6" fill="${INK}"/><circle cx="48" cy="35" r="2.6" fill="${INK}"/><path d="M24 48l-4 9M32 49v10M40 48l4 9" stroke="#7dff5a" stroke-width="3.4" stroke-linecap="round"/>`,
  cannon: `<g ${O}><path d="M12 34L42 13l9 13-30 21z" fill="#6d7a9e"/><circle cx="20" cy="47" r="11" fill="#b5485a"/><circle cx="20" cy="47" r="3" fill="${INK}"/><circle cx="54" cy="12" r="7" fill="#f4f8ff"/></g>`,
  drone: `<g ${O}><path d="M23 29L10 56h44L41 29z" fill="#ffe28a" stroke="none" opacity=".75"/><path d="M12 17h40" stroke-width="5"/><rect x="21" y="14" width="22" height="15" rx="6" fill="#46527a"/><ellipse cx="12" cy="13" rx="9" ry="3.4" fill="#b9c8e4"/><ellipse cx="52" cy="13" rx="9" ry="3.4" fill="#b9c8e4"/></g><circle cx="32" cy="22" r="3.6" fill="#ff4d5a"/>`,
  trophy: `<g ${O}><path d="M17 9h30v14c0 11-6 18-15 18S17 34 17 23z" fill="#f6c35a"/><path d="M17 14H7c0 11 4 16 12 17M47 14h10c0 11-4 16-12 17" fill="none"/><path d="M28 41h8v8h-8zM19 49h26v8H19z" fill="#d99a2b"/></g>`,
  gear: `<path d="M27 6h10l2 8 5 2 7-4 7 7-4 7 2 5 8 2v10l-8 2-2 5 4 7-7 7-7-4-5 2-2 8H27l-2-8-5-2-7 4-7-7 4-7-2-5-8-2V33l8-2 2-5-4-7 7-7 7 4 5-2z" transform="translate(4 1) scale(.87)" fill="#b9c8e4" ${O}/><circle cx="32" cy="33" r="8" fill="#26335f" ${O}/>`,
  undo: `<path d="M24 12L10 25l14 13M11 25h25c10 0 17 6 17 15s-7 14-17 14h-9" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
  menu: `<path d="M13 18h38M13 32h38M13 46h38" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>`,
  pause: `<path d="M22 14v36M42 14v36" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round"/>`,
  help: `<path d="M20 23c0-8 5-13 12-13s13 5 13 12c0 9-12 10-12 19" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="33" cy="54" r="5.6" fill="currentColor"/>`,
  close: `<path d="M16 16l32 32M48 16L16 48" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>`,
  angel: `<ellipse cx="32" cy="9" rx="14" ry="4.6" fill="none" stroke="#d99a2b" stroke-width="4"/><circle cx="32" cy="36" r="20" fill="#ffd3b0" ${O}/><path d="M22 34q3-4 6 0M36 34q3-4 6 0M24 44q8 7 16 0" fill="none" ${O}/><circle cx="19" cy="42" r="3" fill="#ff9d9d"/><circle cx="45" cy="42" r="3" fill="#ff9d9d"/>`,
  devil: `<g ${O}><path d="M15 26C8 20 8 10 11 5c3 6 8 9 14 11zM49 26c7-6 7-16 4-21-3 6-8 9-14 11z" fill="#ffd05a"/><circle cx="32" cy="36" r="20" fill="#ff5a6b"/><path d="M20 29l9 5M44 29l-9 5M23 45q9 7 18-2" fill="none"/></g><circle cx="26" cy="37" r="2.6" fill="${INK}"/><circle cx="38" cy="37" r="2.6" fill="${INK}"/>`,
} as const;

export type ArtName = keyof typeof ART;

export function art(name: ArtName, cls = ''): HTMLElement {
  return h('span', { class: `sx-i ${cls}`, 'aria-hidden': 'true', html: `<svg viewBox="0 0 64 64">${ART[name]}</svg>` });
}

/** Santa's hat, for the wordmark. */
export const HAT = `<svg viewBox="0 0 120 96" aria-hidden="true"><g stroke="${INK}" stroke-width="5" stroke-linejoin="round"><path d="M18 74C22 34 46 8 80 12c16 2 24 14 22 34L88 42c-2-8-8-10-12-6 8 12 12 26 12 40z" fill="#e0283d"/><rect x="8" y="68" width="90" height="22" rx="11" fill="#fff"/><circle cx="99" cy="52" r="12" fill="#fff"/></g><path d="M30 60c4-20 16-34 34-38" fill="none" stroke="#ff7a88" stroke-width="6" stroke-linecap="round"/></svg>`;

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
