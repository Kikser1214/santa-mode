/** Derived numbers: wages, caps, production, sleigh stats. Pure reads of GameState. */
import { ELF_ROLES, GIFT_CATEGORIES, type GiftCategory, type SleighStats } from '../core/types';
import { BAL, TOWN } from './config';
import type { GameState } from './types';
import { clamp, yearMul, zeroCats } from './util';

export const totalElves = (s: GameState) => ELF_ROLES.reduce((n, r) => n + s.elves[r], 0);
export const barracksCap = (s: GameState) => BAL.barracksCap[s.buildings.barracks] ?? 0;
export const stableCap = (s: GameState) => BAL.stableCap[s.buildings.stable] ?? 0;
/** Town games open a few letters by hand even without a Mailroom. */
export const mailroomRead = (s: GameState) => (s.town && s.buildings.mailroom === 0 ? TOWN.lettersByHand : BAL.mailroomRead[s.buildings.mailroom] ?? 0);

export function wageOf(s: GameState, role: (typeof ELF_ROLES)[number]) {
  return BAL.wages[role] * yearMul(s.year, BAL.wageGrowth);
}

export function wageCut(s: GameState) {
  return Math.min(BAL.wageCutMax, s.elves.accountant * BAL.wageCutPerAccountant);
}

/** Wages + reindeer upkeep per month, after accountants. */
export function monthlyCosts(s: GameState) {
  if (s.town) {
    const w = Math.round(totalElves(s) * TOWN.wage * yearMul(s.year, BAL.wageGrowth));
    return { wages: w, upkeep: 0, total: w };
  }
  let wages = 0;
  for (const r of ELF_ROLES) wages += s.elves[r] * wageOf(s, r);
  wages *= 1 - wageCut(s);
  const upkeep = s.reindeer * BAL.reindeerUpkeep;
  return { wages: Math.round(wages), upkeep, total: Math.round(wages) + upkeep };
}

export function vaultInterest(s: GameState) {
  const lv = s.buildings.vault;
  if (lv <= 0 || s.bags <= 0) return 0;
  return Math.round(Math.min(s.bags * BAL.vaultRate * lv, BAL.vaultCapPerLevel * lv));
}

export function materialCost(s: GameState, c: GiftCategory) {
  return BAL.material[c] * yearMul(s.year, BAL.materialGrowth);
}

export function canProduce(s: GameState, c: GiftCategory): { ok: boolean; reason?: string } {
  if (c === 'contraband' && s.buildings.backroom < 1) return { ok: false, reason: 'Needs the Backroom.' };
  if (c === 'miracles' && s.buildings.lab < 1) return { ok: false, reason: 'Needs the Lab.' };
  return { ok: true };
}

export function miracleSpirit(s: GameState) {
  return BAL.labSpiritPerUnit[s.buildings.lab] ?? 3;
}

export function contrabandHeat(s: GameState) {
  return BAL.backroomHeatPerUnit[s.buildings.backroom] ?? 0.6;
}

export function effectiveCrafters(s: GameState) {
  if (s.strike) return 0;
  return Math.min(s.elves.crafter, BAL.workshopCrafterCap[s.buildings.workshop] ?? 0);
}

/** Units per month the line can make at current morale, before costs. */
export function lineOutput(s: GameState, overtime = s.monthFlags.overtime) {
  const moraleF = 0.6 + 0.4 * (s.morale / 100);
  return effectiveCrafters(s) * BAL.unitsPerCrafter * (BAL.workshopMult[s.buildings.workshop] ?? 1) * moraleF * (overtime ? BAL.overtimeMult : 1);
}

/** Normalised production shares for categories that can actually be produced. */
export function productionShares(s: GameState): Record<GiftCategory, number> {
  const out = zeroCats();
  let sum = 0;
  for (const c of GIFT_CATEGORIES) {
    if (!canProduce(s, c).ok) continue;
    const w = Math.max(0, s.production[c] || 0);
    out[c] = w;
    sum += w;
  }
  if (sum <= 0) return zeroCats();
  for (const c of GIFT_CATEGORIES) out[c] /= sum;
  return out;
}

