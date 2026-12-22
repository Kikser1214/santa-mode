import { describe, expect, it } from 'vitest';
import { LETTERS } from '../data/letters';
import { BADGES } from '../sim';
import { BAL, TOWN } from '../sim/config';
import { letterOffer } from '../sim/inbox';
import { DEMO_LETTERS, outcome } from './letters';
import { computeRoadmap } from './progress';
import { roadmap } from './roadmap';
import { CHOOSE } from './demos';
import { stats } from './stats';

describe('the site says what the game does', () => {
  it('shows real letters with their real rewards', () => {
    for (const d of DEMO_LETTERS) {
      const t = LETTERS.find((l) => l.id === d.id)!;
      expect(t.text, d.id).toBe(d.text);
      expect(t.from).toBe(d.from);
      expect(t.tier).toBe(d.tier);
      expect(d.truth).toBe(t.disguised ? 'liar' : t.alignment);
      const o = letterOffer(1, d.looks, t.wish, t.tier);
      expect(d.offer, d.id).toEqual({ bags: o.bags, spirit: o.spirit, heat: Math.round(o.heat * TOWN.tipHeat) });
      expect(d.gifts).toBe(BAL.units[t.tier] * TOWN.unitMul);
      if (d.tell) expect(t.tells).toContain(d.tell);
    }
  });
  it('pays choices like the Reckoning does', () => {
    const [nice, , liar] = DEMO_LETTERS;
    expect(outcome(nice, 'coal').spirit).toBe(-BAL.coalWrongSpiritPerTier * nice.tier);
    expect(outcome(liar, 'gift')).toMatchObject({ spirit: -BAL.playedSpiritPerTier * liar.tier, heat: BAL.playedHeatPerTier * liar.tier });
    expect(outcome(liar, 'coal')).toMatchObject({ spirit: BAL.coalSpiritPerTier * liar.tier, heat: BAL.coalHeat });
  });
  it('uses the real numbers for the sleigh and the van', () => {
    expect(CHOOSE).toMatchObject({ armful: TOWN.carry[0], price: TOWN.price, heat: TOWN.sellHeat, startHeat: TOWN.start.heat });
  });
  it('counts what is really there', () => {
    expect(stats.letters).toBe(LETTERS.length);
    expect(stats.badges).toBe(BADGES.length);
    expect(roadmap.eras[0].ships.join(' ')).toContain(`${BADGES.length} badges`);
  });
});

describe('the roadmap bar', () => {
  it('has targets that only go up', () => {
    const goals = roadmap.eras.map((e) => e.goal);
    expect(goals).toEqual([...goals].sort((a, b) => a - b));
    expect(new Set(goals).size).toBe(goals.length);
  });
  it('opens the next era when its target is reached', () => {
    expect(computeRoadmap(roadmap, 0).next!.era.id).toBe(1);
    const v = computeRoadmap(roadmap, 25_000);
    expect(v.building!.era.id).toBe(1);
    expect(v.next!.era.id).toBe(2);
    expect(computeRoadmap(roadmap, 9e9).allFunded).toBe(true);
  });
});
