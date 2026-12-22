/**
 * Four real letters from the game for the "try it" box. Text and rewards are copied so the page does not
 * have to load the whole game; site.test.ts fails if they ever stop matching src/data and src/sim.
 */
export interface DemoLetter {
  id: string;
  from: string;
  text: string;
  /** What it looks like on the desk. */
  looks: 'nice' | 'naughty';
  /** What it really is. */
  truth: 'nice' | 'naughty' | 'liar';
  tier: 1 | 2 | 3;
  gifts: number;
  /** What the letter offers (year 1). */
  offer: { bags: number; spirit: number; heat: number };
  /** What the snitch found, for liars. */
  tell?: string;
}

export const DEMO_LETTERS: DemoLetter[] = [
  {
    id: 'holder-001',
    from: 'diamond_dave_69',
    text: 'Dear Santa, I have held through four rugs and a divorce. I am not asking for a 100x. I am asking for my bags back. Just to zero would be fine.',
    looks: 'nice',
    truth: 'nice',
    tier: 2,
    gifts: 4,
    offer: { bags: 0, spirit: 14, heat: 0 },
  },
  {
    id: 'bundler-002',
    from: 'forty_unrelated_people',
    text: 'We are forty separate, unrelated people, and each of us wants the same gift: a fresh wallet. Please don\'t wrap them in the same paper. People talk.',
    looks: 'naughty',
    truth: 'naughty',
    tier: 1,
    gifts: 2,
    offer: { bags: 38, spirit: 0, heat: 3 },
  },
  {
    id: 'cabal-014',
    from: 'thursday_book_club',
    text: 'Hello Santa! Our little book club meets every Thursday to read and discuss. We\'d love a set of matching watches to keep our meetings on time. We are very punctual readers.',
    looks: 'nice',
    truth: 'liar',
    tier: 2,
    gifts: 4,
    offer: { bags: 0, spirit: 10, heat: 0 },
    tell: 'Every Thursday at the meeting time, the same nine wallets buy the same coin.',
  },
  {
    id: 'holder-018',
    from: 'xX_n0t_th3_d3v_Xx',
    text: 'I know the handle looks bad. My nephew made the account as a joke and I can\'t change it. I am not the dev, I have never been the dev, I have only ever been the guy the dev sold to. A warm hat, please.',
    looks: 'nice',
    truth: 'nice',
    tier: 1,
    gifts: 2,
    offer: { bags: 0, spirit: 3, heat: 0 },
  },
];

export type Choice = 'gift' | 'coal' | 'skip';

/** What a choice brings, by the rules of src/sim/reckoning.ts. */
export function outcome(l: DemoLetter, c: Choice): { bags: number; spirit: number; heat: number; good: boolean; say: string } {
  const none = { bags: 0, spirit: 0, heat: 0 };
  if (c === 'skip') return { ...none, good: l.truth === 'liar', say: l.truth === 'nice' ? 'They were honest. They will write again next year. They always do.' : 'Nothing gained, nobody hurt. They are still out there.' };
  if (c === 'gift') {
    if (l.truth === 'nice') return { ...none, spirit: l.offer.spirit, good: true, say: 'Honest. That one felt good, and it paid in magic.' };
    if (l.truth === 'naughty') return { ...none, bags: l.offer.bags, heat: l.offer.heat, good: true, say: 'The tip cleared. So did the note in your police file.' };
    return { ...none, spirit: -3 * l.tier, heat: l.tier, good: false, say: 'You got played.' };
  }
  if (l.truth === 'nice') return { ...none, spirit: -6 * l.tier, good: false, say: 'Coal, to an honest person. Monstrous.' };
  return { ...none, spirit: 2 * l.tier, heat: 1, good: true, say: l.truth === 'liar' ? 'Good nose. They were lying.' : 'Coal, and they earned it.' };
}
