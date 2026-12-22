import { describe, expect, it } from 'vitest';
import {
  PAD_AT, TOWN, TOWN_POLICIES, TOWN_YEAR_SEC, answerVisitor, benchCap, carryCap, drawVisitor, earn, grabGifts, humbugGrab, loadGame, loseElf, loseReindeer,
  newTownGame, openTownYear, ownHands, payPad, playTown, playTownCampaign, playTownDecember, rollSchedule, saveGame, sellGift, sellPrice, startNextYear, stashGift, badYear, nightSeconds, tickTown, townPads,
  type GameState, type PadId,
} from './index';

const buy = (s: GameState, id: PadId) => {
  const pad = townPads(s).find((p) => p.id === id);
  if (!pad) throw new Error('no pad ' + id);
  s.bags += pad.cost;
  return payPad(s, id, pad.cost);
};
/** A town with one elf at work and the guide out of the way. */
const working = () => {
  const s = newTownGame(5);
  s.town!.guide = 1;
  buy(s, 'build:workshop');
  s.town!.guide = 2;
  buy(s, 'hire:crafter');
  s.town!.guide = -1;
  return s;
};
const run = (s: GameState, sec: number) => {
  const out = [];
  for (let i = 0; i < sec * 20; i++) out.push(...tickTown(s, 0.05));
  return out;
};

describe('the Board', () => {
  it('forgives one bad year and counts a D from year three', () => {
    expect(badYear('F', 1)).toBe(true);
    expect(badYear('D', 2)).toBe(false);
    expect(badYear('D', 3)).toBe(true);
    expect(badYear('C', 5)).toBe(false);
    expect(badYear(null, 0)).toBe(false);
  });
  it('gives less time per house every year, never more than six minutes', () => {
    expect(nightSeconds(1, 13)).toBe(177);
    expect(nightSeconds(3, 13)).toBeLessThan(nightSeconds(1, 13));
    expect(nightSeconds(1, 0)).toBe(120);
    expect(nightSeconds(5, 60)).toBeLessThanOrEqual(360);
  });
});

