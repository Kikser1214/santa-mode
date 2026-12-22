/** The forecast: December's real demand seen through a fog that quants, the Mailroom and time clear. */
import { GIFT_CATEGORIES, type GiftCategory } from '../core/types';
import { BAL, CATEGORY_LABELS } from './config';
import { inboxTruth } from './inbox';
import type { Forecast, GameState, Range } from './types';
import { clamp, mapCats } from './util';

export function clarityLabel(intel: number) {
  return intel < 0.3 ? 'Fog' : intel < 0.55 ? 'Hazy' : intel < 0.8 ? 'Clear' : 'Sharp';
}

function fogRange(truth: number, half: number, bias: number, lo = 0, hi = Infinity, digits = 0): Range {
  const center = truth + bias * half * 0.7;
  const f = 10 ** digits;
  let low = Math.floor((center - half) * f) / f;
  let high = Math.ceil((center + half) * f) / f;
  low = clamp(Math.min(low, truth), lo, hi);
  high = clamp(Math.max(high, truth), lo, hi);
  return { low, high };
}

export function monthlyIntelGain(s: GameState) {
  return BAL.intelPerMonth + s.elves.quant * BAL.intelPerQuant * (1 + BAL.intelQuantMailroomBonus * s.buildings.mailroom);
}

export function getForecast(s: GameState): Forecast {
  const truth = inboxTruth(s.hidden);
  const w = 1 - s.intel;
  const b = s.hidden.bias;
  const letters = fogRange(truth.letters, Math.max(1, BAL.fogLetters * w), b.letters, 0);
  const naughtyShare = fogRange(truth.naughtyShare, BAL.fogNaughty * w + 0.03, b.naughty, 0, 1, 2);
  const units = mapCats((c) => 0) as unknown as Record<GiftCategory, Range>;
  const centers = mapCats(() => 0);
  for (const c of GIFT_CATEGORIES) {
    const t = truth.units[c];
    const half = Math.max(1, t * BAL.fogUnits * w + 4 * w);
    units[c] = fogRange(t, half, b.units[c], 0);
    centers[c] = (units[c].low + units[c].high) / 2;
  }
  const notes: string[] = [];
  const ranked = [...GIFT_CATEGORIES].sort((a, z) => centers[z] - centers[a]);
  const nCenter = (naughtyShare.low + naughtyShare.high) / 2;
  if (s.intel < 0.3) {
    notes.push('The quants are guessing. One of them is reading tea leaves off a candle chart.');
    notes.push(`Gut feeling: ${CATEGORY_LABELS[ranked[0]].toLowerCase()} will be big. Gut has been wrong before.`);
  } else {
    notes.push(`Top demand looks like ${CATEGORY_LABELS[ranked[0]]}, then ${CATEGORY_LABELS[ranked[1]]}.`);
    const low = ranked[ranked.length - 1];
    notes.push(`Hardly anyone will ask for ${CATEGORY_LABELS[low].toLowerCase()}.`);
    notes.push(nCenter > 0.5 ? 'The Naughty list is loud this year. Expect generous tips and bad company.' : 'Mostly honest mail this year. Expect gratitude and no money.');
  }
  if (s.intel >= 0.8) notes.push('The quants are confident. Annoyingly so.');
  return {
    intel: Math.round(s.intel * 100) / 100,
    clarity: clarityLabel(s.intel),
    letters,
    naughtyShare,
    units,
    stock: { ...s.stock },
    notes,
  };
}
