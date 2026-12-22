/**
 * Headless bots that play whole campaigns. Used by tools/balance.ts and the tests.
 * They only use the public API, exactly like the UI would.
 */
import { createRng, type Rng } from '../core/rng';
import { GIFT_CATEGORIES, type GiftCategory } from '../core/types';
import { applyAction, getAvailableActions } from './actions';
import { BAL } from './config';
import { nightThreats, decide, getMailroomSummary, investigate, lockManifest, rushQuote, rushCraft, canDecide } from './december';
import { monthlyCosts, productionPreview, sleighSlots, mailroomRead } from './economy';
import { getForecast } from './forecast';
import { endMonth, resolveEvent } from './month';
import { simulateNight } from './night';
import { applyNightResult, startNextYear } from './reckoning';
import { newGame } from './state';
import type { Action, ActionOption, GameState, Grade, Letter } from './types';

export interface Bot {
  name: string;
  skill: number;
  /** Take planning actions for the current month (do not call endMonth). */
  plan(s: GameState, rng: Rng): GameState;
  event(s: GameState, rng: Rng): 0 | 1;
  mailroom(s: GameState, rng: Rng): GameState;
}

// ------------------------------------------------------------------ helpers

export function tryAct(s: GameState, a: Action): GameState | null {
  const o = getAvailableActions(s).find((x) => sameAction(x.action, a));
  if (!o || !o.enabled) return null;
  return applyAction(s, a);
}

function sameAction(a: Action, b: Action) {
  return JSON.stringify(a) === JSON.stringify(b);
}

const opts = (s: GameState) => getAvailableActions(s).filter((o) => o.enabled);
const reserve = (s: GameState, months: number) => monthlyCosts(s).total * months;

function firstJob(s: GameState, kind: 'dirty' | 'clean' | 'legit', best = true): ActionOption | undefined {
  const js = opts(s).filter((o) => o.action.type === 'job' && s.jobs.find((j) => j.id === (o.action as { jobId: string }).jobId)?.kind === kind);
  js.sort((a, b) => {
    const ja = s.jobs.find((j) => j.id === (a.action as { jobId: string }).jobId)!;
    const jb = s.jobs.find((j) => j.id === (b.action as { jobId: string }).jobId)!;
    return best ? jb.bags + jb.spirit * 4 - (ja.bags + ja.spirit * 4) : 0;
  });
  return js[0];
}

/** Forecast centre per category. */
function demand(s: GameState) {
  const f = getForecast(s);
  const c: Record<GiftCategory, number> = { toys: 0, tech: 0, luxury: 0, copium: 0, contraband: 0, miracles: 0 };
  for (const k of GIFT_CATEGORIES) c[k] = (f.units[k].low + f.units[k].high) / 2;
  const hi: Record<GiftCategory, number> = { toys: 0, tech: 0, luxury: 0, copium: 0, contraband: 0, miracles: 0 };
  for (const k of GIFT_CATEGORIES) hi[k] = f.units[k].high;
  return { f, c, hi, naughty: (f.naughtyShare.low + f.naughtyShare.high) / 2, naughtyHi: f.naughtyShare.high, letters: (f.letters.low + f.letters.high) / 2 };
}

function setPlan(s: GameState, w: Partial<Record<GiftCategory, number>>): GameState {
  const plan: Partial<Record<GiftCategory, number>> = {};
  for (const k of GIFT_CATEGORIES) plan[k] = Math.max(0, w[k] ?? 0);
  return applyAction(s, { type: 'setProduction', plan });
}

/** Production toward the gap between forecast demand (scaled) and stock. */
function planToward(s: GameState, want: Partial<Record<GiftCategory, number>>) {
  const w: Partial<Record<GiftCategory, number>> = {};
  let any = false;
  for (const k of GIFT_CATEGORIES) {
    const gap = (want[k] ?? 0) - s.stock[k];
    if (gap > 0) {
      w[k] = gap;
      any = true;
    }
  }
  if (!any) return setPlan(s, {});
  return setPlan(s, w);
}

