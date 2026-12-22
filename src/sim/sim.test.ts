import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LetterTemplate, NightResult } from '../core/types';
import { plannerBot, playCampaign, randomBot, saintBot, villainBot } from './bots';
import {
  BADGES,
  BAL,
  EVENT_CARDS,
  applyAction,
  applyNightResult,
  configureSim,
  decide,
  endMonth,
  getAvailableActions,
  getForecast,
  getMailroomSummary,
  getStatus,
  gradeFor,
  investigate,
  loadGame,
  lockManifest,
  newGame,
  resolveEvent,
  rushCraft,
  saveGame,
  simulateNight,
  startNextYear,
  type GameState,
} from './index';
import { badgeById, type BadgeContext } from './badges';

// ------------------------------------------------------------------ fixture letters

const L = (id: string, alignment: 'nice' | 'naughty', wish: LetterTemplate['wish'], tier: 1 | 2 | 3, disguised = false): LetterTemplate => ({
  id,
  from: `sender_${id}`,
  archetype: alignment === 'nice' ? 'holder' : 'bundler',
  alignment,
  disguised: disguised || undefined,
  text: `Letter ${id}.`,
  wish,
  tier,
  tells: disguised ? ['Wallet funded by a mixer.', 'Grandma is a deployer.'] : undefined,
});

const FIXTURE: LetterTemplate[] = [];
const cats = ['toys', 'tech', 'luxury', 'copium', 'miracles'] as const;
for (let i = 0; i < 30; i++) FIXTURE.push(L(`n${i}`, 'nice', cats[i % 5], ((i % 3) + 1) as 1 | 2 | 3));
for (let i = 0; i < 24; i++) FIXTURE.push(L(`b${i}`, 'naughty', (['contraband', 'luxury', 'tech'] as const)[i % 3], ((i % 3) + 1) as 1 | 2 | 3));
for (let i = 0; i < 10; i++) FIXTURE.push(L(`d${i}`, 'naughty', cats[i % 5], ((i % 2) + 1) as 1 | 2, true));

beforeAll(() => configureSim({ letters: FIXTURE }));
afterAll(() => configureSim());

// ------------------------------------------------------------------ helpers

function toDecember(s: GameState): GameState {
  let guard = 0;
  while (s.phase !== 'mailroom' && guard++ < 50) {
    if (s.phase === 'planning') s = endMonth(s);
    else if (s.phase === 'event') s = resolveEvent(s, s.pendingEvent!.choices[1].enabled ? 1 : 0);
    else break;
  }
  return s;
}

/** A rich, stocked state that won't die on the way to December. */
function richState(seed = 7): GameState {
  const s = newGame(seed);
  s.bags = 5000;
  s.stock = { toys: 40, tech: 40, luxury: 40, copium: 40, contraband: 0, miracles: 0 };
  return s;
}

function allDelivered(setup: { deliveries: { id: string }[] }): NightResult {
  return { delivered: setup.deliveries.map((d) => d.id), missed: [], stolen: [], wrongDrops: 0, hitsTaken: 0, ufosDowned: 0, timeLeftSec: 30, magicUsed: 0, aborted: false };
}

// ------------------------------------------------------------------ tests

describe('determinism and save/load', () => {
  it('same seed and actions give the same state', () => {
    const a = playCampaign(plannerBot, 1234, 2);
    const b = playCampaign(plannerBot, 1234, 2);
    expect(a).toEqual(b);
    const c = playCampaign(plannerBot, 4321, 2);
    expect(JSON.stringify(c)).not.toEqual(JSON.stringify(a));
  });

  it('new games from the same seed are identical; different seeds differ', () => {
    expect(newGame(5)).toEqual(newGame(5));
    expect(newGame(5).hidden).not.toEqual(newGame(6).hidden);
  });

  it('round-trips through JSON at every phase', () => {
    let s = richState();
    const check = (x: GameState) => {
      const r = loadGame(saveGame(x));
      expect(r).toEqual(x);
      // continuing from the loaded copy gives the same result
      if (x.phase === 'planning') expect(endMonth(r)).toEqual(endMonth(x));
    };
    check(s);
    s = toDecember(s);
    check(s);
    const { state, setup } = lockManifest(s);
    check(state);
    const after = applyNightResult(state, allDelivered(setup));
    check(after);
  });

  it('rejects junk and newer saves', () => {
    expect(() => loadGame('{"a":1}')).toThrow();
    const s = newGame(1);
    expect(() => loadGame(JSON.stringify({ ...s, version: 999 }))).toThrow();
  });

  it('never mutates the input state', () => {
    const s = newGame(3);
    const frozen = JSON.stringify(s);
    applyAction(s, { type: 'hire', role: 'crafter' });
    endMonth(s);
    expect(JSON.stringify(s)).toEqual(frozen);
  });
});

