/**
 * The live town: January to December played in real time by running around as Santa (docs/TOWN.md).
 * Pure rules, no 3D: the play layer in src/town/ calls these on its own working copy of the state
 * (they MUTATE it, unlike the rest of the sim, because they run every frame) and reacts to the events.
 */
import type { BuildingKind } from '../core/types';
import { BAL, BUILDING_LABELS, TOWN } from './config';
import { openDecember } from './december';
import { monthlyCosts, totalElves } from './economy';
import { EVENT_CARDS, applyEffects, eventView, getCard } from './events';
import { checkGameOver } from './month';
import { newGame } from './state';
import type { EventEffects, GameState, PendingEvent, TownState, TownTrouble } from './types';
import { SimError, clamp, clone, log, monthName, normalise, rngFor, yearMul } from './util';

export type PadId =
  | `build:${BuildingKind}`
  | 'hire:crafter'
  | 'hire:handler'
  | 'hire:snitch'
  | 'reindeer'
  | 'sack'
  | 'sleigh'
  | 'bribe'
  | 'candy';

export interface Pad {
  id: PadId;
  /** Short, shouted from the ground: "WORKSHOP", "ELF". */
  title: string;
  /** One line shown when Santa stands near: what you get. */
  gives: string;
  cost: number;
  paid: number;
  /** Building level this buys (build pads only). */
  level?: number;
}

export type TownEvent =
  | { type: 'gift'; n: number }
  | { type: 'haul'; n: number }
  | { type: 'month'; month: number; bill: number; interest: number; short: boolean }
  | { type: 'strike'; on: boolean }
  | { type: 'raid'; bags: number; gifts: number }
  | { type: 'trouble'; kind: TownTrouble }
  | { type: 'boomOver' }
  | { type: 'december' }
  | { type: 'gameover' };

export const TOWN_YEAR_SEC = TOWN.monthSec * TOWN.months;

const priceMul = (s: GameState) => yearMul(s.year, TOWN.priceGrowth);
const town = (s: GameState): TownState => {
  if (!s.town) throw new SimError('Not a town game.');
  return s.town;
};

// ------------------------------------------------------------------ starting

export function rollSchedule(s: GameState): TownState['schedule'] {
  const rng = rngFor(s, 'town-schedule');
  const out: TownState['schedule'] = [];
  const M = TOWN.monthSec;
  const y = s.year;
  // the Humbug: first visit once there is something to steal, then every couple of months
  for (let t = (y === 1 ? 3.4 : 1.6) * M; t < TOWN_YEAR_SEC - 14; t += rng.range(2.1, 3.1) * M * Math.max(0.55, 1 - 0.12 * (y - 1))) out.push({ t, kind: 'humbug' });
  for (let t = (y === 1 ? 6.3 : 3.2) * M; t < TOWN_YEAR_SEC - 16; t += rng.range(2.6, 3.8) * M * Math.max(0.55, 1 - 0.12 * (y - 1))) out.push({ t, kind: 'ufo' });
  for (let t = (y === 1 ? 2.3 : 1.1) * M; t < TOWN_YEAR_SEC - 25; t += rng.range(2.5, 3.4) * M) out.push({ t, kind: 'visitor' });
  // August is when a first year starts to repeat itself: the van pays double. Later years get it twice.
  out.push({ t: (7 + rng.range(0.15, 0.5)) * M, kind: 'boom' });
  if (y > 1) out.push({ t: (3 + rng.range(0.1, 0.9)) * M, kind: 'boom' });
  // every later year brings something the last one did not have
  if (y > 1) for (let t = rng.range(1.1, 1.5) * M; t < TOWN_YEAR_SEC - 40; t += rng.range(3.8, 5) * M) out.push({ t, kind: 'stray' });
  if (y > 2) for (const e of out.filter((x) => x.kind === 'humbug').filter((_, i) => i % 2 === 1)) out.push({ t: e.t + 2.5, kind: 'humbug' });
  if (y > 3) for (const e of out.filter((x) => x.kind === 'ufo').filter((_, i) => i % 2 === 1)) out.push({ t: e.t + 2, kind: 'ufo' });
  return out.sort((a, b) => a.t - b.t);
}

