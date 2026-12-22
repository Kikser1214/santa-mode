/** What people say in the town. Short, dry, adult. All parody, nobody real. */

export const LINES = {
  wake: ['They took the workshop. They took the elves. They left the tree. Cowards.'],
  cash: ["The repo men dropped some. I'm not giving it back."],
  workshop: ['Open for business. Nobody ask about the permits.'],
  hire: ["Welcome aboard. The dental plan is 'don't'.", 'You start now. You started an hour ago.', 'He says he has experience. He has a candy cane.', 'Another mouth to feed. A small one, at least.', 'Wages are paid monthly. Or in vibes.'],
  build: ['Up in one second. Built by elves, inspected by nobody.', 'Look at that. Barely leaning.', 'The bank said no. The bank was wrong.', "That's what we call infrastructure.", 'Smells like fresh paint and bad decisions.'],
  reindeer: ['He bites. Good.', 'New reindeer. He already wants equity.', "That one's name is Liquidity. He runs away."],
  sack: ['Bigger sack. No jokes. Fine, one joke.', 'My back had a good run.'],
  sleigh: ['Zero to sixty in one power ballad.', 'Chrome runners. My wife will kill me.'],
  sell: ["Don't look at me like that. It's payroll.", 'Cash. No receipt. No eye contact.', 'They said it is for "a friend\'s kid".', 'I feel dirty. I feel solvent.', "That's not a sale, that's an off-ramp."],
  stash: ["These ones are for the good kids.", 'Diamond hands. Actual gifts.', 'Feel that? Principles. Itchy.', 'One for Christmas. None for the cabal.'],
  humbugSeen: ['Oi! GREEN BOY!', "He's back. Hide the good ones.", 'I can smell him. Wet wool and spite.'],
  humbugHit: ['Bah humbug THAT.', 'Go home, you mouldy sprout.', 'Get off my chain. Supply chain.', 'Straight to the beard.'],
  humbugAway: ['He took them. He actually took them.', 'Rugged. In my own yard.'],
  ufoSeen: ["Not the elves! Well. Not THAT one.", 'Saucer! Point the snow UP!', "They're probing again."],
  ufoDown: ['Get your own elves!', 'And stay out of my airspace.', "That's one small splat for Santa."],
  ufoAway: ["He was two weeks from retirement.", 'Tell his wife. Actually, text her.'],
  paid: ['Payday. My least favourite holiday.', 'There goes the good money.', 'Everybody got paid. Nobody said thanks.'],
  short: ["The account is empty. So is my heart.", "Tell them it's vesting."],
  strike: ['A strike? In MY sweatshop?', '"No wages no wrapping." It even rhymes.'],
  raid: ['Agents in parkas. Act natural. ACT NATURAL.', 'Nobody runs. Especially not Kevin.'],
  own: ['Fine. I will do it myself. Like in 1823.', 'I used to have people for this.', 'My hands. My beautiful, soft hands.'],
  boom: ['Double? For toys? What is wrong with people. Load the van!', 'Somebody posted about us. Sell. SELL.'],
  strayLoose: ['Who left the gate open? Kevin!', 'Reindeer on the loose. He knows too much.'],
  strayCaught: ['Got you. Therapy is on Tuesdays.', 'Back to the stable. We never speak of this.'],
  strayGone: ['He said he needed space. He took it.', 'Let him go. He is a podcaster now.'],
  hot: ['The feds liked my last three posts.', "It's getting warm for the North Pole."],
  late: ['November. I can hear the sleigh bells. Or tinnitus.', "It's nearly time. Pack the sleigh!"],
  december: ["It's December. God help us, they've written letters."],
  full: ['My arms are full, ho ho HELP.'],
  idle: ["Christmas won't fund itself.", 'My knees filed a complaint.', 'Is it too early for eggnog? It is never too early.', "I used to be a saint. Literally. Look it up."],
} as const;

export type LineKey = keyof typeof LINES;

const last: Partial<Record<LineKey, number>> = {};
/** A line for the moment, never the same one twice running. */
export function line(k: LineKey): string {
  const pool = LINES[k];
  let i = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && i === last[k]) i = (i + 1) % pool.length;
  last[k] = i;
  return pool[i];
}