describe('planning actions', () => {
  it('lists actions with labels, costs and reasons', () => {
    const s = newGame(1);
    const opts = getAvailableActions(s);
    expect(opts.length).toBeGreaterThan(20);
    for (const o of opts) {
      expect(o.label.length).toBeGreaterThan(0);
      expect(o.description.length).toBeGreaterThan(0);
      if (!o.enabled) expect(o.reason).toBeTruthy();
    }
    expect(new Set(opts.map((o) => o.key)).size).toBe(opts.length);
  });

  it('every enabled action applies and spends its cost', () => {
    const s = newGame(11);
    for (const o of getAvailableActions(s).filter((x) => x.enabled)) {
      const n = applyAction(s, o.action);
      expect(n.focus).toBe(s.focus - o.cost.focus);
    }
  });

  it('every disabled action throws', () => {
    const s = newGame(11);
    s.focus = 0;
    for (const o of getAvailableActions(s).filter((x) => x.action.type !== 'fire')) {
      expect(o.enabled).toBe(false);
      expect(() => applyAction(s, o.action)).toThrow();
    }
  });

  it('hire needs barracks space and Bags', () => {
    const s = newGame(1);
    s.elves.crafter = 5; // 5 + 1 snitch = 6 = cap
    expect(getAvailableActions(s).find((o) => o.key === 'hire:quant')!.reason).toMatch(/Barracks/);
    const t = newGame(1);
    t.bags = 2;
    expect(getAvailableActions(t).find((o) => o.key === 'hire:quant')!.reason).toMatch(/Bags/);
  });

  it('contraband needs the Backroom, miracles need the Lab', () => {
    let s = newGame(1);
    s = applyAction(s, { type: 'setProduction', plan: { toys: 0, tech: 0, luxury: 0, copium: 0, contraband: 1, miracles: 0 } });
    const before = s.stock.contraband;
    s = endMonth(s);
    expect(s.stock.contraband).toBe(before);
    let t = newGame(1);
    t.buildings.backroom = 1;
    t = applyAction(t, { type: 'setProduction', plan: { toys: 0, tech: 0, luxury: 0, copium: 0, contraband: 1, miracles: 0 } });
    const h = t.heat;
    t = endMonth(t);
    expect(t.stock.contraband).toBeGreaterThan(0);
    // contraband production adds Heat (net of monthly drift)
    expect(t.heat).toBeGreaterThan(h - 2);
    let m = newGame(1);
    m.buildings.lab = 1;
    m.spirit = 100;
    m = applyAction(m, { type: 'setProduction', plan: { toys: 0, tech: 0, luxury: 0, copium: 0, contraband: 0, miracles: 1 } });
    const sp = m.spirit;
    m = endMonth(m);
    expect(m.stock.miracles).toBeGreaterThan(0);
    expect(m.spirit).toBeLessThan(sp);
  });

  it('build upgrades to level 3 then stops', () => {
    let s = newGame(1);
    s.bags = 9999;
    for (let i = 0; i < 3; i++) {
      s.focus = 3;
      s = applyAction(s, { type: 'build', building: 'lab' });
    }
    expect(s.buildings.lab).toBe(3);
    expect(getAvailableActions(s).find((o) => o.key === 'build:lab')!.enabled).toBe(false);
  });

  it('timeslow needs the Lab; reindeer need stable space', () => {
    const s = newGame(1);
    s.bags = 9999;
    expect(getAvailableActions(s).find((o) => o.key === 'sleigh:timeslow')!.reason).toMatch(/Lab/);
    s.reindeer = 6;
    expect(getAvailableActions(s).find((o) => o.key === 'buyReindeer')!.reason).toMatch(/Stable/);
  });

  it('lay low burns all remaining Focus and blocks dirty jobs', () => {
    let s = newGame(1);
    s.heat = 50;
    s = applyAction(s, { type: 'layLow' });
    expect(s.focus).toBe(0);
    expect(s.heat).toBe(50 - BAL.layLowHeatPerFocus * 3);
    const t = newGame(1);
    t.heat = 50;
    t.monthFlags.laidLow = true;
    const dirty = getAvailableActions(t).find((o) => o.action.type === 'job' && !t.jobs.find((j) => j.id === (o.action as { jobId: string }).jobId)!.requires && t.jobs.find((j) => j.id === (o.action as { jobId: string }).jobId)!.kind === 'dirty');
    expect(dirty?.reason).toMatch(/lying low/);
  });

  it('jobs move the three numbers', () => {
    const s = newGame(2);
    const dirty = s.jobs.find((j) => j.kind === 'dirty' && !j.requires)!;
    const n = applyAction(s, { type: 'job', jobId: dirty.id });
    expect(n.bags).toBe(s.bags + dirty.bags);
    expect(n.heat).toBeCloseTo(s.heat + dirty.heat, 5);
    expect(n.spirit).toBeLessThan(s.spirit);
    expect(() => applyAction(n, { type: 'job', jobId: dirty.id })).toThrow();
  });

  it('party, pep talk, launder and once-a-month limits', () => {
    let s = newGame(1);
    s.morale = 30;
    s = applyAction(s, { type: 'party' });
    expect(s.morale).toBeGreaterThan(30);
    expect(() => applyAction(s, { type: 'party' })).toThrow();
    s = applyAction(s, { type: 'pepTalk' });
    expect(() => applyAction(s, { type: 'launder' })).toThrow(/Vault/);
  });
});

