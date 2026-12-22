/**
 * The co-pilot. It holds a good height over the rooftops, climbs over whatever is in the way, eases
 * down and slows a little on the way to a chimney, leans gently toward the house the player is
 * already steering at, and decides when a moment of slow time helps the drop. The player can always
 * push against it: it adds to their input, it never replaces it.
 */
import type { City } from './city';
import type { Flight, FlightInput } from './flight';
import type { Prediction, Target } from './deliveries';
import { clamp, damp, hdist, lerp, wrapAngle } from './util';

/** Height over open ground, and over a chimney when it is time to drop. */
const CRUISE = 38;
const DROP_HEIGHT = 15;
/** Air under the runners when crossing a roof. */
const CLEAR = 7;
const LOOK = [9, 17, 26, 36, 48, 62, 78, 96, 116];

/** World speed during the automatic slow-down (the Q key goes deeper). */
export const AUTO_SLOW_SCALE = 0.45;
/** Real seconds of automatic slow time per house. */
const AUTO_SLOW_SECONDS = 2.2;

const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

export class Assist {
  /** Nose attitude that holds the height (radians). */
  pitch = 0;
  /** Lowest nose attitude that still clears the roofs ahead. */
  minPitch = -0.5;
  /** 0..1, close enough to the current house to ease off the speed. */
  approach = 0;
  /** Extra turn to add to the player's. */
  turn = 0;
  /**
   * 0..1: the house is close but off to the side or behind, and the player is pulling round to it.
   * The sleigh digs in and turns on the spot, so nobody circles a chimney forever.
   */
  tight = 0;
  private roofs = 0;
  private slowLeft = AUTO_SLOW_SECONDS;
  private slowFor: Target | null = null;

  /** `strength` 0..1: how much it helps with lining up. */
  update(dt: number, f: Flight, city: City, target: Target | null, input: FlightInput, strength: number) {
    // ---- what is ahead, along the arc the sleigh is really flying
    let x = f.pos.x;
    let z = f.pos.z;
    let yaw = f.yaw;
    let from = 0;
    let need = -0.5;
    let roofs = 0;
    for (const s of LOOK) {
      const ds = s - from;
      from = s;
      yaw += (f.yawRate * ds) / Math.max(10, f.speed);
      x += Math.sin(yaw) * ds;
      z += Math.cos(yaw) * ds;
      const sx = Math.cos(yaw) * 5;
      const sz = -Math.sin(yaw) * 5;
      const h = Math.max(city.heightAt(x, z), city.heightAt(x + sx, z + sz), city.heightAt(x - sx, z - sz));
      roofs = Math.max(roofs, h);
      need = Math.max(need, Math.atan2((h > 0 ? h + CLEAR : 13) - f.pos.y, Math.max(5, s - 7)));
    }
    this.minPitch = clamp(need, -0.5, 0.68);
    this.roofs = damp(this.roofs, roofs, roofs > this.roofs ? 4 : 0.6, dt);

    // ---- the height to hold
    let hold = Math.max(CRUISE, this.roofs + 11);
    let err = 0;
    let dist = 1e9;
    this.approach = 0;
    if (target) {
      dist = hdist(target.chimney, f.pos);
      err = wrapAngle(Math.atan2(target.chimney.x - f.pos.x, target.chimney.z - f.pos.z) - f.yaw);
      const facing = 1 - smooth(0.55, 1, Math.abs(err));
      this.approach = (1 - smooth(45, 120, dist)) * facing;
      hold = lerp(hold, target.chimney.y + DROP_HEIGHT, (1 - smooth(90, 210, dist)) * facing);
    }
    const vy = clamp((hold - f.pos.y) * 1.05, -f.speed * 0.42, f.speed * 0.5);
    this.pitch = Math.asin(clamp(vy / Math.max(1, f.speed), -0.45, 0.5));

    // ---- a gentle hand on the reins, only toward a house that is already roughly ahead
    this.turn = 0;
    const round = target && !input.boost && input.turn * -err > 0.2;
    this.tight = damp(this.tight, round ? (1 - smooth(80, 170, dist)) * smooth(0.5, 1, Math.abs(err)) : 0, 6, dt);
    if (target && strength > 0 && dist > 24 && dist < 260) {
      const against = input.turn * -err < 0 && Math.abs(input.turn) > 0.35;
      if (!against) this.turn = clamp(-err * 2.4, -1, 1) * strength * (1 - smooth(0.45, 0.85, Math.abs(err)));
    }
  }

  /**
   * Should time slow down by itself this frame? Yes while the drop window is about to open or is
   * open, for a couple of seconds per house. `along` and `lateral` are metres from the predicted
   * landing spot to the chimney, along and across the flight path.
   */
  wantsSlow(realDt: number, pred: Prediction, along: number, lateral: number, accept: number): boolean {
    const tg = pred.target;
    if (!tg || tg.status !== 'pending') return false;
    if (tg !== this.slowFor) {
      this.slowFor = tg;
      this.slowLeft = AUTO_SLOW_SECONDS;
    }
    if (this.slowLeft <= 0 || lateral > accept * 1.1 || along > accept + 8 || along < -accept) return false;
    this.slowLeft -= realDt;
    return true;
  }

  /** A second pass at the same house deserves the slow-down again. */
  rearm() {
    this.slowFor = null;
  }
}
