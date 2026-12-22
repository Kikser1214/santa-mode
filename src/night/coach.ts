/**
 * One prompt at a time, in the order a first Night needs them, each shown only until the player
 * has done the thing once. What was learned is remembered in localStorage.
 */
import type { InputKind } from './controls';

export type Lesson = 'steer' | 'drop' | 'coal' | 'boost';

export interface Prompt {
  lesson: Lesson;
  /** Key cap or gesture, may be empty. */
  key: string;
  text: string;
  /** Small second line, only where the thing is not a key. */
  sub: string;
  tone: 'gold' | 'good' | 'bad' | 'info';
}

const STORE = 'santa-mode.night';

const WORDS: Record<Lesson, { text: string; tone: Prompt['tone']; key: Record<InputKind, string>; sub?: Record<InputKind, string> }> = {
  steer: {
    text: 'Steer to the light',
    tone: 'gold',
    key: { mouse: '', keys: '', touch: '' },
    sub: { mouse: 'point with the mouse', keys: 'mouse, or A and D', touch: 'drag with your left thumb' },
  },
  drop: { text: 'drop!', tone: 'good', key: { mouse: 'CLICK', keys: 'SPACE', touch: 'TAP' } },
  coal: { text: 'throw coal', tone: 'bad', key: { mouse: 'CLICK', keys: 'SPACE', touch: 'TAP' } },
  boost: { text: 'boost', tone: 'info', key: { mouse: 'SHIFT', keys: 'SHIFT', touch: 'HOLD' } },
};

export class Coach {
  private learned: Partial<Record<Lesson, boolean>> = {};
  private current: Lesson | null = null;
  private shown = 0;
  private rest = 0;

  constructor() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE) ?? '{}') as { learned?: Partial<Record<Lesson, boolean>> };
      if (v && typeof v.learned === 'object') this.learned = { ...v.learned };
    } catch {
      /* private mode: teach again next time */
    }
  }

  knows(l: Lesson) {
    return !!this.learned[l];
  }

  /** The player did it. */
  done(l: Lesson) {
    if (this.learned[l]) return;
    this.learned[l] = true;
    if (this.current === l) this.current = null;
    try {
      localStorage.setItem(STORE, JSON.stringify({ learned: this.learned }));
    } catch {
      /* ignore */
    }
  }

  /**
   * `want` says which lessons make sense this very moment, most urgent first. The optional ones
   * (boost) leave after a few seconds and come back later instead of nagging.
   */
  update(dt: number, want: Lesson[], kind: InputKind): Prompt | null {
    this.rest = Math.max(0, this.rest - dt);
    const next = want.find((l) => !this.learned[l] && !(l === 'boost' && this.rest > 0)) ?? null;
    if (next !== this.current) {
      this.current = next;
      this.shown = 0;
    }
    if (!next) return null;
    this.shown += dt;
    if (next === 'boost' && this.shown > 6) {
      this.rest = 45;
      this.current = null;
      return null;
    }
    const w = WORDS[next];
    return { lesson: next, key: w.key[kind], text: w.text, sub: w.sub?.[kind] ?? '', tone: w.tone };
  }
}