describe('the live town', () => {
  it('starts with nothing but one thing to do', () => {
    const s = newTownGame(1);
    expect(townPads(s)).toHaveLength(0);
    expect(run(s, 5)).toHaveLength(0);
    expect(s.town!.t).toBe(0); // the clock waits for the first building
    earn(s, TOWN.firstCash);
    s.town!.guide = 1;
    expect(townPads(s).map((p) => p.id)).toEqual(['build:workshop']);
    expect(townPads(s)[0].cost).toBeLessThanOrEqual(TOWN.firstCash);
  });

  it('the first cash pays for the workshop and an elf', () => {
    const s = newTownGame(1);
    earn(s, TOWN.firstCash);
    s.town!.guide = 1;
    expect(payPad(s, 'build:workshop', 999).done).toBe(true);
    expect(payPad(s, 'hire:crafter', 999).done).toBe(true);
    expect(s.buildings.workshop).toBe(1);
    expect(s.elves.crafter).toBe(1);
    expect(s.bags).toBeGreaterThanOrEqual(0);
  });

  it('remembers part payments and never spends more than there is', () => {
    const s = newTownGame(1);
    s.town!.guide = 1;
    s.bags = 10;
    expect(payPad(s, 'build:workshop', 50)).toEqual({ spent: 10, done: false });
    expect(s.bags).toBe(0);
    expect(townPads(s)[0].paid).toBe(10);
    s.bags = 100;
    expect(payPad(s, 'build:workshop', 999)).toEqual({ spent: TOWN.build.workshop[0] - 10, done: true });
  });

  it('gifts are never lost or invented between bench, arms, sleigh and van', () => {
    const s = working();
    run(s, 30);
    const w = s.town!;
    expect(w.bench).toBeGreaterThan(3);
    expect(w.bench).toBeLessThanOrEqual(benchCap(s));
    const total = w.bench;
    grabGifts(s, 99);
    expect(w.carry).toBe(Math.min(total, carryCap(s)));
    const heat = s.heat;
    const bags = s.bags;
    const spirit = s.spirit;
    const price = sellGift(s);
    expect(s.bags).toBe(bags + price);
    expect(s.heat).toBeGreaterThan(heat);
    expect(stashGift(s)).toBe(true);
    expect(s.spirit).toBeGreaterThan(spirit);
    expect(w.bench + w.carry + w.sleigh + w.sold).toBe(total);
  });

  it('nobody can sell or stash with empty arms', () => {
    const s = working();
    expect(sellGift(s)).toBe(0);
    expect(stashGift(s)).toBe(false);
  });

  it('thieves only take what is there', () => {
    const s = working();
    s.town!.bench = 2;
    expect(humbugGrab(s, 'bench')).toBe(2);
    expect(s.town!.bench).toBe(0);
    expect(humbugGrab(s, 'sleigh')).toBe(0);
    expect(loseElf(s)).toBe(true);
    expect(loseElf(s)).toBe(false);
  });

  it('a broke strike has a way out: Santa makes gifts himself, sells them and buys candy', () => {
    const s = newTownGame(5);
    s.town!.guide = -1;
    s.buildings.workshop = 1;
    s.elves.crafter = 3;
    s.bags = 0;
    s.strike = true;
    s.morale = 5;
    let sec = 0;
    while (s.strike && sec < 60) {
      ownHands(s, 0.1);
      sec += 0.1;
      while (grabGifts(s, 1)) sellGift(s);
      const candy = townPads(s).find((p) => p.id === 'candy')!;
      if (s.bags >= candy.cost - candy.paid) payPad(s, 'candy', 1e6);
    }
    expect(s.strike).toBe(false);
    expect(sec).toBeLessThan(25);
    // and with everybody back at work he can put his feet up
    expect(ownHands(s, 10)).toBe(0);
  });

  it('the van pays double for a while in August', () => {
    const s = newTownGame(9);
    s.town!.guide = -1;
    const before = sellPrice(s);
    const boom = s.town!.schedule.filter((x) => x.kind === 'boom');
    expect(boom.map((x) => Math.floor(x.t / TOWN.monthSec))).toEqual([7]);
    s.town!.t = boom[0].t - 0.05;
    tickTown(s, 0.1);
    expect(sellPrice(s)).toBe(before * 2);
    let over = false;
    for (let i = 0; i < TOWN.boomSec * 10 + 5; i++) over ||= tickTown(s, 0.1).some((e) => e.type === 'boomOver');
    expect(over).toBe(true);
    expect(sellPrice(s)).toBe(before);
  });

  it('reindeer run away from the second year on, and the last one stays', () => {
    const s = newTownGame(9);
    expect(s.town!.schedule.some((x) => x.kind === 'stray')).toBe(false);
    s.year = 2;
    expect(rollSchedule(s).some((x) => x.kind === 'stray')).toBe(true);
    s.reindeer = 2;
    expect(loseReindeer(s)).toBe(true);
    expect(loseReindeer(s)).toBe(false);
    expect(s.reindeer).toBe(1);
  });

  it('unpaid wages sour the mood until the elves strike, and candy ends it', () => {
    const s = working();
    s.bags = 0;
    s.morale = 30;
    s.town!.schedule = [];
    const ev = run(s, TOWN.monthSec + 1);
    expect(ev.some((e) => e.type === 'month' && e.short)).toBe(true);
    expect(s.strike).toBe(true);
    const made = s.town!.bench;
    run(s, 5);
    expect(s.town!.bench).toBe(made);
    expect(buy(s, 'candy').done).toBe(true);
    expect(s.strike).toBe(false);
  });

  it('ends in December with everything thrown in the sleigh', () => {
    const s = working();
    s.bags = 500;
    s.town!.schedule = [];
    const ev = run(s, TOWN_YEAR_SEC + 1);
    expect(ev.at(-1)!.type).toBe('december');
    expect(s.phase).toBe('mailroom');
    expect(s.town!.bench + s.town!.carry).toBe(0);
    expect(s.town!.sleigh).toBeGreaterThan(0);
    expect(s.december!.letters.length).toBeGreaterThan(3);
  });

  it('visitors never leave the numbers broken', () => {
    for (let seed = 1; seed < 25; seed++) {
      const s = working();
      s.seed = seed;
      s.bags = 200;
      s.town!.sleigh = 10;
      for (let v = drawVisitor(s); v; v = drawVisitor(s)) {
        answerVisitor(s, v, (seed % 2) as 0 | 1);
        for (const n of [s.bags, s.heat, s.spirit, s.morale, s.reindeer, s.town!.sleigh]) expect(Number.isFinite(n) && n >= 0).toBe(true);
        if (s.phase !== 'planning') break;
      }
    }
  });

  it('every pad on offer has its own place on the ground', () => {
    const places = Object.entries(PAD_AT);
    for (const [a, p] of places) for (const [b, q] of places) {
      // the first elf pad takes the workshop pad's place on purpose
      if (a >= b || (a === 'build:workshop' && b === 'hire:crafter')) continue;
      expect(Math.hypot(p[0] - q[0], p[1] - q[1]), `${a} and ${b}`).toBeGreaterThan(7);
    }
  });

  it('survives a save in the middle of the year', () => {
    const s = playTown(newTownGame(9), TOWN_POLICIES[3], (x) => x.month >= 5).state;
    const back = loadGame(saveGame(s));
    expect(back.town).toEqual(s.town);
    expect(townPads(back)).toEqual(townPads(s));
  });

  it('a second year keeps the town and starts a new clock', () => {
    let s = playTown(newTownGame(4), TOWN_POLICIES[2]).state;
    expect(s.phase).toBe('mailroom');
    const built = { ...s.buildings };
    s = playTownDecember(s, TOWN_POLICIES[2]);
    expect(s.phase).toBe('night');
    const r = playTownCampaign(4, TOWN_POLICIES[2], 2);
    expect(r.log.length).toBe(2);
    if (r.s.phase === 'reckoning') {
      const next = openTownYear(startNextYear(r.s));
      expect(next.town!.t).toBe(0);
      expect(next.town!.guide).toBe(-1);
      expect(next.buildings.workshop).toBeGreaterThanOrEqual(built.workshop);
    }
  });
});
