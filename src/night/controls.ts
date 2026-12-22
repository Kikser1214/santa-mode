/**
 * Everything the player touches. Two inputs play the whole Night: steer (WASD or arrows, or a finger on the stick at the
 * left) and one action (Space, or a tap on the right). The mouse does nothing up here: it used to steer too, and a hand
 * resting on it pulled against the keys.
 */
import type { FlightInput } from './flight';
import { clamp } from './util';

export type InputKind = 'keys' | 'touch';

export interface ControlHooks {
  /** Space or tap: do the right thing. */
  action(): void;
  /** A key went down that is not steering (advanced keys, Escape). */
  key(code: string): void;
  /** First touch on this device: show the buttons. */
  touch(): void;
  /** Pointer input is ignored while this is true (pause menu, results). */
  blocked(): boolean;
}

const STEER = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);
/** Finger travel (px) for full deflection. */
const STICK = 62;

const dead = (v: number, d: number) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));

export const isTouchDevice = () => typeof matchMedia !== 'undefined' && matchMedia('(hover: none) and (pointer: coarse)').matches;

export class Controls {
  kind: InputKind;
  invert = false;
  /** Finger stick, for drawing it: origin and current point in container pixels. */
  stick: { x0: number; y0: number; x: number; y: number } | null = null;
  /** Seconds the player has actually been steering, for the first prompt. */
  steered = 0;

  private keys = new Set<string>();
  private touchBoost = false;
  private stickId = -1;
  private stickT = 0;
  private stickMoved = 0;
  private listeners: [EventTarget, string, EventListener, AddEventListenerOptions][] = [];

  private touchAction = '';

  constructor(private container: HTMLElement, private hooks: ControlHooks) {
    this.kind = isTouchDevice() ? 'touch' : 'keys';
    const on = <E extends Event>(t: EventTarget, type: string, fn: (e: E) => void) => {
      const l = fn as unknown as EventListener;
      const o = { passive: false };
      t.addEventListener(type, l, o);
      this.listeners.push([t, type, l, o]);
    };
    on<KeyboardEvent>(window, 'keydown', (e) => this.keyDown(e));
    on<KeyboardEvent>(window, 'keyup', (e) => this.keys.delete(e.code));
    on(window, 'blur', () => this.release());
    on<PointerEvent>(window, 'pointermove', (e) => this.pointerMove(e));
    on<PointerEvent>(container, 'pointerdown', (e) => this.pointerDown(e));
    on<PointerEvent>(window, 'pointerup', (e) => this.pointerUp(e));
    on<PointerEvent>(window, 'pointercancel', (e) => this.pointerUp(e));
    on(container, 'contextmenu', (e) => e.preventDefault());
    // Without this the browser takes a steering drag for a page scroll and cancels the touch.
    this.touchAction = container.style.touchAction;
    container.style.touchAction = 'none';
  }

  /** Let go of everything (pause, window lost focus). */
  release() {
    this.keys.clear();
    this.touchBoost = false;
    this.stick = null;
    this.stickId = -1;
  }

  get slowKey() {
    return this.keys.has('KeyQ') || this.keys.has('ControlLeft') || this.keys.has('ControlRight');
  }

  /** The keyboard does not reach the game (the page lost it to something else): a click brings it back. */
  get deaf() {
    return this.kind !== 'touch' && !document.hasFocus();
  }

  read(dt: number): FlightInput {
    const k = this.keys;
    let turn = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let pitch = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (this.stick) {
      turn += clamp(dead((this.stick.x - this.stick.x0) / STICK, 0.08), -1, 1);
      pitch -= clamp(dead((this.stick.y - this.stick.y0) / STICK, 0.35), -1, 1);
    }
    turn = clamp(turn, -1, 1);
    pitch = clamp(pitch, -1, 1);
    if (Math.abs(turn) > 0.12) this.steered += dt;
    return {
      turn,
      pitch: this.invert ? -pitch : pitch,
      throttle: (k.has('KeyE') ? 1 : 0) - (k.has('KeyC') ? 1 : 0),
      boost: k.has('ShiftLeft') || k.has('ShiftRight') || this.touchBoost,
    };
  }

  /** Wire the on-screen buttons (touch only). */
  bindButtons(action: HTMLElement, boost: HTMLElement) {
    const down = (el: HTMLElement, fn: () => void) =>
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.hooks.blocked()) return;
        this.kind = 'touch';
        el.classList.add('down');
        fn();
      });
    const up = (el: HTMLElement, fn: () => void) => {
      for (const t of ['pointerup', 'pointercancel', 'pointerleave'])
        el.addEventListener(t, () => {
          el.classList.remove('down');
          fn();
        });
    };
    down(action, () => this.hooks.action());
    up(action, () => {});
    down(boost, () => (this.touchBoost = true));
    up(boost, () => (this.touchBoost = false));
  }

  private keyDown(e: KeyboardEvent) {
    const c = e.code;
    if (PREVENT.has(c) || e.ctrlKey) e.preventDefault();
    const fresh = !e.repeat && !this.keys.has(c);
    this.keys.add(c);
    if (STEER.has(c)) this.kind = 'keys';
    if (!fresh) return;
    if (c === 'Space' && !this.hooks.blocked()) this.hooks.action();
    else this.hooks.key(c);
  }

  private pointerMove(e: PointerEvent) {
    if (e.pointerId !== this.stickId || !this.stick) return;
    const r = this.container.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    this.stickMoved = Math.max(this.stickMoved, Math.hypot(x - this.stick.x0, y - this.stick.y0));
    this.stick.x = x;
    this.stick.y = y;
    // The stick follows a long drag, so steering back always answers at once.
    const dx = x - this.stick.x0;
    if (Math.abs(dx) > STICK * 1.25) this.stick.x0 = x - Math.sign(dx) * STICK * 1.25;
  }

  private pointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' || this.hooks.blocked()) return;
    e.preventDefault();
    this.kind = 'touch';
    this.hooks.touch();
    const r = this.container.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (x < r.width / 2 && this.stickId < 0) {
      this.stickId = e.pointerId;
      this.stick = { x0: x, y0: y, x, y };
      this.stickT = performance.now();
      this.stickMoved = 0;
    } else this.hooks.action();
  }

  private pointerUp(e: PointerEvent) {
    if (e.pointerId !== this.stickId) return;
    // A quick tap on the steering side is still a tap.
    const tap = performance.now() - this.stickT < 220 && this.stickMoved < 12;
    this.stick = null;
    this.stickId = -1;
    if (tap && !this.hooks.blocked()) this.hooks.action();
  }

  dispose() {
    this.container.style.touchAction = this.touchAction;
    for (const [t, type, fn, o] of this.listeners) t.removeEventListener(type, fn, o);
    this.listeners = [];
  }
}
