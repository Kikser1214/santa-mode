/**
 * Plays the live town headlessly with real walking times, then December and an abstract Night.
 * Used by tools/townbalance.ts, tests, and the shell's `goto` test hook.
 */
import { createRng } from '../core/rng';
import { canDecide, decide, getMailroomSummary, investigate, lockManifest, rushGifts } from './december';
import { simulateNight } from './night';
import { applyNightResult, startNextYear } from './reckoning';
import { TOWN } from './config';
import {
  answerVisitor, carryCap, demandGuess, drawVisitor, earn, grabGifts, humbugGrab, loseElf, newTownGame, openTownYear, payPad, sellGift,
  loseReindeer, nobodyWorks, ownHands, stashGift, tickTown, townPads, type Pad,
} from './town';
import { BENCH, FIRST_CASH, SANTA_SPEED, SLEIGH, START, VAN, padAt, walkDist, type P2 } from './townmap';
import type { GameState } from './types';
import { clone } from './util';

export interface TownPolicy {
  name: string;
  /** 0 = everything to the van, 1 = everything to the sleigh once it stands. */
  virtue: number;
  /** 0..1 how fast and clean the player is: idle time, saves against the Humbug and saucers. */
  skill: number;
}

export const TOWN_POLICIES: TownPolicy[] = [
  { name: 'idle', virtue: 1, skill: 0 },
  { name: 'newbie', virtue: 0.5, skill: 0.35 },
  { name: 'saint', virtue: 0.85, skill: 0.65 },
  { name: 'balanced', virtue: 0.55, skill: 0.7 },
  { name: 'villain', virtue: 0.2, skill: 0.7 },
];

export interface TownRun {
  state: GameState;
  /** Seconds at which each pad was finished, for pacing. */
  timeline: { t: number; id: string }[];
}

/** Run the year up to December (or game over). `until` stops earlier. */
export function playTown(state: GameState, p: TownPolicy, until: (s: GameState) => boolean = () => false): TownRun {
  const s = clone(state);
  const rng = createRng((s.seed ^ (s.year * 977) ^ Math.round(p.virtue * 91)) >>> 0);
  const timeline: TownRun['timeline'] = [];
  let at: P2 = START;
  let clock = 0;
  const w = () => s.town!;
  const live = () => s.phase === 'planning' && !until(s);

  const pass = (sec: number) => {
    for (let left = sec; left > 0 && live(); left -= 0.1) {
      clock += 0.1;
      for (const e of tickTown(s, 0.1)) {
        if (e.type !== 'trouble') continue;
        const saved = rng.chance(0.25 + 0.7 * p.skill);
        if (e.kind === 'humbug') {
          const from = w().bench >= 3 ? 'bench' : 'sleigh';
          const n = humbugGrab(s, from);
          if (saved && n > 0) {
            w()[from] += n;
            earn(s, TOWN.humbugReward);
          }
        } else if (e.kind === 'ufo') {
          if (s.elves.crafter < 2) continue;
          if (saved) earn(s, TOWN.ufoReward);
          else loseElf(s);
        } else if (e.kind === 'stray') {
          if (!saved) loseReindeer(s);
        } else if (e.kind === 'visitor') {
          const v = drawVisitor(s);
          if (v && rng.chance(0.3 + 0.7 * p.skill)) {
            const i = v.choices[0].enabled && (!v.choices[1].enabled || rng.chance(0.5)) ? 0 : 1;
            answerVisitor(s, v, i as 0 | 1);
          }
        }
      }
    }
  };
  const go = (to: P2) => {
    pass(walkDist(at, to) / SANTA_SPEED + (1 - p.skill) * 0.9);
    at = to;
  };

  if (p.skill === 0) {
    // the guide holds January until the first building stands; an idle player still has to run out of year here
    w().guide = -1;
    while (live()) pass(1);
    return { state: s, timeline };
  }

  if (w().guide === 0) {
    go(FIRST_CASH);
    earn(s, TOWN.firstCash);
    w().guide = 1;
  }
  while (live()) {
    // buy whatever is affordable, story order
    const pads = townPads(s).filter((x) => worth(s, x, p));
    const buy = pads.find((x) => x.cost - x.paid <= s.bags);
    if (buy) {
      go(padAt(buy.id, s.buildings.workshop));
      while (live()) {
        const r = payPad(s, buy.id, buy.cost / 7);
        pass(0.12);
        if (r.done) {
          timeline.push({ t: Math.round(clock), id: buy.id + (buy.level ? buy.level : '') });
          if (w().guide === 1) w().guide = 2;
          break;
        }
        if (r.spent <= 0) break;
      }
      continue;
    }
    if (w().carry === 0) {
      if (nobodyWorks(s) && w().bench < 1) {
        go(BENCH);
        while (live() && nobodyWorks(s) && w().bench < Math.min(6, carryCap(s))) {
          ownHands(s, 0.1);
          pass(0.1);
        }
      }
      if (w().bench < Math.min(3, carryCap(s))) {
        go(BENCH);
        pass(0.6);
      }
      if (w().bench > 0) {
        go(BENCH);
        while (live() && grabGifts(s, 1)) pass(0.08);
      }
      continue;
    }
    // sleigh or van
    const need = demandGuess(s)?.high ?? 38 + 14 * s.year;
    const yearLeft = 1 - w().t / (TOWN.monthSec * TOWN.months);
    const behind = w().sleigh < need * (1 - yearLeft) * 1.05;
    let toSleigh = w().stashed === 0 && w().sold > 0 ? true : rng.chance(p.virtue) ? behind || yearLeft < 0.35 : false;
    if (w().sleigh >= need) toSleigh = false;
    if (yearLeft < 0.3 && w().sleigh < need * (0.4 + 0.6 * p.virtue)) toSleigh = true;
    if (s.heat > 70) toSleigh = true;
    go(toSleigh ? SLEIGH : VAN);
    while (live() && w().carry > 0) {
      if (toSleigh) stashGift(s);
      else sellGift(s);
      pass(0.09);
    }
  }
  // whoever carries on from here has seen the ropes
  if (w().guide >= 2) w().guide = -1;
  return { state: s, timeline };
}

