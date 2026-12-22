/** Side jobs offered each planning month: dirty contracts, clean community work, legit gigs. */
import type { BuildingKind } from '../core/types';
import { BAL } from './config';
import type { GameState, JobKind, JobOffer } from './types';
import { rngFor, yearMul } from './util';

interface JobTemplate {
  id: string;
  kind: JobKind;
  name: string;
  description: string;
  bags: number;
  spirit: number;
  heat: number;
  morale?: number;
  requires?: { building: BuildingKind; level: number };
  minYear?: number;
}

export const JOB_TEMPLATES: JobTemplate[] = [
  // dirty: Bags up, Heat up, Spirit down
  { id: 'shill', kind: 'dirty', name: "Shill a Stranger's Coin", description: 'Post "this is the one" from the official Santa account. It is not the one.', bags: 55, spirit: -4, heat: 7 },
  { id: 'volume', kind: 'dirty', name: 'Fake Volume for a Launch', description: 'The elves trade a coin back and forth until it looks popular. It looks popular.', bags: 70, spirit: -5, heat: 8 },
  { id: 'cabal-rides', kind: 'dirty', name: 'Sleigh Rides for a Cabal', description: 'Seven men in matching hoodies want a "team offsite" in the sky. No photos.', bags: 85, spirit: -6, heat: 10 },
  { id: 'pinned', kind: 'dirty', name: 'Paid Pinned Post', description: '"Not financial advice, just a jolly man\'s opinion." Pinned for 48 hours.', bags: 45, spirit: -3, heat: 6 },
  { id: 'frontrun', kind: 'dirty', name: 'Front-run the Toy Market', description: 'You know what every child wants. You buy it first. You sell it back.', bags: 65, spirit: -4, heat: 8 },
  { id: 'apology', kind: 'dirty', name: "Ghost-write a KOL's Apology", description: '"I take full responsibility" in 400 words that take none.', bags: 45, spirit: -3, heat: 5 },
  { id: 'snipe', kind: 'dirty', name: 'Snipe a Launch on Sleigh Wi-Fi', description: 'The North Pole has the lowest latency on Earth. Monetise it.', bags: 75, spirit: -5, heat: 8 },
  { id: 'bundler-farm', kind: 'dirty', name: 'Run a Bundler Farm', description: 'Four hundred wallets, one Backroom, zero questions.', bags: 115, spirit: -7, heat: 12, requires: { building: 'backroom', level: 1 } },
  { id: 'exit-liquidity', kind: 'dirty', name: 'Host an Exit Liquidity Party', description: 'Free cocoa for everyone who buys the top. The cabal pays for the cocoa.', bags: 105, spirit: -8, heat: 11, requires: { building: 'backroom', level: 1 } },
  { id: 'gift-wash', kind: 'dirty', name: 'Wash Bags Through Gift Cards', description: 'A cabal sends dirty Bags, gets back gift cards, sends gift cards. Repeat until clean.', bags: 160, spirit: -9, heat: 15, requires: { building: 'backroom', level: 2 }, minYear: 2 },
  // clean: Spirit up, Bags down
  { id: 'soup', kind: 'clean', name: 'Soup Kitchen Shift', description: 'Ladle soup for the rugged. Nobody mentions the chart. Everyone mentions the chart.', bags: -20, spirit: 10, heat: 0 },
  { id: 'hotline', kind: 'clean', name: 'Rug Recovery Hotline', description: 'Answer the phone. Say "it was not your fault". Mean it at least once.', bags: -15, spirit: 9, heat: 0, morale: 2 },
  { id: 'hospice', kind: 'clean', name: 'Read Letters at the Hospice', description: 'Old degens telling stories about the good cycle. You listen to all of them.', bags: -10, spirit: 8, heat: 0 },
  { id: 'library', kind: 'clean', name: 'Wallet Safety at the Library', description: 'Teach pensioners not to sign things. Two of them sign the attendance sheet anyway.', bags: -12, spirit: 9, heat: -1 },
  { id: 'toydrive', kind: 'clean', name: 'Toy Drive', description: 'Actual toys for actual people. The elves are confused but moved.', bags: -30, spirit: 14, heat: 0 },
  { id: 'shovel', kind: 'clean', name: 'Shovel the Whole Village', description: 'Free labour, sore backs, enormous goodwill.', bags: 0, spirit: 7, heat: 0, morale: -4 },
  // legit: modest Bags, no Heat
  { id: 'mall', kind: 'legit', name: 'Mall Santa Shift', description: 'Sit in a chair. Hear "can I have a hardware wallet" 600 times. Get paid.', bags: 30, spirit: 0, heat: 0, morale: -2 },
  { id: 'corporate', kind: 'legit', name: 'Corporate Party Gig', description: 'An exchange\'s holiday party. HR asks you not to say "solvent" on stage.', bags: 34, spirit: -1, heat: 0 },
  { id: 'beard', kind: 'legit', name: 'Beard Modelling', description: 'A conditioner brand wants "the tired, competent look". You are a natural.', bags: 25, spirit: 0, heat: 0 },
  { id: 'consult', kind: 'legit', name: 'Logistics Consulting', description: 'A delivery startup wants to know how you do it in one night. You lie, politely.', bags: 28, spirit: 0, heat: 0, morale: -1 },
];

function pickN<T>(rng: () => number, arr: T[], n: number): T[] {
  const a = arr.slice();
  const out: T[] = [];
  while (out.length < n && a.length) out.push(a.splice(Math.floor(rng() * a.length), 1)[0]);
  return out;
}

export function rollJobs(state: GameState): JobOffer[] {
  const rng = rngFor(state, 'jobs');
  const bagsM = yearMul(state.year, BAL.jobBagsGrowth);
  const heatM = BAL.jobHeatMult * yearMul(state.year, BAL.jobHeatGrowth);
  const pool = (k: JobKind) => JOB_TEMPLATES.filter((t) => t.kind === k && (t.minYear ?? 1) <= state.year);
  const chosen = [
    ...pickN(rng, pool('dirty'), BAL.jobsDirtyPerMonth),
    ...pickN(rng, pool('clean'), BAL.jobsCleanPerMonth),
    ...pickN(rng, pool('legit'), BAL.jobsLegitPerMonth),
  ];
  return chosen.map((t, i) => ({
    id: `y${state.year}m${state.month}-${i}-${t.id}`,
    templateId: t.id,
    kind: t.kind,
    name: t.name,
    description: t.description,
    bags: Math.round(t.bags * (t.bags > 0 ? bagsM : 1) * (t.kind === 'dirty' ? BAL.dirtyBagsMult : 1)),
    spirit: t.spirit,
    heat: Math.round(t.heat * heatM),
    morale: t.morale ?? 0,
    requires: t.requires,
    taken: false,
  }));
}
