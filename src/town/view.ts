/** GameState → what the 3D town shows. */
import { BUILDING_KINDS } from '../core/types';
import type { GameState } from '../sim';
import type { WorkshopView } from '../workshop';

export function viewOf(s: GameState, mood?: WorkshopView['mood']): WorkshopView {
  return {
    buildings: BUILDING_KINDS.filter((k) => s.buildings[k] > 0).map((k) => ({ kind: k, level: Math.min(3, Math.max(1, s.buildings[k])) as 1 | 2 | 3, active: !s.strike })),
    elves: { ...s.elves },
    reindeer: s.buildings.stable > 0 ? s.reindeer : 0,
    month: s.month,
    mood: mood ?? (s.strike ? 'strike' : 'normal'),
    spirit: Math.max(0, Math.min(1, s.spirit / 110)),
    heat: Math.max(0, Math.min(1, s.heat / 100)),
    badSanta: s.heat >= 60,
  };
}

/** The town in its glory days, behind the title of a first game. The bank takes it all when you press Play. */
export const GLORY: WorkshopView = {
  buildings: [
    { kind: 'workshop', level: 3, active: true },
    { kind: 'mailroom', level: 2, active: true },
    { kind: 'stable', level: 2, active: true },
    { kind: 'barracks', level: 3, active: true },
    { kind: 'lounge', level: 3, active: true },
    { kind: 'vault', level: 2, active: true },
    { kind: 'lab', level: 2, active: true },
    { kind: 'backroom', level: 1, active: true },
  ],
  elves: { crafter: 9, snitch: 3, handler: 3, quant: 2, fixer: 1 },
  reindeer: 7,
  // December: aurora, stars, and the lights at their best
  month: 11,
  mood: 'normal',
  spirit: 0.9,
  heat: 0,
};
