# Santa Mode — game design (v0.1)

You are Santa. Not the mall one. The letters now come from the crypto trenches: degens, holders,
ruggers, bundlers, cabals. You run the North Pole like a struggling company for a whole year, then
fly one brutal night to deliver what you promised. Adult humour, not for kids. Hardcore: you can
finish, but you can never serve everyone, and every choice costs something.

Tone: dry, dark, absurd. Santa is tired, competent and morally flexible. The joke is that the
North Pole is a real business with payroll, and the customers are insane. No real people or real
coins by name, ever; parody archetypes only. No slurs. Everyone in the game is an adult.

## The three numbers

- **Bags** (money). Pays elf wages, materials, buildings, sleigh upgrades. The big money comes from
  the Naughty list: cabals, bundlers, ruggers, snipers and paid KOLs tip hard to get what they want,
  and the off-season dirty contracts pay too.
- **Spirit** (Christmas magic). The fuel for everything Santa-like: sleigh boost, slowing time,
  miracles, elf morale. It comes almost only from serving the Nice list (holders, the rugged, honest
  devs), whose wishes cost you money and tip nothing.
- **Heat** (0-100). Attention from sleuths, auditors and the law. Every dirty job raises it. High
  Heat means searchlight drones on the Night, raids, elves skimming. 100 = Santa is indicted.

Money without Spirit: a rich Santa in a sleigh that can't finish the route. Spirit without money:
a saint whose elves are on strike. The whole game is steering between them.

- Saint run: poor, small workshop, huge magic tank. Hard in the planning year, strong on the Night.
- Bad Santa run: rich, big factory, bought upgrades, almost no magic, hunted. Easy year, vicious Night.
- Both must be winnable, and a mixed line should be the most comfortable.

## One run = one year

A run starts in **January**, right after last Christmas, and you build toward a December you can't
see yet. Wishes only arrive in December. Whatever you did not prepare, you can't deliver (or you
rush it at three times the price). Planning is the game; the Night is the exam.

### January-November: the planning months

Each month you get a few **Focus** points (3 to start). Money rarely stops you; attention does.
Actions cost Focus and usually Bags:

- **Hire / fire elves.** Roles: crafter (makes stock), quant (forecasts December), snitch
  (investigates letters), handler (trains reindeer), fixer (lowers Heat), accountant (cuts waste,
  catches skimming). Elves cost wages every month and need Barracks space. Morale matters:
  unpaid or overworked elves strike.
- **Build / upgrade buildings** (levels 1-3): Workshop, Mailroom, Stable, Lab, Backroom, Barracks,
  Lounge, Vault.
- **Set production.** Crafters turn Bags into gift **stock** in six categories: toys, tech, luxury,
  copium, contraband, miracles. Contraband needs the Backroom and makes Heat. Miracles need the Lab
  and burn Spirit. You are stocking for a demand you have to guess.
- **Forecast.** Quants and the Mailroom narrow down what December will ask for (category mix,
  naughty/nice split, how many letters). Early in the year it is a fog; by November it is sharp
  if you paid for it.
- **Reindeer and sleigh.** Buy and train reindeer, research sleigh upgrades (speed, handling,
  armour, coal launcher, time-slow).
- **Side jobs.** Dirty off-season contracts (Bags up, Heat up, Spirit down) or community work
  (Spirit up, Bags down).
- **Lay low / throw a party.** Burn a month's attention to cool Heat or lift morale.

Ending the month pays wages, runs production and may deal an **event card** with two choices
(elf union vote, alien flyover over the stables, the Humbug sabotages a line, an audit, a market
crash that makes materials cheap, a KOL offers a "collab").

### December: the Mailroom

Letters arrive (around 20 in year 1, more every year). Each has a sender, a wish (category + tier)
and an offer: naughty senders tip Bags and bring Heat; nice senders give Spirit and cost you.
Some naughty senders are **disguised** as nice. Snitch hours let you investigate a letter and see
its tells; you never have enough hours for all of them.

For each letter: **Deliver** (uses stock), **Coal** (punish them: a small Spirit gain if they really
were naughty, a loss if they were not) or **Ignore**. Your choices become the Night's manifest.

### December 24: The Night

Real-time 3D. Fly the sleigh over the city in first or third person against sunrise. Find the
right rooftops, drop the right payload down the right chimney. Boost and time-slow burn magic
(from Spirit). Cargo you accepted but could not deliver is a broken promise.

Enemies:
- **Aliens.** Saucers that chase the sleigh and tractor-beam gifts out of it. Outrun them or knock
  them down with coal.
- **The Humbug.** Our original green, Christmas-hating villain. His snowball cannons sit on
  rooftops and guard the best routes.
- **Drones.** Searchlights that show up when Heat is high. Getting lit up costs you.

### The Reckoning

Results of the year: what was delivered, what was broken, Bags/Spirit/Heat after tips and
penalties, a grade (S to F), **badges** for how you played (Saint Nick, Bad Santa, Full Send,
No Witnesses, Union Buster, Diamond Sleigh...), and a title. Then next January begins: tougher
demand, more letters, bigger threats, and what you built carries over.

### How it ends

- Bags below zero for two months in a row: the elves walk out. Game over.
- Heat reaches 100: indicted. Game over.
- Out of Spirit on the 24th: you still fly, with an empty magic tank.
- Survive year after year; the campaign target is five Christmases, with an ending that depends
  on who you served.

## Difficulty targets (for the balance bots)

Year 1 with sensible play is finishable; a random player almost always loses. A pure-saint
heuristic and a pure-villain heuristic should each survive year 1 around half the time, a mixed
planner clearly more often. Each later year gets harder. No dominant strategy.

## Length

A planning month is 1-2 minutes, the Mailroom about 5, the Night 4-6. One year is roughly half
an hour.

## Later (roadmap, not built now)

Baba Mrazica as a playable COO, elf union politics, Krampus and rival holidays, continents and
time zones, multiplayer route wars, the Moon and Mars, time travel. The game grows as the project
earns; nothing in the game is on chain.
