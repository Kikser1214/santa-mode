/** The Reckoning: turn a NightResult into the year's results, then start the next year. */
import { GIFT_CATEGORIES, type NightResult } from '../core/types';
import { BADGES, campaignEnding, yearBlurb, yearTitle, type BadgeContext } from './badges';
import { BAL, TOWN } from './config';
import { monthlyCosts } from './economy';
import { checkGameOver } from './month';
import { openYear } from './state';
import type { GameState, Grade, LedgerLine, LetterOutcome, Reckoning } from './types';
import { SimError, clone, log, normalise } from './util';

export function gradeFor(ratio: number): Grade {
  for (const [g, t] of BAL.grades) if (ratio >= t) return g as Grade;
  return 'F';
}

/** What the Board calls a bad year: an F, and from the third year on a D as well. */
export const badYear = (grade: Grade | null, year: number) => grade === 'F' || (grade === 'D' && year >= 3);

const GRADE_ORDER: Grade[] = ['S', 'A', 'B', 'C', 'D', 'F'];

export function applyNightResult(state: GameState, result: NightResult): GameState {
  if (state.phase !== 'night' || !state.december?.setup) throw new SimError('No Night to reckon.');
  const s = clone(state);
  const d = s.december!;
  const setup = d.setup!;
  const before = { bags: s.bags, spirit: s.spirit, heat: s.heat };
  const status = new Map<string, 'delivered' | 'stolen' | 'missed'>();
  for (const x of setup.deliveries) status.set(x.letterId, 'missed');
  const byId = new Map(setup.deliveries.map((x) => [x.id, x.letterId]));
  for (const id of result.missed) if (byId.has(id)) status.set(byId.get(id)!, 'missed');
  for (const id of result.stolen) if (byId.has(id)) status.set(byId.get(id)!, 'stolen');
  for (const id of result.delivered) if (byId.has(id)) status.set(byId.get(id)!, 'delivered');

  const outcomes: LetterOutcome[] = [];
  const truthOf = (id: string) => s.hidden.inbox.find((x) => x.letter.id === id)!.truth;
  let nice = 0, naughty = 0, played = 0, coal = 0, coalWrong = 0, broken = 0, giftsDelivered = 0;
  const deliveredByCat: Record<string, number> = {};
  const L: Record<string, LedgerLine> = {};
  const add = (key: string, label: string, b: number, sp: number, h: number) => {
    const l = (L[key] ??= { label, bags: 0, spirit: 0, heat: 0 });
    l.bags += b;
    l.spirit += sp;
    l.heat += h;
  };

  for (const l of d.letters) {
    const t = truthOf(l.id);
    const dec = d.decisions[l.id] ?? 'ignore';
    const st = status.get(l.id);
    const o: LetterOutcome = { letterId: l.id, from: l.from, wish: l.wish, tier: l.tier, alignment: t.alignment, disguised: t.disguised, decision: dec, kind: 'ignored', bags: 0, spirit: 0, heat: 0, points: 0, note: '' };
    const P = BAL.points;
    if (dec === 'deliver') {
      if (st === 'delivered') {
        giftsDelivered++;
        deliveredByCat[l.wish] = (deliveredByCat[l.wish] ?? 0) + 1;
        if (t.alignment === 'nice') {
          nice++;
          Object.assign(o, { kind: 'delivered', spirit: l.offer.spirit, points: P.nice * l.tier, note: 'Delivered. Genuine tears.' });
          add('nice', 'Nice deliveries', 0, o.spirit, 0);
        } else if (t.disguised) {
          played++;
          Object.assign(o, { kind: 'played', spirit: -BAL.playedSpiritPerTier * l.tier, heat: BAL.playedHeatPerTier * l.tier, points: P.played * l.tier, note: 'Delivered to a scammer in disguise. They posted the unboxing.' });
          add('played', 'Disguised scammers served', 0, o.spirit, o.heat);
        } else {
          naughty++;
          Object.assign(o, { kind: 'delivered', bags: l.offer.bags, heat: l.offer.heat, points: P.naughty * l.tier, note: 'Delivered. The tip cleared.' });
          add('tips', 'Naughty tips', o.bags, 0, o.heat);
        }
      } else {
        broken++;
        if (t.disguised) {
          Object.assign(o, { kind: 'broken', points: 0, note: 'Never arrived. They were lying anyway.' });
        } else if (t.alignment === 'nice') {
          Object.assign(o, { kind: 'broken', spirit: -BAL.brokenNiceSpiritPerTier * l.tier, points: P.broken * l.tier, note: st === 'stolen' ? 'Stolen on the way. Their faith took the hit.' : 'Never arrived. The stocking stayed empty.' });
          add('broken', 'Broken promises', 0, o.spirit, 0);
        } else {
          Object.assign(o, { kind: 'broken', heat: Math.round(BAL.brokenNaughtyHeatPerTier * l.tier * (s.town ? TOWN.nightHeat : 1)), points: P.broken * l.tier, note: st === 'stolen' ? 'Stolen on the way. They want names.' : 'Never arrived. They are talking to sleuths.' });
          add('broken', 'Broken promises', 0, 0, o.heat);
        }
      }
    } else if (dec === 'coal') {
      if (st === 'delivered') {
        if (t.alignment === 'naughty') {
          coal++;
          Object.assign(o, { kind: 'coal', spirit: BAL.coalSpiritPerTier * l.tier, heat: BAL.coalHeat, points: P.coal * l.tier, note: 'Coal, deserved.' });
          add('coal', 'Coal, deserved', 0, o.spirit, o.heat);
        } else {
          coalWrong++;
          Object.assign(o, { kind: 'coal-wrong', spirit: -BAL.coalWrongSpiritPerTier * l.tier, points: P.coalWrong * l.tier, note: 'Coal to a nice person. Monstrous.' });
          add('coalWrong', 'Coal to the innocent', 0, o.spirit, 0);
        }
      } else Object.assign(o, { kind: 'coal-missed', note: 'The coal never landed.' });
    } else {
      Object.assign(o, { kind: 'ignored', note: 'Ignored.' });
    }
    outcomes.push(o);
  }
  // unread letters
  for (const x of s.hidden.inbox.slice(d.letters.length)) {
    outcomes.push({ letterId: x.letter.id, from: x.letter.from, wish: x.letter.wish, tier: x.letter.tier, alignment: x.truth.alignment, disguised: x.truth.disguised, decision: 'unread', kind: 'unread', bags: 0, spirit: 0, heat: 0, points: 0, note: 'Never opened. The Mailroom was full.' });
  }

  let score = outcomes.reduce((a, o) => a + o.points, 0);
  score += BAL.points.wrongDrop * result.wrongDrops + BAL.points.ufo * result.ufosDowned + Math.floor(Math.max(0, result.timeLeftSec) / 10);

  // the Night itself
  const magicSpirit = Math.round(result.magicUsed * d.spiritPerMagic * 10) / 10;
  if (magicSpirit) add('magic', 'Magic burned on the Night', 0, -magicSpirit, 0);
  // only the drones that actually lit the sleigh up (the abstract simulation assumes all of them)
  const caught = Math.min(setup.threats.drones, Math.max(0, result.spotted ?? setup.threats.drones));
  const droneHeat = caught * BAL.droneHeat * (s.town ? TOWN.nightHeat : 1);
  if (droneHeat) add('drones', 'Caught in searchlights', 0, 0, droneHeat);
  const payroll = monthlyCosts(s).total;
  add('payroll', 'December payroll', -payroll, 0, 0);
  add('royalties', 'Mug royalties', BAL.royalties, 0, 0);
  const bonus = Math.round(Math.max(0, score) * BAL.boardBonusPerPoint);
  if (bonus) add('bonus', 'Board bonus', bonus, 0, 0);

  const ledger = Object.values(L);
  const deltas = { bags: 0, spirit: 0, heat: 0 };
  for (const l of ledger) {
    deltas.bags += l.bags;
    deltas.spirit += l.spirit;
    deltas.heat += l.heat;
  }
  s.bags += deltas.bags;
  s.spirit += deltas.spirit;
  s.heat += deltas.heat;
  s.negativeMonths = s.bags < 0 ? s.negativeMonths + 1 : 0;
  normalise(s);

  // potential: the best manifest you could have flown, knowing the truth. Every letter takes one
  // slot; a nice sender is worth a delivery, an honest naughty one a tip (or coal, whichever pays),
  // a disguised one only coal. (Counting every letter as a nice delivery made A and S unreachable
  // in naughty-heavy years.)
  const P = BAL.points;
  const best = s.hidden.inbox
    .map(({ letter, truth }) =>
      truth.alignment === 'nice' ? P.nice * letter.tier : truth.disguised ? Math.max(P.coal, P.played) * letter.tier : Math.max(P.naughty, P.coal) * letter.tier,
    )
    .sort((a, b) => b - a);
  const potential = Math.max(1, best.slice(0, d.capacity).reduce((a, v) => a + v, 0));
  const ratio = Math.max(0, score) / potential;
  const grade = gradeFor(ratio);

  const accepted = setup.deliveries.length;
  const landed = accepted ? result.delivered.length / accepted : 0;
  const prevGrade = s.career.grades.length ? s.career.grades[s.career.grades.length - 1] : null;

  checkGameOver(s);
  // town games: the Board forgives one bad year, not two running
  if (s.town && s.phase !== 'gameover' && badYear(grade, s.year) && badYear(prevGrade, s.year - 1)) {
    s.phase = 'gameover';
    s.gameOver = {
      reason: 'fired',
      year: s.year,
      month: s.month,
      title: 'Fired by the Board',
      blurb: 'Two bad years in a row. The Board thanks you for your service and asks for the hat back. Your replacement is a chatbot in a red jumper. The kids say it is "fine".',
    };
    log(s, 'Two bad years running. The Board has let you go.');
  }
  const dead = s.phase === 'gameover';
  const campaignWon = !dead && s.year >= BAL.campaignYears;

  const ctx: BadgeContext = { s, outcomes, setup, result, grade, ratio, nice, naughty, played, coal, coalWrong, broken, accepted, landed, giftsDelivered, deliveredByCat, prevGrade, campaignWon };
  const badges = BADGES.filter((b) => b.check(ctx)).map((b) => b.id);
  const newBadges = badges.filter((b) => !s.career.badges[b]);
  const title = dead ? (s.gameOver!.reason === 'indicted' ? 'Indicted on Christmas Morning' : s.gameOver!.reason === 'fired' ? 'Fired by the Board' : 'Bankrupt by Boxing Day') : yearTitle(ctx);
  const blurb = yearBlurb(ctx);

  // career
  const c = s.career;
  c.christmases++;
  c.niceDelivered += nice;
  c.naughtyDelivered += naughty;
  c.played += played;
  c.coal += coal;
  c.coalWrong += coalWrong;
  c.broken += broken;
  c.totalScore += score;
  c.grades.push(grade);
  c.titles.push(title);
  c.ufosDowned += result.ufosDowned;
  c.tipsEarned += L.tips?.bags ?? 0;
  c.dirtyJobs += s.yearStats.dirtyJobs;
  c.cleanJobs += s.yearStats.cleanJobs;
  if (!c.bestGrade || GRADE_ORDER.indexOf(grade) < GRADE_ORDER.indexOf(c.bestGrade)) c.bestGrade = grade;
  for (const b of badges) {
    const e = (c.badges[b] ??= { count: 0, firstYear: s.year });
    e.count++;
  }

  const reck: Reckoning = {
    year: s.year,
    outcomes,
    delivered: { nice, naughty, played, coal, coalWrong },
    broken,
    ledger,
    deltas,
    before,
    after: { bags: s.bags, spirit: s.spirit, heat: s.heat },
    score,
    potential,
    ratio: Math.round(ratio * 1000) / 1000,
    grade,
    badges,
    newBadges,
    title,
    blurb,
    night: result,
    final: dead || campaignWon,
  };
  s.reckoning = reck;
  log(s, `The Reckoning: grade ${grade}, "${title}".`);
  if (dead) return s;
  if (campaignWon) {
    s.phase = 'victory';
    s.ending = campaignEnding(c);
    log(s, `Five Christmases. ${s.ending.title}.`);
    return s;
  }
  s.phase = 'reckoning';
  return s;
}

/** From the Reckoning to next January: carry-over and escalation. */
export function startNextYear(state: GameState): GameState {
  if (state.phase !== 'reckoning') throw new SimError('Finish the Reckoning first.');
  const s = clone(state);
  s.year++;
  for (const c of GIFT_CATEGORIES) s.stock[c] = Math.floor(s.stock[c] * BAL.stockCarry);
  s.heat *= s.town ? TOWN.heatCarry : BAL.heatCarry;
  s.training = Math.floor(s.training * BAL.trainingCarry);
  s.morale += 10;
  s.strike = false;
  s.productionProgress = { toys: 0, tech: 0, luxury: 0, copium: 0, contraband: 0, miracles: 0 };
  normalise(s);
  openYear(s);
  log(s, `January, year ${s.year}. More letters are coming. They always are.`);
  return s;
}
