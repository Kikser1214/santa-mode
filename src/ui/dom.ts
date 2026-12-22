/** Tiny DOM helpers for the game shell. No framework. */
import type { GiftCategory } from '../core/types';
import type { EffectLine } from '../sim';

export type Kid = Node | string | number | null | undefined | false | Kid[];
type Attrs = Record<string, unknown> | null | undefined;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (k === 'html') el.innerHTML = String(v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  append(el, kids);
  return el;
}

export function append(el: Node, kids: Kid[]) {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else if (k instanceof Node) el.appendChild(k);
    else el.appendChild(document.createTextNode(String(k)));
  }
}

export function clear(el: Element) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

/** Inline SVG glyphs, drawn in code. */
const PATHS: Record<string, string> = {
  bags: '<path d="M9 3.5h6l-1.6 3h-2.8z" fill="currentColor"/><path d="M8.2 7.5h7.6c3.3 2.4 5.2 6 5.2 9.2 0 2.6-2 4.3-4.6 4.3H7.6C5 21 3 19.3 3 16.7c0-3.2 1.9-6.8 5.2-9.2z" fill="currentColor" opacity=".9"/><text x="12" y="18.4" text-anchor="middle" font-size="8.5" font-weight="800" fill="#0b1430" font-family="Arial">$</text>',
  spirit: '<path d="M12 2l2.3 6.6L21 9.3l-5.3 4.3L17.6 21 12 17l-5.6 4 1.9-7.4L3 9.3l6.7-.7z" fill="currentColor"/>',
  heat: '<path d="M12.5 2c.6 3.4 4.8 5.6 4.8 10.6A5.6 5.6 0 0 1 11.7 18 5.2 5.2 0 0 1 6.5 12.8c0-2.4 1.2-3.9 2.3-5 .2 1.7 1 2.8 2.2 3.2-.6-3.6.3-6.6 1.5-9z" fill="currentColor"/><path d="M12 22c-2.6 0-4.4-1.7-4.4-3.8h8.8C16.4 20.3 14.6 22 12 22z" fill="currentColor" opacity=".6"/>',
  morale: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="10" r="1.3" fill="currentColor"/><circle cx="15" cy="10" r="1.3" fill="currentColor"/><path d="M8 14.5c1 1.6 2.4 2.3 4 2.3s3-.7 4-2.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  focus: '<path d="M12 2l5 10-5 10-5-10z" fill="currentColor"/>',
  staff: '<circle cx="9" cy="8" r="3.4" fill="currentColor"/><path d="M2.5 20c.6-3.8 3.2-6 6.5-6s5.9 2.2 6.5 6z" fill="currentColor"/><path d="M15.5 4.4a3.3 3.3 0 1 1 0 6.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M17.3 14.3c2.4.6 3.8 2.6 4.2 5.7" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  workshop: '<path d="M3 21V10l5 3V10l5 3V10l5 3V5h3v16z" fill="currentColor"/>',
  buildings: '<path d="M3 21V9l9-6 9 6v12h-6v-6H9v6z" fill="currentColor"/>',
  sleigh: '<path d="M3 8h3l2 7h9.5c1.3 0 2.3-1 2.5-2.2L21 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 18.5h16.5c1.5 0 2.8-1 3.2-2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8 10h11v4H9z" fill="currentColor"/>',
  jobs: '<rect x="3" y="7" width="18" height="13" rx="2" fill="currentColor"/><path d="M9 7V5h6v2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="3" y="11.5" width="18" height="1.6" fill="#0b1430" opacity=".6"/>',
  forecast: '<path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5z" fill="currentColor"/><path d="M8 21h2M12 21h2M16 21h1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  office: '<rect x="4" y="3" width="16" height="18" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  warn: '<path d="M12 3l10 18H2z" fill="currentColor"/><path d="M12 10v5" stroke="#3a0a10" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="18" r="1.2" fill="#3a0a10"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>',
  reindeer: '<path d="M7 3v4l-3 1M7 5l2-2M17 3v4l3 1M17 5l-2-2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M8 8h8l-1 5c-.4 2-1.4 3-3 3s-2.6-1-3-3z" fill="currentColor"/><circle cx="12" cy="17" r="2.2" fill="#ff4d5a"/>',
  clock: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3.5 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  ufo: '<ellipse cx="12" cy="13" rx="10" ry="3.6" fill="currentColor"/><path d="M7 12a5 5 0 0 1 10 0" fill="currentColor" opacity=".7"/>',
  gift: '<rect x="3" y="9" width="18" height="12" rx="1" fill="currentColor"/><rect x="2" y="6.5" width="20" height="4" rx="1" fill="currentColor"/><rect x="11" y="6.5" width="2" height="14.5" fill="#0b1430" opacity=".55"/><path d="M12 6.5C10 2.5 6.5 3.5 7.5 5.5S12 6.5 12 6.5zM12 6.5c2-4 5.5-3 4.5-1S12 6.5 12 6.5z" fill="none" stroke="currentColor" stroke-width="1.6"/>',
};

