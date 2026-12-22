/** Event cards: dealt at the end of a planning month, two choices each. */
import { ELF_ROLES, GIFT_CATEGORIES, type GiftCategory } from '../core/types';
import { BAL, CATEGORY_LABELS, ROLE_LABELS } from './config';
import { barracksCap, stableCap, totalElves } from './economy';
import type { EffectLine, EventChoiceView, EventEffects, GameState, PendingEvent } from './types';
import { clamp, log, rngFor, yearMul } from './util';

export interface EventChoice {
  label: string;
  description: string;
  effects: EventEffects;
  /** Return a reason string when the choice is unavailable. */
  requires?: (s: GameState) => string | null;
}

export interface EventCard {
  id: string;
  title: string;
  text: string;
  minYear?: number;
  weight?: number;
  when?: (s: GameState) => boolean;
  choices: [EventChoice, EventChoice];
}

const needBuilding = (b: keyof GameState['buildings'], name: string) => (s: GameState) =>
  s.buildings[b] >= 1 ? null : `Needs the ${name}.`;

export const EVENT_CARDS: EventCard[] = [
  {
    id: 'union-vote',
    title: 'Elf Union Vote',
    text: 'The crafters want a dental plan. When asked what a dental plan is, they say "candy". The vote is tonight.',
    when: (s) => totalElves(s) >= 4,
    choices: [
      { label: 'Approve the candy', description: 'Pay for it. Morale soars. Teeth do not.', effects: { bags: -40, morale: 20 } },
      { label: 'Bust the union', description: 'Hire a consultant who says "family" a lot.', effects: { bags: -15, morale: -22, unionBust: true } },
    ],
  },
  {
    id: 'alien-flyover',
    title: 'Alien Flyover',
    text: 'Saucers hovered over the stables at 3 a.m. The reindeer have stopped eating and started staring at the sky.',
    choices: [
      { label: "Point Rudolph's nose at them", description: 'A show of force. Costs a little magic, earns respect.', effects: { spirit: -6, training: 10 } },
      { label: 'Sell the footage to a podcast', description: 'Good money. The saucers watch podcasts too.', effects: { bags: 55, heat: 5, ufos: 1 } },
    ],
  },
  {
    id: 'humbug-sabotage',
    title: 'The Humbug Sabotages Line 2',
    text: 'Green fingerprints on every machine and a note that just says "BAH". Line 2 is making tiny, sad coal.',
    choices: [
      { label: 'Repair it tonight', description: 'Pay the night crew triple.', effects: { bags: -45 } },
      { label: 'Let it limp', description: 'Some stock is ruined. Elves grumble.', effects: { stockLoss: 5, morale: -6 } },
    ],
  },
  {
    id: 'audit',
    title: 'Surprise Audit',
    text: 'A man in a grey suit wants to know why the elves are paid partly in candy canes and partly in "vibes".',
    choices: [
      { label: 'Open the books', description: 'Pay the fines. The man leaves almost satisfied.', effects: { bags: -35, heat: -12 } },
      {
        label: 'Lose the books in a fire',
        description: 'A tragic, very specific fire.',
        effects: { gamble: { chance: 0.5, win: { heat: -6 }, lose: { heat: 20 }, winText: 'Nobody could prove anything.', loseText: 'The fire was on camera. Your camera.' } },
      },
    ],
  },
  {
    id: 'market-crash',
    title: 'Market Crash',
    text: 'Everything is down 80%, including raw plastic, chips and silk. The elves are buying the dip in pine cones.',
    choices: [
      { label: 'Buy materials in bulk', description: 'Load up while it is cheap.', effects: { bags: -50, stock: { toys: 5, tech: 3, copium: 3 } } },
      {
        label: 'Short the North Pole index',
        description: 'Nobody knows what is in the North Pole index. Including you.',
        effects: { gamble: { chance: 0.5, win: { bags: 120 }, lose: { bags: -60 }, winText: 'It kept going down. You are a genius.', loseText: 'It bounced. You are a cautionary tale.' } },
      },
    ],
  },
  {
    id: 'kol-collab',
    title: 'A KOL Offers a Collab',
    text: '"Exposure to 400k followers." 380k of them are bots. The other 20k are also bots, but nicer.',
    choices: [
      { label: 'Take the bag', description: 'One post. One tiny lie.', effects: { bags: 80, heat: 8, spirit: -5 } },
      { label: 'Block him', description: 'It feels good. It pays nothing.', effects: { spirit: 4 } },
    ],
  },
  {
    id: 'reindeer-equity',
    title: 'Blitzen Wants Equity',
    text: 'Blitzen has retained counsel. The letter is hoof-signed and surprisingly well argued.',
    when: (s) => s.reindeer >= 3,
    choices: [
      { label: 'Grant him 2%', description: 'Of what, nobody is sure. He trains harder.', effects: { bags: -30, training: 15 } },
      { label: 'Replace him', description: 'There are always more reindeer. Fewer good ones.', effects: { reindeer: -1, morale: -4 } },
    ],
  },
  {
    id: 'baba-receipts',
    title: 'Baba Mrazica Found the Receipts',
    text: 'Your wife has the expense reports, a red pen and the calm of a woman who already knows.',
    choices: [
      { label: 'Come clean', description: 'Refund the "client dinners". Sleep in the house.', effects: { bags: -25, spirit: 8, heat: -3 } },
      { label: 'Blame an elf', description: 'An elf is let go. The other elves noticed.', effects: { elves: { crafter: -1 }, morale: -12 } },
    ],
  },
  {
    id: 'phishing',
    title: 'Phishing Email From "Santa Support"',
    text: 'An accountant clicked a link titled "URGENT: your sleigh has been suspended". It was not from Santa Support.',
    choices: [
      { label: 'Pay the ransom', description: 'They promise to give the files back. They seem honest.', effects: { bags: -50 } },
      { label: 'Restore from backup', description: 'The backup is from March. Forecasts are lost.', effects: { intel: -0.12, morale: -5 } },
    ],
  },
  {
    id: 'airdrop',
    title: 'Mystery Airdrop',
    text: 'A token called $GIFT appeared in the Vault wallet. The contract has a function called "claimEverything".',
    choices: [
      {
        label: 'Interact with the contract',
        description: 'What is the worst that could happen?',
        effects: { gamble: { chance: 0.4, win: { bags: 140, heat: 4 }, lose: { bagsPct: -0.15 }, winText: 'It was real. Somehow.', loseText: 'It claimed everything. As promised.' } },
      },
      { label: 'Do not touch it', description: 'Wisdom. Boring, profitable wisdom.', effects: { spirit: 2 } },
    ],
  },
  {
    id: 'elf-viral',
    title: 'Elf Goes Viral',
    text: 'A crafter\'s "day in my life at the North Pole" video has 9 million views. Most of it is him crying in the paint shop.',
    choices: [
      { label: 'Monetise the channel', description: 'The company owns the content. Legally.', effects: { bags: 60, morale: -8 } },
      { label: 'Give him the cut', description: 'Loyalty is cheaper than turnover.', effects: { bags: -10, morale: 14, spirit: 3 } },
    ],
  },
  {
    id: 'insider-alpha',
    title: 'An Insider Offers Alpha',
    text: 'A sweaty man in the car park says he knows exactly what everyone will wish for this December.',
    choices: [
      { label: 'Buy the alpha', description: 'It is probably real. That is the problem.', effects: { bags: -40, heat: 6, intel: 0.25 } },
      { label: 'Report him', description: 'Good citizenship. The sleuths remember.', effects: { heat: -6, spirit: 3 } },
    ],
  },
  {
    id: 'coal-shortage',
    title: 'Coal Shortage',
    text: 'Someone tokenised coal. Coal is now a "real world asset" and costs more than gifts.',
    choices: [
      { label: 'Buy coal anyway', description: 'The Naughty list does not punish itself.', effects: { bags: -30 } },
      { label: 'Use compressed regret', description: 'A Lab trick. Works fine. Feels awful.', effects: { spirit: -6, morale: -3 } },
    ],
  },
  {
    id: 'sleuth',
    title: 'The Blockchain Sleuth',
    text: 'An anonymous sleuth with a cartoon avatar has posted a 40-part thread about "a certain sleigh".',
    when: (s) => s.heat >= 30,
    weight: 1.6,
    choices: [
      { label: 'Pay a fixer to make it go away', description: 'The thread is deleted. The sleuth buys a boat.', effects: { bags: -60, heat: -15 } },
      {
        label: 'Reply "FUD"',
        description: 'The classic.',
        effects: { gamble: { chance: 0.45, win: { heat: -5 }, lose: { heat: 18 }, winText: 'The thread got ratioed by a cat picture.', loseText: 'Part 41 has screenshots.' } },
      },
    ],
  },
  {
    id: 'burnout',
    title: 'Burnout Season',
    text: 'Three elves have taken a "mental health week" at the same time, in Ibiza, on the company card.',
    choices: [
      { label: 'Approve it', description: 'They come back tanned and loyal. You lose some attention this month.', effects: { focusNext: -1, morale: 18 } },
      { label: 'Deny it', description: 'They come back, which is worse.', effects: { morale: -15 } },
    ],
  },
  {
    id: 'cabal-dinner',
    title: 'Cabal Dinner Invitation',
    text: 'A black envelope. A wax seal shaped like a pyramid with a smiley face. "Formal attire. No phones. No questions."',
    choices: [
      { label: 'Attend', description: 'Excellent steak. Terrible people. Generous envelope.', effects: { bags: 120, heat: 12, spirit: -10 } },
      { label: 'Decline politely', description: 'The cabal does not take rejection well, but it takes notes.', effects: { spirit: 5, heat: 3 } },
    ],
  },
  {
    id: 'blackout',
    title: 'Snowstorm Takes the Grid Down',
    text: 'The whole Pole is dark. The generator runs on reindeer feed. The reindeer have opinions.',
    choices: [
      { label: 'Burn the reindeer feed', description: 'The lines keep running. The reindeer sulk.', effects: { training: -10 } },
      { label: 'Ride it out', description: 'Spoiled stock, cold elves.', effects: { stockLoss: 4, morale: -4 } },
    ],
  },
  {
    id: 'poacher',
    title: 'A Rival Holiday Is Poaching Staff',
    text: 'A pumpkin-themed recruiter is DMing your crafters. Dental. Equity. Halloween off.',
    when: (s) => s.elves.crafter >= 2,
    choices: [
      { label: 'Counter-offer', description: 'Retention bonuses all round.', effects: { bags: -45, morale: 10 } },
      { label: 'Let them go', description: 'One crafter leaves with a pumpkin tote bag.', effects: { elves: { crafter: -1 } } },
    ],
  },
  {
    id: 'tax',
    title: 'The Tax Man Cometh',
    text: 'The North Pole is not, it turns out, a tax-free zone. There is a form. The form has a form.',
    when: (s) => s.bags > 80,
    choices: [
      { label: 'Pay up', description: 'Twelve percent of what is in the account.', effects: { bagsPct: -0.12, heat: -4 } },
      { label: 'Move the Vault offshore', description: 'Further north. There is no further north, but the lawyers found some.', effects: { heat: 9, bags: -10 }, requires: needBuilding('vault', 'Vault') },
    ],
  },
  {
    id: 'side-hustle',
    title: 'Elf Caught Selling Stock',
    text: 'Crates of Pole copium are listed on a marketplace under "slightly used emotions".',
    when: (s) => s.elves.crafter >= 1,
    choices: [
      { label: 'Fire him', description: 'Recover what is left. Make an example.', effects: { elves: { crafter: -1 }, morale: -5, stock: { copium: 3 } } },
      { label: 'Promote him to fixer', description: 'Initiative like that should be channelled.', effects: { elves: { crafter: -1, fixer: 1 }, heat: 4 } },
    ],
  },
  {
    id: 'lab-accident',
    title: 'Lab Accident',
    text: "A miracle prototype made one man's portfolio whole, then negative, then whole again, then a horse.",
    when: (s) => s.buildings.lab >= 1,
    choices: [
      { label: 'Contain it', description: 'Expensive cleanup. The horse stays.', effects: { bags: -40 } },
      { label: 'Release it as a beta', description: 'Users love it. Regulators less so.', effects: { spirit: 12, heat: 8 } },
    ],
  },
  {
    id: 'reindeer-flu',
    title: 'Reindeer Flu',
    text: 'Half the stable is sneezing glitter. The vet says it is "probably fine" and bills you for the word "probably".',
    when: (s) => s.reindeer >= 2,
    choices: [
      { label: 'Call the vet', description: 'Antibiotics and a lot of tissues.', effects: { bags: -35 } },
      {
        label: 'Tough it out',
        description: 'They are reindeer. They will manage.',
        effects: { training: -12, gamble: { chance: 0.6, win: {}, lose: { reindeer: -1 }, winText: 'They managed.', loseText: 'One of them did not manage.' } },
      },
    ],
  },
  {
    id: 'gala',
    title: 'Charity Gala',
    text: 'The Rugged Investors Foundation needs a host. The open bar is funded by the people who rugged them.',
    choices: [
      { label: 'Host it', description: 'Expensive, wholesome, exhausting.', effects: { bags: -50, spirit: 15 } },
      { label: 'Send a video message', description: 'Recorded in the car. It shows.', effects: { spirit: -2 } },
    ],
  },
  {
    id: 'course-ad',
    title: 'A Trading Course Wants Santa',
    text: 'A guru wants to film his "Lambo Mindset" ad in your sleigh. He will be wearing your hat.',
    choices: [
      { label: 'Take the fee', description: 'Easy money, mild humiliation.', effects: { bags: 45, heat: 5, spirit: -3 } },
      { label: 'Refuse', description: 'Some hats are sacred.', effects: { spirit: 3 } },
    ],
  },
  {
    id: 'elf-coin',
    title: 'The Elves Want to Launch a Coin',
    text: 'They have a logo, a Telegram and a roadmap that goes to the Moon. They have not told you the ticker yet.',
    choices: [
      {
        label: 'Let them cook',
        description: 'Morale is everything. Probably.',
        effects: {
          gamble: { chance: 0.4, win: { bags: 100, heat: 9, morale: 10 }, lose: { heat: 6, morale: -12 }, winText: 'It pumped. They are insufferable.', loseText: 'It rugged. Nobody admits who did it.' },
        },
      },
      { label: 'Shut it down', description: '"We are a gift company." Silence in the canteen.', effects: { morale: -9 } },
    ],
  },
  {
    id: 'kidnap',
    title: "The Humbug's Ransom Note",
    text: 'He has taken Comet. The note is made of cut-out letters from your own Christmas cards.',
    when: (s) => s.reindeer >= 3,
    choices: [
      { label: 'Pay him', description: 'He laughs for a long time on the phone.', effects: { bags: -70 } },
      {
        label: 'Rescue mission',
        description: 'Costs some of this month\'s attention. Might work.',
        effects: { focusNext: -1, gamble: { chance: 0.6, win: { spirit: 8, training: 5 }, lose: { reindeer: -1 }, winText: 'Comet is home. He has a new scar and a new attitude.', loseText: 'Comet now works for the Humbug.' } },
      },
    ],
  },
  {
    id: 'wedding',
    title: 'Elf Wedding',
    text: 'Two accountants are getting married. They have reconciled the guest list to the cent.',
    choices: [
      { label: 'Pay for it', description: 'A real party. Everyone cries.', effects: { bags: -30, morale: 15 } },
      { label: 'Send a card', description: 'The card is signed by your assistant.', effects: { morale: -5 } },
    ],
  },
  {
    id: 'old-wallet',
    title: 'A 2011 Wallet Wakes Up',
    text: 'A wallet untouched since 2011 sends you a donation with the memo "for the Nice list". Nobody believes the 2011 part.',
    choices: [
      { label: 'Accept it', description: 'Free money with a story attached.', effects: { bags: 90, heat: 7 } },
      { label: 'Give it to the Nice list', description: 'Pass it straight on. They will remember.', effects: { spirit: 10 } },
    ],
  },
  {
    id: 'drone-test',
    title: 'Searchlight Drone Test',
    text: 'The authorities are testing new searchlight drones over the Pole. Purely routine. They keep circling the Backroom.',
    when: (s) => s.heat >= 45,
    weight: 1.5,
    choices: [
      { label: 'Tarp the Backroom', description: 'Shut down for a while. Lose some of this month\'s attention.', effects: { focusNext: -1, heat: -8 } },
      { label: 'Wave at them', description: 'Friendly. Suspiciously friendly.', effects: { heat: 7 } },
    ],
  },
  {
    id: 'subpoena',
    title: 'A Subpoena in the Stocking',
    text: 'Someone hung a subpoena on the fireplace. It is addressed to "S. Claus, Chief Executive Elf, and associated reindeer".',
    when: (s) => s.heat >= 60,
    weight: 2,
    choices: [
      { label: 'Lawyer up', description: 'The good lawyers. The ones who bill in fifteen-minute increments of your soul.', effects: { bagsPct: -0.3, heat: -12 } },
      { label: 'Pretend you were never served', description: 'You are, technically, a myth.', effects: { heat: 14 } },
    ],
  },
  {
    id: 'informant',
    title: 'An Informant in the Workshop',
    text: 'One of the elves has been wearing a wire. It is shaped like a candy cane. It is a very obvious wire.',
    when: (s) => s.heat >= 50,
    weight: 1.6,
    choices: [
      { label: 'Find him and fire him', description: 'Fear is a management style.', effects: { elves: { crafter: -1 }, morale: -12, heat: -4 } },
      { label: 'Feed him bad intel', description: 'Costs attention. Might send the sleuths to the wrong Pole.', effects: { focusNext: -1, gamble: { chance: 0.5, win: { heat: -12 }, lose: { heat: 10 }, winText: 'The feds raided a Christmas-tree farm in Ohio.', loseText: 'He knew. He always knew.' } } },
    ],
  },
  {
    id: 'consultant',
    title: 'A Consultant Offers to Optimise You',
    text: 'He has a slide called "Synergising Joy". He bills by the slide.',
    choices: [
      { label: 'Hire him for a month', description: 'Actually useful, unbearably.', effects: { bags: -45, focusNext: 1 } },
      { label: 'Escort him out', description: 'He leaves a business card in every stocking.', effects: {} },
    ],
  },
  {
    id: 'reindeer-union',
    title: 'Elf Unionises the Reindeer',
    text: 'A handler has organised the stable. The reindeer now take a 15-minute break every hour, in formation.',
    when: (s) => s.elves.handler >= 1,
    choices: [
      { label: 'Recognise the union', description: 'They train better when they are rested.', effects: { training: 8, bags: -20 } },
      { label: 'Crush it', description: 'You were always going to.', effects: { morale: -12, unionBust: true } },
    ],
  },
];

