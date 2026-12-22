import { describe, expect, it } from 'vitest';
import { GIFT_CATEGORIES, type Archetype } from '../core/types';
import { LETTERS } from './letters';
import {
  BARK_SITUATIONS, BILLBOARD_ADS, ELF_NAMES, HEADLINES, LOADING_TIPS, MONTH_QUIPS,
  REINDEER_NAMES, SANTA_BARKS,
} from './flavor';

const NICE: Archetype[] = ['holder', 'rugged', 'honest-dev', 'degen', 'normie'];
const NAUGHTY: Archetype[] = ['cabal', 'bundler', 'rugger', 'sniper', 'kol', 'insider'];

/** Sentence count, ignoring a.m./p.m. and the "..." of a trailing-off thread. */
function sentences(text: string): number {
  const t = text.replace(/\b[ap]\.m\./g, 'am').replace(/\.\.\./g, '.');
  return (t.match(/[.!?]+['")]*(\s|$)/g) ?? []).length || 1;
}

const unique = (xs: string[]) => new Set(xs).size === xs.length;
const share = (pred: (l: (typeof LETTERS)[number]) => boolean) => LETTERS.filter(pred).length / LETTERS.length;

describe('letters', () => {
  it('has enough letters with unique ids', () => {
    expect(LETTERS.length).toBeGreaterThanOrEqual(170);
    expect(unique(LETTERS.map((l) => l.id))).toBe(true);
  });

  it('every letter has its required fields', () => {
    for (const l of LETTERS) {
      expect(l.id, 'id').toMatch(/^[a-z-]+-\d{3}$/);
      expect(l.id.startsWith(l.archetype + '-'), l.id).toBe(true);
      expect(l.from.trim().length, l.id).toBeGreaterThan(0);
      expect(l.text.trim().length, l.id).toBeGreaterThan(20);
      expect(GIFT_CATEGORIES).toContain(l.wish);
      expect([1, 2, 3]).toContain(l.tier);
      expect(['nice', 'naughty']).toContain(l.alignment);
      if (l.minYear !== undefined) expect(l.minYear, l.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('archetype matches alignment', () => {
    for (const l of LETTERS) {
      expect(l.alignment === 'nice' ? NICE : NAUGHTY, l.id).toContain(l.archetype);
    }
  });

  it('disguised letters are naughty and carry 2-3 tells', () => {
    for (const l of LETTERS.filter((x) => x.disguised)) {
      expect(l.alignment, l.id).toBe('naughty');
      expect(l.tells?.length ?? 0, l.id).toBeGreaterThanOrEqual(2);
      expect(l.tells!.length, l.id).toBeLessThanOrEqual(3);
      for (const t of l.tells!) expect(t.length, `${l.id}: ${t}`).toBeLessThanOrEqual(110);
    }
    for (const l of LETTERS.filter((x) => !x.disguised)) expect(l.tells, l.id).toBeUndefined();
  });

  it('nice senders never ask for contraband', () => {
    for (const l of LETTERS.filter((x) => x.alignment === 'nice')) expect(l.wish, l.id).not.toBe('contraband');
  });

  it('respects length limits', () => {
    for (const l of LETTERS) {
      expect(l.from.length, l.id).toBeLessThanOrEqual(28);
      expect(l.text.length, l.id).toBeLessThanOrEqual(320);
      expect(sentences(l.text), `${l.id}: ${l.text}`).toBeLessThanOrEqual(5);
    }
  });

  it('hits the alignment mix (45 / 40 / 15, +-5 points)', () => {
    expect(share((l) => l.alignment === 'nice')).toBeCloseTo(0.45, 1);
    expect(Math.abs(share((l) => l.alignment === 'naughty' && !l.disguised) - 0.4)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(share((l) => !!l.disguised) - 0.15)).toBeLessThanOrEqual(0.05);
  });

  it('hits the tier mix (45 / 35 / 20, +-5 points)', () => {
    expect(Math.abs(share((l) => l.tier === 1) - 0.45)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(share((l) => l.tier === 2) - 0.35)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(share((l) => l.tier === 3) - 0.2)).toBeLessThanOrEqual(0.05);
  });

  it('uses every archetype and every category', () => {
    for (const a of [...NICE, ...NAUGHTY]) {
      expect(LETTERS.filter((l) => l.archetype === a).length, a).toBeGreaterThanOrEqual(10);
    }
    for (const a of NAUGHTY) {
      expect(LETTERS.some((l) => l.archetype === a && l.disguised), `disguised ${a}`).toBe(true);
    }
    for (const c of GIFT_CATEGORIES) expect(LETTERS.some((l) => l.wish === c), c).toBe(true);
  });

  it('has later-year material', () => {
    const late = LETTERS.filter((l) => (l.minYear ?? 1) >= 2);
    expect(late.length).toBeGreaterThanOrEqual(35);
    for (const l of late) expect(l.minYear!, l.id).toBeLessThanOrEqual(5);
    // Year 1 alone must still fill a December (about 20 letters) with plenty to spare.
    expect(LETTERS.length - late.length).toBeGreaterThanOrEqual(100);
  });
});

describe('flavor', () => {
  it('has 6+ barks for every situation, short enough to read at speed', () => {
    for (const s of BARK_SITUATIONS) {
      expect(SANTA_BARKS[s].length, s).toBeGreaterThanOrEqual(6);
      for (const b of SANTA_BARKS[s]) expect(b.length, b).toBeLessThanOrEqual(48);
    }
  });

  it('meets the pool sizes', () => {
    expect(LOADING_TIPS.length).toBeGreaterThanOrEqual(30);
    expect(HEADLINES.length).toBeGreaterThanOrEqual(60);
    expect(ELF_NAMES.length).toBe(80);
    expect(BILLBOARD_ADS.length).toBeGreaterThanOrEqual(40);
    expect(REINDEER_NAMES.length).toBe(20);
    expect(MONTH_QUIPS.length).toBe(12);
    for (const m of MONTH_QUIPS) expect(m.length).toBeGreaterThanOrEqual(1);
  });

  it('has no duplicates in name pools and billboards fit', () => {
    expect(unique(ELF_NAMES)).toBe(true);
    expect(unique(REINDEER_NAMES)).toBe(true);
    expect(unique(HEADLINES)).toBe(true);
    expect(unique(BILLBOARD_ADS)).toBe(true);
    for (const ad of BILLBOARD_ADS) expect(ad.length, ad).toBeLessThanOrEqual(28);
  });
});
