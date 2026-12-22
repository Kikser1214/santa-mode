import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PAD_AT, PARKED, START, WORKSHOP_UPGRADE_AT, type P2 } from '../sim';
import { PADDOCK, plotPosition, WalkGraph } from './layout';

/** The same obstacles the scene sets up. */
function town() {
  const g = new WalkGraph();
  const o = [{ x: 0, z: 0, r: 6.5 }];
  for (let i = 0; i < 12; i++) o.push({ x: plotPosition(i).x, z: plotPosition(i).z, r: 7.2 });
  o.push({ x: PADDOCK.x, z: PADDOCK.z, r: Math.max(PADDOCK.hw, PADDOCK.hd) });
  g.invalidate(o);
  g.avoid(PARKED);
  return g;
}

const SPOTS: Record<string, P2> = { ...PAD_AT, 'workshop upgrade': WORKSHOP_UPGRADE_AT, start: START, plaza: [9, 9] };
const v = (p: P2) => new THREE.Vector3(p[0], 0, p[1]);

describe('walking round the town', () => {
  const g = town();

  it('never sends anyone through the van, the sleigh or the bench', () => {
    const bad: string[] = [];
    for (const [a, from] of Object.entries(SPOTS))
      for (const [b, to] of Object.entries(SPOTS)) {
        if (a === b) continue;
        const r = g.route(v(from), v(to));
        for (let i = 1; i < r.length; i++)
          for (const o of PARKED) {
            const ends = [r[i - 1], r[i]].some((p) => Math.hypot(p.x - o.x, p.z - o.z) < o.r);
            const seg = new THREE.Line3(r[i - 1], r[i]);
            const near = seg.closestPointToPoint(new THREE.Vector3(o.x, 0, o.z), true, new THREE.Vector3());
            if (!ends && Math.hypot(near.x - o.x, near.z - o.z) < o.r - 0.01) bad.push(`${a} > ${b} at ${o.x},${o.z}`);
          }
      }
    expect(bad).toEqual([]);
  });

  it('goes round a building when somebody stands behind it', () => {
    const bad: string[] = [];
    for (const i of [0, 2, 4, 6, 7, 8, 9, 10]) {
      const c = plotPosition(i);
      const out = c.clone().normalize();
      for (const back of [5, 6.5, 8]) {
        const from = c.clone().addScaledVector(out, back);
        const to = c.clone().addScaledVector(out, -9);
        const r = g.route(from, to);
        for (let k = 1; k < r.length; k++) {
          const d = new THREE.Line3(r[k - 1], r[k]).closestPointToPoint(c, true, new THREE.Vector3()).distanceTo(c);
          if (d < 4) bad.push(`plot ${i} from ${back} m behind passes ${d.toFixed(1)} m from the middle`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('never takes a silly detour', () => {
    const bad: string[] = [];
    for (const [a, from] of Object.entries(SPOTS))
      for (const [b, to] of Object.entries(SPOTS)) {
        const straight = v(from).distanceTo(v(to));
        const r = g.route(v(from), v(to));
        let len = 0;
        for (let i = 1; i < r.length; i++) len += r[i].distanceTo(r[i - 1]);
        if (len > straight * 1.6 + 14) bad.push(`${a} > ${b}: ${len.toFixed(0)} m for ${straight.toFixed(0)}`);
      }
    expect(bad).toEqual([]);
  });
});