describe('month loop', () => {
  it('pays wages, advances the month, refreshes Focus', () => {
    const s = newGame(1);
    const n = endMonth(s);
    expect(n.month).toBe(1);
    expect(n.focus).toBeGreaterThanOrEqual(1);
    expect(n.bags).toBeLessThan(s.bags);
  });

  it('events block actions until resolved', () => {
    let s = newGame(1);
    let guard = 0;
    while (s.phase !== 'event' && guard++ < 30) s = s.phase === 'planning' ? endMonth(s) : s;
    expect(s.phase).toBe('event');
    expect(s.pendingEvent!.choices).toHaveLength(2);
    expect(() => applyAction(s, { type: 'research' })).toThrow();
    expect(() => endMonth(s)).toThrow();
    const r = resolveEvent(s, s.pendingEvent!.choices[0].enabled ? 0 : 1);
    expect(r.pendingEvent).toBeNull();
  });

  it('reaches December after November with a full inbox', () => {
    const s = toDecember(richState());
    expect(s.phase).toBe('mailroom');
    expect(s.month).toBe(11);
    expect(s.december!.letters.length).toBeGreaterThanOrEqual(15);
  });

  it('has at least 24 event cards, all with two choices', () => {
    expect(EVENT_CARDS.length).toBeGreaterThanOrEqual(24);
    expect(new Set(EVENT_CARDS.map((c) => c.id)).size).toBe(EVENT_CARDS.length);
    for (const c of EVENT_CARDS) expect(c.choices).toHaveLength(2);
  });

  it('strikes when morale collapses', () => {
    const s = newGame(1);
    s.morale = 5;
    const n = endMonth(s);
    expect(n.strike).toBe(true);
  });
});

