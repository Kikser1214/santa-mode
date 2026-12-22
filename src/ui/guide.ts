/**
 * "How to play": a picture book. One picture from the real game per page, tags that point at the
 * things, two short lines. Opened from the title and from the pause menu, never by itself.
 * Every number here was checked against src/sim: change it there, change it here.
 * Pictures: public/guide/<name>.webp (1200x675) and <name>-t.webp (750x840, phones held upright).
 */
import './guide.css';
import { h } from './dom';
import { big, reduced, round } from './simple';

/** Which side of the thing the tag stands on. */
type Side = 'up' | 'down' | 'left' | 'right';
/** Where the tip of the tag points, in percent of the picture. */
type Spot = [x: number, y: number, side: Side];

interface Tag {
  name: string;
  text?: string;
  wide: Spot;
  tall: Spot;
  tone?: 'red' | 'green' | 'blue' | 'gold';
}

interface Page {
  pic: string;
  alt: string;
  head: string;
  lines: [string, string];
  tags: Tag[];
}

const touch = () => matchMedia('(pointer: coarse)').matches;

const pages = (): Page[] => [
  {
    pic: 'year',
    alt: 'Four pictures: the town, a letter, the sleigh over the city, a grade.',
    head: 'One year, one big night',
    lines: ['Stand on a glowing pad, pay, and a building pops up.', 'Survive five Christmases and you win.'],
    tags: [
      { name: '1. Build', text: 'Jan to Nov', wide: [3, 6, 'right'], tall: [3, 5, 'right'] },
      { name: '2. Letters', text: 'December', wide: [75.4, 5, 'right'], tall: [53, 5, 'right'] },
      { name: '3. Fly', text: '24 December', wide: [3, 56, 'right'], tall: [3, 55, 'right'] },
      { name: '4. Grade', text: 'S is best, F is bad', wide: [53, 56, 'right'], tall: [53, 85, 'right'] },
    ],
  },
  {
    pic: 'gifts',
    alt: 'Santa with his arms full of gifts, in front of the Workshop bench.',
    head: 'Elves make, you carry',
    lines: ['Walk past the bench and the gifts jump into your arms.', 'More elves, more gifts. And more wages.'],
    tags: [
      { name: 'Workshop', text: 'your elves are in here', wide: [60, 30, 'right'], tall: [44, 21, 'up'] },
      { name: 'Bench', text: 'finished gifts wait here', wide: [31, 56, 'left'], tall: [23, 65, 'down'], tone: 'gold' },
      { name: 'You', text: 'heavy lifting, bad knees', wide: [58, 71, 'right'], tall: [66, 72, 'right'], tone: 'red' },
    ],
  },
  {
    pic: 'choice',
    alt: 'Santa between a purple van and a golden sleigh.',
    head: 'One gift, two places',
    lines: ['Every gift goes to Christmas or to the guys in the van.', 'You need both. That is the whole problem.'],
    tags: [
      { name: 'Van', text: 'cash now, and Heat', wide: [17, 41, 'up'], tall: [12, 45, 'up'], tone: 'red' },
      { name: 'Sleigh', text: 'Spirit now, gifts for December', wide: [83, 27, 'up'], tall: [87, 35, 'up'], tone: 'blue' },
    ],
  },
  {
    pic: 'numbers',
    alt: 'The three counters: money, Spirit and Heat.',
    head: 'Watch these three',
    lines: ['The van gives cash and Heat. The sleigh gives Spirit.', 'Heat cools slowly. A bribe cools it faster.'],
    tags: [
      { name: 'Cash', text: 'buys everything. No wages: a strike', wide: [29.5, 11, 'right'], tall: [23, 19, 'up'], tone: 'gold' },
      { name: 'Spirit', text: 'is magic for the Night. Empty: no boost', wide: [35, 24, 'right'], tall: [41, 33, 'right'], tone: 'blue' },
      { name: 'Heat', text: 'at 50: raids. At 100: arrested', wide: [35, 34.5, 'right'], tall: [28, 43, 'down'], tone: 'red' },
    ],
  },
  {
    pic: 'trouble',
    alt: 'Santa throws a snowball at the Humbug while a saucer lifts an elf.',
    head: 'Throw snowballs at trouble',
    lines: [touch() ? 'Tap THROW, or tap the thief. A saucer takes three hits.' : 'Press Space, or click the thief. A saucer takes three hits.', 'Payday is trouble too. It comes every month.'],
    tags: [
      { name: 'Humbug', text: 'steals gifts', wide: [18, 63, 'up'], tall: [16, 66, 'up'], tone: 'red' },
      { name: 'Saucer', text: 'steals elves', wide: [56.5, 21, 'left'], tall: [66, 19, 'up'], tone: 'green' },
      { name: 'Visitor', text: 'makes you an offer', wide: [84, 61, 'up'], tall: [82, 69, 'up'], tone: 'gold' },
    ],
  },
  {
    pic: 'mail',
    alt: 'A letter with the buttons Coal, Skip and Gift.',
    head: 'December: gift, coal or skip',
    lines: ['Nice ones pay Spirit. Naughty ones pay cash, and Heat.', 'Each gift letter and each coal takes one seat in the sleigh.'],
    tags: [
      { name: 'Nice?', text: 'some of them lie', wide: [76.5, 31, 'right'], tall: [88, 21, 'up'], tone: 'red' },
      { name: 'Sniff', text: 'finds the liars', wide: [40, 72, 'left'], tall: [30, 69, 'left'], tone: 'gold' },
      { name: 'The pay', text: 'if the gift lands', wide: [75.5, 60, 'right'], tall: [62, 60, 'right'], tone: 'blue' },
    ],
  },
  {
    pic: 'night',
    alt: 'The sleigh over a roof, inside a green ring.',
    head: 'Fly before the sun rises',
    lines: ['Gifts that land make your grade. Broken promises hurt it.', 'Two bad years in a row and you are fired.'],
    tags: [
      { name: 'The light', text: 'next house, steer to it', wide: [48.5, 9.5, 'left'], tall: [48.5, 10, 'left'], tone: 'gold' },
      { name: 'Green ring', text: 'drop now', wide: [39.3, 47, 'left'], tall: [50, 53, 'down'], tone: 'green' },
      { name: 'Under fire', text: 'throw coal back', wide: [59.6, 21, 'right'], tall: [66, 23.5, 'right'], tone: 'red' },
      { name: 'Boost', text: 'is fast. It burns Spirit', wide: [50, 94, 'up'], tall: [50, 94, 'up'], tone: 'blue' },
    ],
  },
];

