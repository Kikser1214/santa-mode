/** New games, new years, save/load. */
import { BAL } from './config';
import { rollInbox } from './inbox';
import { rollJobs } from './jobs';
import { SIM_VERSION, type CareerStats, type GameState, type YearStats } from './types';
import { SimError, clone, log, zeroCats } from './util';

export function emptyYearStats(bags = 0, heat = 0): YearStats {
  return {
    dirtyJobs: 0,
    cleanJobs: 0,
    legitJobs: 0,
    hired: 0,
    fired: 0,
    unionBusts: 0,
    strikeMonths: 0,
    parties: 0,
    layLows: 0,
    pepTalks: 0,
    overtime: 0,
    launders: 0,
    researches: 0,
    peakHeat: heat,
    peakBags: bags,
    lowBags: bags,
    produced: 0,
    rushUnits: 0,
    eventsSeen: [],
    investigations: 0,
    exposed: 0,
    extraUfos: 0,
    raids: 0,
    actions: {},
  };
}

export function emptyCareer(): CareerStats {
  return {
    christmases: 0,
    niceDelivered: 0,
    naughtyDelivered: 0,
    played: 0,
    coal: 0,
    coalWrong: 0,
    broken: 0,
    totalScore: 0,
    bestGrade: null,
    grades: [],
    titles: [],
    ufosDowned: 0,
    tipsEarned: 0,
    dirtyJobs: 0,
    cleanJobs: 0,
    badges: {},
  };
}

export function resetMonthFlags(): GameState['monthFlags'] {
  return { overtime: false, laidLow: false, partied: false, research: false, trained: false, pepTalk: false, laundered: false };
}

/** Roll the hidden December, reset intel and open January. Used by newGame and startNextYear. */
export function openYear(s: GameState) {
  s.month = 0;
  s.phase = 'planning';
  s.intel = BAL.intelBasePerMailroom * s.buildings.mailroom;
  s.hidden = rollInbox(s);
  s.december = null;
  s.reckoning = null;
  s.pendingEvent = null;
  s.monthFlags = resetMonthFlags();
  s.focus = Math.max(1, s.focusMax + s.focusNext);
  s.focusNext = 0;
  s.yearStats = emptyYearStats(s.bags, s.heat);
  s.jobs = rollJobs(s);
}

export function newGame(seed: number): GameState {
  const st = BAL.start;
  const s: GameState = {
    version: SIM_VERSION,
    seed: seed >>> 0,
    tick: 0,
    year: 1,
    month: 0,
    phase: 'planning',
    focus: st.focus,
    focusMax: st.focus,
    focusNext: 0,
    bags: st.bags,
    spirit: st.spirit,
    heat: st.heat,
    morale: st.morale,
    negativeMonths: 0,
    strike: false,
    elves: { ...st.elves },
    buildings: { ...st.buildings },
    production: { toys: 3, tech: 2, luxury: 1, copium: 2, contraband: 0, miracles: 0 },
    productionProgress: zeroCats(),
    stock: { ...st.stock },
    reindeer: st.reindeer,
    training: 0,
    sleigh: { speed: 0, handling: 0, armor: 0, coal: 0, timeslow: 0 },
    intel: 0,
    jobs: [],
    monthFlags: resetMonthFlags(),
    pendingEvent: null,
    december: null,
    reckoning: null,
    gameOver: null,
    ending: null,
    yearStats: emptyYearStats(st.bags, st.heat),
    career: emptyCareer(),
    log: [],
    hidden: { inbox: [], bias: { letters: 0, naughty: 0, units: zeroCats() } },
  };
  openYear(s);
  log(s, 'January. Last Christmas is a blur. The elves are already asking about bonuses.');
  return s;
}

export function saveGame(s: GameState): string {
  return JSON.stringify(s);
}

export function loadGame(json: string): GameState {
  const s = JSON.parse(json) as GameState;
  if (!s || typeof s !== 'object' || typeof s.version !== 'number') throw new SimError('Not a Santa Mode save.');
  if (s.version > SIM_VERSION) throw new SimError(`Save is from a newer version (${s.version}).`);
  // future migrations go here: if (s.version === 1) { ...; s.version = 2 }
  return clone(s);
}