export function newTownGame(seed: number): GameState {
  const s = newGame(seed);
  const st = TOWN.start;
  s.bags = 0;
  s.spirit = st.spirit;
  s.heat = st.heat;
  s.morale = st.morale;
  s.reindeer = st.reindeer;
  for (const k of Object.keys(s.buildings) as BuildingKind[]) s.buildings[k] = 0;
  s.elves = { crafter: 0, quant: 0, snitch: 0, handler: 0, fixer: 0, accountant: 0 };
  for (const k of Object.keys(s.stock) as (keyof GameState['stock'])[]) s.stock[k] = 0;
  s.jobs = [];
  s.log = [];
  s.town = { t: 0, paid: {}, bench: 0, carry: 0, sleigh: 0, sack: 0, prod: 0, sold: 0, stashed: 0, earned: 0, guide: 0, schedule: [] };
  s.town.schedule = rollSchedule(s);
  return s;
}

/** After startNextYear: same town, new clock. */
export function openTownYear(state: GameState): GameState {
  const s = clone(state);
  const w = town(s);
  w.t = 0;
  w.bench = 0;
  w.carry = 0;
  w.sleigh = Math.floor(w.sleigh * TOWN.carryOver);
  w.prod = 0;
  w.sold = 0;
  w.stashed = 0;
  w.guide = -1;
  w.boom = 0;
  s.jobs = [];
  w.schedule = rollSchedule(s);
  return s;
}

// ------------------------------------------------------------------ derived numbers

export const carryCap = (s: GameState) => TOWN.carry[town(s).sack] ?? TOWN.carry[0];
export const benchCap = (s: GameState) => TOWN.benchCap[s.buildings.workshop] ?? 0;
export const townElfCap = (s: GameState) => TOWN.elfCap[s.buildings.barracks] ?? TOWN.elfCap[0];

/** Gifts per second right now. */
export function giftRate(s: GameState): number {
  if (s.strike || s.buildings.workshop < 1) return 0;
  const mood = 0.65 + 0.45 * (s.morale / 100);
  return ((s.elves.crafter / TOWN.secPerGift) * TOWN.speedMult[s.buildings.workshop] * mood * (1 + TOWN.loungeSpeed * s.buildings.lounge));
}

/** What the guys in the van pay for one gift. */
export const sellPrice = (s: GameState) => Math.round((TOWN.price + TOWN.pricePerYear * (s.year - 1)) * (1 + TOWN.backroomPrice * s.buildings.backroom)) * ((s.town?.boom ?? 0) > 0 ? 2 : 1);

/** What December will roughly ask for: exact once the Mailroom is good, a wide guess before. Null without one. */
export function demandGuess(s: GameState): { low: number; high: number } | null {
  const lv = s.buildings.mailroom;
  if (lv < 1) return null;
  const seats = BAL.slotsBase + BAL.slotsPerReindeer * s.reindeer;
  const units = s.hidden.inbox.map((x) => x.letter.units);
  const avg = units.reduce((a, b) => a + b, 0) / Math.max(1, units.length);
  const want = Math.min(seats, units.length) * avg * TOWN.unitMul;
  const spread = [0, 0.25, 0.14, 0.06][lv];
  const skew = 1 + s.hidden.bias.letters * spread * 0.6;
  return { low: Math.max(1, Math.round(want * skew * (1 - spread))), high: Math.round(want * skew * (1 + spread)) };
}

