# src/sim — the Santa Mode rules engine

Pure, deterministic TypeScript. No DOM, no three.js, no `Math.random`. Import everything from
`src/sim` (the `index.ts` barrel). Types live in `src/sim/types.ts`; shared Night types
(`NightSetup`, `NightResult`, `GiftCategory`, `ElfRole`, `BuildingKind`, `LetterTemplate`) come
from `src/core/types.ts`.

## Rules of the API

- **Immutable.** Every function that changes the game takes a `GameState` and returns a **new**
  `GameState`. The input is never mutated, so you can keep the old one for undo / React state.
- **Invalid moves throw `SimError`** (with a human-readable `message`). Every list the UI renders
  carries `enabled` + `reason`, so check those first and you never hit the throw.
- **Save / load:** `saveGame(state): string` and `loadGame(json): GameState`. The state is plain
  JSON (`JSON.stringify` works directly); `state.version` is checked on load.
- **Same seed + same calls = same game.** All randomness comes from `state.seed` + `state.tick`.
- **Hidden information:** `state.hidden` holds December's real inbox and the truth about every
  letter. **Never render `state.hidden`.** Use `getForecast` before December and `Letter.revealed`
  after an investigation. The Reckoning (`state.reckoning.outcomes`) reveals everything.
- `state.log` is a running list of short flavour lines `{year, month, text}`; show the newest few
  as toasts / a ticker.

## Phases (`state.phase`)

| phase | screen | what to call |
|---|---|---|
| `planning` | January..November management screen | `getAvailableActions`, `applyAction`, `setProduction`, `getForecast`, `getStatus`, `productionPreview`, then `endMonth` |
| `event` | event card modal (blocks everything) | `state.pendingEvent`, then `resolveEvent(state, 0 \| 1)` |
| `mailroom` | December Mailroom | `state.december`, `investigate`, `decide`, `canDecide`, `rushQuote`, `rushCraft`, `getMailroomSummary`, then `lockManifest` |
| `night` | The Night (3D, `src/night`) | `getNightSetup(state)` → play → `applyNightResult(state, result)`. Debug "skip the night": `applyNightResult(state, simulateNight(setup, 0.5))` |
| `reckoning` | year results | `state.reckoning`, then `startNextYear` |
| `gameover` | game over | `state.gameOver` (`reason: 'bankrupt' \| 'indicted'`, `title`, `blurb`). If it happened at the Reckoning, `state.reckoning` is also filled (`final: true`) — show it first |
| `victory` | campaign ending (after 5 Christmases) | `state.reckoning` (last year) + `state.ending` (`id`, `title`, `blurb`) |

## One full year, in call order

```ts
import * as sim from '../sim';

let s = sim.newGame(seed);                      // phase 'planning', January, year 1

// ---- January..November (month 0..10) ----
while (s.phase === 'planning' || s.phase === 'event') {
  if (s.phase === 'event') { s = sim.resolveEvent(s, choice); continue; }
  // player clicks actions (any number, until Focus runs out):
  const opts = sim.getAvailableActions(s);      // ActionOption[]
  s = sim.applyAction(s, opts[i].action);       // only if opts[i].enabled
  s = sim.setProduction(s, { toys: 3, tech: 2 }); // free, any time in planning
  s = sim.endMonth(s);                          // -> next month, or 'event', or 'mailroom' after November, or 'gameover'
}

// ---- December (month 11) ----
s = sim.investigate(s, letterId);               // spends snitch hours, sets letter.revealed
s = sim.rushCraft(s, 'tech', 2);                // ~3x material cost, Bags now
s = sim.decide(s, letterId, 'deliver');         // or 'coal' | 'ignore' (undecided = ignore)
const sum = sim.getMailroomSummary(s);          // slots, stock needed, promised totals, canLock
const { state, setup } = sim.lockManifest(s);   // phase 'night'; setup: NightSetup for src/night
s = state;

// ---- The Night ----
const result: NightResult = /* src/night */ sim.simulateNight(setup, 0.5);
s = sim.applyNightResult(s, result);            // phase 'reckoning' | 'gameover' | 'victory'

// ---- Reckoning ----
show(s.reckoning!);
s = sim.startNextYear(s);                       // January of year 2
```

