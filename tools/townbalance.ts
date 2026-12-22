/** Pacing and difficulty of the live town: npx tsx tools/townbalance.ts [seeds] [policy] */
import { TOWN_POLICIES, playTownCampaign } from '../src/sim/townbot';

const N = Number(process.argv[2] ?? 60);
const only = process.argv[3];
for (const p of TOWN_POLICIES.filter((x) => !only || x.name === only)) {
  const runs = Array.from({ length: N }, (_, i) => playTownCampaign(1000 + i * 17, p));
  console.log(`\n== ${p.name}  (virtue ${p.virtue}, skill ${p.skill})`);
  for (let y = 1; y <= 5; y++) {
    const at = runs.map((r) => r.log[y - 1]).filter(Boolean);
    if (!at.length) break;
    const avg = (f: (x: (typeof at)[number]) => number) => Math.round((at.reduce((a, b) => a + f(b), 0) / at.length) * 10) / 10;
    const g: Record<string, number> = {};
    for (const x of at) g[x.grade] = (g[x.grade] ?? 0) + 1;
    console.log(`Y${y} reached ${Math.round((at.length / N) * 100)}%  packed ${avg((x) => x.packed)}  drops ${avg((x) => x.gifts)}  ratio ${avg((x) => x.ratio * 100)}%  bags ${avg((x) => x.bags)}  spirit ${avg((x) => x.spirit)}  heat ${avg((x) => x.heat)}  ${JSON.stringify(g)}`);
  }
  const died = runs.filter((r) => r.died).length;
  console.log(`finished five: ${Math.round(((N - died) / N) * 100)}%`);
  if (p.name !== 'idle') console.log('first year:', runs[0].log[0]?.timeline.map((x) => `${x.t}s ${x.id}`).join(' | '));
}