// ------------------------------------------------------------------ previews and application

export function scaledBags(s: GameState, v: number) {
  return Math.round(v * yearMul(s.year, BAL.eventBagsGrowth));
}

export function effectLines(s: GameState, e: EventEffects): EffectLine[] {
  const out: EffectLine[] = [];
  const n = (v: number) => `${v >= 0 ? '+' : ''}${v}`;
  if (e.bagsPct) out.push({ stat: 'bags', delta: Math.round(Math.max(0, s.bags) * e.bagsPct), text: `${n(Math.round(e.bagsPct * 100))}% cash` });
  if (e.bags) out.push({ stat: 'bags', delta: scaledBags(s, e.bags), text: `${n(scaledBags(s, e.bags))} Bags` });
  if (e.spirit) out.push({ stat: 'spirit', delta: e.spirit, text: `${n(e.spirit)} Spirit` });
  if (e.heat) out.push({ stat: 'heat', delta: e.heat, text: `${n(e.heat)} Heat` });
  if (e.morale) out.push({ stat: 'morale', delta: e.morale, text: `${n(e.morale)} morale` });
  if (e.intel) out.push({ stat: 'intel', delta: e.intel, text: `${n(Math.round(e.intel * 100))}% forecast` });
  if (e.training) out.push({ stat: 'training', delta: e.training, text: `${n(e.training)} reindeer training` });
  if (e.reindeer) out.push({ stat: 'reindeer', delta: e.reindeer, text: `${n(e.reindeer)} reindeer` });
  if (e.focusNext) out.push({ stat: 'focus', delta: e.focusNext, text: `${n(e.focusNext)} Focus this month` });
  if (e.elves) for (const r of ELF_ROLES) if (e.elves[r]) out.push({ stat: 'elves', delta: e.elves[r]!, text: `${n(e.elves[r]!)} ${ROLE_LABELS[r].name.toLowerCase()}` });
  if (e.stock) for (const c of GIFT_CATEGORIES) if (e.stock[c]) out.push({ stat: 'stock', delta: e.stock[c]!, text: `${n(e.stock[c]!)} ${CATEGORY_LABELS[c].toLowerCase()} stock` });
  if (e.stockLoss) out.push({ stat: 'stock', delta: -e.stockLoss, text: `-${e.stockLoss} stock` });
  if (e.ufos) out.push({ stat: 'other', delta: e.ufos, text: `+${e.ufos} UFO on the Night` });
  if (e.gamble) out.push({ stat: 'other', delta: 0, text: `${Math.round(e.gamble.chance * 100)}% chance: ${effectLines(s, e.gamble.win).map((l) => l.text).join(', ') || 'nothing'}; otherwise ${effectLines(s, e.gamble.lose).map((l) => l.text).join(', ') || 'nothing'}` });
  return out;
}

