// Pure funding maths for the roadmap bar. Works for any `raised` and any increasing goals.
import type { Era, RoadmapData } from './roadmap';

export type EraState = 'live' | 'building' | 'funded' | 'funding' | 'locked';

export interface EraView {
  era: Era;
  /** Funding floor of this era (previous era's goal, or 0). */
  from: number;
  to: number;
  /** No price: it comes after everything before it. */
  open: boolean;
  /** 0..1 fill of this era's own segment. */
  fill: number;
  state: EraState;
  /** Amount still needed to fund this era (0 when funded). */
  remaining: number;
}

export interface RoadmapView {
  raised: number;
  total: number;
  eras: EraView[];
  /** Most recent shipped era, if any. */
  live: EraView | null;
  /** First funded era that has not shipped: the one being built now. */
  building: EraView | null;
  /** First era not yet funded. */
  next: EraView | null;
  allFunded: boolean;
  /** 0..1 position across the equal-width segment bar. */
  barFraction: number;
}

export function computeRoadmap(data: RoadmapData, raisedOverride?: number, shippedOverride?: number): RoadmapView {
  const raised = Math.max(0, Number.isFinite(raisedOverride) ? (raisedOverride as number) : data.raised);
  const eras = [...data.eras].sort((a, b) => a.id - b.id);
  let prev = 0;
  const views: EraView[] = eras.map((era, i) => {
    const open = era.goal === null;
    const to = Math.max(prev, era.goal ?? 0);
    const from = prev;
    prev = to;
    const span = to - from;
    const fill = open ? 0 : raised >= to ? 1 : span <= 0 ? 1 : Math.max(0, Math.min(1, (raised - from) / span));
    const shipped = shippedOverride !== undefined ? i < shippedOverride : era.shipped;
    const funded = !open && raised >= to;
    let state: EraState;
    if (shipped) state = 'live';
    else if (funded) state = 'funded';
    else if (raised > from || (i === 0 && funded)) state = 'funding';
    else state = 'locked';
    return { era, from, to, open, fill, state, remaining: Math.max(0, to - raised) };
  });

  // The first funded-but-unshipped era is what the AI is building right now.
  const building = views.find((v) => v.state === 'funded') ?? null;
  if (building) building.state = 'building';
  let live: EraView | null = null;
  for (const v of views) if (v.state === 'live') live = v;
  const next = views.find((v) => v.remaining > 0 || (v.open && v.state !== 'live')) ?? null;
  // The first unfunded era is "funding" even at exactly its floor.
  if (next && next.state === 'locked') next.state = 'funding';

  const n = views.length;
  let barFraction = 0;
  for (const v of views) barFraction += v.fill / n;

  const total = views.length ? views[views.length - 1].to : 0;
  return { raised, total, eras: views, live, building, next, allFunded: !next, barFraction };
}

export function formatMoney(data: RoadmapData, n: number, compact = false): string {
  let body: string;
  if (compact && n >= 1_000_000) body = trim(n / 1_000_000) + 'M';
  else if (compact && n >= 1_000) body = trim(n / 1_000) + 'k';
  else body = Math.round(n).toLocaleString('en-US');
  return data.currencyPrefix + body + data.currencySuffix;
}

function trim(x: number): string {
  return (Math.round(x * 10) / 10).toString();
}