describe('game over', () => {
  it('Heat 100 is an indictment', () => {
    const s = newGame(1);
    s.heat = 95;
    const dirty = s.jobs.find((j) => j.kind === 'dirty' && !j.requires)!;
    const n = applyAction(s, { type: 'job', jobId: dirty.id });
    expect(n.phase).toBe('gameover');
    expect(n.gameOver!.reason).toBe('indicted');
  });

  it('two negative month-ends running is a walkout', () => {
    let s = newGame(1);
    s.bags = -500;
    s = endMonth(s);
    if (s.phase === 'event') s = resolveEvent(s, s.pendingEvent!.choices[1].enabled ? 1 : 0);
    expect(s.phase).not.toBe('gameover');
    expect(s.negativeMonths).toBe(1);
    s = endMonth(s);
    expect(s.phase).toBe('gameover');
    expect(s.gameOver!.reason).toBe('bankrupt');
  });

  it('one negative month followed by a positive one resets the count', () => {
    let s = newGame(1);
    s.bags = -10;
    s = endMonth(s);
    if (s.phase === 'event') s = resolveEvent(s, s.pendingEvent!.choices[1].enabled ? 1 : 0);
    s.bags = 500;
    s = endMonth(s);
    expect(s.negativeMonths).toBe(0);
  });

  it('an idle Santa goes bankrupt in year 1, a random one almost always loses', () => {
    let s = newGame(9);
    let guard = 0;
    while (s.phase !== 'gameover' && s.phase !== 'mailroom' && guard++ < 40) {
      if (s.phase === 'planning') s = endMonth(s);
      else if (s.phase === 'event') s = resolveEvent(s, s.pendingEvent!.choices[1].enabled ? 1 : 0);
    }
    expect(s.phase).toBe('gameover');
    let lost = 0;
    for (let i = 0; i < 40; i++) if (playCampaign(randomBot, 500 + i, 1).survived < 1) lost++;
    expect(lost).toBeGreaterThanOrEqual(36);
  });

  it('five Christmases end the campaign with an ending', () => {
    let s = richState(21);
    for (let y = 1; y <= BAL.campaignYears; y++) {
      s.bags = 5000;
      s.heat = 0;
      s.stock = { toys: 60, tech: 60, luxury: 60, copium: 60, contraband: 0, miracles: 0 };
      s = toDecember(s);
      for (const l of s.december!.letters) if (l.apparent === 'nice') { try { s = decide(s, l.id, 'deliver'); } catch { /* full */ } }
      const { state, setup } = lockManifest(s);
      s = applyNightResult(state, allDelivered(setup));
      if (y < BAL.campaignYears) {
        expect(s.phase).toBe('reckoning');
        s = startNextYear(s);
        expect(s.year).toBe(y + 1);
      }
    }
    expect(s.phase).toBe('victory');
    expect(s.ending).toBeTruthy();
    expect(s.ending!.id).toBe('saint');
    expect(s.reckoning!.badges).toContain('five-christmases');
  });
});

describe('forecast', () => {
  it('ranges contain the truth and sharpen with intel', () => {
    const s = newGame(31);
    const truth = { n: s.hidden.inbox.length };
    const f0 = getForecast(s);
    expect(f0.letters.low).toBeLessThanOrEqual(truth.n);
    expect(f0.letters.high).toBeGreaterThanOrEqual(truth.n);
    const t = { ...s, intel: 0.9 } as GameState;
    const f1 = getForecast(t);
    expect(f1.letters.high - f1.letters.low).toBeLessThan(f0.letters.high - f0.letters.low);
    for (const c of ['toys', 'tech', 'luxury', 'copium', 'contraband', 'miracles'] as const) {
      const real = s.hidden.inbox.filter((x) => x.letter.wish === c).reduce((a, x) => a + x.letter.units, 0);
      expect(f0.units[c].low).toBeLessThanOrEqual(real);
      expect(f0.units[c].high).toBeGreaterThanOrEqual(real);
      expect(f1.units[c].high - f1.units[c].low).toBeLessThanOrEqual(f0.units[c].high - f0.units[c].low);
    }
  });

  it('quants, research and time raise intel', () => {
    const a = endMonth(newGame(1));
    const q = newGame(1);
    q.elves.quant = 2;
    const b = endMonth(q);
    expect(b.intel).toBeGreaterThan(a.intel);
    expect(a.intel).toBeGreaterThan(newGame(1).intel);
  });
});