function fullestCategory(s: GameState): GiftCategory | null {
  let best: GiftCategory | null = null;
  for (const c of GIFT_CATEGORIES) if (s.stock[c] > 0 && (!best || s.stock[c] > s.stock[best])) best = c;
  return best;
}

export function applyEffects(s: GameState, e: EventEffects) {
  if (e.bagsPct && s.bags > 0) s.bags += Math.round(s.bags * e.bagsPct);
  if (e.bags) s.bags += scaledBags(s, e.bags);
  if (e.spirit) s.spirit += e.spirit;
  if (e.heat) s.heat += e.heat;
  if (e.morale) s.morale += e.morale;
  if (e.intel) s.intel = clamp(s.intel + e.intel, 0, BAL.intelCap);
  if (e.training) s.training = clamp(s.training + e.training, 0, 100);
  if (e.reindeer) s.reindeer = clamp(s.reindeer + e.reindeer, 0, Math.max(s.reindeer, stableCap(s)));
  if (e.focusNext) s.focusNext += e.focusNext;
  if (e.elves) {
    for (const r of ELF_ROLES) {
      const d = e.elves[r] ?? 0;
      if (d < 0) {
        const fired = Math.min(s.elves[r], -d);
        s.elves[r] -= fired;
        s.yearStats.fired += fired;
      }
    }
    for (const r of ELF_ROLES) {
      const d = e.elves[r] ?? 0;
      if (d > 0) s.elves[r] += Math.max(0, Math.min(d, barracksCap(s) - totalElves(s)));
    }
  }
  if (e.stock) for (const c of GIFT_CATEGORIES) if (e.stock[c]) s.stock[c] = Math.max(0, s.stock[c] + e.stock[c]!);
  if (e.stockLoss) {
    for (let i = 0; i < e.stockLoss; i++) {
      const c = fullestCategory(s);
      if (!c) break;
      s.stock[c]--;
    }
  }
  if (e.ufos) s.yearStats.extraUfos += e.ufos;
  if (e.unionBust) s.yearStats.unionBusts++;
  if (e.gamble) {
    const rng = rngFor(s, 'gamble');
    const win = rng.chance(e.gamble.chance);
    log(s, win ? e.gamble.winText : e.gamble.loseText);
    applyEffects(s, win ? e.gamble.win : e.gamble.lose);
  }
}