function decemberFill(
  s: GameState,
  rank: (l: Letter) => number | null,
  opt: { rush: boolean; reserve: number; coalNaughty: boolean; investigate: (l: Letter) => number | null; heatCap?: number },
): GameState {
  // investigate first
  const d0 = s.december!;
  const inv = d0.letters.map((l) => ({ l, p: opt.investigate(l) })).filter((x) => x.p !== null).sort((a, b) => b.p! - a.p!);
  for (const { l } of inv) {
    const d = s.december!;
    const cur = d.letters.find((x) => x.id === l.id)!;
    if (cur.investigated || d.snitchHours < cur.investigateCost) continue;
    s = investigate(s, l.id);
  }
  const ranked = s.december!.letters.map((l) => ({ l, r: rank(l) })).filter((x) => x.r !== null).sort((a, b) => b.r! - a.r!);
  for (const { l } of ranked) {
    if (getMailroomSummary(s).slotsUsed >= s.december!.capacity) break;
    if (opt.heatCap !== undefined && getMailroomSummary(s).promisedHeat + l.offer.heat > opt.heatCap) continue;
    if (canDecide(s, l.id, 'deliver').ok) {
      s = decide(s, l.id, 'deliver');
      continue;
    }
    if (opt.rush) {
      const have = s.stock[l.wish] - getMailroomSummary(s).needed[l.wish];
      const need = l.units - Math.max(0, have);
      const q = rushQuote(s, l.wish, need);
      if (q.enabled && s.bags - q.bags >= opt.reserve) {
        s = rushCraft(s, l.wish, need);
        if (canDecide(s, l.id, 'deliver').ok) s = decide(s, l.id, 'deliver');
      }
    }
  }
  if (opt.coalNaughty) {
    for (const l of s.december!.letters) {
      if (getMailroomSummary(s).slotsUsed >= s.december!.capacity) break;
      if (s.december!.decisions[l.id]) continue;
      const naughty = l.revealed ? l.revealed.alignment === 'naughty' : l.apparent === 'naughty';
      if (naughty && canDecide(s, l.id, 'coal').ok) s = decide(s, l.id, 'coal');
    }
  }
  return s;
}

const looksNice = (l: Letter) => (l.revealed ? l.revealed.alignment === 'nice' : l.apparent === 'nice');

// ------------------------------------------------------------------ bots

export const randomBot: Bot = {
  name: 'random',
  skill: 0.4,
  plan(s, rng) {
    if (rng.chance(0.3)) {
      const w: Partial<Record<GiftCategory, number>> = {};
      for (const k of GIFT_CATEGORIES) w[k] = rng.int(0, 3);
      s = setPlan(s, w);
    }
    for (let i = 0; i < 6 && s.phase === 'planning' && s.focus > 0; i++) {
      if (rng.chance(0.2)) break;
      const o = opts(s);
      if (!o.length) break;
      s = applyAction(s, rng.pick(o).action);
    }
    return s;
  },
  event: (_s, rng) => (rng.chance(0.5) ? 0 : 1),
  mailroom(s, rng) {
    for (const l of s.december!.letters) {
      if (rng.chance(0.3) && s.december!.snitchHours >= l.investigateCost) s = investigate(s, l.id);
      const r = rng();
      const dec = r < 0.5 ? 'deliver' : r < 0.7 ? 'coal' : 'ignore';
      if (canDecide(s, l.id, dec).ok) s = decide(s, l.id, dec);
    }
    return s;
  },
};

function survivalMoney(s: GameState, allowDirty: boolean): GameState {
  // keep at least two months of costs in the bank
  let guard = 0;
  while (s.focus > 0 && s.bags < reserve(s, 2) + productionPreview(s).bags && guard++ < 3) {
    const j = firstJob(s, 'legit') ?? (allowDirty ? firstJob(s, 'dirty') : undefined);
    if (!j) break;
    s = applyAction(s, j.action);
  }
  return s;
}

