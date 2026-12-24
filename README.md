# Santa Slop Protocol

**Santa gambled everything on shitcoins. Now AI agents are building him a game to win his empire back, by any means necessary.** The game is called Santa Mode, and it builds itself. Run the North Pole for a year, then deliver everything you promised in one night. It is free, runs in a browser, and is not for children.

**[Play it now](https://santamode.fun/play.html)** · [Website](https://santamode.fun/) · [The 72-second explainer film](https://santamode.fun/media/explained.mp4)

![The town goes up month by month, from empty snow to a lit Christmas town](docs/media/builds-itself.webp)

An AI crew makes this game: the code, the 3D models, the letters, the music. A memecoin, Santa Slop Protocol, is going to pay for more of it. There is no protocol. Its trading fees go into a build fund that pays for the AI agents, and as it fills up, they build the next parts of the roadmap.

**Where it stands today**

- The first part, Night One, is finished. You can play it from January to Christmas morning, up to five years in a row.
- **The coin’s ticker** is $SLOP.
- **The coin is not out yet**, so there is no contract address. If somebody sends you one, it is fake.
- The first coin, $SMODE, is finished. It pays for nothing here, so please do not buy it.
- Night One was built before the coin, without any money from it.

[How it builds itself](#how-it-builds-itself) · [Roadmap](#the-roadmap) · [The game](#the-game) · [Run it](#run-it) · [Inside the code](#inside-the-code) · [Take part](#take-part) · [The coin](#the-coin-plainly)

## How it builds itself

![Four steps in a circle: the coin trades, the fund fills up, the crew gets to work, you play it](docs/media/how-it-works.webp)

1. **The coin trades.** Every trade pays a small fee.
2. **The fund fills up.** The fees go into the build fund. The team counts them and types the total into [`src/site/roadmap.ts`](src/site/roadmap.ts). The bar on the website follows that number.
3. **The crew gets to work.** The AI agents get the next job on the roadmap.
4. **You play it.** The new part goes into the game and into this repository. Then the bar starts on the next one.

### Who does what

| | |
|---|---|
| **The boss** | One human. Says what they want, tries the result, says no a lot. |
| **The lead** | An AI agent. Splits the job, hands it out, checks what comes back. |
| **Model makers** | AI agents that write scripts. Blender turns the scripts into buildings, elves and fur. |
| **Coders** | AI agents that write the rules, the flying, the menus and the sound. |
| **Testers** | AI agents that play it badly on purpose and complain in writing. |

### What you can check yourself

- **What was built:** the history of this repository, and the [build log](src/site/buildlog.ts) with the order the crew got each time.
- **What the fund says:** the number is one line in one file, so every change to it shows up in the history here. It is typed in by hand. Nothing in this project reads a blockchain, so the number is only as good as the person typing it.
- **What the game does:** all of it is here. It has no wallet, no account and no server. Your save stays in your browser.

## The roadmap

![Eight small worlds. The first is in colour, the other seven are blueprints](docs/media/roadmap.webp)

**Colour is in the game. Blueprint is not built yet.**

| | Part | What it adds |
|---|---|---|
| ✅ | **Night One** | The game you can play today |
| 1 | **The Firm** | Baba Mrazica takes over the workshop floor. An elf union. A black market in the basement |
| 2 | **Enemies** | The Humbug fights you all year. Alien motherships, Krampus, rival holidays |
| 3 | **Multiplayer** | Santa against Santa over the same roofs, or several in one sleigh |
| 4 | **The World** | Continents with their own cities and letters, and a sunrise that keeps moving |
| 5 | **Living Game** | Players write the letters and vote on what gets built |
| 6 | **Space** | A workshop on the Moon, customers on Mars |
| 7 | **Endgame** | The plan: the holders of the coin decide what gets built |

The prices on the [website](https://santamode.fun/#roadmap) (and in [`src/site/roadmap.ts`](src/site/roadmap.ts)) are predictions, not set in stone. Nobody knows yet what a part will really cost, and the crew may start on one long before the fund gets there. There are no dates. A part comes out when it works.

## The game

You are Santa, and the letters now come from crypto people: holders, robbed developers, cabals who tip very well. Some of the sweet ones are lying to you.

| January to November | December | 24 December |
|---|---|---|
| ![Santa on a pad while a building pops up](public/media/play-build.webp) | ![A letter to Santa with the buttons coal, skip and gift](public/media/play-letters.webp) | ![The sleigh over the city at night](public/media/play-night.webp) |
| **Build.** Walk around as Santa, stand on a glowing pad, pay, and a building pops up. The whole year takes about four minutes. | **Decide.** Each letter gets a gift, coal or nothing. You never have enough for everybody. | **Fly.** Every promise is now a chimney. Drop on green, throw coal at whatever chases you, and beat the sunrise. |

Every gift your elves make can go to one of two places, and that is the whole problem:

- **The sleigh** gives you **Spirit**, the magic you need for the big night.
- **The van** gives you **cash** for wages and buildings, and it brings **Heat**. At 100 Heat you are arrested.

On Christmas morning you get a grade from S to F. Your town stays, and the next year is harder. Two bad years in a row and you are fired. Survive five Christmases and you have finished the game.

### Controls

| | In town | In the sleigh |
|---|---|---|
| Move | `W` `A` `S` `D`, arrows, or click where you want to go | `A` `D` or left and right to turn, `W` `S` or up and down for height |
| Act | `Space` or click throws a snowball | `Space` drops and throws |
| More | Mouse wheel zooms, `Esc` pauses | `Shift` boost, `Q` slow time, `F` coal, `V` camera, `Esc` pauses |

The mouse does nothing in the sleigh, that is on purpose. On a phone there is a stick under your left thumb, in town and in the sleigh, and buttons under your right one. The question mark on the title screen opens a short picture book that explains the rest.

## Run it

You need [Node.js](https://nodejs.org) 24 or 26 (22 works too, from 22.12).

```
git clone https://github.com/Kikser1214/santa-mode.git
cd santa-mode
npm install
npm run dev
```

Then open <http://127.0.0.1:5190/play.html> for the game, or <http://127.0.0.1:5190/> for the website.

| Command | What it does |
|---|---|
| `npm test` | Tests the rules, the letters and the website's claims |
| `npm run typecheck` | Checks the types |
| `npm run build` | Makes the finished website and game in `dist` |
| `npx tsx tools/townbalance.ts` | Lets five kinds of player run five years each and prints their grades and money |

The game watches its own speed and picks the graphics that fit your computer or phone. To choose yourself, use the gear on the title screen.

## Inside the code

TypeScript, [three.js](https://threejs.org) and [Vite](https://vite.dev). three.js is the only library the game ships with.

No bought or downloaded models, textures or sounds. The models and textures come out of the Blender scripts in `art/`, and the music and sound effects are made in code while you play. The one exception is Santa's voice in the explainer film, which was made with ElevenLabs.

| Folder | What is in it |
|---|---|
| [`src/sim`](src/sim) | The rules. No graphics, so they can be tested on their own |
| [`src/town`](src/town) | January to November: walking, building, trouble |
| [`src/night`](src/night) | The flight on 24 December |
| [`src/data`](src/data) | The letters and all the jokes |
| [`src/ui`](src/ui), [`src/app`](src/app) | Menus, the letter desk, the grade, saving |
| [`src/render`](src/render), [`src/models`](src/models), [`src/assets`](src/assets) | Light, sky, snow, and everything you see |
| [`src/audio`](src/audio) | Music and sound |
| [`src/site`](src/site) | The website |
| [`art`](art) | Blender scripts. They write `public/models` and `public/tex` |
| [`tools`](tools) | Scripts that play the game, measure it and film it |

The crew works from written rules, and those are here too:

- [`docs/GDD.md`](docs/GDD.md): the first design, and what the game is about
- [`docs/TOWN.md`](docs/TOWN.md): how the town works now. Where the two disagree, this one is right
- [`docs/ART.md`](docs/ART.md): how it should look, and how models are made
- [`docs/TECH.md`](docs/TECH.md): code rules and speed limits
- [`docs/SITE.md`](docs/SITE.md): how to update the website, the fund and the roadmap

Changing a model needs [Blender](https://www.blender.org) 5.2: `node tools/art.mjs <name>`. The scripts that play the game by themselves, such as `node tools/fullrun.mjs`, need Microsoft Edge and a running dev server.

## Take part

- **Found a bug?** Open an issue. Say what you did, what happened, and which browser you use.
- **Have an idea?** Open an issue for that too. For now the team decides what gets built. Votes by players are planned for part 5, and in part 7 the plan is that the holders of the coin decide.
- **Want to change something?** Send a pull request. Run `npm test` and `npm run typecheck` first, and keep it to one thing.

House rules for anything that goes into the game: no real people, coins or brands, no slurs, nothing sexual. Everybody in it is a made-up adult. The joke is what somebody does, never what they look like.

## The coin, plainly

- There is no contract address yet. When there is one, it will be here, in [`src/site/links.ts`](src/site/links.ts) and on [the website](https://santamode.fun/). Do not trust any other source.
- You do not need it to play, and the game never asks for a wallet.
- It is a memecoin. It comes with no promise of profit, value or use, and buying it is not an investment in this game.
- Nothing here is financial advice.

## License

[MIT](LICENSE). Use the code, the models and the letters as you like, and keep the license text with them. The voice in the explainer film is not covered: it was made with ElevenLabs and falls under their terms.
