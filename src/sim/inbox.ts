/** December's inbox: rolled from the seed at the start of each year, revealed in December. */
import { GIFT_CATEGORIES, type Alignment, type GiftCategory, type LetterTemplate } from '../core/types';
import { LETTERS } from '../data/letters';
import { BAL } from './config';
import type { GameState, Hidden, Letter, LetterOffer, LetterTruth } from './types';
import { mapCats, rngFor, yearMul } from './util';
import type { Rng } from '../core/rng';

let letterPool: LetterTemplate[] = LETTERS;

/** Replace the letter pool (tests use fixtures). Pass nothing to restore `LETTERS`. */
export function configureSim(opts: { letters?: LetterTemplate[] } = {}) {
  letterPool = opts.letters && opts.letters.length ? opts.letters : LETTERS;
}

export function getLetterPool() {
  return letterPool;
}

const NICE_MIX: Record<GiftCategory, number> = { toys: 3, tech: 2.5, luxury: 1.2, copium: 2.6, contraband: 0, miracles: 1.4 };
const NAUGHTY_MIX: Record<GiftCategory, number> = { toys: 0.6, tech: 2.2, luxury: 2.6, copium: 0.4, contraband: 3, miracles: 1.2 };

function weightedPick<K extends string>(rng: Rng, w: Record<K, number>): K {
  const keys = Object.keys(w) as K[];
  let sum = 0;
  for (const k of keys) sum += Math.max(0, w[k]);
  let r = rng() * sum;
  for (const k of keys) {
    r -= Math.max(0, w[k]);
    if (r <= 0) return k;
  }
  return keys[keys.length - 1];
}

export function letterOffer(year: number, apparent: Alignment, wish: GiftCategory, tier: 1 | 2 | 3): LetterOffer {
  const tm = BAL.tierMult[tier];
  if (apparent === 'naughty') {
    return {
      bags: Math.round(BAL.tip[wish] * tm * yearMul(year, BAL.tipGrowth)),
      spirit: 0,
      heat: Math.round(BAL.naughtyHeatBase + tier * BAL.naughtyHeatPerTier + (wish === 'contraband' ? BAL.contrabandHeat : 0)),
    };
  }
  return { bags: 0, spirit: Math.round(Math.max(1, BAL.spiritOffer[wish]) * tm), heat: 0 };
}

interface Want {
  alignment: Alignment;
  disguised: boolean;
  wish: GiftCategory;
  tier: 1 | 2 | 3;
}

function score(t: LetterTemplate, w: Want, year: number): number {
  if ((t.minYear ?? 1) > year) return -1;
  if (t.alignment !== w.alignment) return -1;
  if (!!t.disguised !== w.disguised) return -1;
  let s = 1;
  if (t.wish === w.wish) s += 4;
  if (t.tier === w.tier) s += 2;
  return s;
}

function chooseTemplate(rng: Rng, w: Want, year: number, used: Set<string>): LetterTemplate | null {
  const pool = letterPool;
  let best = -1;
  let cands: LetterTemplate[] = [];
  for (const t of pool) {
    let s = score(t, w, year);
    if (s < 0) continue;
    if (!used.has(t.id)) s += 8; // strongly prefer fresh letters
    if (s > best) {
      best = s;
      cands = [t];
    } else if (s === best) cands.push(t);
  }
  if (!cands.length) return null;
  return rng.pick(cands);
}

export function rollInbox(state: GameState): Hidden {
  const rng = rngFor(state, 'inbox');
  const y = state.year;
  const count = Math.max(6, BAL.lettersBase + BAL.lettersPerYear * (y - 1) + rng.int(-BAL.lettersJitter, BAL.lettersJitter));
  const naughtyShare = rng.range(BAL.naughtyShareMin, BAL.naughtyShareMax);
  const disguisedOfNaughty = Math.min(0.6, (BAL.disguisedShare + BAL.disguisedPerYear * (y - 1)) / naughtyShare);
  const niceMix = mapCats((c) => NICE_MIX[c] * rng.range(0.35, 1.7));
  const naughtyMix = mapCats((c) => NAUGHTY_MIX[c] * rng.range(0.35, 1.7));
  const shift = BAL.tierWeightsShift * (y - 1);
  const tierW = { 1: BAL.tierWeights[0] - shift, 2: BAL.tierWeights[1], 3: BAL.tierWeights[2] + shift } as Record<'1' | '2' | '3', number>;
  const hasDisguised = letterPool.some((t) => t.disguised);

  const used = new Set<string>();
  const dupes: Record<string, number> = {};
  const inbox: Hidden['inbox'] = [];
  for (let i = 0; i < count; i++) {
    const alignment: Alignment = rng.chance(naughtyShare) ? 'naughty' : 'nice';
    const disguised = alignment === 'naughty' && hasDisguised && rng.chance(disguisedOfNaughty);
    const mix = alignment === 'nice' || disguised ? niceMix : naughtyMix;
    const wish = weightedPick(rng, mix);
    const tier = Number(weightedPick(rng, tierW)) as 1 | 2 | 3;
    let t = chooseTemplate(rng, { alignment, disguised, wish, tier }, y, used);
    if (!t) t = chooseTemplate(rng, { alignment, disguised: false, wish, tier }, y, used);
    if (!t) t = chooseTemplate(rng, { alignment: alignment === 'nice' ? 'naughty' : 'nice', disguised: false, wish, tier }, y, used);
    if (!t) continue;
    used.add(t.id);
    dupes[t.id] = (dupes[t.id] ?? 0) + 1;
    const id = dupes[t.id] > 1 ? `${t.id}#${dupes[t.id]}` : t.id;
    const truth: LetterTruth = { alignment: t.alignment, disguised: !!t.disguised, tells: t.tells?.slice() ?? [] };
    const apparent: Alignment = t.disguised ? 'nice' : t.alignment;
    const letter: Letter = {
      id,
      templateId: t.id,
      from: dupes[t.id] > 1 ? `${t.from}_${dupes[t.id]}` : t.from,
      archetype: t.archetype,
      text: t.text,
      wish: t.wish,
      tier: t.tier,
      units: BAL.units[t.tier],
      apparent,
      offer: letterOffer(y, apparent, t.wish, t.tier),
      investigateCost: t.tier === 3 ? 2 : 1,
      investigated: false,
    };
    inbox.push({ letter, truth });
  }
  const bias = {
    letters: rng.range(-1, 1),
    naughty: rng.range(-1, 1),
    units: mapCats(() => rng.range(-1, 1)),
  };
  return { inbox, bias };
}

export function inboxTruth(h: Hidden) {
  const units = mapCats(() => 0);
  let naughty = 0;
  for (const { letter, truth } of h.inbox) {
    units[letter.wish] += letter.units;
    if (truth.alignment === 'naughty') naughty++;
  }
  const n = h.inbox.length;
  return { letters: n, naughtyShare: n ? naughty / n : 0, units };
}

export const ALL_CATS = GIFT_CATEGORIES;