export interface ProductionPreview {
  crafters: number;
  crafterCap: number;
  /** Expected units this month per category. */
  units: Record<GiftCategory, number>;
  /** Bags this month's plan will spend on materials. */
  bags: number;
  spirit: number;
  heat: number;
  shares: Record<GiftCategory, number>;
  blocked: Partial<Record<GiftCategory, string>>;
  materialCost: Record<GiftCategory, number>;
}

export function productionPreview(s: GameState): ProductionPreview {
  const shares = productionShares(s);
  const out = lineOutput(s);
  const units = zeroCats();
  const mat = zeroCats();
  const blocked: Partial<Record<GiftCategory, string>> = {};
  let bags = 0;
  let spirit = 0;
  let heat = 0;
  for (const c of GIFT_CATEGORIES) {
    mat[c] = Math.round(materialCost(s, c) * 10) / 10;
    const r = canProduce(s, c);
    if (!r.ok) blocked[c] = r.reason;
    units[c] = Math.round(out * shares[c] * 10) / 10;
    bags += units[c] * materialCost(s, c);
    if (c === 'miracles') spirit += units[c] * miracleSpirit(s);
    if (c === 'contraband') heat += units[c] * contrabandHeat(s);
  }
  return {
    crafters: effectiveCrafters(s),
    crafterCap: BAL.workshopCrafterCap[s.buildings.workshop] ?? 0,
    units,
    bags: Math.round(bags),
    spirit: Math.round(spirit * 10) / 10,
    heat: Math.round(heat * 10) / 10,
    shares,
    blocked,
    materialCost: mat,
  };
}

export function sleighSlots(s: GameState) {
  return BAL.slotsBase + BAL.slotsPerReindeer * s.reindeer;
}

export function sleighStats(s: GameState): SleighStats {
  const u = s.sleigh;
  return {
    topSpeed: Math.round(clamp(34 + 1.5 * s.reindeer + s.training * 0.06 + 5 * u.speed, 30, 70) * 10) / 10,
    handling: Math.round(clamp(0.35 + 0.13 * u.handling + s.training * 0.002, 0.2, 0.95) * 100) / 100,
    armor: 2 + 2 * u.armor,
    coalAmmo: 6 + 5 * u.coal,
  };
}

export function spiritPerMagic(s: GameState) {
  return BAL.spiritPerMagic / (1 + BAL.timeslowMagicBonus * s.sleigh.timeslow);
}

export function magicFromSpirit(s: GameState) {
  return Math.floor(s.spirit / spiritPerMagic(s));
}

export function snitchHours(s: GameState) {
  return BAL.snitchHoursBase + BAL.snitchHoursPerSnitch * s.elves.snitch + BAL.snitchHoursPerMailroom * Math.max(0, s.buildings.mailroom - 1);
}

export function heatDrift(s: GameState) {
  return BAL.heatDrift + BAL.heatPerFixer * s.elves.fixer;
}

/** Chance of a raid at this month's end: zero below raidHeatFrom, rising steeply toward 100. */
export function raidChance(s: GameState) {
  if (s.heat < BAL.raidHeatFrom) return 0;
  const x = (s.heat - BAL.raidHeatFrom) / (100 - BAL.raidHeatFrom);
  return Math.round(BAL.raidChanceMax * x * x * 1000) / 1000;
}

/** Where morale settles: base + Lounge, plus or minus Christmas Spirit (a spiritless Pole is a grim place to work). */
export function moraleTarget(s: GameState) {
  const spiritTerm = clamp((s.spirit - BAL.moraleSpiritPivot) * BAL.moralePerSpirit, -BAL.moraleSpiritMaxPenalty, BAL.moraleSpiritMaxBonus);
  return BAL.moraleBase + BAL.moralePerLounge * s.buildings.lounge + spiritTerm;
}
