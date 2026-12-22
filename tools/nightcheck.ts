/**
 * Is the balance simulator honest about the Night? npx tsx tools/nightcheck.ts [seeds]
 * Prints what simulateNight lands per year, and the grades if every flight landed what real pilots land.
 * REAL comes from src/night/playtest.mjs: update it when the flying changes.
 */
import { applyNightResult, newTownGame, openTownYear, playTown, playTownDecember, simulateNight, startNextYear, TOWN_POLICIES } from '../src/sim';
import { createRng } from '../src/core/rng';
import type { NightResult, NightSetup } from '../src/core/types';

const N = Number(process.argv[2] ?? 40);
/** Share of houses somebody lands who never gets any better, years 1 to 5 (measured in 1, 2 and 4). A practised pilot lands 95 to 99%. */
const REAL = [0.88, 0.84, 0.7, 0.58, 0.52];

function flown(setup: NightSetup, share: number, seed: number): NightResult {
  const rng = createRng(seed);
  const r: NightResult = { delivered: [], missed: [], stolen: [], wrongDrops: 1, hitsTaken: 2, ufosDowned: 1, timeLeftSec: 5, magicUsed: setup.magic / 2, aborted: false };
  for (const d of setup.deliveries) (rng() < share ? r.delivered : r.missed).push(d.id);
  return r;
}

for (const real of [false, true]) {
  console.log(real ? '\nif every flight landed what a clumsy player really lands' : 'simulated flights');
  for (const p of TOWN_POLICIES.filter((x) => x.skill > 0)) {
    const years = Array.from({ length: 5 }, () => ({ n: 0, landed: 0, grades: {} as Record<string, number> }));
    let finished = 0;
    for (let i = 0; i < N; i++) {
      let s = newTownGame(1000 + i * 17);
      for (let y = 1; y <= 5; y++) {
        s = playTown(s, p).state;
        if (s.phase === 'gameover') break;
        s = playTownDecember(s, p);
        const setup = s.december!.setup!;
        const r = real ? flown(setup, REAL[y - 1], i * 31 + y) : simulateNight(setup, 0.25 + p.skill * 0.5, y);
        s = applyNightResult(s, r);
        const at = years[y - 1];
        at.n++;
        at.landed += r.delivered.length / Math.max(1, setup.deliveries.length);
        const g = s.career.grades[s.career.grades.length - 1];
        at.grades[g] = (at.grades[g] ?? 0) + 1;
        if (s.phase !== 'reckoning') {
          if (s.phase === 'victory') finished++;
          break;
        }
        if (y === 5) finished++;
        else s = openTownYear(startNextYear(s));
      }
    }
    console.log(
      p.name.padEnd(9),
      years.map((a, i) => `Y${i + 1} ${a.n ? Math.round((a.landed / a.n) * 100) : 0}% ${['S', 'A', 'B', 'C', 'D', 'F'].map((g) => a.grades[g] ?? 0).join('/')}`).join('  '),
      ` finished ${Math.round((finished / N) * 100)}%`,
    );
  }
}
