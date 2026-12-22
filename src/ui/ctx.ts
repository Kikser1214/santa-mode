/** What every screen gets from the shell. */
import type { Sfx } from '../audio';
import type { GameState } from '../sim';
import type { WorkshopScene } from '../workshop';
import type { Change, Game } from '../app/game';

export interface ToastOpts {
  tone?: 'good' | 'bad' | 'info';
  head?: string;
  fx?: { text: string; good: boolean }[];
  ms?: number;
}

export interface Ctx {
  game: Game;
  /** Run a sim call; on failure a toast explains why. */
  act(fn: (s: GameState) => GameState, meta?: { label?: string; kind?: string; sfx?: Sfx }): boolean;
  toast(text: string, opts?: ToastOpts): void;
  sfx(name: Sfx): void;
  overlay(kind: 'badges' | 'settings' | 'pause' | 'guide' | null): void;
  goTitle(): void;
  newGame(seed?: number): void;
  continueGame(): void;
  flyNight(): void;
  skipNight(): void;
  /** Leave the final Reckoning for the ending screen. */
  finishCampaign(): void;
  scene: WorkshopScene | null;
}

export interface Screen {
  el: HTMLElement;
  update(change: Change): void;
  /** Return true if the key was handled. */
  key?(e: KeyboardEvent): boolean;
  destroy?(): void;
}