/** Without a Mailroom: one round number, so nobody packs blind. */
export function demandRough(s: GameState): number {
  const seats = BAL.slotsBase + BAL.slotsPerReindeer * s.reindeer;
  const units = s.hidden.inbox.map((x) => x.letter.units);
  const avg = units.reduce((a, b) => a + b, 0) / Math.max(1, units.length);
  return Math.max(10, Math.round((Math.min(seats, units.length) * avg * TOWN.unitMul * (1 + s.hidden.bias.letters * 0.2)) / 10) * 10);
}

/** Nobody is making gifts: a strike, or no elves left. Then Santa can do it himself. */
export const nobodyWorks = (s: GameState) => s.buildings.workshop > 0 && (s.strike || s.elves.crafter < 1);

/** Santa at the bench with his own two hands. Returns finished gifts (they go on the bench). */
export function ownHands(s: GameState, dt: number): number {
  const w = town(s);
  if (!nobodyWorks(s) || w.bench >= benchCap(s)) return 0;
  const h = (w.paid['#own'] ?? 0) + dt / TOWN.ownHandsSec;
  w.paid['#own'] = h - Math.floor(h);
  const n = Math.floor(h);
  w.bench += n;
  s.yearStats.produced += n;
  return n;
}

/** Wages due at the next payday, and how many seconds away that is. */
export const wageBill = (s: GameState) => monthlyCosts(s).total;
export const paydayIn = (s: GameState) => TOWN.monthSec - (town(s).t % TOWN.monthSec);

/** 0..11 */
export const townMonth = (s: GameState) => Math.min(11, Math.floor(town(s).t / TOWN.monthSec));

// ------------------------------------------------------------------ pads

const BUILD_GIVES: Record<BuildingKind, string[]> = {
  workshop: ['Elves make gifts here', 'Room for 8 elves, 35% faster', 'Room for 12 elves, 75% faster'],
  barracks: ['Beds for 7 elves', 'Beds for 12 elves', 'Beds for 18 elves'],
  stable: ['Room for 5 reindeer', 'Room for 8 reindeer', 'Room for 12 reindeer'],
  mailroom: ['Counts the letters: a better sleigh target', 'Reads more letters, better guess', 'Reads everything'],
  lounge: ['A bar. Happy elves work faster', 'A bigger bar', 'A hot tub. Say no more'],
  backroom: ['The van pays 30% more', 'The van pays 60% more', 'The van pays 90% more'],
  vault: ['Interest every month, halves theft', 'More interest', 'Even more interest'],
  lab: ['Miracles, and stronger magic', 'Magic goes further', 'Time is a suggestion'],
};

function buildUnlocked(s: GameState, k: BuildingKind): boolean {
  const b = s.buildings;
  const w = town(s);
  if (b[k] > 0) {
    // upgrades wait until the first round of the town stands
    if (k === 'workshop') return b.barracks >= b.workshop && s.elves.crafter >= TOWN.crafterCap[b.workshop];
    if (k === 'barracks') return totalElves(s) >= townElfCap(s) && b.workshop >= 2;
    if (k === 'stable') return s.reindeer >= TOWN.reindeerCap[b.stable];
    return b.workshop > b[k] && w.earned > 500 * b[k];
  }
  switch (k) {
    case 'workshop':
      return w.guide !== 0;
    case 'barracks':
      return s.elves.crafter >= 3;
    case 'stable':
      return w.stashed > 0 && w.sold + w.stashed >= 8;
    case 'mailroom':
      return b.stable >= 1;
    case 'lounge':
      return b.barracks >= 1 && b.mailroom >= 1;
    case 'backroom':
      return w.sold >= 40 && b.barracks >= 1;
    case 'vault':
      return w.earned >= 380 && b.mailroom >= 1;
    case 'lab':
      return b.mailroom >= 1 && s.reindeer >= 4;
  }
}