Game over can happen after `applyAction` (Heat hits 100 from a dirty job), after `resolveEvent`,
after `endMonth` (Heat 100, or Bags below zero at two month-ends in a row) and after
`applyNightResult`. Always branch on `s.phase` after each call.

## Function reference

```ts
newGame(seed: number): GameState
saveGame(s): string
loadGame(json: string): GameState                       // throws SimError on junk / newer version
getStatus(s): Status                                    // HUD numbers + warnings[]
getAvailableActions(s): ActionOption[]                  // planning list, display order, enabled + reason
describeAction(s, a: Action): ActionOption
applyAction(s, a: Action): GameState
setProduction(s, plan: Partial<Record<GiftCategory, number>>): GameState   // weights, normalised
productionPreview(s): ProductionPreview                 // this month's units / Bags / Spirit / Heat
getForecast(s): Forecast
endMonth(s): GameState
resolveEvent(s, choice: 0 | 1): GameState
investigate(s, letterId): GameState
canDecide(s, letterId, d: Decision): { ok: boolean; reason?: string }
decide(s, letterId, d: Decision): GameState
rushQuote(s, cat, units): { bags; spirit; heat; enabled; reason? }
rushCraft(s, cat, units): GameState
getMailroomSummary(s): MailroomSummary
lockManifest(s): { state: GameState; setup: NightSetup }
getNightSetup(s): NightSetup | null
simulateNight(setup: NightSetup, skill: number /* 0..1 */, salt?: number): NightResult
applyNightResult(s, r: NightResult): GameState
startNextYear(s): GameState
getSleighStats(s) / sleighStats(s): SleighStats         // what the sleigh would fly with now
gradeFor(ratio): Grade
BADGES: Badge[]  badgeById(id)                          // { id, name, description, kind: 'style'|'feat'|'shame' }
EVENT_CARDS                                             // for a codex screen; do not apply directly
BAL                                                     // all balance numbers (read-only)
ROLE_LABELS, BUILDING_LABELS, SLEIGH_LABELS, CATEGORY_LABELS   // display names + descriptions
configureSim({ letters? })                              // tests only: swap the letter pool
SimError
```

### `Action` (pass `ActionOption.action` straight back)

```ts
{ type: 'hire' | 'fire'; role: ElfRole }
{ type: 'build'; building: BuildingKind }               // builds level 1 or upgrades to next (max 3)
{ type: 'overtime' } { type: 'research' } { type: 'buyReindeer' } { type: 'trainReindeer' }
{ type: 'upgradeSleigh'; upgrade: 'speed' | 'handling' | 'armor' | 'coal' | 'timeslow' }
{ type: 'job'; jobId: string }                          // ids from state.jobs (re-rolled monthly)
{ type: 'layLow' }                                      // burns ALL remaining Focus (min 2)
{ type: 'party' } { type: 'pepTalk' } { type: 'launder' }
{ type: 'setProduction'; plan }                         // free; not in the list
```

`ActionOption = { key, action, group, label, description, cost: {focus, bags, spirit}, effects: EffectLine[], enabled, reason? }`.
`group` is one of `elves | buildings | sleigh | forecast | jobs | workshop | other` — use it for tabs.
`EffectLine = { stat, delta, text }`; `text` is ready to print ("+8 Heat", "-9 Bags/month wages").

## What each screen should show

**Planning HUD (every month)** — from `getStatus(s)`: year, `monthName`, Focus `focus/focusMax`,
Bags, Spirit, Heat (0-100, red from 60), morale (strike at <25), elves `elves/elfCap`, reindeer
`reindeer/reindeerCap`, `monthlyCosts`, `projectedNet` (rough Bags change at month end),
`heatDriftPerMonth`, `magic` the sleigh would carry, `sleighSlots`, and every `warnings[]` line.
`negativeMonths === 1` means one more red month-end is game over — make it loud.