describe('December', () => {
  it('investigation spends hours and reveals the truth', () => {
    const s = toDecember(richState());
    const d = s.december!;
    const disg = d.letters.find((l) => s.hidden.inbox.find((x) => x.letter.id === l.id)!.truth.disguised);
    expect(disg).toBeTruthy();
    expect(disg!.apparent).toBe('nice');
    const n = investigate(s, disg!.id);
    const l = n.december!.letters.find((x) => x.id === disg!.id)!;
    expect(l.revealed!.alignment).toBe('naughty');
    expect(l.revealed!.tells.length).toBeGreaterThan(0);
    expect(n.december!.snitchHours).toBe(d.snitchHours - disg!.investigateCost);
    expect(() => investigate(n, disg!.id)).toThrow();
  });

  it('runs out of snitch hours', () => {
    let s = toDecember(richState());
    let threw = false;
    for (const l of s.december!.letters) {
      try {
        s = investigate(s, l.id);
      } catch {
        threw = true;
      }
    }
    expect(threw).toBe(true);
  });

  it('deliver needs stock; rush-crafting costs about 3x', () => {
    let s = toDecember(richState(41));
    s.stock = { toys: 0, tech: 0, luxury: 0, copium: 0, contraband: 0, miracles: 0 };
    s.bags = 1000;
    const l = s.december!.letters.find((x) => x.wish !== 'contraband' && x.wish !== 'miracles')!;
    expect(() => decide(s, l.id, 'deliver')).toThrow(/stock/);
    const b = s.bags;
    s = rushCraft(s, l.wish, l.units);
    expect(b - s.bags).toBe(s.december!.rushPrice[l.wish] * l.units);
    s = decide(s, l.id, 'deliver');
    expect(getMailroomSummary(s).deliver).toBe(1);
  });

  it('the sleigh has limited slots', () => {
    let s = toDecember(richState());
    s.december!.capacity = 3;
    let n = 0;
    for (const l of s.december!.letters) {
      try {
        s = decide(s, l.id, 'coal');
        n++;
      } catch (e) {
        expect(String(e)).toMatch(/full/);
      }
    }
    expect(n).toBe(3);
  });

  it('lockManifest builds a NightSetup and consumes stock', () => {
    let s = toDecember(richState());
    const nice = s.december!.letters.filter((l) => l.apparent === 'nice' && l.wish !== 'miracles').slice(0, 3);
    for (const l of nice) s = decide(s, l.id, 'deliver');
    const naughty = s.december!.letters.find((l) => l.apparent === 'naughty')!;
    s = decide(s, naughty.id, 'coal');
    const stockBefore = { ...s.stock };
    const { state, setup } = lockManifest(s);
    expect(state.phase).toBe('night');
    expect(setup.deliveries).toHaveLength(4);
    expect(setup.deliveries.filter((d) => d.payload === 'coal')).toHaveLength(1);
    for (const l of nice) expect(state.stock[l.wish]).toBeLessThanOrEqual(stockBefore[l.wish] - l.units);
    expect(setup.magic).toBeGreaterThanOrEqual(0);
    expect(setup.threats.ufos).toBeGreaterThan(0);
    expect(setup.sleigh.topSpeed).toBeGreaterThan(30);
  });

  it('Heat brings drones and the Bad Santa look', () => {
    let s = toDecember(richState());
    const cool = lockManifest(s).setup;
    s.heat = 80;
    const hot = lockManifest(s).setup;
    expect(cool.threats.drones).toBe(0);
    expect(hot.threats.drones).toBeGreaterThan(0);
    expect(hot.badSanta).toBe(true);
  });
});

describe('simulateNight', () => {
  it('is deterministic and better pilots deliver more', () => {
    let s = toDecember(richState());
    for (const l of s.december!.letters) {
      try {
        s = decide(s, l.id, 'deliver');
      } catch {
        /* no stock or full */
      }
    }
    const { setup } = lockManifest(s);
    expect(simulateNight(setup, 0.5)).toEqual(simulateNight(setup, 0.5));
    let good = 0, bad = 0;
    for (let i = 0; i < 30; i++) {
      good += simulateNight(setup, 0.95, i).delivered.length;
      bad += simulateNight(setup, 0.05, i).delivered.length;
    }
    expect(good).toBeGreaterThan(bad);
    const r = simulateNight(setup, 0.5);
    expect(r.delivered.length + r.missed.length + r.stolen.length).toBe(setup.deliveries.length);
  });
});