/** Every pad on the ground right now, cheapest story first. */
export function townPads(s: GameState): Pad[] {
  const w = town(s);
  const m = priceMul(s);
  const out: Pad[] = [];
  const add = (id: PadId, title: string, gives: string, cost: number, level?: number) => out.push({ id, title, gives, cost: Math.round(cost), paid: w.paid[id] ?? 0, level });
  for (const k of ['workshop', 'barracks', 'stable', 'mailroom', 'lounge', 'backroom', 'vault', 'lab'] as BuildingKind[]) {
    const lv = s.buildings[k];
    if (lv >= 3 || !buildUnlocked(s, k)) continue;
    const name = k === 'barracks' ? 'Elf house' : BUILDING_LABELS[k].name;
    add(`build:${k}`, lv ? `${name} ${lv + 1}` : name, BUILD_GIVES[k][lv], TOWN.build[k][lv] * (lv ? m : 1), lv + 1);
  }
  const elves = totalElves(s);
  const bed = elves < townElfCap(s);
  // the first hauler ends the walking back and forth: he comes before the third floor of anything
  const hauler = () => add('hire:handler', 'Hauler', 'Carries gifts to the sleigh for you', TOWN.haulerCost[s.elves.handler] * m);
  if (s.buildings.barracks >= 1 && bed && s.elves.handler < 1) hauler();
  if (s.buildings.workshop >= 1 && bed && s.elves.crafter < TOWN.crafterCap[s.buildings.workshop]) add('hire:crafter', 'Elf', 'Makes gifts, wants wages', (TOWN.elfCost + TOWN.elfCostStep * s.elves.crafter) * m);
  if (s.buildings.barracks >= 1 && bed && s.elves.handler >= 1 && s.elves.handler < TOWN.haulerMax) hauler();
  if (s.buildings.mailroom >= 1 && bed && s.elves.snitch < 3) add('hire:snitch', 'Snitch', 'Sniffs out liars in December', TOWN.snitchCost[s.elves.snitch] * m);
  if (s.buildings.stable >= 1 && s.reindeer < TOWN.reindeerCap[s.buildings.stable]) add('reindeer', 'Reindeer', '3 more houses on the Night', (TOWN.reindeerCost + TOWN.reindeerCostStep * (s.reindeer - TOWN.start.reindeer)) * m);
  if (w.sack < 3 && w.sold + w.stashed >= (w.sack === 0 ? 8 : 0)) add('sack', 'Bigger sack', `Carry ${TOWN.carry[w.sack + 1]} at once`, TOWN.sackCost[w.sack] * m);
  const sl = s.sleigh.speed;
  if (s.buildings.stable >= 1 && s.reindeer >= 3 + sl * 2 && sl < 3) add('sleigh', 'Pimp the sleigh', 'Faster, tougher, more coal', TOWN.sleighCost[sl] * m);
  if (s.heat >= TOWN.bribeFrom) add('bribe', 'Bribe', `-${TOWN.bribeHeat} Heat. No receipts`, TOWN.bribeCost * m);
  if (s.strike) add('candy', 'Candy', 'Ends the strike', TOWN.candyCost * m);
  return out;
}

/** Pour up to `amount` Bags into a pad. Applies it when it is paid off. */
export function payPad(s: GameState, id: PadId, amount: number): { spent: number; done: boolean } {
  const pad = townPads(s).find((p) => p.id === id);
  if (!pad) return { spent: 0, done: false };
  const w = town(s);
  const spent = Math.min(amount, pad.cost - pad.paid, Math.max(0, s.bags));
  s.bags -= spent;
  const paid = pad.paid + spent;
  if (paid < pad.cost - 0.01) {
    w.paid[id] = paid;
    return { spent, done: false };
  }
  delete w.paid[id];
  buy(s, id);
  return { spent, done: true };
}

