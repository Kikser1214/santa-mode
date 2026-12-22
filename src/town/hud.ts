/** The town's HUD: money, the year, the sleigh, one line that says what is next. No panels, no menus. */
import './town.css';
import { MONTH_NAMES, TOWN, TOWN_YEAR_SEC, sleighTarget, type GameState } from '../sim';
import { COUNTERS, type Counter } from '../ui/counters';
import { h } from '../ui/dom';
import { art, type ArtName } from '../ui/simple';

export interface Label {
  el: HTMLElement;
  set(html: string, cls?: string): void;
  at(x: number, y: number, show: boolean): void;
  remove(): void;
}

const money = (n: number) => `$${Math.floor(n).toLocaleString('en-US')}`;

export class Hud {
  readonly el = h('div', { class: 'tw' });
  private world = h('div', { class: 'tw-world' });
  private bags = h('b', { class: 'num' }, '$0');
  private bagsBox: HTMLElement;
  private spiritBar = h('i');
  private heatBar = h('i');
  private spiritBox: HTMLElement;
  private heatBox: HTMLElement;
  private month = h('b', { class: 'tw-month' }, 'January');
  private left = h('span', { class: 'tw-left num' }, '');
  private yearBar = h('i');
  private hat = h('em', { class: 'tw-hat' });
  private gifts = h('b', { class: 'num' }, '0');
  private want = h('span', { class: 'num' }, '');
  private giftBar = h('i');
  private giftBox: HTMLElement;
  private goalText = h('span');
  private goal = h('div', { class: 'tw-goal' }, this.goalText);
  private banner = h('div', { class: 'tw-banner', 'aria-live': 'polite' });
  private keys = h('div', { class: 'tw-keys' });
  private edge = h('div', { class: 'tw-edge' }, h('i'), h('span'));
  private bubble = h('div', { class: 'tw-bubble' });
  private bubbleW = 0;
  private bubbleT = 0;
  private flash = h('div', { class: 'tw-flash' });
  /** Something new, said once, pinned to the counter it is about. */
  private news = h('div', { class: 'tw-news', role: 'status' });
  private lit: HTMLElement | null = null;
  private box!: Record<Counter, HTMLElement>;
  /** Walking stick for thumbs (town.css shows it on touch screens only). */
  private stick = h('div', { class: 'tw-stick', 'aria-hidden': 'true' }, h('i'));
  readonly throwBtn = h('button', { class: 'tw-throw', 'aria-label': 'Throw a snowball' }, h('span', null, 'THROW'));
  readonly menuBtn = h('button', { class: 'tw-menu', 'aria-label': 'Pause' }, art('pause'));
  private lastBags = -1;
  private bannerT = 0;
  private boxes: DOMRect[] = [];
  private boxesAt = -1e9;

  /** Is a sign standing at (x, y) hidden behind the counters? The world gives way to them. */
  covered(x: number, y: number, w = 170, tall = 44): boolean {
    const now = performance.now();
    if (now - this.boxesAt > 700) {
      this.boxesAt = now;
      this.boxes = [...this.el.querySelectorAll('.tw-tl, .tw-cal, .tw-goal.on, .tw-gifts, .tw-menu, .tw-news.on')].map((e) => e.getBoundingClientRect());
    }
    return this.boxes.some((b) => x + w / 2 > b.left - 4 && x - w / 2 < b.right + 4 && y > b.top && y - tall < b.bottom + 2);
  }

  /** Was that click on the counters and not on the town? */
  over(x: number, y: number): 'goal' | 'hud' | null {
    const on = (q: string) => [...this.el.querySelectorAll(q)].some((e) => {
      const b = e.getBoundingClientRect();
      return x > b.left && x < b.right && y > b.top && y < b.bottom;
    });
    return on('.tw-goal.on') ? 'goal' : on('.tw-tl, .tw-cal, .tw-gifts') ? 'hud' : null;
  }

