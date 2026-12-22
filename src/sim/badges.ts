/** Badges, year titles, blurbs and campaign endings. */
import type { NightResult, NightSetup } from '../core/types';
import { totalElves } from './economy';
import { SLEIGH_UPGRADES, type CareerStats, type Ending, type GameState, type Grade, type LetterOutcome } from './types';

export interface BadgeContext {
  s: GameState;
  outcomes: LetterOutcome[];
  setup: NightSetup;
  result: NightResult;
  grade: Grade;
  ratio: number;
  nice: number;
  naughty: number;
  played: number;
  coal: number;
  coalWrong: number;
  broken: number;
  /** Gift + coal deliveries on the manifest. */
  accepted: number;
  /** Fraction of the manifest that landed. */
  landed: number;
  giftsDelivered: number;
  deliveredByCat: Record<string, number>;
  /** Grade of the previous year, if any. */
  prevGrade: Grade | null;
  /** True when this Reckoning closes the five-Christmas campaign alive. */
  campaignWon: boolean;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  /** 'style' = how you played, 'feat' = something hard, 'shame' = a funny failure. */
  kind: 'style' | 'feat' | 'shame';
  check: (c: BadgeContext) => boolean;
}

const good = (g: Grade) => g === 'S' || g === 'A' || g === 'B';

