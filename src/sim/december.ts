/** December: the Mailroom. Investigate, decide, rush-craft, lock the manifest. */
import { GIFT_CATEGORIES, type GiftCategory, type NightDelivery, type NightSetup } from '../core/types';
import { BAL, TOWN } from './config';
import { canProduce, magicFromSpirit, mailroomRead, materialCost, miracleSpirit, sleighSlots, sleighStats, snitchHours, spiritPerMagic } from './economy';
import type { Decision, GameState, MailroomSummary } from './types';
import { SimError, clone, log, mapCats, normalise, zeroCats } from './util';

/** Called when December starts. Reads as many letters as the Mailroom can. */
export function openDecember(s: GameState) {
  s.month = 11;
  s.phase = 'mailroom';
  s.jobs = [];
  const read = mailroomRead(s);
  const all = s.hidden.inbox;
  const letters = all.slice(0, read).map((x) => clone(x.letter));
  const hours = snitchHours(s);
  s.december = {
    letters,
    unread: Math.max(0, all.length - read),
    snitchHours: hours,
    snitchHoursMax: hours,
    decisions: {},
    capacity: sleighSlots(s),
    rushed: 0,
    rushPrice: mapCats((c) => Math.round(materialCost(s, c) * BAL.rushMult)),
    rushSpiritPrice: Math.round(miracleSpirit(s) * BAL.rushMult * 10) / 10,
    setup: null,
    spiritPerMagic: spiritPerMagic(s),
  };
  log(s, `December. ${all.length} letters arrived${s.december.unread ? `; the Mailroom could only read ${read}` : ''}.`);
}

function needDecember(s: GameState) {
  if (s.phase !== 'mailroom' || !s.december) throw new SimError('The Mailroom is closed.');
  return s.december;
}

/** Town games keep one pool of gifts: units promised by the current deliver decisions. */
export function giftsNeeded(s: GameState): number {
  let n = 0;
  for (const l of s.december?.letters ?? []) if (s.december!.decisions[l.id] === 'deliver') n += l.units;
  return n;
}

/** Town games: Bags for one last-minute gift. */
export function rushGiftPrice(s: GameState): number {
  return Math.round(TOWN.rushPrice * (1 + 0.12 * (s.year - 1)));
}

/** Stock needed by the current deliver decisions. */
export function stockNeeded(s: GameState, decisions = s.december?.decisions ?? {}): Record<GiftCategory, number> {
  const need = zeroCats();
  for (const l of s.december?.letters ?? []) if (decisions[l.id] === 'deliver') need[l.wish] += l.units;
  return need;
}

function slotsUsed(s: GameState) {
  let n = 0;
  for (const d of Object.values(s.december?.decisions ?? {})) if (d === 'deliver' || d === 'coal') n++;
  return n;
}

/** Spend snitch hours to reveal a letter's true alignment and tells. */
export function investigate(state: GameState, letterId: string): GameState {
  const d0 = needDecember(state);
  const l0 = d0.letters.find((l) => l.id === letterId);
  if (!l0) throw new SimError('No such letter.');
  if (l0.investigated) throw new SimError('Already investigated.');
  if (d0.snitchHours < l0.investigateCost) throw new SimError(`Needs ${l0.investigateCost} snitch hours.`);
  const s = clone(state);
  const d = s.december!;
  const l = d.letters.find((x) => x.id === letterId)!;
  const truth = s.hidden.inbox.find((x) => x.letter.id === letterId)!.truth;
  d.snitchHours -= l.investigateCost;
  l.investigated = true;
  const tells = truth.tells.length ? truth.tells.slice() : [truth.alignment === 'nice' ? 'Checks out. Wallet history is boring in the good way.' : 'Openly naughty. They are not even hiding it.'];
  l.revealed = { alignment: truth.alignment, disguised: truth.disguised, tells };
  s.yearStats.investigations++;
  if (truth.disguised) {
    s.yearStats.exposed++;
    // the real offer: a disguised sender tips nothing and brings Heat
    log(s, `${l.from} is not who they say they are.`);
  }
  return s;
}

