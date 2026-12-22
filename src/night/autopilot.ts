/**
 * Autopilot: flies the route and makes the drops by itself. Proves the Night is winnable and
 * gives screenshots real gameplay. Uses only the inputs a player has: steer, drop, coal, boost.
 * Height, slowing down and slow time come from the same co-pilot the player gets.
 */
import * as THREE from 'three';
import type { Flight, FlightInput } from './flight';
import { type Prediction, type Target } from './deliveries';
import type { Enemies } from './enemies';
import { clamp, hdist, wrapAngle } from './util';

export interface AutoOut {
  input: FlightInput;
  drop: boolean;
  slow: boolean;
  coalAt: THREE.Vector3 | null;
}

export class Autopilot {
  current: Target | null = null;
  private since = 0;
  private lastMiss = 1e9;
  private coalCd = 0;
  private skip = new Map<Target, number>();

  update(dt: number, f: Flight, targets: Target[], pred: Prediction, accept: number, enemies: Enemies, magic: number, coal: number, now: number): AutoOut {
    this.coalCd -= dt;
    this.since += dt;
    if (!this.current || this.current.status !== 'pending' || this.since > 28) {
      if (this.current && this.current.status === 'pending' && this.since > 28) this.skip.set(this.current, now + 40);
      this.current = this.choose(f, targets, now);
      this.since = 0;
      this.lastMiss = 1e9;
    }
    const out: AutoOut = { input: { turn: 0, pitch: 0, throttle: 0, boost: false }, drop: false, slow: false, coalAt: null };
    const tg = this.current;
    if (tg) {
      const dx = tg.chimney.x - f.pos.x;
      const dz = tg.chimney.z - f.pos.z;
      const err = wrapAngle(Math.atan2(dx, dz) - f.yaw);
      const dist = Math.hypot(dx, dz);
      // Too close and too far off to the side to turn into: fly on straight, then come round.
      const orbiting = dist < 75 && Math.abs(err) > 1.1;
      out.input.turn = orbiting ? 0 : clamp(-err * 2.4, -1, 1);
      if (dist > 260 && Math.abs(err) < 0.25 && magic > 25) out.input.boost = true;
      // Drop at the closest pass of the predicted impact.
      if (pred.target === tg) {
        const m = pred.miss;
        if (m < 2.2 || (m < accept * 0.8 && m > this.lastMiss)) out.drop = true;
        this.lastMiss = m;
      } else this.lastMiss = 1e9;
    }

    // Defend the sleigh.
    const chasing = enemies.chasing();
    if (chasing.length && enemies.beamLevel() > 0.05 && magic > 3) out.input.boost = true;
    if (coal > 0 && this.coalCd <= 0) {
      const u = chasing.find((c) => c.pos.distanceTo(f.pos) < 150);
      const tu = enemies.turrets.find((t) => !t.asleep && !t.dead && t.canSee && t.pos.distanceTo(f.pos) < 110);
      const e = u ?? (coal > 4 && tu && tu.pos.distanceTo(f.pos) < 70 ? tu : undefined);
      if (e) {
        out.coalAt = e.pos.clone();
        this.coalCd = 1.6;
      }
    }
    return out;
  }

  private choose(f: Flight, targets: Target[], now: number): Target | null {
    let best: Target | null = null;
    let bestCost = 1e9;
    for (const t of targets) {
      if (t.status !== 'pending') continue;
      if ((this.skip.get(t) ?? 0) > now) continue;
      const d = hdist(f.pos, t.chimney);
      const ang = Math.abs(wrapAngle(Math.atan2(t.chimney.x - f.pos.x, t.chimney.z - f.pos.z) - f.yaw));
      // Too close to line up: prefer something else first.
      const cost = d + ang * 60 + (d < 60 ? 200 : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = t;
      }
    }
    if (!best) for (const t of targets) if (t.status === 'pending') return t;
    return best;
  }
}