function worth(s: GameState, x: Pad, p: TownPolicy): boolean {
  if (x.id === 'bribe') return s.heat > 55;
  if (x.id === 'build:backroom') return p.virtue < 0.7;
  if (x.id === 'build:lab') return s.year >= 1 && s.town!.t > 100;
  return true;
}

/** Sort the letters and lock. */
export function playTownDecember(state: GameState, p: TownPolicy): GameState {
  let s = state;
  const d = s.december!;
  for (const l of d.letters) {
    if (l.apparent === 'nice' && l.tier >= 2 && s.december!.snitchHours >= l.investigateCost) s = investigate(s, l.id);
  }
  const cur = () => s.december!;
  const value = (l: (typeof d.letters)[number]) => {
    if (l.revealed?.disguised) return { dec: 'coal' as const, v: 4 };
    if (l.apparent === 'nice') return { dec: 'deliver' as const, v: 10 * l.tier * (0.6 + p.virtue) };
    return p.virtue > 0.7 ? { dec: 'coal' as const, v: 4 * l.tier } : { dec: 'deliver' as const, v: 7 * l.tier * (1.5 - p.virtue) };
  };
  // the last card warns in red that the flight adds more Heat: whoever can read leaves himself room
  const tooHot = () => p.skill > 0 && s.heat + getMailroomSummary(s).promisedHeat > 104 - 34 * p.skill;
  const order = cur().letters.slice().sort((a, b) => value(b).v / Math.sqrt(b.units) - value(a).v / Math.sqrt(a.units));
  for (const l of order) {
    const { dec } = value(l);
    if (canDecide(s, l.id, dec).ok) {
      s = decide(s, l.id, dec);
      if (dec === 'deliver' && l.apparent === 'naughty' && tooHot()) s = decide(s, l.id, canDecide(s, l.id, 'coal').ok ? 'coal' : 'ignore');
    } else if (dec === 'deliver') {
      const g = getMailroomSummary(s).gifts!;
      const missing = g.need + l.units - g.have;
      if (missing > 0 && missing * g.rushPrice < s.bags * 0.5) {
        s = rushGifts(s, missing);
        if (canDecide(s, l.id, dec).ok) s = decide(s, l.id, dec);
      } else if (l.apparent === 'naughty' && canDecide(s, l.id, 'coal').ok) s = decide(s, l.id, 'coal');
    }
  }
  return lockManifest(s).state;
}

export function playTownCampaign(seed: number, p: TownPolicy, years = 5) {
  let s = newTownGame(seed);
  const log: { year: number; grade: string; ratio: number; bags: number; spirit: number; heat: number; gifts: number; packed: number; timeline: TownRun['timeline'] }[] = [];
  for (let y = 1; y <= years; y++) {
    const run = playTown(s, p);
    s = run.state;
    if (s.phase === 'gameover') return { s, log, died: 'town' as const };
    const packed = s.town!.sleigh;
    s = playTownDecember(s, p);
    const setup = s.december!.setup!;
    const r = simulateNight(setup, 0.25 + p.skill * 0.5, y);
    s = applyNightResult(s, r);
    const k = s.reckoning!;
    log.push({ year: y, grade: k.grade, ratio: k.ratio, bags: Math.round(s.bags), spirit: Math.round(s.spirit), heat: Math.round(s.heat), gifts: setup.deliveries.length, packed, timeline: run.timeline });
    if (s.phase === 'gameover') return { s, log, died: 'reckoning' as const };
    if (s.phase === 'victory') break;
    s = openTownYear(startNextYear(s));
  }
  return { s, log, died: null };
}
