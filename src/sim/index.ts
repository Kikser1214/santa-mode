/**
 * Santa Mode rules engine. Pure, deterministic, JSON state. See src/sim/README.md.
 * Every function that changes the game takes a GameState and returns a NEW GameState
 * (the input is never mutated). Invalid moves throw SimError; check `enabled` / `can*` first.
 */
import { BAL } from './config';
import { barracksCap, heatDrift, magicFromSpirit, monthlyCosts, productionPreview, sleighSlots, sleighStats, stableCap, totalElves, vaultInterest } from './economy';
import { monthlyIntelGain } from './forecast';
import type { GameState } from './types';
import { monthName } from './util';

export * from './types';
export { BAL, TOWN, BUILDING_LABELS, CATEGORY_LABELS, ROLE_LABELS, SLEIGH_LABELS } from './config';
export { SimError } from './util';
export { newGame, saveGame, loadGame } from './state';
export { getAvailableActions, applyAction, setProduction, describeAction } from './actions';
export { endMonth, resolveEvent } from './month';
export { getForecast, clarityLabel } from './forecast';
export { investigate, decide, canDecide, rushCraft, rushQuote, getMailroomSummary, lockManifest, getNightSetup, nightSeconds, rushGifts, rushGiftPrice, giftsNeeded } from './december';
export * from './town';
export * from './townmap';
export * from './townbot';
export { simulateNight } from './night';
export { applyNightResult, badYear, startNextYear, gradeFor } from './reckoning';
export { BADGES, badgeById, type Badge } from './badges';
export { EVENT_CARDS } from './events';
export { configureSim } from './inbox';
export { productionPreview, sleighStats, type ProductionPreview } from './economy';
export { BOTS, greedyBot, idleBot, plannerBot, randomBot, saintBot, villainBot, playCampaign, type Bot, type CampaignResult } from './bots';

export interface Status {
  year: number;
  month: number;
  monthName: string;
  phase: GameState['phase'];
  focus: number;
  focusMax: number;
  bags: number;
  spirit: number;
  heat: number;
  morale: number;
  strike: boolean;
  elves: number;
  elfCap: number;
  reindeer: number;
  reindeerCap: number;
  /** Wages + upkeep due at the end of this month. */
  monthlyCosts: number;
  /** Rough Bags change at month end: royalties + interest - costs - this month's materials. */
  projectedNet: number;
  heatDriftPerMonth: number;
  intelPerMonth: number;
  /** Magic the sleigh would carry tonight. */
  magic: number;
  sleighSlots: number;
  negativeMonths: number;
  /** Plain-English warnings for the HUD. */
  warnings: string[];
}

/** Everything the planning HUD needs in one call. */
export function getStatus(s: GameState): Status {
  const costs = monthlyCosts(s);
  const prod = productionPreview(s);
  const net = BAL.royalties + vaultInterest(s) - costs.total - prod.bags;
  const warnings: string[] = [];
  if (s.negativeMonths >= 1) warnings.push('The account is in the red. One more month like this and the elves walk out.');
  else if (s.bags + net < 0 && s.phase === 'planning') warnings.push('At this rate the account goes negative this month.');
  if (s.heat >= 80) warnings.push('Heat is critical. At 100 Santa is indicted.');
  else if (s.heat >= 60) warnings.push('Heat is high: drones will be out on the Night.');
  if (s.strike) warnings.push('The elves are on strike: no production and one less Focus.');
  else if (s.morale < BAL.strikeBelow + 10) warnings.push('Morale is low. A strike is coming.');
  if (s.elves.crafter > (BAL.workshopCrafterCap[s.buildings.workshop] ?? 0)) warnings.push('More crafters than the Workshop has lines for. Upgrade the Workshop.');
  return {
    year: s.year,
    month: s.month,
    monthName: monthName(s.month),
    phase: s.phase,
    focus: s.focus,
    focusMax: s.focusMax,
    bags: s.bags,
    spirit: s.spirit,
    heat: s.heat,
    morale: s.morale,
    strike: s.strike,
    elves: totalElves(s),
    elfCap: barracksCap(s),
    reindeer: s.reindeer,
    reindeerCap: stableCap(s),
    monthlyCosts: costs.total,
    projectedNet: Math.round(net),
    heatDriftPerMonth: -heatDrift(s),
    intelPerMonth: Math.round(monthlyIntelGain(s) * 1000) / 1000,
    magic: magicFromSpirit(s),
    sleighSlots: sleighSlots(s),
    negativeMonths: s.negativeMonths,
    warnings,
  };
}

export { sleighStats as getSleighStats };