export const BADGES: Badge[] = [
  { id: 'saint-nick', name: 'Saint Nick', kind: 'style', description: 'Eight or more Nice deliveries and not one gift to the Naughty list.', check: (c) => c.nice >= 8 && c.naughty === 0 },
  { id: 'bad-santa', name: 'Bad Santa', kind: 'style', description: 'Six or more Naughty deliveries, and more Naughty than Nice.', check: (c) => c.naughty >= 6 && c.naughty > c.nice },
  { id: 'both-sides', name: 'Both Sides', kind: 'style', description: 'Five Nice and five Naughty deliveries, and still a B or better.', check: (c) => c.nice >= 5 && c.naughty >= 5 && good(c.grade) },
  { id: 'full-send', name: 'Full Send', kind: 'feat', description: 'Ten or more drops on the manifest and every single one landed.', check: (c) => c.accepted >= 10 && c.landed >= 1 },
  { id: 'no-witnesses', name: 'No Witnesses', kind: 'feat', description: 'Four or more dirty jobs, and Heat still under 20 after the Night.', check: (c) => c.s.yearStats.dirtyJobs >= 4 && c.s.heat < 20 },
  { id: 'union-buster', name: 'Union Buster', kind: 'style', description: 'Busted a union or fired three or more elves in one year.', check: (c) => c.s.yearStats.unionBusts >= 1 || c.s.yearStats.fired >= 3 },
  { id: 'diamond-sleigh', name: 'Diamond Sleigh', kind: 'feat', description: 'Every sleigh upgrade at level 2 or higher.', check: (c) => SLEIGH_UPGRADES.every((u) => c.s.sleigh[u] >= 2) },
  { id: 'coal-miner', name: 'Coal Miner', kind: 'style', description: 'Five or more lumps of coal, all of them deserved.', check: (c) => c.coal >= 5 && c.coalWrong === 0 },
  { id: 'wrong-chimney', name: 'Wrong Chimney', kind: 'shame', description: 'Gave coal to someone who was actually nice.', check: (c) => c.coalWrong >= 1 },
  { id: 'got-played', name: 'Got Played', kind: 'shame', description: 'Delivered to two or more disguised scammers. They said thank you.', check: (c) => c.played >= 2 },
  { id: 'sherlock-elf', name: 'Sherlock Elf', kind: 'feat', description: 'Exposed three or more disguised senders.', check: (c) => c.s.yearStats.exposed >= 3 },
  { id: 'broke-but-blessed', name: 'Broke but Blessed', kind: 'style', description: 'Ended the year with 120+ Spirit and under $60.', check: (c) => c.s.spirit >= 120 && c.s.bags < 60 },
  { id: 'rich-and-empty', name: 'Rich and Empty Inside', kind: 'style', description: 'Ended the year with $600 or more and under 20 Spirit.', check: (c) => c.s.bags >= 600 && c.s.spirit < 20 },
  { id: 'hot-potato', name: 'Hot Potato', kind: 'feat', description: 'Heat peaked at 85 or more and you are somehow not in prison.', check: (c) => c.s.yearStats.peakHeat >= 85 && c.s.heat < 100 },
  { id: 'ghost-mode', name: 'Ghost Mode', kind: 'style', description: 'Heat never rose above 25 all year.', check: (c) => c.s.yearStats.peakHeat <= 25 },
  { id: 'picket-line', name: 'Picket Line', kind: 'shame', description: 'The elves went on strike this year.', check: (c) => c.s.yearStats.strikeMonths >= 1 },
  { id: 'open-bar', name: 'Open Bar', kind: 'style', description: 'Threw three or more parties in one year.', check: (c) => c.s.yearStats.parties >= 3 },
  { id: 'witness-protection', name: 'Witness Protection', kind: 'style', description: 'Laid low three or more times in one year.', check: (c) => c.s.yearStats.layLows >= 3 },
  { id: 'photo-finish', name: 'Photo Finish', kind: 'feat', description: 'Landed 80% of the manifest with ten seconds or less before sunrise.', check: (c) => !c.result.aborted && c.result.timeLeftSec <= 10 && c.landed >= 0.8 && c.accepted > 0 },
  { id: 'close-encounters', name: 'Close Encounters of the Coal Kind', kind: 'feat', description: 'Knocked down four or more saucers in one Night.', check: (c) => c.result.ufosDowned >= 4 },
  { id: 'running-on-fumes', name: 'Running on Fumes', kind: 'feat', description: 'Flew with under 10 magic and still landed 80% of the manifest.', check: (c) => c.setup.magic < 10 && c.accepted >= 5 && c.landed >= 0.8 },
  { id: 'rush-job', name: 'Rush Job', kind: 'style', description: 'Rush-crafted ten or more units in December. The elves have filed a complaint.', check: (c) => c.s.yearStats.rushUnits >= 10 },
  { id: 'oracle', name: 'Oracle of the Pole', kind: 'feat', description: 'Reached December with the forecast at 85% or sharper.', check: (c) => c.s.intel >= 0.85 },
  { id: 'christmas-cancelled', name: 'Christmas Cancelled', kind: 'shame', description: 'Not one gift delivered. A historic first.', check: (c) => c.giftsDelivered === 0 },
  { id: 'bankroll-brrr', name: 'Bankroll Brrr', kind: 'feat', description: 'Ended the year with $1,000 or more.', check: (c) => c.s.bags >= 1000 },
  { id: 'miracle-worker', name: 'Miracle Worker', kind: 'feat', description: 'Delivered three or more miracles.', check: (c) => (c.deliveredByCat.miracles ?? 0) >= 3 },
  { id: 'plug-of-the-pole', name: 'Plug of the Pole', kind: 'style', description: 'Delivered five or more contraband orders.', check: (c) => (c.deliveredByCat.contraband ?? 0) >= 5 },
  { id: 'sleigh-tier-s', name: 'Sleigh Tier S', kind: 'feat', description: 'Graded S at the Reckoning.', check: (c) => c.grade === 'S' },
  { id: 'stable-genius', name: 'Stable Genius', kind: 'style', description: 'Nine or more reindeer.', check: (c) => c.s.reindeer >= 9 },
  { id: 'middle-management', name: 'Middle Management', kind: 'style', description: 'Twelve or more elves on payroll.', check: (c) => totalElves(c.s) >= 12 },
  { id: 'skeleton-crew', name: 'Skeleton Crew', kind: 'feat', description: 'A B or better with five elves or fewer.', check: (c) => good(c.grade) && totalElves(c.s) <= 5 },
  { id: 'totaled', name: 'Totaled', kind: 'shame', description: 'Took more hits than the sleigh could handle.', check: (c) => c.result.aborted || c.result.hitsTaken > c.setup.sleigh.armor },
  { id: 'dragon-hoard', name: 'Dragon Hoard', kind: 'shame', description: 'Forty or more gifts still sitting in the warehouse after Christmas.', check: (c) => Object.values(c.s.stock).reduce((a, b) => a + b, 0) >= 40 },
  { id: 'comeback-kringle', name: 'Comeback Kringle', kind: 'feat', description: 'A D or F last year, a B or better this year.', check: (c) => (c.prevGrade === 'D' || c.prevGrade === 'F') && good(c.grade) },
  { id: 'five-christmases', name: 'Five Christmases', kind: 'feat', description: 'Survived the whole campaign.', check: (c) => c.campaignWon },
];

