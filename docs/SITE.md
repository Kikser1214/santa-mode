# The website

One page: `index.html` + `src/site/`. It explains the game, how it builds itself, and what comes next.
One rule holds the page together, and visitors are told it: **colour is in the game, blueprint is not built yet.**

## Things you change by hand

| When | File | What |
|---|---|---|
| Fees came in | `src/site/roadmap.ts` | `raised` (whole dollars) and `updated` (the date). Everything else on the page follows |
| An era is in the game | `src/site/roadmap.ts` | that era's `shipped: true`. Its picture turns from blueprint to colour and the train moves on |
| A price changes | `src/site/roadmap.ts` | that era's `goal`, counted from zero, so they only go up. `null` = no price (Endgame: the holders decide). The page calls them predictions |
| The coin is out | `src/site/links.ts` | `ticker` (without the $) and `contractAddress`. It then shows on the first screen and at the bottom, with a Copy button and the pump.fun link. `README.md` says it too: two places, a test fails until they match. While it is empty the page says "Not announced yet" |
| X or Telegram is open | `src/site/links.ts` | `x`, `telegram`: the full address. It shows up at the top, at the bottom and (X) in link previews |
| The site gets a new address | `src/site/links.ts` | `site`. See "A new domain" below |
| Something was built | `src/site/buildlog.ts` | a new entry at the TOP: the order, the title, what was made |
| Before a release | `node tools/sitestats.mjs` | counts the real numbers (code, models, letters, tests) into `src/site/stats.ts` |

The rest of the words are in `src/site/page.ts`. `src/site/main.ts` is only what moves.

Nothing on the page reads a blockchain. The prices are guesses, and the crew may start on an era before the fund gets there.

See a state before it is real: `/?raised=43000`, `/?shipped=1`, or both.

## What the text may say

- Only claim what is in the game. `src/site/site.test.ts` checks the demo letters, rewards and counts against the game's own rules.
- No price talk, no promise of profit, no dates for eras.
- Build log orders are short and anonymous.

## Readable without scripts

`npm run build` writes the whole text of `page.ts` into `index.html` (see `readablePage` in `vite.config.ts`), so Google, AI
tools and link readers see all of it, and the page shows up before the scripts arrive. `page.ts` must therefore never touch
`document` or `window`. The dev server and `?raised=` links draw the same text in the browser instead.

## Pictures and films

| Files | Made by |
|---|---|
| `public/site/era-0..7.webp`, `era-N-blue.webp` | `art/era_*.py` in Blender: `node tools/era.mjs <n|all> --final` |
| `public/site/crew-*.webp` | `art/crew.py` (its two commands are at the top of the file) |
| `public/media/builds-itself*.mp4`, `play-*.mp4`, `explained.mp4` | `tools/film/`, filmed in the real game |
| `public/site/then-*.webp`, `now.webp` | `tools/film/thennow.mjs` |

Santa's voice in the explainer is one ElevenLabs take. The take, its script and the word timings are in `shots/film/voice/`
on the boss's computer, not in this repository. Without them `tools/film/explained.mjs` cannot make the film again.
Change the script only when you must: a new take costs characters, and the film is cut to the words.

## Before launch

- While `contractAddress` is null the top of the page says the coin is not out yet and speaks of the fees in the future. Filling it in switches that by itself.

## Where it lives

- Vercel builds and publishes https://santamode.fun (and the older santa-mode.vercel.app) by itself after every push to `main` on GitHub. A push is a release.
- The domain is registered at Namecheap; its DNS there points to Vercel (two A records for `@`, a CNAME for `www`, which forwards to the bare name).

### A new domain

1. Vercel, project santa-mode, Settings, Domains: add the domain. If it was bought somewhere else, put the DNS records Vercel shows there.
2. `src/site/links.ts`: `site`. Link previews and the search address follow it.
3. `README.md`: the three addresses at the top (a test fails until they match), and the website field on the GitHub page.
4. Films with the address in the picture: `node tools/film/trailer.mjs` draws it from `links.ts`.
5. Saves live in the player's browser **per address**. People who played on the old address start fresh on the new one.