export interface Guide {
  el: HTMLElement;
  /** Keydown, handed over by the shell. True when it was ours. */
  key(e: KeyboardEvent): boolean;
  destroy(): void;
}

/** `close` goes back to where it was opened. */
export function guideBook(close: () => void, sfx: () => void): Guide {
  const book = pages();
  const upright = matchMedia('(max-width: 700px) and (orientation: portrait)');
  const src = (p: Page) => `${import.meta.env.BASE_URL}guide/${p.pic}${upright.matches ? '-t' : ''}.webp`;
  let at = 0;

  const count = h('small');
  const head = h('h2');
  const lines = h('div', { class: 'lines', 'aria-live': 'polite' });
  const img = h('img', { draggable: 'false' });
  const tags = h('div', { class: 'tags' });
  const pic = h('div', { class: 'pic' }, img, tags);
  const back = round('undo', 'Back (←)', () => go(at - 1), 'back');
  const dots = h('div', { class: 'dots' }, book.map((p, i) => h('button', { type: 'button', 'aria-label': `Page ${i + 1}: ${p.head}`, onclick: () => go(i) }, h('i'))));
  const next = big({ cls: 'gold small next', label: 'Next', key: '→', onclick: () => (at === book.length - 1 ? close() : go(at + 1)) });
  const sheet = h(
    'section',
    { class: 'sx-sheet guide', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'How to play', tabindex: '-1' },
    h('header', null, h('div', null, count, head), round('close', 'Close (Esc)', close)),
    pic,
    lines,
    h('footer', null, back, dots, next),
  );
  const el = h('div', { class: 'sx-scrim', onclick: (e: Event) => e.target === e.currentTarget && close() }, sheet);

  function draw() {
    const p = book[at];
    count.textContent = `How to play ${at + 1}/${book.length}`;
    head.textContent = p.head;
    lines.replaceChildren(...p.lines.map((t) => h('p', null, t)));
    if (img.getAttribute('src') !== src(p)) {
      pic.classList.add('wait');
      img.src = src(p);
      img.decode().catch(() => {}).then(() => pic.classList.remove('wait'));
    }
    img.alt = p.alt;
    tags.replaceChildren(
      ...p.tags.map((t) => {
        const [x, y, side] = upright.matches ? t.tall : t.wide;
        return h('div', { class: `tag ${side} ${t.tone ?? ''}`, style: `left:${x}%;top:${y}%` }, h('div', null, h('b', null, t.name), t.text ? h('span', null, t.text) : null));
      }),
    );
    pic.dataset.pic = p.pic;
    requestAnimationFrame(fit);
    back.disabled = at === 0;
    const last = at === book.length - 1;
    next.querySelector('.lb')!.textContent = last ? 'Got it' : 'Next';
    next.classList.toggle('red', last);
    next.classList.toggle('gold', !last);
    [...dots.children].forEach((d, i) => (i === at ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
    // the page after this one, so that turning it is instant
    if (!last) new Image().src = src(book[at + 1]);
  }

  /** A tag near the rim slides inward, or gets narrower; its tip stays where it was. */
  function fit() {
    const w = pic.clientWidth;
    for (const t of tags.children as HTMLCollectionOf<HTMLElement>) {
      const box = t.firstElementChild as HTMLElement;
      box.style.maxWidth = '';
      if (pic.dataset.pic === 'year') continue;
      if (!/ (up|down) /.test(t.className)) {
        const room = (/ left /.test(t.className) ? t.offsetLeft : w - t.offsetLeft) - 15;
        if (box.offsetWidth > room) box.style.maxWidth = `${room}px`;
        continue;
      }
      const half = box.offsetWidth / 2 + 5;
      const dx = Math.max(0, half - t.offsetLeft) - Math.max(0, t.offsetLeft + half - w);
      box.style.setProperty('--dx', `${dx}px`);
    }
  }

  function go(to: number) {
    if (to < 0 || to >= book.length || to === at) return;
    const dir = Math.sign(to - at);
    const held = back.contains(document.activeElement) && to === 0;
    at = to;
    sfx();
    draw();
    // a disabled button drops the focus: keep it in the book
    if (held) next.focus();
    if (!reduced()) for (const x of [pic, lines, head]) x.animate([{ transform: `translateX(${dir * 46}px)`, opacity: 0.15 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,1.2,.4,1)' });
  }

  // a finger or a mouse pulls the page over; a click on the picture turns it
  let from: { x: number; y: number; id: number } | null = null;
  sheet.addEventListener('pointerdown', (e) => {
    from = (e.target as HTMLElement).closest('button') || e.button > 0 ? null : { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  const up = (e: PointerEvent) => {
    if (!from || e.pointerId !== from.id) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    from = null;
    if (e.type === 'pointercancel') return;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(at - Math.sign(dx));
    else if (Math.hypot(dx, dy) < 8 && pic.contains(e.target as Node)) go(at + 1);
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  upright.addEventListener('change', draw);
  window.addEventListener('resize', fit);

  draw();
  const was = document.activeElement as HTMLElement | null;
  requestAnimationFrame(() => sheet.isConnected && sheet.focus({ preventScroll: true }));

  return {
    el,
    key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      if (e.key === 'Tab') {
        // stay inside
        const all = [...sheet.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
        const i = all.indexOf(document.activeElement as HTMLButtonElement);
        all[(i < 0 ? (e.shiftKey ? all.length - 1 : 0) : i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
        return true;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') return go(at + 1), true;
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') return go(at - 1), true;
      if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
        if (!e.repeat) next.click();
        return true;
      }
      return false;
    },
    destroy() {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      upright.removeEventListener('change', draw);
      window.removeEventListener('resize', fit);
      if (was?.isConnected) was.focus({ preventScroll: true });
    },
  };
}
