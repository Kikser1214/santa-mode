import { describe, expect, it } from 'vitest';
import { CITY_HALF, planCity, type LotModel } from './plan';

const box = (name: string, kind: LotModel['kind'], style: string, w: number, d: number, h: number, garden = 3): LotModel => ({
  name, kind, style, footprint: { w, d }, lot: { x0: -w / 2 - garden, x1: w / 2 + garden, z0: -d / 2 - garden, z1: d / 2 + garden }, height: h, peak: h,
});
const KIT: LotModel[] = [
  box('cottage_a', 'house', 'cottage', 9.5, 9.2, 8.3, 4.5), box('cottage_b', 'house', 'cottage', 9, 9, 8, 4.5),
  box('town_a', 'house', 'townhouse', 8, 10, 13, 0.6), box('mansion_a', 'house', 'mansion', 22, 14, 14, 8),
  box('trailer_a', 'house', 'trailer', 12, 5, 5, 3), box('pent_a', 'house', 'penthouse', 15, 15, 18, 2),
  box('tower_a', 'tower', 'apartment', 17, 17, 30, 1), box('tower_b', 'tower', 'office', 18, 18, 42, 1),
  box('church', 'landmark', 'church', 14, 24, 30, 4), box('rink', 'landmark', 'rink', 30, 24, 6, 4),
];

/** Corners of a placed model's lot in the world. */
function lot(p: { x: number; z: number; rot: number; model: number }, k = 0) {
  const l = KIT[p.model].lot;
  const c = Math.cos(p.rot), s = Math.sin(p.rot);
  return [[l.x0 + k, l.z0 + k], [l.x1 - k, l.z0 + k], [l.x1 - k, l.z1 - k], [l.x0 + k, l.z1 - k]].map(([x, z]) => [p.x + x * c + z * s, p.z - x * s + z * c]);
}
/** Separating axis test for two convex quads. */
function overlap(a: number[][], b: number[][]) {
  for (const q of [a, b])
    for (let i = 0; i < 4; i++) {
      const nx = q[(i + 1) % 4][1] - q[i][1], nz = q[i][0] - q[(i + 1) % 4][0];
      const pr = (r: number[][]) => r.map(([x, z]) => x * nx + z * nz);
      const pa = pr(a), pb = pr(b);
      if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
    }
  return true;
}

describe('the plan of Trenchtown', () => {
  const plans = [1, 2, 3, 2026].map((s) => planCity(s, KIT));

  it('is the same town for the same seed', () => {
    const a = planCity(7, KIT), b = planCity(7, KIT);
    expect(a.placed).toEqual(b.placed);
    expect(a.spots).toEqual(b.spots);
    expect(planCity(8, KIT).placed).not.toEqual(a.placed);
  });

  it('is dense, with about as many towers as the old one', () => {
    for (const p of plans) {
      const kind = (k: string) => p.placed.filter((x) => KIT[x.model].kind === k).length;
      expect(kind('house')).toBeGreaterThan(420);
      expect(kind('tower')).toBeGreaterThan(14);
      expect(kind('tower')).toBeLessThan(33);
      expect(kind('landmark')).toBe(2);
    }
  });

  it('keeps every lot to itself, off the roads, the river and the rails', () => {
    const wrong: string[] = [];
    for (const p of plans) {
      for (let i = 0; i < p.placed.length; i++)
        for (let j = i + 1; j < p.placed.length; j++) {
          const a = p.placed[i], b = p.placed[j];
          if (Math.hypot(a.x - b.x, a.z - b.z) > 70) continue;
          if (overlap(lot(a, 1.6), lot(b, 1.6))) wrong.push(`${KIT[a.model].name} on ${KIT[b.model].name}`);
        }
      for (const a of p.placed) {
        const f = KIT[a.model].footprint;
        const r = Math.min(f.w, f.d) / 2;
        for (const e of p.edges) {
          const A = p.nodes[e.a];
          const s = Math.max(0, Math.min(e.len, (a.x - A.x) * e.dx + (a.z - A.z) * e.dz));
          if (Math.hypot(A.x + e.dx * s - a.x, A.z + e.dz * s - a.z) <= r + e.half) wrong.push(`${KIT[a.model].name} on a road`);
        }
        if (Math.abs(a.z - p.riverZ(a.x)) <= p.riverHalf) wrong.push(`${KIT[a.model].name} in the river`);
        if (Math.abs(a.x - p.railX(a.z)) <= 3) wrong.push(`${KIT[a.model].name} on the rails`);
        if (Math.max(Math.abs(a.x), Math.abs(a.z)) >= CITY_HALF + 40) wrong.push(`${KIT[a.model].name} out of town`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('has one connected road network', () => {
    for (const p of plans) {
      const seen = new Set([p.edges[0].a]);
      const todo = [p.edges[0].a];
      while (todo.length) for (const e of p.nodes[todo.pop()!].edges) for (const n of [p.edges[e].a, p.edges[e].b]) if (!seen.has(n)) seen.add(n), todo.push(n);
      expect(seen.size).toBeGreaterThan(p.nodes.filter((n) => n.edges.length).length * 0.97);
    }
  });

  it('works with a kit that has only cottages yet', () => {
    expect(planCity(3, KIT.slice(0, 2)).placed.length).toBeGreaterThan(200);
  });
});