  constructor() {
    const meter = (name: ArtName, bar: HTMLElement, cls: string, label: string) => h('div', { class: `tw-meter ${cls}`, title: label }, art(name), h('div', { class: 'tw-bar' }, bar), h('small', null, label));
    this.bagsBox = h('div', { class: 'tw-bags' }, art('bags'), this.bags);
    this.spiritBox = meter('spirit', this.spiritBar, 'spirit', 'Spirit');
    this.heatBox = meter('heat', this.heatBar, 'heat', 'Heat');
    const ticks = Array.from({ length: TOWN.months - 1 }, (_, i) => h('u', { style: `left:${((i + 1) / TOWN.months) * 100}%` }));
    this.giftBox = h('div', { class: 'tw-gifts' }, h('div', { class: 'tw-gifts-row' }, art('sleigh'), this.gifts, this.want), h('div', { class: 'tw-bar' }, this.giftBar));
    const cal = h('div', { class: 'tw-cal' }, this.month, h('div', { class: 'tw-year' }, h('div', { class: 'tw-year-in' }, this.yearBar), ticks, this.hat), this.left);
    this.box = { bags: this.bagsBox, spirit: this.spiritBox, heat: this.heatBox, year: cal, gifts: this.giftBox };
    for (const c of COUNTERS) this.box[c.id].append(h('p', { class: `tw-note ${c.id}` }, h('b', null, c.name), c.what));
    this.el.append(
      this.world,
      this.flash,
      h('div', { class: 'tw-tl' }, this.bagsBox, this.spiritBox, this.heatBox),
      h('div', { class: 'tw-top' }, cal, this.goal),
      h('div', { class: 'tw-tr' }, this.giftBox, this.menuBtn),
      this.banner,
      this.bubble,
      this.edge,
      this.news,
      this.keys,
      this.stick,
      this.throwBtn,
    );
  }