describe('Reckoning', () => {
  function reckon(decisions: (s: GameState) => GameState, result?: (setup: ReturnType<typeof lockManifest>['setup']) => NightResult) {
    let s = toDecember(richState(77));
    s = decisions(s);
    const { state, setup } = lockManifest(s);
    return { before: state, setup, after: applyNightResult(state, result ? result(setup) : allDelivered(setup)) };
  }

  it('nice deliveries give Spirit and points; tips give Bags and Heat', () => {
    const truth = (s: GameState, id: string) => s.hidden.inbox.find((x) => x.letter.id === id)!.truth;
    const { before, after } = reckon((s) => {
      const nice = s.december!.letters.find((l) => l.apparent === 'nice' && l.wish !== 'miracles' && truth(s, l.id).alignment === 'nice')!;
      const bad = s.december!.letters.find((l) => l.apparent === 'naughty' && l.wish !== 'contraband')!;
      s = decide(s, nice.id, 'deliver');
      return decide(s, bad.id, 'deliver');
    });
    const r = after.reckoning!;
    const ons = r.outcomes.filter((o) => o.decision === 'deliver');
    expect(ons).toHaveLength(2);
    const n = ons.find((o) => o.alignment === 'nice')!;
    const b = ons.find((o) => o.alignment === 'naughty')!;
    expect(n.spirit).toBeGreaterThan(0);
    expect(n.points).toBe(BAL.points.nice * n.tier);
    expect(b.bags).toBeGreaterThan(0);
    expect(b.heat).toBeGreaterThan(0);
    expect(r.deltas.bags).toBe(r.ledger.reduce((a, l) => a + l.bags, 0));
    expect(after.bags).toBeCloseTo(before.bags + r.deltas.bags, 0);
    expect(r.after.bags).toBe(after.bags);
  });

  it('broken promises and coal on the innocent cost you', () => {
    const { after } = reckon(
      (s) => {
        const ls = s.december!.letters;
        const truth = (id: string) => s.hidden.inbox.find((x) => x.letter.id === id)!.truth;
        const nice = ls.filter((l) => truth(l.id).alignment === 'nice' && l.wish !== 'miracles');
        s = decide(s, nice[0].id, 'deliver');
        return decide(s, nice[1].id, 'coal');
      },
      (setup) => ({ delivered: [setup.deliveries[1].id], missed: [setup.deliveries[0].id], stolen: [], wrongDrops: 0, hitsTaken: 0, ufosDowned: 0, timeLeftSec: 0, magicUsed: 0, aborted: false }),
    );
    const r = after.reckoning!;
    expect(r.broken).toBe(1);
    expect(r.delivered.coalWrong).toBe(1);
    expect(r.outcomes.find((o) => o.kind === 'broken')!.spirit).toBeLessThan(0);
    expect(r.outcomes.find((o) => o.kind === 'coal-wrong')!.points).toBeLessThan(0);
    expect(r.badges).toContain('wrong-chimney');
  });

  it('disguised senders play you', () => {
    const { after } = reckon((s) => {
      const d = s.december!.letters.find((l) => l.wish !== 'miracles' && s.hidden.inbox.find((x) => x.letter.id === l.id)!.truth.disguised)!;
      return decide(s, d.id, 'deliver');
    });
    const o = after.reckoning!.outcomes.find((x) => x.kind === 'played')!;
    expect(o.spirit).toBeLessThan(0);
    expect(o.bags).toBe(0);
  });

  it('nothing delivered is an F and Christmas Cancelled', () => {
    const { after } = reckon((s) => s);
    expect(after.reckoning!.grade).toBe('F');
    expect(after.reckoning!.badges).toContain('christmas-cancelled');
    expect(after.reckoning!.title).toBe('The Ghost of Christmas Absent');
  });

  it('magic used burns Spirit; Heat 100 at the Reckoning is an indictment', () => {
    const { before, after } = reckon(
      (s) => s,
      () => ({ delivered: [], missed: [], stolen: [], wrongDrops: 0, hitsTaken: 0, ufosDowned: 0, timeLeftSec: 0, magicUsed: 10, aborted: false }),
    );
    expect(after.reckoning!.ledger.find((l) => l.label.startsWith('Magic'))!.spirit).toBeCloseTo(-10 * before.december!.spiritPerMagic, 1);
    let s = toDecember(richState(78));
    s.heat = 99;
    const { state, setup } = lockManifest(s);
    const dead = applyNightResult(state, allDelivered(setup));
    expect(dead.phase).toBe('gameover');
    expect(dead.reckoning!.final).toBe(true);
  });

  it('grades map ratios to S..F', () => {
    expect(gradeFor(0.9)).toBe('S');
    expect(gradeFor(0.7)).toBe('A');
    expect(gradeFor(0.55)).toBe('B');
    expect(gradeFor(0.4)).toBe('C');
    expect(gradeFor(0.25)).toBe('D');
    expect(gradeFor(0.05)).toBe('F');
  });

  it('career stats and badges carry across years', () => {
    const { after } = reckon((s) => {
      for (const l of s.december!.letters.filter((x) => x.apparent === 'nice' && x.wish !== 'miracles').slice(0, 9)) s = decide(s, l.id, 'deliver');
      return s;
    });
    expect(after.career.christmases).toBe(1);
    expect(after.career.grades).toHaveLength(1);
    const next = startNextYear(after);
    expect(next.career).toEqual(after.career);
    expect(next.year).toBe(2);
    expect(next.month).toBe(0);
    expect(next.heat).toBeCloseTo(after.heat * BAL.heatCarry, 0);
  });
});