/** Keep the company in shape: crafters, sleigh slots, Mailroom, Workshop. */
function maintain(s: GameState, want: { crafters: number; slots: number }): GameState {
  const { f } = demand(s);
  const cap = BAL.workshopCrafterCap[s.buildings.workshop] ?? 0;
  if (want.crafters > cap && s.bags > reserve(s, 3) + BAL.buildCost.workshop[s.buildings.workshop + 1]) s = tryAct(s, { type: 'build', building: 'workshop' }) ?? s;
  if (s.elves.crafter < Math.min(want.crafters, BAL.workshopCrafterCap[s.buildings.workshop] ?? 0) && s.month <= 7 && s.bags > reserve(s, 2) + BAL.hireFee) {
    const r = tryAct(s, { type: 'hire', role: 'crafter' }) ?? (s.buildings.barracks < 3 && s.bags > reserve(s, 2) + 130 ? tryAct(s, { type: 'build', building: 'barracks' }) : null);
    if (r) s = r;
  }
  if (f.letters.high > mailroomRead(s) && s.month >= 4 && s.bags > reserve(s, 3) + (BAL.buildCost.mailroom[s.buildings.mailroom + 1] ?? 999)) s = tryAct(s, { type: 'build', building: 'mailroom' }) ?? s;
  if (want.slots > sleighSlots(s) && s.month >= 5 && s.bags > reserve(s, 3) + BAL.reindeerCost) {
    const r = tryAct(s, { type: 'buyReindeer' }) ?? (s.buildings.stable < 3 && s.bags > reserve(s, 3) + 140 ? tryAct(s, { type: 'build', building: 'stable' }) : null);
    if (r) s = r;
  }
  return s;
}

function morale(s: GameState, useSpirit: boolean): GameState {
  if (s.focus <= 0) return s;
  if (s.morale < 40 || s.strike) {
    const r = (useSpirit && s.spirit > 25 ? tryAct(s, { type: 'pepTalk' }) : null) ?? (s.bags > reserve(s, 2) ? tryAct(s, { type: 'party' }) : null);
    if (r) s = r;
  }
  return s;
}

export const saintBot: Bot = {
  name: 'saint',
  skill: 0.55,
  plan(s) {
    const { c, naughty, letters } = demand(s);
    const niceF = 1 - naughty;
    s = planToward(s, { toys: c.toys * niceF * 1.1, tech: c.tech * niceF, copium: c.copium * niceF * 1.1, luxury: c.luxury * niceF * 0.6, miracles: c.miracles * niceF });
    s = morale(s, true);
    s = survivalMoney(s, false);
    if (s.month === 0 && s.elves.quant < 1) s = tryAct(s, { type: 'hire', role: 'quant' }) ?? s;
    s = maintain(s, { crafters: 3 + Math.min(2, s.year), slots: letters * niceF });
    if (s.year >= 2 && s.buildings.lab === 0 && s.bags > reserve(s, 3) + 130) s = tryAct(s, { type: 'build', building: 'lab' }) ?? s;
    // spend leftover focus on clean work if affordable, else legit
    while (s.focus > 0) {
      const j = s.bags > reserve(s, 4) + 60 ? firstJob(s, 'clean') ?? firstJob(s, 'legit') : firstJob(s, 'legit');
      if (!j) break;
      s = applyAction(s, j.action);
    }
    return s;
  },
  event(s) {
    const e = s.pendingEvent!;
    const score = (i: 0 | 1) => (e.choices[i].enabled ? e.choices[i].effects.reduce((a, l) => a + (l.stat === 'spirit' ? l.delta * 2 : l.stat === 'heat' ? -l.delta : l.stat === 'bags' ? l.delta / 8 : l.stat === 'morale' ? l.delta / 3 : 0), 0) : -999);
    return score(0) >= score(1) ? 0 : 1;
  },
  mailroom(s) {
    return decemberFill(s, (l) => (looksNice(l) ? l.offer.spirit / l.units + l.tier : null), {
      rush: true,
      reserve: reserve(s, 1) + 10,
      coalNaughty: true,
      investigate: (l) => (l.apparent === 'nice' ? l.tier : null),
    });
  },
};