  /** Cheap: call every frame. */
  stats(s: GameState) {
    const w = s.town!;
    const b = Math.floor(s.bags);
    if (b !== this.lastBags) {
      if (this.lastBags >= 0) this.nudge(this.bagsBox, b > this.lastBags ? 'up' : 'down');
      this.lastBags = b;
      this.bags.textContent = money(b);
    }
    this.spiritBar.style.width = `${Math.min(100, (s.spirit / 120) * 100)}%`;
    this.heatBar.style.width = `${Math.min(100, s.heat)}%`;
    this.heatBox.classList.toggle('hot', s.heat >= TOWN.raidFrom);
    const name = MONTH_NAMES[Math.min(10, s.month)];
    if (this.month.textContent !== name) {
      this.month.textContent = name;
      // a page torn off the calendar
      this.month.animate([{ transform: 'translateY(-14px) rotate(-5deg) scale(1.25)', opacity: 0 }, { transform: 'translateY(2px) rotate(1.5deg) scale(1.12)', opacity: 1, offset: 0.55 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.2,.9,.3,1)' });
    }
    const k = Math.min(1, w.t / TOWN_YEAR_SEC);
    this.yearBar.style.width = this.hat.style.left = `${k * 100}%`;
    const sec = Math.max(0, Math.ceil(TOWN_YEAR_SEC - w.t));
    const txt = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    if (this.left.textContent !== txt) this.left.textContent = txt;
    this.el.classList.toggle('late', sec <= TOWN.monthSec * 1.5);
    const g = String(w.sleigh);
    if (this.gifts.textContent !== g) {
      this.gifts.textContent = g;
      this.nudge(this.giftBox, 'up');
    }
    const d = sleighTarget(s);
    const want = `/ ${d.sure ? '' : '~'}${d.n}`;
    if (this.want.textContent !== want) this.want.textContent = want;
    this.giftBar.style.width = `${Math.min(100, (w.sleigh / d.n) * 100)}%`;
    this.giftBox.classList.toggle('done', w.sleigh >= d.n);
  }

  private nudge(el: HTMLElement, cls: string) {
    // the class goes off now and on in the next frame: that restarts the bounce without a layout in the middle of this one
    el.classList.remove('up', 'down');
    requestAnimationFrame(() => el.classList.add(cls));
  }

  setGoal(text: string, tone = '') {
    if (this.goalText.textContent === text) return;
    this.goalText.textContent = text;
    this.goal.className = `tw-goal ${tone} ${text ? 'on' : ''}`;
    if (text) this.goal.animate([{ transform: 'translateX(-50%) scale(.86)' }, { transform: 'translateX(-50%) scale(1.05)' }, { transform: 'translateX(-50%) scale(1)' }], { duration: 260, easing: 'ease-out' });
  }

  /** The big shout in the middle. */
  shout(title: string, sub = '', tone = '', ms = 2300) {
    clearTimeout(this.bannerT);
    this.banner.className = `tw-banner ${tone}`;
    this.banner.replaceChildren(h('b', null, title), sub ? h('span', null, sub) : '');
    void this.banner.offsetWidth;
    this.banner.classList.add('on');
    this.bannerT = window.setTimeout(() => this.banner.classList.remove('on'), ms);
  }

  /** A shout is up. */
  get shouting() {
    return this.banner.classList.contains('on');
  }

  /** Paused: every counter says what it is (town.css hides this where there is no room; the pause sheet lists them then). */
  explain(on: boolean) {
    this.el.classList.toggle('explain', on);
  }

  /** Pin one short line to a counter. It stands beside or under it, never on the goal line, and lets clicks through. */
  tell(at: Counter, text: string) {
    this.untell();
    const box = this.box[at];
    const { news } = this;
    news.textContent = text;
    const W = this.el.clientWidth;
    const o = this.el.getBoundingClientRect();
    const r = box.getBoundingClientRect();
    const left = this.el.querySelector('.tw-tl')!.getBoundingClientRect();
    const goal = this.goal.getBoundingClientRect();
    const w = news.offsetWidth;
    const tall = news.offsetHeight;
    let x = r.right + 16;
    let y = r.top + r.height / 2 - tall / 2;
    let tip = 'left';
    if (at === 'gifts') {
      x = r.right - w;
      y = r.bottom + 14;
      tip = 'up';
    } else if (x + w > (W > 720 ? goal.left : o.right) - 8) {
      // no room beside it: under the counters
      x = left.left;
      y = left.bottom + 14;
      tip = 'up low';
    }
    // never on the goal line: under it then, and the pulse alone says which counter
    if (this.goal.classList.contains('on') && x < goal.right && x + w > goal.left && y < goal.bottom && y + tall > goal.top) {
      y = goal.bottom + 10;
      tip = 'free';
    }
    news.style.left = `${Math.max(8, x - o.left)}px`;
    news.style.top = `${y - o.top}px`;
    news.className = `tw-news on ${tip}`;
    this.lit = box;
    box.classList.add('lit');
    this.boxesAt = -1e9;
  }
  untell() {
    this.news.classList.remove('on');
    this.lit?.classList.remove('lit');
    this.lit = null;
  }

  say(text: string, ms = 3400) {
    // one thing at a time
    if (this.lit) return;
    clearTimeout(this.bubbleT);
    this.bubble.textContent = text;
    this.bubble.classList.remove('on');
    this.bubbleW = this.bubble.offsetWidth;
    this.bubble.classList.add('on');
    this.bubbleT = window.setTimeout(() => this.bubble.classList.remove('on'), ms);
  }
  get speaking() {
    return this.bubble.classList.contains('on');
  }
  /** W: width of the picture. Nothing is measured here: this runs every frame. */
  bubbleAt(x: number, y: number, W: number) {
    if (!this.speaking) return;
    // beside him, never over what he is walking to
    // on a phone there is no room beside him: a caption at the bottom instead
    const cap = W <= 720;
    this.bubble.classList.toggle('cap', cap);
    if (cap) {
      this.bubble.style.transform = '';
      return;
    }
    const w = this.bubbleW;
    const flip = x + w + 24 > W;
    this.bubble.classList.toggle('flip', flip);
    this.bubble.style.transform = `translate(${Math.max(8, flip ? x - w - 66 : x + 12)}px, ${Math.max(150, y)}px) translateY(-60%)`;
  }

  /** "+$5" drifting up from a spot on screen. */
  pop(x: number, y: number, text: string, tone = '') {
    const el = h('div', { class: `tw-pop ${tone}` }, text);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.world.append(el);
    setTimeout(() => el.remove(), 900);
  }

  label(cls: string): Label {
    const el = h('div', { class: `tw-label ${cls}` });
    this.world.append(el);
    let html = '';
    let shown = false;
    const under = cls === 'tip';
    return {
      el,
      set(next, c) {
        if (next !== html) el.innerHTML = html = next;
        if (c !== undefined) el.className = `tw-label ${cls} ${c} ${shown ? 'on' : ''}`;
      },
      at(x, y, show) {
        if (show !== shown) {
          shown = show;
          el.classList.toggle('on', show);
        }
        if (show) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${under ? 'translate(-50%, 8px)' : 'translate(-50%, -100%)'}`;
      },
      remove: () => el.remove(),
    };
  }

  /** An arrow on the rim of the screen toward trouble you cannot see. */
  edgeTo(p: { x: number; y: number } | null, text = '', gold = false) {
    this.edge.classList.toggle('on', !!p);
    this.edge.classList.toggle('gold', gold);
    if (!p) return;
    const W = this.el.clientWidth;
    const H = this.el.clientHeight;
    const cx = W / 2;
    const cy = H / 2;
    const a = Math.atan2(p.y - cy, p.x - cx);
    const k = Math.min((W / 2 - 62) / Math.max(1e-3, Math.abs(Math.cos(a))), (H / 2 - 150) / Math.max(1e-3, Math.abs(Math.sin(a))));
    this.edge.style.transform = `translate(${cx + Math.cos(a) * k}px, ${cy + Math.sin(a) * k}px) translate(-50%, -50%)`;
    (this.edge.firstChild as HTMLElement).style.transform = `rotate(${a}rad)`;
    const span = this.edge.lastChild as HTMLElement;
    if (span.textContent !== text) span.textContent = text;
  }

  hinting: 'move' | 'throw' | null = null;
  hint(kind: 'move' | 'throw' | null) {
    this.hinting = kind;
    const touch = matchMedia('(pointer: coarse)').matches;
    const key = (k: string) => `<kbd>${k}</kbd>`;
    this.keys.classList.toggle('on', !!kind);
    if (kind === 'move') this.keys.innerHTML = touch ? '<span>Walk with the stick, or tap where to go</span>' : `${key('W')}${key('A')}${key('S')}${key('D')}<span>or just click where you want to go</span>`;
    if (kind === 'throw') this.keys.innerHTML = touch ? '<span>Tap THROW</span>' : `${key('SPACE')}<span>throw a snowball</span>`;
  }

  /** Where the thumb went down and where it is now (page pixels), or null: back to its corner. */
  stickTo(s: { x0: number; y0: number; x: number; y: number } | null) {
    this.stick.classList.toggle('held', !!s);
    const knob = this.stick.firstElementChild as HTMLElement;
    if (!s) {
      this.stick.style.transform = knob.style.transform = '';
      return;
    }
    const o = this.el.getBoundingClientRect();
    this.stick.style.transform = `translate(${s.x0 - o.left}px, ${s.y0 - o.top}px)`;
    const dx = s.x - s.x0;
    const dy = s.y - s.y0;
    const k = Math.min(1, 42 / Math.max(1, Math.hypot(dx, dy)));
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  }

  redFlash() {
    this.flash.classList.remove('on');
    void this.flash.offsetWidth;
    this.flash.classList.add('on');
  }

  destroy() {
    clearTimeout(this.bannerT);
    clearTimeout(this.bubbleT);
    this.el.remove();
  }
}