function buy(s: GameState, id: PadId) {
  const w = town(s);
  if (id.startsWith('build:')) {
    const k = id.slice(6) as BuildingKind;
    s.buildings[k]++;
    if (k === 'lab') {
      s.sleigh.timeslow = s.buildings.lab;
      s.spirit += 8;
    }
    if (k === 'lounge') s.morale += 12;
    log(s, `${BUILDING_LABELS[k].name} ${s.buildings[k] > 1 ? `is now level ${s.buildings[k]}` : 'built'}.`);
  } else if (id === 'hire:crafter' || id === 'hire:handler' || id === 'hire:snitch') {
    s.elves[id.slice(5) as 'crafter']++;
    s.yearStats.hired++;
  } else if (id === 'reindeer') s.reindeer++;
  else if (id === 'sack') w.sack++;
  else if (id === 'sleigh') {
    s.sleigh.speed++;
    s.sleigh.handling++;
    s.sleigh.armor++;
    s.sleigh.coal++;
  } else if (id === 'bribe') {
    s.heat -= TOWN.bribeHeat;
    s.yearStats.launders++;
  } else if (id === 'candy') {
    s.morale = Math.max(s.morale, TOWN.candyMood);
    s.strike = false;
    s.yearStats.parties++;
  }
  normalise(s);
}

// ------------------------------------------------------------------ gifts

/** Bench to arms. Returns how many moved. */
export function grabGifts(s: GameState, n = 1): number {
  const w = town(s);
  const k = Math.min(n, w.bench, carryCap(s) - w.carry);
  w.bench -= k;
  w.carry += k;
  return k;
}

/** Arms to the sleigh: Christmas stock, and Spirit. */
export function stashGift(s: GameState): boolean {
  const w = town(s);
  if (w.carry < 1) return false;
  w.carry--;
  w.sleigh++;
  w.stashed++;
  s.spirit = Math.min(BAL.caps.spirit, s.spirit + TOWN.stashSpirit);
  return true;
}

/** Arms to the van: Bags now, and Heat. Returns the price paid. */
export function sellGift(s: GameState): number {
  const w = town(s);
  if (w.carry < 1) return 0;
  w.carry--;
  w.sold++;
  const p = sellPrice(s);
  s.bags += p;
  w.earned += p;
  s.heat += TOWN.sellHeat;
  return p;
}

export function earn(s: GameState, bags: number) {
  s.bags += bags;
  town(s).earned += bags;
}

/** The Humbug helps himself: bench first, then the sleigh. Returns the haul. */
export function humbugGrab(s: GameState, from: 'bench' | 'sleigh'): number {
  const w = town(s);
  const want = Math.round((TOWN.humbugGrab[Math.min(4, s.year - 1)] ?? 12) * (s.buildings.vault > 0 ? TOWN.vaultGuard : 1));
  const n = Math.min(want, w[from]);
  w[from] -= n;
  return n;
}

/** What the sleigh should hold by December, as one number. `sure` once a Mailroom counts the letters. */
export function sleighTarget(s: GameState): { n: number; sure: boolean } {
  const d = demandGuess(s);
  return d ? { n: Math.round((d.low + d.high) / 2), sure: true } : { n: demandRough(s), sure: false };
}

/** The runaway came home. */
export function catchReindeer(s: GameState) {
  s.spirit = Math.min(BAL.caps.spirit, s.spirit + TOWN.straySpirit);
}

/** The runaway kept running. The last one never leaves. */
export function loseReindeer(s: GameState): boolean {
  if (s.reindeer < 2) return false;
  s.reindeer--;
  log(s, 'A reindeer ran off to find himself.');
  return true;
}

/** The saucer got away with a gift-making elf. */
export function loseElf(s: GameState): boolean {
  if (s.elves.crafter < 1) return false;
  s.elves.crafter--;
  s.morale = clamp(s.morale - 8, 0, 100);
  log(s, 'The Greys took an elf. He had two weeks of holiday left.');
  return true;
}

// ------------------------------------------------------------------ the clock

