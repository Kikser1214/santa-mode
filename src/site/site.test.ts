import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LETTERS } from '../data/letters';
import { BADGES } from '../sim';
import { BAL, TOWN } from '../sim/config';
import { letterOffer } from '../sim/inbox';
import { DEMO_LETTERS, outcome } from './letters';
import { links } from './links';
import { renderPage } from './page';
import { computeRoadmap } from './progress';
import { roadmap } from './roadmap';
import { CHOOSE } from './demos';
import { stats } from './stats';

describe('the page can be read without a browser', () => {
  // This file runs in Node, where there is no document: the same place the build writes the text into index.html.
  it('has every era, every letter and no holes', () => {
    const plain = renderPage().replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    for (const e of roadmap.eras) for (const s of [e.name, e.tagline, e.pitch, ...e.ships]) expect(plain).toContain(s);
    for (const l of DEMO_LETTERS) expect(plain).toContain(l.text);
    expect(plain).toContain('Will the coin make me money?');
    expect(plain).not.toMatch(/undefined|NaN|\[object/);
  });
});

describe('the links go where they say', () => {
  it('has whole, clean addresses', () => {
    expect(links.site).toMatch(/^https:\/\/[a-z0-9.-]+$/);
    if (links.x) expect(links.x).toMatch(/^https:\/\/x\.com\/\w{1,15}$/);
    if (links.telegram) expect(links.telegram).toMatch(/^https:\/\/t\.me\/[\w+]+$/);
  });
  it('sends README readers to the same address', () => {
    const readme = readFileSync('README.md', 'utf8');
    const ours = [...readme.matchAll(/https:\/\/[^\s)]+?(?=\/(?:play\.html|media\/|\)))/g)].map((m) => m[0]);
    expect(ours.length).toBeGreaterThan(1);
    expect(new Set(ours)).toEqual(new Set([links.site]));
  });
  it('shows the coin address with its pump.fun page as soon as it is filled in, and not before', () => {
    const was = links.contractAddress;
    if (was) expect(was).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
    try {
      links.contractAddress = null;
      expect(renderPage()).not.toContain('pump.fun');
      links.contractAddress = 'ExampleExampleExampleExampleExample';
      const page = renderPage();
      expect(page.match(/data-copy="ExampleExampleExampleExampleExample"/g)).toHaveLength(2);
      expect(page.match(/href="https:\/\/pump\.fun\/coin\/ExampleExampleExampleExampleExample"/g)).toHaveLength(2);
      expect(page).not.toMatch(/not out yet|no coin address yet/);
    } finally {
      links.contractAddress = was;
    }
  });
  it('tells README readers the same about the coin', () => {
    const readme = readFileSync('README.md', 'utf8');
    expect(readme).toContain('$' + links.ticker);
    // in the box on top once there is an address, and always at the bottom
    expect(renderPage().split('$' + links.ticker).length - 1).toBe(links.contractAddress ? 2 : 1);
    if (links.contractAddress) {
      expect(readme).toContain(links.contractAddress);
      expect(readme).not.toMatch(/not out yet/);
    } else expect(readme).toMatch(/not out yet/);
  });
  it('shows X at the top as soon as it is filled in, and not before', () => {
    const was = links.x;
    try {
      links.x = null;
      expect(renderPage()).not.toContain('Santa Slop Protocol on X');
      links.x = 'https://x.com/example';
      expect(renderPage().match(/href="https:\/\/x\.com\/example"/g)).toHaveLength(2);
    } finally {
      links.x = was;
    }
  });
});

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
    const goals = roadmap.eras.map((e) => e.goal).filter((g) => g !== null);
    expect(goals).toEqual([...goals].sort((a, b) => a - b));
    expect(new Set(goals).size).toBe(goals.length);
    // eras without a price only at the end
    expect(roadmap.eras.slice(goals.length).every((e) => e.goal === null)).toBe(true);
    expect(roadmap.eras.map((e) => e.id)).toEqual(roadmap.eras.map((_, i) => i));
  });
  it('opens the next era when its target is reached', () => {
    expect(computeRoadmap(roadmap, 0).next!.era.id).toBe(1);
    const v = computeRoadmap(roadmap, roadmap.eras[1].goal!);
    expect(v.building!.era.id).toBe(1);
    expect(v.next!.era.id).toBe(2);
  });
  it('leaves the end to the holders, without a price', () => {
    const v = computeRoadmap(roadmap, 9e9);
    expect(v.next).toMatchObject({ open: true, fill: 0, era: { name: 'Endgame' } });
    expect(computeRoadmap(roadmap, 9e9, roadmap.eras.length).allFunded).toBe(true);
    const page = renderPage(9e9);
    expect(page).toContain('Now the holders decide.');
    expect(page).not.toMatch(/undefined|NaN|\[object|null/);
    expect(renderPage()).toContain('predictions, not set in stone');
  });
});