describe('badges', () => {
  it('has at least 24 unique badges with names and descriptions', () => {
    expect(BADGES.length).toBeGreaterThanOrEqual(24);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
    for (const b of BADGES) {
      expect(b.name.length).toBeGreaterThan(2);
      expect(b.description.length).toBeGreaterThan(10);
    }
  });

  const base = (): BadgeContext => {
    const s = newGame(1);
    return {
      s,
      outcomes: [],
      setup: { seed: 1, year: 1, deliveries: [], sleigh: { topSpeed: 40, handling: 0.4, armor: 2, coalAmmo: 4 }, threats: { ufos: 1, turrets: 1, drones: 0 }, durationSec: 300, magic: 30, reindeer: 4, badSanta: false },
      result: { delivered: [], missed: [], stolen: [], wrongDrops: 0, hitsTaken: 0, ufosDowned: 0, timeLeftSec: 60, magicUsed: 0, aborted: false },
      grade: 'C',
      ratio: 0.4,
      nice: 0,
      naughty: 0,
      played: 0,
      coal: 0,
      coalWrong: 0,
      broken: 0,
      accepted: 0,
      landed: 0,
      giftsDelivered: 1,
      deliveredByCat: {},
      prevGrade: null,
      campaignWon: false,
    };
  };
  const has = (id: string, c: BadgeContext) => badgeById(id)!.check(c);

  it('triggers style badges', () => {
    expect(has('saint-nick', { ...base(), nice: 8 })).toBe(true);
    expect(has('saint-nick', { ...base(), nice: 8, naughty: 1 })).toBe(false);
    expect(has('bad-santa', { ...base(), naughty: 6, nice: 2 })).toBe(true);
    expect(has('both-sides', { ...base(), nice: 5, naughty: 5, grade: 'B' })).toBe(true);
    expect(has('coal-miner', { ...base(), coal: 5 })).toBe(true);
    expect(has('coal-miner', { ...base(), coal: 5, coalWrong: 1 })).toBe(false);
  });

  it('triggers feat and shame badges', () => {
    expect(has('full-send', { ...base(), accepted: 10, landed: 1 })).toBe(true);
    expect(has('full-send', { ...base(), accepted: 9, landed: 1 })).toBe(false);
    const c = base();
    c.s.yearStats.dirtyJobs = 4;
    c.s.heat = 10;
    expect(has('no-witnesses', c)).toBe(true);
    const u = base();
    u.s.yearStats.unionBusts = 1;
    expect(has('union-buster', u)).toBe(true);
    const d = base();
    d.s.sleigh = { speed: 2, handling: 2, armor: 2, coal: 2, timeslow: 2 };
    expect(has('diamond-sleigh', d)).toBe(true);
    expect(has('sleigh-tier-s', { ...base(), grade: 'S' })).toBe(true);
    expect(has('christmas-cancelled', { ...base(), giftsDelivered: 0 })).toBe(true);
    expect(has('got-played', { ...base(), played: 2 })).toBe(true);
    expect(has('comeback-kringle', { ...base(), prevGrade: 'F', grade: 'A' })).toBe(true);
    const r = base();
    r.s.bags = 700;
    r.s.spirit = 5;
    expect(has('rich-and-empty', r)).toBe(true);
    expect(has('running-on-fumes', { ...base(), setup: { ...base().setup, magic: 3 }, accepted: 6, landed: 0.9 })).toBe(true);
    expect(has('close-encounters', { ...base(), result: { ...base().result, ufosDowned: 4 } })).toBe(true);
  });
});

describe('status and bots smoke test', () => {
  it('getStatus warns about trouble', () => {
    const s = newGame(1);
    s.heat = 85;
    s.negativeMonths = 1;
    const st = getStatus(s);
    expect(st.warnings.length).toBeGreaterThanOrEqual(2);
    expect(st.monthName).toBe('January');
  });

  it('strategic bots complete years without throwing', () => {
    for (const b of [saintBot, villainBot, plannerBot]) for (let i = 0; i < 5; i++) expect(() => playCampaign(b, 900 + i)).not.toThrow();
  });
});