function choiceView(s: GameState, c: EventChoice): EventChoiceView {
  let reason = c.requires?.(s) ?? null;
  const cost = c.effects.bags && c.effects.bags < 0 ? -scaledBags(s, c.effects.bags) : 0;
  if (!reason && cost > 0 && s.bags < cost) reason = `Needs ${cost} Bags.`;
  return { label: c.label, description: c.description, effects: effectLines(s, c.effects), enabled: !reason, reason: reason ?? undefined };
}

export function eventView(s: GameState, card: EventCard): PendingEvent {
  const choices: [EventChoiceView, EventChoiceView] = [choiceView(s, card.choices[0]), choiceView(s, card.choices[1])];
  if (!choices[0].enabled && !choices[1].enabled) {
    // never leave the player stuck: the second choice is always possible
    choices[1] = { ...choices[1], enabled: true, reason: undefined };
  }
  return { cardId: card.id, title: card.title, text: card.text, choices };
}

export function drawEvent(s: GameState): PendingEvent | null {
  const rng = rngFor(s, 'event');
  if (!rng.chance(BAL.eventChance)) return null;
  const pool = EVENT_CARDS.filter((c) => (c.minYear ?? 1) <= s.year && !s.yearStats.eventsSeen.includes(c.id) && (!c.when || c.when(s)));
  if (!pool.length) return null;
  let sum = 0;
  for (const c of pool) sum += c.weight ?? 1;
  let r = rng() * sum;
  let card = pool[pool.length - 1];
  for (const c of pool) {
    r -= c.weight ?? 1;
    if (r <= 0) {
      card = c;
      break;
    }
  }
  s.yearStats.eventsSeen.push(card.id);
  return eventView(s, card);
}

export function getCard(id: string) {
  return EVENT_CARDS.find((c) => c.id === id);
}
