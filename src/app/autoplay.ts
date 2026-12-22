/**
 * Test helpers: the sim's own town bot plays real, legal moves so any screen can be reached quickly.
 * Pure functions on GameState; the shell applies the result.
 */
import * as sim from '../sim';
import { TOWN_POLICIES, type GameState, type TownPolicy } from '../sim';

const policy = (name: string): TownPolicy => TOWN_POLICIES.find((p) => p.name === name) ?? TOWN_POLICIES[3];

/** One phase of play. */
export function step(s: GameState, p: TownPolicy): GameState {
  switch (s.phase) {
    case 'planning':
      return sim.playTown(s, p).state;
    case 'mailroom':
      return sim.playTownDecember(s, p);
    case 'night':
      return sim.applyNightResult(s, sim.simulateNight(sim.getNightSetup(s)!, 0.25 + p.skill * 0.5, s.year));
    case 'reckoning':
      return sim.openTownYear(sim.startNextYear(s));
    default:
      return s;
  }
}

export function playUntil(s: GameState, stop: (s: GameState) => boolean, who = 'balanced', max = 60): GameState {
  const p = policy(who);
  while (!stop(s) && max-- > 0 && s.phase !== 'gameover' && s.phase !== 'victory') s = step(s, p);
  return s;
}

/** Play the town until month `m` (0 = January) of the current year. */
export const playToMonth = (s: GameState, m: number, who = 'balanced') => (s.phase === 'planning' ? sim.playTown(s, policy(who), (x) => x.month >= m).state : s);

/** A finished campaign: the saint gets through five Christmases. */
export function forceVictory(seed: number): GameState | null {
  for (let k = 0; k < 12; k++) {
    const s = playUntil(sim.newTownGame(seed + k), (x) => x.phase === 'victory', 'saint');
    if (s.phase === 'victory') return s;
  }
  return null;
}

/** A real game over for screenshots. */
export function forceGameOver(seed: number): GameState {
  let s = sim.newTownGame(seed);
  for (let k = 0; k < 12; k++) {
    s = playUntil(sim.newTownGame(seed + k), () => false, k % 2 ? 'newbie' : 'villain');
    if (s.phase === 'gameover') return s;
  }
  return s;
}
