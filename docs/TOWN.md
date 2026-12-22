# The Town: the prepare phase (replaces the planning menus)

The first version was an office game with seven tabs, and it was dull to start. So: **no side menu, no turns,
no Focus points**. You are Santa, in the town, from the first second. Everything is done by walking up to a thing.

This file overrides GDD.md wherever they disagree about January to December.

## The 10-second rule

Press PLAY, the camera drops behind Santa, you can already run. One line of text and one gold arrow
say what is next: **Grab the cash → stand on the pad → the Workshop pops up → hire an elf → carry the
gifts → sleigh or van?** Nothing is explained before it is needed. One short line at a time, never a paragraph.

## The loop

1. **Elves make gifts.** They pile up on the bench outside the Workshop.
2. **Santa carries them.** Walk past the bench and they hop onto the stack in his arms.
3. **Choose where they go.** This is the whole moral of the game, as two places on the map:
   - **The sleigh** (gold, by the tree): packed for Christmas. Gives **Spirit** (magic for the Night).
   - **The van** (no plates, back doors open): sold to the guys. **Bags** now, and **Heat**.
4. **Bags buy things.** Stand on a glowing pad: cash streams out of Santa into it until it is paid,
   then the thing pops up. Buildings, elves, reindeer, a bigger sack, a better sleigh.
5. **The clock never stops.** January to December is about four minutes. What is in the sleigh when
   December comes is all you have for the letters.

## Trouble (Space or click throws a snowball, it aims itself)

- **The Humbug** sneaks in, grabs gifts from the bench or the sleigh and runs. Hit him or run into him: he drops everything.
- **UFOs** hover over an elf and beam him up. Three snowballs bring it down. Too slow and the elf is gone.
- **Visitors** stand at the edge of the plaza with a "!": a KOL, an auditor, a lawyer. Walk up, two choices.
- **Payday** every month. Cannot pay: the mood drops, and below a line the elves strike. Candy ends it. No money for
  candy: Santa stands at the bench and makes gifts himself, slowly, until he can sell enough to buy it.
- **Double price** in August (and once more in spring from year 2): the van pays double for 16 seconds.
- **New every year.** Year 2: a reindeer bolts, run into him before he leaves town. Year 3: Humbugs come in pairs.
  Year 4: so do saucers.
- **Heat** at 50+ brings raids. At 100 Santa is indicted and the run is over.

## Controls

WASD / arrows, or click / tap the ground (or a pad) to walk there. Space, or click on an enemy, throws.
Mouse wheel zooms. Esc pauses. That is all.

On a phone a walking stick sits at the bottom left, always in sight; a quick tap there still counts as a tap. In the flight there is
the same stick, and the mouse does nothing: keys or stick only.

## December

One letter at a time, big, in the middle. Three buttons: **GIFT**, **COAL**, **SKIP**. One number for stock:
gifts in the sleigh. A big wish costs more gifts. Nice pays Spirit, naughty pays Bags and Heat, and some
"nice" ones are lying: sniff the letter to find out. Then you fly. Gifts bought in December cost four times what
the van pays, so packing early always wins.

## The Night and the grade

- **Sunrise has to matter.** `nightSeconds` in `src/sim/december.ts`: about 9 seconds a house, a little less each year.
- **Green means drop, and nothing else is green.** A foe he cannot throw at gets a grey dashed circle.
- **Late years are dangerous, not hurried.** From year 4 snowballs curve after the sleigh, and a wreck costs two or three
  parcels. Measured in year 4 and 5: a clumsy pilot lands about 60%, a practised one about 95%.
- **No long hauls.** `noLongHaul` in `src/night/deliveries.ts` moves houses that would mean half a minute of empty sky.
- **The button goes deaf for half a second** after THROW, so a late throw is never a gift in the snow.
- **The grade explains itself**: what landed, what hurt most, and how many points the next grade needs.
- **The Board** forgives one bad year, not two running. A bad year is an F; from year 3 a D counts too, and the screen says so.
- **No surprise arrest.** The last letter card warns from 65 Heat that searchlights and broken promises add more.

## Code

| Folder | What |
| --- | --- |
| `src/sim/town.ts` | The rules, headless and testable: pads, prices, production, clock, trouble schedule. Mutates a working GameState. |
| `src/town/` | The 3D play layer on top of the workshop scene: player, camera, pads, stacks, enemies, HUD. |
| `src/assets/tycoon/` | Models for it: van, bench, sleigh dock, visitors, cash. |

## Rules learned the hard way

- **Only where he means to go.** The van, the sleigh and the pads work when Santa was sent there or stops
  there. Running past the van must never sell the gifts he is taking to the sleigh.