/** Advance the year. Call every frame while playing; never while a card or menu is open. */
export function tickTown(s: GameState, dt: number): TownEvent[] {
  const w = town(s);
  const ev: TownEvent[] = [];
  if (s.phase !== 'planning') return ev;

  // elves
  if (w.bench < benchCap(s)) {
    w.prod += giftRate(s) * (w.guide === 2 || w.guide === 3 ? TOWN.firstGiftsRush : 1) * dt;
    if (w.prod >= 1) {
      const n = Math.min(Math.floor(w.prod), benchCap(s) - w.bench);
      w.prod -= Math.floor(w.prod);
      w.bench += n;
      s.yearStats.produced += n;
      ev.push({ type: 'gift', n });
    }
  }
  // haulers move whole gifts, bench to sleigh
  if (s.elves.handler > 0 && !s.strike && w.bench > 0) {
    const before = w.paid['#haul'] ?? 0;
    const h = before + s.elves.handler * TOWN.haulPerSec * dt;
    const n = Math.min(Math.floor(h), w.bench);
    w.paid['#haul'] = h - Math.floor(h);
    if (n > 0) {
      w.bench -= n;
      w.sleigh += n;
      w.stashed += n;
      s.spirit = Math.min(BAL.caps.spirit, s.spirit + TOWN.stashSpirit * n);
      ev.push({ type: 'haul', n });
    }
  }

  s.heat = Math.max(0, s.heat - TOWN.coolPerSec * dt);
  if (s.heat > s.yearStats.peakHeat) s.yearStats.peakHeat = s.heat;
  if (s.bags > s.yearStats.peakBags) s.yearStats.peakBags = s.bags;

  if (w.boom && (w.boom = Math.max(0, w.boom - dt)) === 0) ev.push({ type: 'boomOver' });

  const from = townMonth(s);
  // the guide holds January open until the first building stands, so nobody loses time reading
  if (w.guide < 0 || w.guide > 1) w.t += dt;
  while (w.schedule.length && w.schedule[0].t <= w.t) {
    const { kind } = w.schedule.shift()!;
    if (kind === 'boom') w.boom = TOWN.boomSec;
    ev.push({ type: 'trouble', kind });
  }
  const to = townMonth(s);
  if (to > from) closeMonth(s, from, to, ev);

  if (s.heat >= BAL.caps.heat && checkGameOver(s)) ev.push({ type: 'gameover' });
  else if (s.phase === 'planning' && w.t >= TOWN_YEAR_SEC) {
    openTownDecember(s);
    ev.push({ type: 'december' });
  }
  return ev;
}

function closeMonth(s: GameState, from: number, to: number, ev: TownEvent[]) {
  const w = town(s);
  const bill = monthlyCosts(s).total;
  const short = s.bags < bill;
  const interest = short ? 0 : Math.round(Math.min((s.bags - bill) * TOWN.vaultRate * s.buildings.vault, TOWN.vaultCap * s.buildings.vault));
  s.bags = Math.max(0, s.bags - bill) + interest;
  const target = TOWN.moodBase + TOWN.moodPerLounge * s.buildings.lounge + clamp((s.spirit - 40) * 0.25, -12, 12);
  s.morale += (target - s.morale) * TOWN.moodDrift;
  if (short) s.morale -= TOWN.unpaidMood;
  s.month = to;
  log(s, `${monthName(from)}: ${short ? 'payday bounced' : `paid $${bill} in wages`}.`);
  ev.push({ type: 'month', month: to, bill, interest, short });

  if (!s.strike && s.morale < BAL.strikeBelow && totalElves(s) > 0) {
    s.strike = true;
    s.yearStats.strikeMonths++;
    log(s, 'The elves are on strike. Picket signs say "NO WAGES NO WRAPPING".');
    ev.push({ type: 'strike', on: true });
  } else if (s.strike && s.morale >= BAL.strikeEndAbove) {
    s.strike = false;
    ev.push({ type: 'strike', on: false });
  }

  if (s.heat >= TOWN.raidFrom) {
    const rng = rngFor(s, 'town-raid');
    if (rng.chance(clamp((s.heat - TOWN.raidFrom) / 45, 0.15, 0.95))) {
      const bags = Math.round(s.bags * TOWN.raidBags * (s.buildings.vault > 0 ? TOWN.vaultGuard : 1));
      const gifts = Math.ceil(w.bench * 0.6);
      s.bags -= bags;
      w.bench -= gifts;
      s.heat -= BAL.raidHeatRelief;
      s.yearStats.raids++;
      log(s, `RAID. Agents in parkas took $${bags} and ${gifts} gifts.`);
      ev.push({ type: 'raid', bags, gifts });
    }
  }
  normalise(s);
}