export function badgeById(id: string) {
  return BADGES.find((b) => b.id === id);
}

export function yearTitle(c: BadgeContext): string {
  const total = c.nice + c.naughty + c.played;
  if (c.giftsDelivered === 0) return 'The Ghost of Christmas Absent';
  if (c.s.heat >= 80) return 'Most Wanted Man in the Arctic';
  if (c.played >= 3) return 'The Mark';
  const niceShare = total ? c.nice / total : 0;
  const g = c.grade;
  if (niceShare >= 0.8) return good(g) ? 'Patron Saint of Bagholders' : 'Broke Saint';
  if (niceShare <= 0.3) return good(g) ? 'Kingpin Kringle' : 'Discount Plug';
  if (g === 'S') return 'Chief Executive Elf';
  if (good(g)) return 'Middle Manager of Miracles';
  if (g === 'C') return 'Seasonal Contractor';
  return 'Mall Santa (Demoted)';
}

const GRADE_QUIPS: Record<Grade, string> = {
  S: 'The Board sends a fruit basket. The fruit is real.',
  A: 'The Board is pleased, in the way boards are pleased: quietly, with conditions.',
  B: 'Respectable. Nobody writes songs about respectable.',
  C: 'The Board uses the word "transitional".',
  D: 'There is talk of a "restructuring". There is always talk.',
  F: 'The Board has scheduled a meeting. You are not on the invite.',
};

export function yearBlurb(c: BadgeContext): string {
  const parts: string[] = [];
  const gifts = c.nice + c.naughty + c.played;
  parts.push(`${gifts} ${gifts === 1 ? 'gift' : 'gifts'} landed${c.coal ? ` and ${c.coal} ${c.coal === 1 ? 'lump' : 'lumps'} of coal found ${c.coal === 1 ? 'its' : 'their'} mark` : ''}.`);
  if (c.broken) parts.push(`${c.broken} ${c.broken === 1 ? 'promise' : 'promises'} broke somewhere over the rooftops.`);
  if (c.played) parts.push(`${c.played} of your "nice" kids ${c.played === 1 ? 'was a scammer' : 'were scammers'} in a trench coat.`);
  if (c.coalWrong) parts.push(c.coalWrong === 1 ? 'Someone nice woke up to coal. They will tell everyone.' : `${c.coalWrong} nice people woke up to coal. They will tell everyone.`);
  if (c.result.ufosDowned) parts.push(`${c.result.ufosDowned} ${c.result.ufosDowned === 1 ? 'saucer' : 'saucers'} went down in flames.`);
  parts.push(GRADE_QUIPS[c.grade]);
  return parts.join(' ');
}

export function campaignEnding(career: CareerStats): Ending {
  const total = career.niceDelivered + career.naughtyDelivered;
  const niceShare = total ? career.niceDelivered / total : 0.5;
  const bad = career.grades.filter((g) => g === 'D' || g === 'F').length;
  if (bad >= 3)
    return {
      id: 'survivor',
      title: 'Still Standing',
      blurb: 'Five Christmases. None of them good. But the sleigh flew every year, and in this industry that makes you a legend. The elves get you a mug that says "We Survived". It is slightly chipped. It is perfect.',
    };
  if (niceShare >= 0.7)
    return {
      id: 'saint',
      title: 'The Patron Saint of Bagholders',
      blurb: 'You never got rich. The rugged, the holders and the honest devs remember every chimney. Somewhere a man who held through four rugs tells his grandchildren about the night his bags came back. The Vault is empty. The stockings are full.',
    };
  if (niceShare <= 0.4)
    return {
      id: 'kingpin',
      title: 'Kingpin of the Pole',
      blurb: 'The North Pole is now a holding company with a reindeer logo. You own three islands and a sleuth. Nobody believes in Santa anymore, but everybody pays him. On quiet nights you still check the Nice list. Just to see.',
    };
  return {
    id: 'balance',
    title: 'The Grey Beard',
    blurb: 'Saint to some, supplier to others. You kept the elves paid, the sleigh flying and the sleuths guessing. The Board calls it "a diversified model". Baba Mrazica calls it "the usual". Next year the letters will be stranger. You will be ready.',
  };
}
