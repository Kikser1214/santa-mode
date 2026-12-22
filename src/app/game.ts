/**
 * The game controller: owns the current GameState, runs sim calls, autosaves after every change
 * and tells the UI what changed. All UI goes through `run` so errors become toasts, not crashes.
 */
import * as sim from '../sim';
import type { GameState } from '../sim';

export const SAVE_KEY = 'santa-mode:save:v2';
const BADGE_KEY = 'santa-mode:badges:v1';

export interface Change {
  before: GameState | null;
  after: GameState;
  /** Short human label of what caused the change ("Hire a crafter"). */
  label?: string;
  /** Machine tag: 'action' | 'endMonth' | 'event' | 'mail' | 'night' | 'year' | 'load' | 'new' | 'town' (autosave while playing) */
  kind?: string;
}

export type Listener = (c: Change) => void;

export class Game {
  state: GameState | null = null;
  private listeners = new Set<Listener>();
  /** Called with a message when a sim call throws. */
  onError: (msg: string) => void = () => {};

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  set(next: GameState, meta: Omit<Change, 'before' | 'after'> = {}) {
    const before = this.state;
    this.state = next;
    persist(next);
    const c: Change = { before, after: next, ...meta };
    for (const fn of this.listeners) fn(c);
  }

  /** Run a sim call against the current state. Returns false (and reports) if it threw. */
  run(fn: (s: GameState) => GameState, meta: Omit<Change, 'before' | 'after'> = {}): boolean {
    if (!this.state) return false;
    let next: GameState;
    try {
      next = fn(this.state);
    } catch (e) {
      this.onError(e instanceof Error ? e.message : String(e));
      return false;
    }
    this.set(next, meta);
    return true;
  }

  newGame(seed: number) {
    this.set(sim.newTownGame(seed), { kind: 'new', label: 'New game' });
  }

  load(): boolean {
    const raw = readSave();
    if (!raw) return false;
    try {
      const s = sim.loadGame(raw);
      this.set(s, { kind: 'load', label: 'Loaded' });
      return true;
    } catch (e) {
      this.onError('The save could not be read: ' + (e instanceof Error ? e.message : String(e)));
      return false;
    }
  }
}

export function readSave(): string | null {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

/** A peek at the save for the title screen, without starting it. */
export function peekSave(): GameState | null {
  const raw = readSave();
  if (!raw) return null;
  try {
    return sim.loadGame(raw);
  } catch {
    return null;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

function persist(s: GameState) {
  try {
    localStorage.setItem(SAVE_KEY, sim.saveGame(s));
    mergeBadges(s);
  } catch {
    /* storage full or blocked: the game still runs */
  }
}

// ------------------------------------------------------------------ badges across runs

export type BadgeBook = Record<string, { count: number; firstYear: number; runs: number }>;

let lastMergedKey = '';
function mergeBadges(s: GameState) {
  const key = `${s.seed}:${s.year}:${Object.keys(s.career.badges).length}`;
  if (key === lastMergedKey) return;
  lastMergedKey = key;
  const book = badgeBook();
  const runKey = `santa-mode:badges-run:${s.seed}`;
  let seenThisRun: Record<string, number> = {};
  try {
    seenThisRun = JSON.parse(localStorage.getItem(runKey) ?? '{}');
  } catch {
    /* ignore */
  }
  for (const [id, b] of Object.entries(s.career.badges)) {
    const prev = seenThisRun[id] ?? 0;
    const cur = book[id] ?? { count: 0, firstYear: b.firstYear, runs: 0 };
    if (b.count > prev) {
      cur.count += b.count - prev;
      if (prev === 0) cur.runs += 1;
      seenThisRun[id] = b.count;
    }
    book[id] = cur;
  }
  localStorage.setItem(BADGE_KEY, JSON.stringify(book));
  localStorage.setItem(runKey, JSON.stringify(seenThisRun));
}

export function badgeBook(): BadgeBook {
  try {
    return JSON.parse(localStorage.getItem(BADGE_KEY) ?? '{}') as BadgeBook;
  } catch {
    return {};
  }
}