- **One armful, one place.** The arrow picks van or sleigh once per load and never changes its mind on the way.
- **The arrow has a tail.** A plain triangle on the ground reads as three directions at once.
- **Never add or remove a real light in the town.** One light more or less rebuilds every shader and freezes the
  game for over a second (Rudolph's nose did this). Glow with emissive material and sprites.
- **Anything parked on a path goes into `PARKED`** (`src/sim/townmap.ts`), so walkers go round it.
  `src/workshop/layout.test.ts` checks every walk between every two pads.
- **Bright before moody.** The first light of the town was too dark: grey snow, violet haze. In the middle of the screen the snow
  sits around 145 to 185 of 255, in every month, and only lamps may glow (`bloomThreshold` in `src/workshop/index.ts`).
  Colour of the season goes into the shadows and the sky, not over the whole picture. The city at night stays dark.
- **There is always a way out.** No state of the town may leave Santa with nothing to do that helps.
- **One gift is enough** to sell or save. Never make a player wait for a second one before the next step.
- **What looks like standing on a pad is standing on it.** The whole square counts, corners too, and the strip in front
  of it once he has stopped (the camera slants). A circle in the middle looked broken in the first minute.
- **A pad stops after a purchase.** The next one there only starts if he can pay all of it, wages included. If it will
  not take his money it says why. In the first steps it never sells a second of the same thing by itself.
- **Walls push him round the corner,** they never stop him.
- **What looks solid is solid, and the path finder knows it.** Lamps, trees and the month's decorations are circles in
  `kit.posts`. Lone ones he slips round; ones too close together to walk between become one obstacle (`clusters` in
  `src/workshop/layout.ts`). A new decoration only has to report its `solids`. Then run `tools/townwalk.ts`.
- **Decorations have fixed places** (`SEASON_SITES` in `src/assets/life/seasons.ts`). Nothing else may be scattered there.
- **The train gives way.** It whistles, brakes for Santa and pushes him off the track. It never runs anybody over.
- **Anything that first appears while playing goes into `src/town/rehearse.ts`,** or its first appearance is a freeze.
- **Always show a target, as one number.** "/ ~50" without a Mailroom, "/ 47" with one. A new reindeer says how many more to pack.
- **Five price tags at most** in the first year, cheapest first, things he has never bought before the rest. A yard full of them is homework.
- **The first hauler comes early** and cheap: he ends the walking back and forth.
- **Visitors get the goal line** for a few seconds, or nobody notices them.
- **The counters are glass.** A click on them goes to whatever stands behind.
- **A goal line never flickers.** If two lines can alternate, pick one and keep it.
- **Trouble has to be on screen.** Saucers pick the elf nearest to Santa and the camera leans toward the foe.

## Explaining it

Nothing here is ever forced on a player: PLAY still starts the game with one line and one arrow.

- **The picture book** (`src/ui/guide.ts`): "?" on the title, "How to play" in the pause menu. Seven pages, one picture each,
  tags that point at things. Every claim in it was checked against `src/sim`; a changed rule means a changed page.
- **Its pictures** are in `public/guide/`: `<name>.webp` for wide screens, `<name>-t.webp` for upright phones, 70 KB at most.
  `node tools/guide/cap.mjs <scene ...> [--tall]` stages and shoots them in the running game, `python tools/guide/bake.py` cuts them.
  A new crop moves the tags: their spots are percentages in `guide.ts`.
- **Pause labels the counters.** Texts in `src/ui/counters.ts`. Below 1180 x 600 they are a list in the pause sheet instead.
- **First-time callouts** (`NEWS` in `src/town/index.ts`): payday, Heat, Spirit, the sleigh target. Once per player
  (`santa-mode.told` in localStorage), five seconds, never in the first 22 seconds, in a fight, or over a shout or a speech bubble.
- **The first letter ever** says on each button what it costs and gives. **The first year's FLY card** has the controls in one line.

## Checking it

A saved source file reloads the dev page, so test a frozen build: `npx vite build --outDir shots/build`, then
`npx vite preview --outDir shots/build --port 5191`. The tools use port 5191 when `SHOT_BASE=http://127.0.0.1:5191/` is set.

| Tool | Question it answers |
| --- | --- |
| `tools/towninput.mjs mouse\|keys\|touch` | What does a stranger get in the first 42 seconds? |
| `tools/townrun.mjs [seed] [rate]` | Does a whole year play through to December? |
| `tools/townfoes.mjs humbug\|ufo fight\|ignore\|tap` | Do the fights work, and what does ignoring them cost? |
| `tools/nightkeys.mjs` | In the flight: does a held key steer, and does the mouse really do nothing? |
| `tools/autoquality.mjs` | Do fast computers stay pretty and slow ones get faster, by themselves? |
| `tools/ab.mjs <old url> <new url> [quality]` | Is the new build faster than the old one? Measures them turn by turn. |
| `tools/townbugs.mjs [name]` | Is anything a playtester got stuck on back? |
| `tools/fullrun.mjs [seed]` | Town, letters, the real Night, Reckoning, year 2: does it all join up? |
| `tools/film.mjs town\|night out.mp4` | Films the canvas for the website. |
| `npx tsx tools/townwalk.ts [month ...]` | Can he walk from everywhere to everywhere, in every month? |
| `tools/townaudit.mjs [level]` | Can he reach every pad, and what does a frame cost? |
| `tools/startup.mjs`, `tools/shaders.mjs` | How long until the title, and does anything freeze after PLAY? |
| `tools/perf.mjs [low\|medium\|high] [screen ...]` | What does a drawn frame cost on every screen? Quiet machine only. |
| `tools/cost.mjs "<page>"` | Which part of the scene costs the draw calls? `BUILT=3` for the finished town, `LEAF=1` for mesh names. |
| `tools/cpuprof.mjs "<page>"` | Which functions does a frame spend its time in? |
| `npx tsx tools/townbalance.ts` | Grades and money over five years for five kinds of player. |
| `npx tsx tools/nightcheck.ts` | Does the simulated Night still agree with what real flights land? |
| `node src/night/playtest.mjs` | Flies the real Night with a clumsy, perfect or absent pilot. |
