/** End of a planning month: production, wages, morale, Heat, events. And the game-over checks. */
import { GIFT_CATEGORIES } from '../core/types';
import { BAL } from './config';
import { openDecember } from './december';
import {
  canProduce,
  contrabandHeat,
  heatDrift,
  lineOutput,
  materialCost,
  miracleSpirit,
  monthlyCosts,
  productionShares,
  raidChance,
  moraleTarget,
  vaultInterest,
} from './economy';
import { applyEffects, drawEvent, getCard } from './events';
import { monthlyIntelGain } from './forecast';
import { rollJobs } from './jobs';
import { resetMonthFlags } from './state';
import type { GameState } from './types';
import { SimError, clone, log, monthName, normalise, rngFor } from './util';

/** Sets phase 'gameover' when Heat hit 100 or Bags were negative two month-ends running. */
export function checkGameOver(s: GameState): boolean {
  if (s.phase === 'gameover') return true;
  if (s.heat >= BAL.caps.heat) {
    s.phase = 'gameover';
    s.gameOver = {
      reason: 'indicted',
      year: s.year,
      month: s.month,
      title: 'Indicted',
      blurb: 'Federal agents in parkas arrive by snowmobile. The charges run to 212 pages. Page 40 is just a photo of the Backroom. The elves testify in exchange for immunity and dental.',
    };
    log(s, 'Heat hit 100. Santa is indicted.');
    return true;
  }
  if (s.negativeMonths >= 2) {
    s.phase = 'gameover';
    s.gameOver = {
      reason: 'bankrupt',
      year: s.year,
      month: s.month,
      title: 'The Elves Walk Out',
      blurb: 'Two months without pay. The elves unplug the line, take the good tinsel and start a rival workshop in a strip mall. It is doing very well. You are not invited to the opening.',
    };
    log(s, 'Two months in the red. The elves have walked out.');
    return true;
  }
  return false;
}

function runProduction(s: GameState) {
  const shares = productionShares(s);
  const out = lineOutput(s);
  let made = 0;
  for (const c of GIFT_CATEGORIES) {
    if (!canProduce(s, c).ok || shares[c] <= 0) {
      s.productionProgress[c] = 0;
      continue;
    }
    const want = out * shares[c] + s.productionProgress[c];
    let units = Math.floor(want);
    const price = materialCost(s, c);
    units = Math.min(units, Math.max(0, Math.floor(s.bags / price)));
    if (c === 'miracles') units = Math.min(units, Math.floor(s.spirit / miracleSpirit(s)));
    s.productionProgress[c] = units === Math.floor(want) ? want - units : 0;
    if (units <= 0) continue;
    s.bags -= units * price;
    s.stock[c] += units;
    made += units;
    if (c === 'miracles') s.spirit -= units * miracleSpirit(s);
    if (c === 'contraband') s.heat += units * contrabandHeat(s);
  }
  s.yearStats.produced += made;
  return made;
}

/** Close the current planning month (January..November). */
export function endMonth(state: GameState): GameState {
  if (state.phase !== 'planning') throw new SimError(state.phase === 'event' ? 'Resolve the event first.' : 'Not a planning month.');
  const s = clone(state);
  const made = runProduction(s);

  const costs = monthlyCosts(s);
  s.bags -= costs.total;
  s.bags += BAL.royalties;
  const interest = vaultInterest(s);
  s.bags += interest;

  // skimming
  if (s.bags > 0 && (s.heat > BAL.skimHeatAbove || s.morale < BAL.skimMoraleBelow)) {
    const skim = Math.round(s.bags * BAL.skimPct * Math.max(0, 1 - BAL.skimCutPerAccountant * s.elves.accountant));
    if (skim > 0) {
      s.bags -= skim;
      log(s, `${skim} Bags went missing. The elves look at their shoes.`);
    }
  }

  // raids: the hotter you run, the likelier the parkas arrive
  if (raidChance(s) > 0) {
    const rng = rngFor(s, 'raid');
    if (rng.chance(raidChance(s))) {
      const pct = BAL.raidBagsPct * (s.buildings.vault > 0 ? 0.5 : 1);
      const lost = s.bags > 0 ? Math.round(s.bags * pct) : 0;
      const seized = s.stock.contraband;
      s.bags -= lost;
      s.stock.contraband = 0;
      s.heat -= BAL.raidHeatRelief;
      s.morale -= BAL.raidMorale;
      s.yearStats.raids++;
      log(s, `RAID. Agents in parkas took ${lost} Bags${seized ? ` and ${seized} contraband` : ''}. They left the candy canes.`);
    }
  }

  const unpaid = s.bags < 0;
  const target = moraleTarget(s);
  s.morale += (target - s.morale) * BAL.moraleDrift;
  if (unpaid) s.morale -= BAL.unpaidMorale;
  s.heat -= heatDrift(s);
  s.intel += monthlyIntelGain(s);
  s.training += s.elves.handler * BAL.trainPerHandler;
  s.negativeMonths = unpaid ? s.negativeMonths + 1 : 0;

  if (!s.strike && s.morale < BAL.strikeBelow) {
    s.strike = true;
    log(s, 'The elves are on strike. Picket signs say "NO WAGES NO WRAPPING".');
  } else if (s.strike && s.morale >= BAL.strikeEndAbove) {
    s.strike = false;
    log(s, 'The strike is over. The picket signs are recycled into gift tags.');
  }
  if (s.strike) s.yearStats.strikeMonths++;

  log(s, `${monthName(s.month)} closed: ${made} ${made === 1 ? 'unit' : 'units'} made, ${costs.total} Bags in wages and upkeep${unpaid ? ', and the account is in the red' : ''}.`);
  normalise(s);
  if (checkGameOver(s)) return s;

  s.pendingEvent = drawEvent(s);

  // open the next month
  s.month++;
  s.monthFlags = resetMonthFlags();
  s.focus = Math.max(1, s.focusMax + s.focusNext - (s.strike ? 1 : 0));
  s.focusNext = 0;
  if (s.month <= 10) s.jobs = rollJobs(s);
  else s.jobs = [];

  if (s.pendingEvent) s.phase = 'event';
  else if (s.month === 11) openDecember(s);
  else s.phase = 'planning';
  return s;
}

/** Pick choice 0 or 1 of the pending event card. */
export function resolveEvent(state: GameState, choice: 0 | 1): GameState {
  if (state.phase !== 'event' || !state.pendingEvent) throw new SimError('No event to resolve.');
  const view = state.pendingEvent.choices[choice];
  if (!view) throw new SimError('Bad choice.');
  if (!view.enabled) throw new SimError(view.reason ?? 'That choice is not available.');
  const card = getCard(state.pendingEvent.cardId);
  if (!card) throw new SimError(`Unknown event ${state.pendingEvent.cardId}`);
  const s = clone(state);
  log(s, `${card.title}: ${card.choices[choice].label}.`);
  applyEffects(s, card.choices[choice].effects);
  s.focus = Math.max(0, s.focus + s.focusNext);
  s.focusNext = 0;
  s.pendingEvent = null;
  normalise(s);
  if (checkGameOver(s)) return s;
  if (s.month === 11) openDecember(s);
  else s.phase = 'planning';
  return s;
}

