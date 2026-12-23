// ─────────────────────────────────────────────────────────────────────────────
//  THE ROADMAP — edit this file by hand. Nothing here reads a blockchain.
//
//  1. `raised`  : total build fund raised so far, in the currency below.
//                 Update it whenever the team tallies fees. Plain number, no commas.
//  2. `goal`    : CUMULATIVE amount at which an era is fully funded
//                 (era 3 funds once `raised` >= eras[3].goal). Must go up era by era.
//                 null = no price: the era comes after everything before it. Only the last ones.
//  3. `shipped` : flip to true when that era is live in the game. Its picture turns from blueprint to colour.
//
//  Testing overrides (never used in production links):
//    index.html?raised=40000        pretend this much is raised
//    index.html?shipped=2           pretend eras 0..1 have shipped (-1 = none)
// ─────────────────────────────────────────────────────────────────────────────

export interface Era {
  id: number;
  name: string;
  /** One dry line in the game's voice. */
  tagline: string;
  /** Plain words: what changes for the player. One or two sentences. */
  pitch: string;
  /** What the picture shows (for people who cannot see it). Pictures: public/site/era-<id>.webp and era-<id>-blue.webp */
  picture: string;
  /** Cumulative funding target: a prediction, and the page says so. null = no price, it comes after the rest. */
  goal: number | null;
  shipped: boolean;
  /** What ships in this era. */
  ships: string[];
}

export interface RoadmapData {
  raised: number;
  /** Shown before amounts, e.g. "$". */
  currencyPrefix: string;
  /** Shown after amounts, e.g. " USD". Leave "" if the prefix is enough. */
  currencySuffix: string;
  /** Date the `raised` number was last updated, YYYY-MM-DD. */
  updated: string;
  eras: Era[];
}

export const roadmap: RoadmapData = {
  raised: 0,
  currencyPrefix: '$',
  currencySuffix: '',
  updated: '2026-12-23',

  // Predictions by the boss (2026-12-23), not set in stone: nobody knows what an era will really cost.
  eras: [
    {
      id: 0,
      name: 'Night One',
      tagline: 'One North Pole, one city and a very long year.',
      pitch: 'The game you can play today, from January to Christmas morning, five years in a row if you survive.',
      picture: 'The North Pole town: a lit tree, the workshop, a purple van with a sign that says no questions, and Santa carrying gifts',
      goal: 0,
      shipped: true,
      ships: [
        'A town you build on foot: eight buildings, elves to hire, reindeer to lose',
        'December letters from holders, scammers and scammers dressed as holders',
        'One flight over a city of about 1,000 buildings, against the sunrise',
        'The Humbug, flying saucers and police drones',
        'Four seasons, a train, a dog and a fox that steals presents',
        'Grades from S to F, and 35 badges',
      ],
    },
    {
      id: 1,
      name: 'The Firm',
      tagline: 'The North Pole gets a boss, a union and a basement.',
      pitch: 'Running the workshop gets deeper. Somebody else is in charge of you now, and the elves have a lawyer.',
      picture: 'Baba Mrazica behind a big desk, elves on a picket line, and a trapdoor to a glowing basement market',
      goal: 1_000,
      shipped: false,
      ships: [
        'Baba Mrazica takes over the floor. She gives the orders, you take the blame',
        'The elf union: votes, demands, picket lines in peak season',
        'The black market in the basement: buy, hide and clean your stock',
      ],
    },
    {
      id: 2,
      name: 'Enemies',
      tagline: 'Everyone who hates Christmas finally talks to each other.',
      pitch: 'Real opponents with plans of their own, all year long, and boss fights on the Night.',
      picture: 'A mothership pulling gifts off a snowy roof, the Humbug at his snow cannon, and horned Krampus with a sack',
      goal: 2_000,
      shipped: false,
      ships: [
        'The Humbug’s own campaign: sabotage all year, a showdown on the 24th',
        'Alien invasion nights with motherships',
        'Krampus, who has his own way with the naughty list',
        'Rival holidays that want December for themselves',
      ],
    },
    {
      id: 3,
      name: 'Multiplayer',
      tagline: 'Other Santas want the same chimneys.',
      pitch: 'Fly with friends, or against them.',
      picture: 'Three sleighs in different colours racing for one chimney, with presents and coal in the air',
      goal: 5_000,
      shipped: false,
      ships: [
        'Santa against Santa over the same roofs',
        'Sleigh crews: one flies, one drops, one throws coal',
        'Seasons and ranks',
        'Shared workshops with shared wages and shared blame',
      ],
    },
    {
      id: 4,
      name: 'The World',
      tagline: 'One city was the tutorial.',
      pitch: 'A map with continents. You choose where to fly, and every place is different to fly over.',
      picture: 'A globe covered in snow and landmarks, with Santa’s sleigh flying around it',
      goal: 10_000,
      shipped: false,
      ships: [
        'Continents, each with its own city, letters and customs',
        'Time zones: you race a sunrise that keeps moving',
        'Air defence, which has opinions about sleighs without papers',
      ],
    },
    {
      id: 5,
      name: 'Living Game',
      tagline: 'The letters start coming from you.',
      pitch: 'Players write the letters, vote on what gets built, and keep the holidays fighting all year.',
      picture: 'A giant letter machine fed by elves, a ballot box and a small stage with holiday flags',
      goal: 25_000,
      shipped: false,
      ships: [
        'Write a letter. It lands in another player’s December',
        'Votes on what the crew builds next',
        'Holiday wars in every season',
      ],
    },
    {
      id: 6,
      name: 'Space',
      tagline: 'The aliens had a point. Time to visit.',
      pitch: 'A second home on the Moon, and customers on Mars.',
      picture: 'A moon base workshop with domes, a candy cane rocket and a reindeer in a space helmet',
      goal: 50_000,
      shipped: false,
      ships: [
        'A workshop on the Moon',
        'Mars colonies with their own wish lists',
        'Drops without gravity: chimneys are optional, airlocks are not',
      ],
    },
    {
      id: 7,
      name: 'Endgame',
      tagline: 'From here on, the holders give the orders.',
      pitch: 'By then nobody can guess what the game needs next. The plan: the people who hold the coin decide what gets built.',
      picture: 'A giant broken pocket watch with several different Santas stepping out of it',
      goal: null,
      shipped: false,
      ships: [
        'Holders decide what the crew builds',
        'An idea to start with: time travel to your own broken promises',
        'Another one: Santas from other universes, including the ones who went corporate',
      ],
    },
  ],
};