**Actions panel** — `getAvailableActions(s)` grouped by `group`. Show label, description, cost
chips, effect lines; disabled ones greyed with `reason` as the tooltip. Jobs are `group: 'jobs'`;
look up `state.jobs` by `jobId` for `kind` (`dirty` red, `clean` green, `legit` neutral).

**Workshop / production** — sliders per category writing `setProduction`. Show
`productionPreview(s)`: crafters on the line vs `crafterCap`, expected `units` per category this
month, `materialCost` per unit, total `bags` / `spirit` / `heat` this month, and `blocked[cat]`
reasons (contraband needs the Backroom, miracles need the Lab). Show `state.stock` next to it.

**Forecast** — `getForecast(s)`: `clarity` label + `intel` bar, `letters` range, `naughtyShare`
range (show as %), and per category `units` range against `stock` (a bar with a fuzzy band works
well: low..high). Print `notes[]` as the quants' commentary. Ranges always contain the truth; they
just get narrower.

**Event modal** — `state.pendingEvent`: `title`, `text`, two buttons from `choices[i]` (`label`,
`description`, `effects[].text`; disabled with `reason` when not affordable). Gamble effects come
as one line ("50% chance: ...; otherwise ...").

**Mailroom (December)** — `state.december.letters[]`: envelope with `from`, `archetype`, `text`,
wish (`wish`, `tier` 1-3, `units` of stock it needs) and the offer (`offer.bags` tip,
`offer.spirit`, `offer.heat`). Show `apparent` as the claimed alignment. If `investigated`, show
`revealed.alignment` and `revealed.tells[]` (a disguised sender flips from nice to naughty: the
shown spirit offer is a lie). Investigate button costs `investigateCost` of `snitchHours`.
Per letter: Deliver / Coal / Ignore, gated by `canDecide(...).reason` (no stock, sleigh full).
`unread > 0` means letters the Mailroom could not open — say so. Side panel:
`getMailroomSummary(s)` (slots used/capacity, stock needed vs on hand, promised Bags / Spirit /
Heat, snitch hours, magic) and rush-craft controls using `rushQuote` / `rushCraft`. Lock button
enabled when `canLock`, else show `reason`.

**The Night** — hand `setup` to `src/night`. When it ends, call `applyNightResult` with its
`NightResult`. Every delivery id must appear in `delivered`, `missed` or `stolen` (anything
missing counts as missed).

**Reckoning** — `state.reckoning`: `grade` (big), `title`, `blurb`, `score`/`potential`;
`ledger[]` (label, Bags, Spirit, Heat — the year-end maths line by line) and
`before`/`deltas`/`after`; `outcomes[]` per letter (`from`, `wish`, truth `alignment`,
`disguised`, `decision`, `kind`, deltas, `points`, `note`) — this is where disguised senders are
unmasked; `badges[]` earned this year (look up names with `badgeById`), `newBadges[]` (first time
ever: celebrate these); `night` (the raw NightResult). Career panel: `state.career`
(`christmases`, delivered counts, `grades[]`, `titles[]`, `badges` with `count`/`firstYear`).

**Game over / victory** — `state.gameOver` or `state.ending` (`title`, `blurb`) plus the career.

## Numbers worth knowing (all in `BAL`)

- Start: 160 Bags, 35 Spirit, 8 Heat, 3 Focus, 3 crafters + 1 snitch, 4 reindeer, Workshop /
  Mailroom / Stable / Barracks at level 1.
- Gift units per letter: tier 1 = 1, tier 2 = 2, tier 3 = 4. Sleigh slots = 4 + 3 per reindeer.
- Magic on the Night = Spirit / 2 (Chrono-Bauble makes each Spirit go further); magic used is
  burned from Spirit at the Reckoning.
- Heat: drones from 30, raids from 50 (chance rises steeply), skimming above 40, 100 = indicted.
  It decays 1.5/month plus 4 per fixer, and 40% is forgiven each new year.
- Low Spirit drags morale down; low morale means skimming (<35) and strikes (<25).