export function canDecide(s: GameState, letterId: string, decision: Decision): { ok: boolean; reason?: string } {
  const d = s.december;
  if (s.phase !== 'mailroom' || !d) return { ok: false, reason: 'The Mailroom is closed.' };
  const l = d.letters.find((x) => x.id === letterId);
  if (!l) return { ok: false, reason: 'No such letter.' };
  const prev = d.decisions[letterId] ?? 'ignore';
  if (prev === decision) return { ok: true };
  const usesSlot = (x: Decision) => x === 'deliver' || x === 'coal';
  if (usesSlot(decision) && !usesSlot(prev) && slotsUsed(s) >= d.capacity) return { ok: false, reason: `The sleigh is full (${d.capacity} slots). Buy reindeer next year.` };
  if (decision === 'deliver' && s.town) {
    // a gift is a gift in the town: no building decides in December what may go in the box
    const need = giftsNeeded(s) + l.units;
    if (need > s.town.sleigh) return { ok: false, reason: `Not enough gifts: ${s.town.sleigh - giftsNeeded(s)} left, this wish takes ${l.units}.` };
    return { ok: true };
  }
  if (decision === 'deliver') {
    if (!canProduce(s, l.wish).ok && s.stock[l.wish] < l.units) return { ok: false, reason: canProduce(s, l.wish).reason };
    const need = stockNeeded(s)[l.wish] + l.units;
    if (need > s.stock[l.wish]) return { ok: false, reason: `Not enough ${l.wish} in stock (${s.stock[l.wish]} on hand, ${need} needed). Rush-craft more.` };
  }
  return { ok: true };
}

/** Deliver, coal or ignore a letter. */
export function decide(state: GameState, letterId: string, decision: Decision): GameState {
  needDecember(state);
  const r = canDecide(state, letterId, decision);
  if (!r.ok) throw new SimError(r.reason ?? 'Not allowed.');
  const s = clone(state);
  s.december!.decisions[letterId] = decision;
  return s;
}

export function rushQuote(s: GameState, category: GiftCategory, units: number) {
  const d = s.december;
  const price = d ? d.rushPrice[category] : Math.round(materialCost(s, category) * BAL.rushMult);
  const spirit = category === 'miracles' ? (d ? d.rushSpiritPrice : miracleSpirit(s) * BAL.rushMult) * units : 0;
  const heat = category === 'contraband' ? Math.round(units * 1.5 * 10) / 10 : 0;
  const block = !canProduce(s, category).ok ? canProduce(s, category).reason : s.bags < price * units ? `Needs $${price * units}.` : s.spirit < spirit ? `Needs ${Math.ceil(spirit)} Spirit.` : undefined;
  return { bags: price * units, spirit: Math.round(spirit * 10) / 10, heat, enabled: !block && units > 0, reason: block };
}

/** Rush-craft units in December at about three times the material cost. */
export function rushCraft(state: GameState, category: GiftCategory, units: number): GameState {
  needDecember(state);
  units = Math.floor(units);
  if (units <= 0) throw new SimError('Rush at least one unit.');
  const q = rushQuote(state, category, units);
  if (!q.enabled) throw new SimError(q.reason ?? 'Cannot rush that.');
  const s = clone(state);
  s.bags -= q.bags;
  s.spirit -= q.spirit;
  s.heat += q.heat;
  s.stock[category] += units;
  s.december!.rushed += units;
  s.yearStats.rushUnits += units;
  log(s, `Rush job: ${units} ${category}. The elves are not speaking to you.`);
  normalise(s);
  return s;
}

/** Town games: buy last-minute gifts for the sleigh. */
export function rushGifts(state: GameState, units: number): GameState {
  needDecember(state);
  if (!state.town) throw new SimError('Rush crafting works per category here.');
  units = Math.floor(units);
  const price = rushGiftPrice(state) * units;
  if (units <= 0) throw new SimError('Rush at least one gift.');
  if (state.bags < price) throw new SimError(`Needs $${price}.`);
  const s = clone(state);
  s.bags -= price;
  s.town!.sleigh += units;
  s.december!.rushed += units;
  s.yearStats.rushUnits += units;
  log(s, `Rush job: ${units} ${units === 1 ? 'gift' : 'gifts'}. The elves are not speaking to you.`);
  normalise(s);
  return s;
}