export const villainBot: Bot = {
  name: 'villain',
  skill: 0.55,
  plan(s) {
    const { hi, naughtyHi } = demand(s);
    s = planToward(s, { contraband: hi.contraband, luxury: hi.luxury * naughtyHi, tech: hi.tech * naughtyHi, miracles: hi.miracles * naughtyHi, toys: hi.toys * naughtyHi * 0.5 });
    if (s.heat > 80) s = tryAct(s, { type: 'layLow' }) ?? s;
    if (s.heat > 45) s = tryAct(s, { type: 'launder' }) ?? s;
    if (s.month >= 5 && s.elves.fixer < 2 && s.bags > reserve(s, 2) + 40) s = tryAct(s, { type: 'hire', role: 'fixer' }) ?? s;
    if (s.elves.accountant < 1 && s.bags > reserve(s, 2) + 200) s = tryAct(s, { type: 'hire', role: 'accountant' }) ?? s;
    s = morale(s, false);
    if (s.buildings.backroom === 0) s = tryAct(s, { type: 'build', building: 'backroom' }) ?? s;
    if (s.month >= 2 && s.elves.fixer < 1) s = tryAct(s, { type: 'hire', role: 'fixer' }) ?? s;
    s = maintain(s, { crafters: 4 + Math.min(2, s.year - 1), slots: demand(s).letters * demand(s).naughty * 0.8 });
    if (s.year >= 2 && s.buildings.vault === 0 && s.bags > reserve(s, 3) + 100) s = tryAct(s, { type: 'build', building: 'vault' }) ?? s;
    if (s.bags > reserve(s, 4) + 150) s = tryAct(s, { type: 'upgradeSleigh', upgrade: 'armor' }) ?? tryAct(s, { type: 'upgradeSleigh', upgrade: 'speed' }) ?? s;
    while (s.focus > 0) {
      // cool off before December so the Naughty list can be cashed in
      const cooling = s.month >= 9 && s.heat > 55;
      if (cooling && s.focus >= 2) {
        const r = tryAct(s, { type: 'layLow' });
        if (r) {
          s = r;
          continue;
        }
      }
      const j = s.heat < 85 && !cooling ? firstJob(s, 'dirty') ?? firstJob(s, 'legit') : firstJob(s, 'legit');
      if (!j) break;
      s = applyAction(s, j.action);
    }
    return s;
  },
  event(s) {
    const e = s.pendingEvent!;
    const score = (i: 0 | 1) => (e.choices[i].enabled ? e.choices[i].effects.reduce((a, l) => a + (l.stat === 'bags' ? l.delta / 4 : l.stat === 'heat' ? -l.delta * (s.heat > 50 ? 2 : 0.7) : l.stat === 'morale' ? l.delta / 3 : 0), 0) : -999);
    return score(0) >= score(1) ? 0 : 1;
  },
  mailroom(s) {
    return decemberFill(s, (l) => (l.apparent === 'naughty' ? l.offer.bags / l.units : null), {
      rush: true,
      reserve: reserve(s, 1),
      coalNaughty: false,
      investigate: () => null,
      heatCap: 97 - s.heat - BAL.droneHeat * nightThreats(s).drones,
    });
  },
};

export const plannerBot: Bot = {
  name: 'planner',
  skill: 0.55,
  plan(s) {
    const { c, letters } = demand(s);
    s = planToward(s, { toys: c.toys * 0.8, tech: c.tech * 0.8, copium: c.copium * 0.8, luxury: c.luxury * 0.6, contraband: c.contraband * 0.6, miracles: c.miracles * 0.6 });
    if (s.heat > 45 || (s.heat > 30 && s.month >= 9)) s = tryAct(s, { type: 'layLow' }) ?? s;
    if (s.heat > 30 && s.elves.fixer < 1 && s.bags > reserve(s, 2) + 20) s = tryAct(s, { type: 'hire', role: 'fixer' }) ?? s;
    s = morale(s, s.spirit > 50);
    s = survivalMoney(s, s.heat < 40);
    if (s.month === 0 && s.elves.quant < 1) s = tryAct(s, { type: 'hire', role: 'quant' }) ?? s;
    if (s.month === 3 && s.buildings.backroom === 0 && s.bags > reserve(s, 2) + 90) s = tryAct(s, { type: 'build', building: 'backroom' }) ?? s;
    s = maintain(s, { crafters: 4 + Math.min(2, s.year - 1), slots: letters * 0.85 });
    if (s.year >= 2 && s.bags > reserve(s, 4) + 150) s = tryAct(s, { type: 'upgradeSleigh', upgrade: 'speed' }) ?? s;
    while (s.focus > 0) {
      const j = s.heat < 45 ? firstJob(s, 'dirty') : s.bags > reserve(s, 3) ? firstJob(s, 'clean') ?? firstJob(s, 'legit') : firstJob(s, 'legit');
      const jj = j ?? firstJob(s, 'legit') ?? firstJob(s, 'clean');
      if (!jj) break;
      s = applyAction(s, jj.action);
    }
    return s;
  },
  event(s) {
    const e = s.pendingEvent!;
    const score = (i: 0 | 1) => (e.choices[i].enabled ? e.choices[i].effects.reduce((a, l) => a + (l.stat === 'spirit' ? l.delta : l.stat === 'heat' ? -l.delta * (s.heat > 40 ? 1.5 : 0.8) : l.stat === 'bags' ? l.delta / 6 : l.stat === 'morale' ? l.delta / 3 : 0), 0) : -999);
    return score(0) >= score(1) ? 0 : 1;
  },
  mailroom(s) {
    return decemberFill(s, (l) => (looksNice(l) ? l.offer.spirit * 3 + l.tier * 6 : l.offer.bags / 3 + l.tier * 5), {
      rush: true,
      reserve: reserve(s, 1) + 10,
      coalNaughty: true,
      investigate: (l) => (l.apparent === 'nice' ? l.tier : null),
      heatCap: 75 - s.heat - 3 * nightThreats(s).drones,
    });
  },
};

