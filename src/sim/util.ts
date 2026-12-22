import { createRng, hashString, type Rng } from '../core/rng';
import { GIFT_CATEGORIES, type GiftCategory } from '../core/types';
import { BAL } from './config';
import { MONTH_NAMES, type GameState } from './types';

export class SimError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SimError';
  }
}

export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export const round1 = (v: number) => Math.round(v * 10) / 10;

/** A fresh RNG for one draw site. Advances state.tick so every call is different and replayable. */
export function rngFor(state: GameState, label: string): Rng {
  const s = (state.seed ^ hashString(`${label}|${state.year}|${state.month}|${state.tick}`)) >>> 0;
  state.tick++;
  return createRng(s);
}

export function zeroCats(): Record<GiftCategory, number> {
  return { toys: 0, tech: 0, luxury: 0, copium: 0, contraband: 0, miracles: 0 };
}

export function mapCats(f: (c: GiftCategory) => number): Record<GiftCategory, number> {
  const o = zeroCats();
  for (const c of GIFT_CATEGORIES) o[c] = f(c);
  return o;
}

export function log(state: GameState, text: string) {
  state.log.push({ year: state.year, month: state.month, text });
  if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
}

export const monthName = (m: number) => MONTH_NAMES[clamp(m, 0, 11)];

export const yearMul = (year: number, growth: number) => 1 + growth * (year - 1);

export function fmtSigned(n: number, unit: string): string {
  const r = Math.round(n);
  return `${r >= 0 ? '+' : ''}${r} ${unit}`;
}

/** Clamp resources into their legal ranges (Bags may go negative). */
export function normalise(state: GameState) {
  state.spirit = clamp(Math.round(state.spirit * 10) / 10, 0, BAL.caps.spirit);
  state.heat = clamp(Math.round(state.heat * 10) / 10, 0, BAL.caps.heat);
  state.morale = clamp(Math.round(state.morale * 10) / 10, 0, BAL.caps.morale);
  state.bags = Math.round(state.bags * 10) / 10;
  state.training = clamp(state.training, 0, 100);
  state.intel = clamp(state.intel, 0, BAL.intelCap);
  for (const c of GIFT_CATEGORIES) state.stock[c] = Math.max(0, Math.floor(state.stock[c]));
  if (state.heat > state.yearStats.peakHeat) state.yearStats.peakHeat = state.heat;
  if (state.bags > state.yearStats.peakBags) state.yearStats.peakBags = state.bags;
  if (state.bags < state.yearStats.lowBags) state.yearStats.lowBags = state.bags;
}