export function getMailroomSummary(s: GameState): MailroomSummary {
  const d = s.december;
  const empty = zeroCats();
  if (!d) {
    return { total: 0, unread: 0, capacity: 0, slotsUsed: 0, deliver: 0, coal: 0, ignore: 0, undecided: 0, needed: empty, stock: { ...s.stock }, promisedBags: 0, promisedSpirit: 0, promisedHeat: 0, snitchHours: 0, magic: 0, canLock: false, reason: 'The Mailroom is closed.' };
  }
  let deliver = 0, coal = 0, ignore = 0, undecided = 0, pb = 0, ps = 0, ph = 0;
  for (const l of d.letters) {
    const dec = d.decisions[l.id];
    if (!dec) undecided++;
    else if (dec === 'deliver') {
      deliver++;
      pb += l.offer.bags;
      ps += l.offer.spirit;
      ph += l.offer.heat;
    } else if (dec === 'coal') coal++;
    else ignore++;
  }
  const needed = stockNeeded(s);
  let reason: string | undefined;
  const gifts = s.town ? { have: s.town.sleigh, need: giftsNeeded(s), rushPrice: rushGiftPrice(s) } : undefined;
  if (gifts && gifts.need > gifts.have) reason = 'You promised more gifts than you have.';
  if (!gifts) for (const c of GIFT_CATEGORIES) if (needed[c] > s.stock[c]) reason = `Not enough ${c} for the manifest.`;
  if (deliver + coal === 0) reason = reason ?? undefined;
  return {
    total: d.letters.length + d.unread,
    unread: d.unread,
    capacity: d.capacity,
    slotsUsed: deliver + coal,
    deliver,
    coal,
    ignore,
    undecided,
    needed,
    stock: { ...s.stock },
    gifts,
    promisedBags: pb,
    promisedSpirit: ps,
    promisedHeat: ph,
    snitchHours: d.snitchHours,
    magic: magicFromSpirit(s),
    canLock: s.phase === 'mailroom' && !reason,
    reason,
  };
}

export function nightThreats(s: GameState) {
  const y = s.year;
  const drones = s.heat < BAL.dronesHeatFrom ? 0 : Math.round((s.heat - BAL.dronesHeatFrom + 12) * BAL.dronesPerHeat * (1 + BAL.dronesYearGrowth * (y - 1)));
  return {
    ufos: Math.round(BAL.ufosBase + BAL.ufosPerYear * y + s.yearStats.extraUfos),
    turrets: Math.round(BAL.turretsBase + BAL.turretsPerYear * y),
    drones,
  };
}

/** Seconds until sunrise in a town game: tight enough that dawdling costs houses, a little tighter every year. */
export const nightSeconds = (year: number, houses: number) => Math.min(TOWN.nightMax, Math.max(120, Math.round(60 + (9 - 0.2 * (Math.min(5, year) - 1)) * houses)));

/** Lock the manifest: consumes the stock, builds the NightSetup, moves to phase 'night'. */
export function lockManifest(state: GameState): { state: GameState; setup: NightSetup } {
  needDecember(state);
  const sum = getMailroomSummary(state);
  if (!sum.canLock) throw new SimError(sum.reason ?? 'Cannot lock.');
  const s = clone(state);
  const d = s.december!;
  const deliveries: NightDelivery[] = [];
  let naughtyApparent = 0;
  for (const l of d.letters) {
    const dec = d.decisions[l.id] ?? 'ignore';
    if (dec === 'ignore') continue;
    const truth = s.hidden.inbox.find((x) => x.letter.id === l.id)!.truth;
    if (dec === 'deliver') {
      if (s.town) s.town.sleigh = Math.max(0, s.town.sleigh - l.units);
      else s.stock[l.wish] -= l.units;
      if (l.apparent === 'naughty') naughtyApparent++;
    }
    deliveries.push({
      id: `d-${l.id}`,
      letterId: l.id,
      from: l.from,
      alignment: truth.alignment,
      payload: dec === 'deliver' ? 'gift' : 'coal',
      category: l.wish,
      tier: l.tier,
    });
  }
  const gifts = deliveries.filter((x) => x.payload === 'gift').length;
  const setup: NightSetup = {
    seed: (s.seed ^ (s.year * 0x9e3779b1)) >>> 0,
    year: s.year,
    deliveries,
    sleigh: sleighStats(s),
    threats: nightThreats(s),
    durationSec: s.town ? nightSeconds(s.year, deliveries.length) : BAL.durationSec,
    magic: magicFromSpirit(s),
    reindeer: s.reindeer,
    badSanta: s.heat >= 60 || (gifts > 0 && naughtyApparent / gifts > 0.6),
  };
  d.setup = setup;
  s.phase = 'night';
  log(s, `Manifest locked: ${gifts} gifts, ${deliveries.length - gifts} lumps of coal. Sunrise in ${setup.durationSec} seconds.`);
  normalise(s);
  return { state: s, setup };
}

export function getNightSetup(s: GameState): NightSetup | null {
  return s.december?.setup ?? null;
}