export function glyph(name: string, cls = ''): HTMLElement {
  const s = h('span', { class: `g ${cls}` });
  s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[name] ?? ''}</svg>`;
  return s;
}

export const CAT_COLORS: Record<GiftCategory, string> = {
  toys: '#ff6b5a',
  tech: '#3df2ff',
  luxury: '#f2b441',
  copium: '#c79bff',
  contraband: '#ff3d81',
  miracles: '#7dff9a',
};

export function fmt(n: number) {
  const r = Math.round(n);
  return r.toLocaleString('en-US');
}
export function signed(n: number, digits = 0) {
  const v = digits ? Math.round(n * 10 ** digits) / 10 ** digits : Math.round(n);
  if (v > 0) return `+${v.toLocaleString('en-US')}`;
  if (v < 0) return `−${Math.abs(v).toLocaleString('en-US')}`;
  return '±0';
}

/** Whether an effect line is good news for the player. */
export function effectTone(e: EffectLine): 'pos' | 'neg' | 'heatup' | '' {
  if (e.delta === 0) return '';
  if (e.stat === 'heat') return e.delta < 0 ? 'pos' : 'heatup';
  if (/saves/i.test(e.text)) return 'pos';
  if (/ufo|saucer|drone|raid|cannon/i.test(e.text)) return e.delta > 0 ? 'neg' : 'pos';
  return e.delta > 0 ? 'pos' : 'neg';
}

export function effectChips(effects: EffectLine[]) {
  return effects.map((e) => h('span', { class: `chip fx ${effectTone(e)}` }, e.text));
}

export function costChips(c: { focus: number; bags: number; spirit: number }) {
  const out: HTMLElement[] = [];
  if (c.focus) out.push(h('span', { class: 'chip cost focus', title: 'Focus' }, h('i', { class: 'diamond' }), String(c.focus)));
  if (c.bags) out.push(h('span', { class: 'chip cost', title: 'Bags' }, glyph('bags'), fmt(c.bags)));
  if (c.spirit) out.push(h('span', { class: 'chip cost', title: 'Spirit' }, glyph('spirit'), fmt(c.spirit)));
  if (!out.length) out.push(h('span', { class: 'chip cost' }, 'Free'));
  return out;
}

/** Seeded shuffle for display order (headlines), so screenshots are stable. */
export function shuffled<T>(arr: readonly T[], seed: number): T[] {
  const a = arr.slice();
  let x = (seed ^ 0x9e3779b9) >>> 0 || 1;
  for (let i = a.length - 1; i > 0; i--) {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Paper grain and stamp grunge, generated once as data URLs. */
export function installTextures(root: HTMLElement) {
  const grain = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const g = c.getContext('2d')!;
    const img = g.createImageData(160, 160);
    let x = 12345;
    for (let i = 0; i < img.data.length; i += 4) {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      const v = (x >> 16) & 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v > 128 ? 255 : 60;
      img.data[i + 3] = (v % 24) + 2;
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL();
  })();
  const grunge = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 180;
    const g = c.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, 180, 180);
    let x = 777;
    const rnd = () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 520; i++) {
      g.globalAlpha = 0.25 + rnd() * 0.7;
      g.beginPath();
      g.arc(rnd() * 180, rnd() * 180, rnd() * rnd() * 3.2 + 0.3, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 9; i++) {
      g.globalAlpha = 0.18;
      g.lineWidth = 1 + rnd() * 2;
      g.beginPath();
      g.moveTo(rnd() * 180, rnd() * 180);
      g.lineTo(rnd() * 180, rnd() * 180);
      g.stroke();
    }
    return c.toDataURL();
  })();
  root.style.setProperty('--grain', `url(${grain})`);
  root.style.setProperty('--grunge', `url(${grunge})`);
}
