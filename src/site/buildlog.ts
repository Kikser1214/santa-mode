// ─────────────────────────────────────────────────────────────────────────────
//  THE BUILD LOG — edit by hand. Newest entry FIRST.
//  Each entry: the order the crew was given, and what it actually built.
//  Write what happened. No promises, no prices.
// ─────────────────────────────────────────────────────────────────────────────

export type LogPicture =
  | { kind: 'image'; src: string; alt: string }
  /** Two pictures of the same view with a slider between them. */
  | { kind: 'compare'; before: string; after: string; beforeLabel: string; afterLabel: string; alt: string };

export interface BuildLogEntry {
  /** YYYY-MM-DD */
  date: string;
  /** What the crew was told, short, in plain words. */
  order: string;
  title: string;
  lines: string[];
  picture?: LogPicture;
}

export const buildlog: BuildLogEntry[] = [
  {
    date: '2026-12-22',
    order: 'Only the keyboard, no mouse. Proper controls on phones. And make it faster.',
    title: 'Hands off the mouse',
    lines: [
      'The sleigh listens to the keyboard and nothing else. On a phone there is a stick under your left thumb, in the village and in the air.',
      'The game does less work for the same picture, and it picks the graphics your machine can carry by itself.',
    ],
  },
  {
    date: '2026-12-22',
    order: 'In the flight, sometimes only the mouse steers. Not the keyboard.',
    title: 'The keys win now',
    lines: ['A hand resting on the mouse was quietly pulling the other way. Now a key that is held down always steers, and a test holds it down to make sure.'],
  },
  {
    date: '2026-12-22',
    order: 'The village is too dark. Work on the light and the reflections.',
    title: 'Somebody found the light switch',
    lines: [
      'Snow is white now, every month has its own light, and the lamps only take over when it gets dark.',
      'The village has a real mirror. Frozen puddles, the wet square and the ice rink reflect whatever stands around them, Santa included.',
    ],
    picture: {
      kind: 'compare',
      before: '/site/light-1.webp',
      after: '/site/light-2.webp',
      beforeLabel: 'Too dark',
      afterLabel: 'Better',
      alt: 'The village in January from the same spot, before and after the new light',
    },
  },
  {
    date: '2026-12-22',
    order: 'It’s good. Now explain it better.',
    title: 'This page, the film and the how-to-play book',
    lines: ['The site was made again to look like the game. Santa reads the explainer himself. The question mark on the title screen opens a short picture book.'],
  },
  {
    date: '2026-12-22',
    order: 'The graphics need models. Make it alive.',
    title: 'Everything was made again',
    lines: [
      'The first town was simple shapes. The crew wrote scripts for Blender and made it all again: Santa, the elves, eight buildings, the whole city.',
      'Snow melts in spring and comes back in winter. There is a dog. There is a train, and it brakes for Santa.',
    ],
    picture: {
      kind: 'compare',
      before: '/site/then-2.webp',
      after: '/site/now.webp',
      beforeLabel: '21 December',
      afterLabel: '22 December',
      alt: 'The same view of the town, one day apart',
    },
  },
  {
    date: '2026-12-21',
    order: 'I don’t like the side menu. Let me walk as Santa. Click, build.',
    title: 'The menus went in the bin',
    lines: [
      'The first version was an office game with seven tabs. It worked. Nobody would have opened the second tab.',
      'The crew kept the rules and rebuilt January to December as a town you walk around in.',
    ],
    picture: { kind: 'image', src: '/site/then-1.webp', alt: 'The first version: a town behind panels full of numbers and hire buttons' },
  },
  {
    date: '2026-12-20',
    order: 'A Santa game for adults. One run is one whole year.',
    title: 'The first build',
    lines: ['Several agents worked at the same time: the rules, a city to fly over, the characters, the letters. By the evening you could play a full year.'],
  },
];
