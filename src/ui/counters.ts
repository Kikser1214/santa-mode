/** What the five things on the town's screen are, in at most eight words each. Shown while paused. */
import type { ArtName } from './simple';

export type Counter = 'bags' | 'spirit' | 'heat' | 'year' | 'gifts';

export const COUNTERS: { id: Counter; icon: ArtName; name: string; what: string }[] = [
  { id: 'bags', icon: 'bags', name: 'Cash', what: 'Your money. Elves want wages every month.' },
  { id: 'spirit', icon: 'spirit', name: 'Spirit', what: 'Magic for the Night. Packed gifts make it.' },
  { id: 'heat', icon: 'heat', name: 'Heat', what: '50 brings raids. 100 and you are arrested.' },
  { id: 'year', icon: 'letter', name: 'The year', what: 'When it runs out, the letters come.' },
  { id: 'gifts', icon: 'sleigh', name: 'The sleigh', what: 'Packed so far, and what December needs.' },
];