/** Everything still on the bench or in Santa's arms is thrown in the sleigh, and the letters open. */
export function openTownDecember(s: GameState) {
  const w = town(s);
  w.t = TOWN_YEAR_SEC;
  w.sleigh += w.bench + w.carry;
  w.bench = 0;
  w.carry = 0;
  s.strike = false;
  s.pendingEvent = null;
  normalise(s);
  openDecember(s);
  for (const l of s.december!.letters) {
    l.units *= TOWN.unitMul;
    l.offer.heat = Math.round(l.offer.heat * TOWN.tipHeat);
  }
}

// ------------------------------------------------------------------ visitors

/** Cards whose effects mean something in the town (no Focus, forecasts or training). */
function townSafe(e: EventEffects): boolean {
  if (e.intel || e.training || e.focusNext) return false;
  return !e.gamble || (townSafe(e.gamble.win) && townSafe(e.gamble.lose));
}

/** Deal a visitor's offer, or null when nobody suitable is left this year. */
export function drawVisitor(s: GameState): PendingEvent | null {
  const rng = rngFor(s, 'visitor');
  const pool = EVENT_CARDS.filter(
    (c) => (c.minYear ?? 1) <= s.year && !s.yearStats.eventsSeen.includes(c.id) && (!c.when || c.when(s)) && c.choices.every((x) => townSafe(x.effects)),
  );
  if (!pool.length) return null;
  const card = rng.pick(pool);
  s.yearStats.eventsSeen.push(card.id);
  return townView(eventView(s, card));
}

/** Refresh prices and what is affordable, right before showing the card. */
export function refreshVisitor(s: GameState, p: PendingEvent): PendingEvent {
  const card = getCard(p.cardId);
  return card ? townView(eventView(s, card)) : p;
}

function townView(p: PendingEvent): PendingEvent {
  const fix = (t: string) => t.replace(/([+-]\d+) (toys|tech|luxury|copium|contraband|miracles) stock/g, '$1 gifts').replace(/([+-]\d+) stock/g, '$1 gifts').replace(/morale/g, 'mood').replace(/([+-]1) crafter\b/g, '$1 elf').replace(/([+-]\d+) crafters?\b/g, '$1 elves').replace(/([+-]?)(\d+) Bags/g, '$1$$$2');
  return { ...p, choices: p.choices.map((c) => ({ ...c, reason: c.reason && fix(c.reason), effects: c.effects.map((e) => ({ ...e, text: fix(e.text) })) })) as PendingEvent['choices'] };
}

export function answerVisitor(s: GameState, p: PendingEvent, choice: 0 | 1) {
  const card = getCard(p.cardId);
  if (!card || !p.choices[choice]?.enabled) return;
  const w = town(s);
  // the old rules keep stock per category; the town has one heap
  s.stock.toys = w.sleigh;
  log(s, `${card.title}: ${card.choices[choice].label}.`);
  applyEffects(s, card.choices[choice].effects);
  let sum = 0;
  for (const c of Object.keys(s.stock) as (keyof GameState['stock'])[]) {
    sum += s.stock[c];
    s.stock[c] = 0;
  }
  w.sleigh = Math.max(0, Math.floor(sum));
  s.bags = Math.max(0, s.bags);
  s.reindeer = Math.max(1, s.reindeer);
  normalise(s);
  checkGameOver(s);
}
