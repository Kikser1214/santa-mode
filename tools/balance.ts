/**
 * Balance report: bots play full campaigns headlessly.
 *   npm run balance            (400 games per bot)
 *   npm run balance -- 1000    (games per bot)
 *   npm run balance -- 200 saint,villain
 */
import { BOTS, playCampaign, type CampaignResult } from '../src/sim/bots';
import { BAL } from '../src/sim/config';

const games = Number(process.argv[2] ?? 400) || 400;
const only = process.argv[3]?.split(',');
const bots = BOTS.filter((b) => !only || only.includes(b.name));
const Y = BAL.campaignYears;
const GP: Record<string, number> = { S: 5, A: 4, B: 3, C: 2, D: 1, F: 0 };
const GL = ['F', 'D', 'C', 'B', 'A', 'S'];
const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : '-').padStart(5);
const pad = (s: string | number, n: number) => String(s).padEnd(n);

const t0 = Date.now();
const all: Record<string, CampaignResult[]> = {};
for (const b of bots) {
  all[b.name] = [];
  for (let i = 0; i < games; i++) all[b.name].push(playCampaign(b, 1000 + i * 7919));
}

console.log(`\nSanta Mode balance: ${games} campaigns per bot (${((Date.now() - t0) / 1000).toFixed(1)}s)\n`);
console.log('Survival = reached the Reckoning of year N alive.');
let head = pad('bot', 9);
for (let y = 1; y <= Y; y++) head += `  Y${y}  `.padStart(7);
head += '  avg grade by year         ends: bankrupt / indicted / victory';
console.log(head);
for (const b of bots) {
  const rs = all[b.name];
  let row = pad(b.name, 9);
  for (let y = 1; y <= Y; y++) row += pct(rs.filter((r) => r.survived >= y).length, rs.length).padStart(7);
  const avg: string[] = [];
  for (let y = 0; y < Y; y++) {
    const gs = rs.map((r) => r.grades[y]).filter(Boolean);
    avg.push(gs.length ? GL[Math.round(gs.reduce((a, g) => a + GP[g], 0) / gs.length)] : '-');
  }
  row += '   ' + avg.join(' ').padEnd(24);
  const e = (k: string) => rs.filter((r) => r.end === k).length;
  row += `  ${pct(e('bankrupt'), rs.length)} / ${pct(e('indicted'), rs.length)} / ${pct(e('victory'), rs.length)}`;
  console.log(row);
}

console.log('\nYear-1 Night (averages over runs that reached it): Bags / Spirit / Heat / magic / manifest / landed');
for (const b of bots) {
  const ns = all[b.name].map((r) => r.nights[0]).filter(Boolean);
  if (!ns.length) {
    console.log(`${pad(b.name, 9)} never reached the Night`);
    continue;
  }
  const m = (f: (n: (typeof ns)[number]) => number) => Math.round(ns.reduce((a, n) => a + f(n), 0) / ns.length);
  console.log(`${pad(b.name, 9)} ${pad(m((n) => n.bags), 6)} ${pad(m((n) => n.spirit), 6)} ${pad(m((n) => n.heat), 5)} ${pad(m((n) => n.magic), 5)} ${pad(m((n) => n.deliveries), 4)} ${m((n) => n.delivered)}`);
}

console.log('\nHow runs ended (year of death):');
for (const b of bots) {
  const rs = all[b.name];
  const parts: string[] = [];
  for (let y = 1; y <= Y; y++) {
    const br = rs.filter((r) => r.end === 'bankrupt' && r.endYear === y).length;
    const ind = rs.filter((r) => r.end === 'indicted' && r.endYear === y).length;
    if (br || ind) parts.push(`Y${y}: ${br} bankrupt, ${ind} indicted`);
  }
  console.log(`${pad(b.name, 9)} ${parts.join(' | ') || 'none died'}`);
}

console.log('\nAction usage (average per campaign):');
const keys = new Set<string>();
for (const b of bots) for (const r of all[b.name]) for (const k of Object.keys(r.actions)) keys.add(k);
const ks = [...keys].sort();
console.log(pad('bot', 9) + ks.map((k) => k.slice(0, 9).padStart(10)).join(''));
for (const b of bots) {
  const rs = all[b.name];
  console.log(pad(b.name, 9) + ks.map((k) => (rs.reduce((a, r) => a + (r.actions[k] ?? 0), 0) / rs.length).toFixed(1).padStart(10)).join(''));
}

console.log('\nMost common badges:');
for (const b of bots) {
  const cnt: Record<string, number> = {};
  for (const r of all[b.name]) for (const x of r.badges) cnt[x] = (cnt[x] ?? 0) + 1;
  const top = Object.entries(cnt).sort((a, z) => z[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${pct(v, games).trim()}`);
  console.log(`${pad(b.name, 9)} ${top.join(', ')}`);
}