/** Does nothing at all. The control group. */
export const idleBot: Bot = {
  name: 'idle',
  skill: 0.5,
  plan: (s) => s,
  event: () => 1,
  mailroom: (s) => s,
};

/** Villain with no Heat discipline. */
export const greedyBot: Bot = {
  ...villainBot,
  name: 'greedy',
  plan(s) {
    if (s.buildings.backroom === 0) s = tryAct(s, { type: 'build', building: 'backroom' }) ?? s;
    s = planToward(s, { contraband: 12, luxury: 8 });
    while (s.focus > 0) {
      const j = firstJob(s, 'dirty') ?? firstJob(s, 'legit');
      if (!j) break;
      s = applyAction(s, j.action);
    }
    return s;
  },
};

export const BOTS: Bot[] = [randomBot, saintBot, villainBot, plannerBot, greedyBot, idleBot];

// ------------------------------------------------------------------ runner

export interface CampaignResult {
  bot: string;
  seed: number;
  /** Christmases completed (Reckoning reached alive). */
  survived: number;
  end: 'victory' | 'bankrupt' | 'indicted' | 'fired' | 'cap';
  endYear: number;
  endMonth: number;
  grades: Grade[];
  actions: Record<string, number>;
  /** Per completed year: state at the moment of locking the manifest. */
  nights: { bags: number; spirit: number; heat: number; magic: number; deliveries: number; delivered: number }[];
  badges: string[];
}

export function playCampaign(bot: Bot, seed: number, maxYears: number = BAL.campaignYears): CampaignResult {
  const rng = createRng(seed ^ 0x5eed);
  let s = newGame(seed);
  const actions: Record<string, number> = {};
  const nights: CampaignResult['nights'] = [];
  let guard = 0;
  while (guard++ < 400) {
    if (s.phase === 'planning') {
      s = bot.plan(s, rng);
      if (s.phase === 'planning') s = endMonth(s);
    } else if (s.phase === 'event') {
      const c = bot.event(s, rng);
      s = resolveEvent(s, s.pendingEvent!.choices[c].enabled ? c : ((1 - c) as 0 | 1));
    } else if (s.phase === 'mailroom') {
      s = bot.mailroom(s, rng);
      const r = lockManifest(s);
      s = r.state;
      const res = simulateNight(r.setup, bot.skill, seed);
      nights.push({ bags: s.bags, spirit: s.spirit, heat: s.heat, magic: r.setup.magic, deliveries: r.setup.deliveries.length, delivered: res.delivered.length });
      for (const [k, v] of Object.entries(s.yearStats.actions)) actions[k] = (actions[k] ?? 0) + v;
      s = applyNightResult(s, res);
    } else if (s.phase === 'reckoning') {
      if (s.year >= maxYears) break;
      s = startNextYear(s);
    } else break;
  }
  if (s.phase === 'gameover' && s.month < 11) for (const [k, v] of Object.entries(s.yearStats.actions)) actions[k] = (actions[k] ?? 0) + v;
  const end: CampaignResult['end'] = s.phase === 'victory' ? 'victory' : s.phase === 'gameover' ? s.gameOver!.reason : 'cap';
  const survived = s.career.christmases - (s.phase === 'gameover' && s.reckoning?.final ? 1 : 0);
  return {
    bot: bot.name,
    seed,
    survived,
    end,
    endYear: s.year,
    endMonth: s.month,
    grades: s.career.grades,
    actions,
    nights,
    badges: Object.keys(s.career.badges),
  };
}
