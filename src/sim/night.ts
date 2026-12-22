/** Abstract resolution of The Night, for bots and "skip the night". No 3D. */
import { createRng } from '../core/rng';
import type { NightResult, NightSetup } from '../core/types';
import { clamp } from './util';

/** Seconds a magic unit buys back (boost / time-slow). */
export const MAGIC_SECONDS = 1.6;

/**
 * Play the Night in the abstract. `skill` 0..1 is the pilot (0.5 = an average player).
 * Deterministic for the same setup and skill (and optional salt).
 */
export function simulateNight(setup: NightSetup, skill: number, salt = 0): NightResult {
  const k = clamp(skill, 0, 1);
  const rng = createRng((setup.seed ^ Math.round(k * 1000) ^ (salt * 2654435761)) >>> 0);
  const { sleigh, threats } = setup;
  const ds = setup.deliveries;

  // time each drop takes (measured with src/night/playtest.mjs: clumsy about 12 s, clean about 7)
  // A faster sleigh helps a good pilot; a clumsy one overshoots and comes round again.
  const late = 1 + 0.24 * (setup.year - 1);
  const perDrop = (14 - 9 * k) * (late * (1 - k) + Math.sqrt(45 / sleigh.topSpeed) * k) * (1.12 - 0.2 * sleigh.handling);
  // drops that end up in the snow, more of them every year
  const missP = clamp((0.2 - 0.2 * k) * (1 + 0.3 * (setup.year - 1)), 0, 0.6);
  // coal knocks saucers down
  const downed = Math.min(threats.ufos, Math.floor((sleigh.coalAmmo * (0.15 + 0.3 * k)) / 2 + rng() * k));
  const liveUfos = threats.ufos - downed;
  const threatTime =
    (liveUfos * 6 * (1.2 - 0.8 * k) + downed * 2 + threats.turrets * 3 * (1.2 - 0.8 * k) + threats.drones * 6 * (1.1 - 0.6 * k)) * 0.5;

  const needed = ds.length * perDrop * rng.range(0.92, 1.08) + threatTime;
  const shortfall = Math.max(0, needed - setup.durationSec);
  const magicUsed = Math.min(setup.magic, Math.ceil(shortfall / MAGIC_SECONDS) + Math.round(setup.magic * 0.1 * (1 - k)));
  const available = setup.durationSec + magicUsed * MAGIC_SECONDS;
  const doneFrac = needed <= 0 ? 1 : Math.min(1, (available - threatTime) / Math.max(1, needed - threatTime));
  let reach = Math.max(0, Math.floor(ds.length * doneFrac + 1e-9));

  // hits from turrets and drones
  let hits = 0;
  const hitP = clamp((0.55 - 0.45 * k) * (1.2 - 0.5 * sleigh.handling), 0.03, 0.9);
  for (let i = 0; i < threats.turrets; i++) if (rng.chance(hitP)) hits++;
  for (let i = 0; i < threats.drones; i++) if (rng.chance(hitP * 0.5)) hits++;
  const aborted = hits > sleigh.armor * 2 + 4 && rng.chance(0.5 * (1 - k));
  if (aborted) reach = Math.floor(reach * rng.range(0.3, 0.7));

  // what UFOs and crashes take
  const reached = ds.slice(0, reach);
  const stolenIdx = new Set<number>();
  const gifts = reached.map((d, i) => ({ d, i })).filter((x) => x.d.payload === 'gift');
  let toSteal = 0;
  for (let u = 0; u < liveUfos; u++) if (rng.chance(0.45 * (1 - 0.6 * k))) toSteal += rng.int(1, 2);
  toSteal += Math.max(0, hits - sleigh.armor);
  for (let n = 0; n < toSteal && gifts.length; n++) {
    const g = gifts.splice(rng.int(0, gifts.length - 1), 1)[0];
    stolenIdx.add(g.i);
  }

  const delivered: string[] = [];
  const stolen: string[] = [];
  const missed: string[] = [];
  ds.forEach((d, i) => {
    if (i >= reach) missed.push(d.id);
    else if (stolenIdx.has(i)) stolen.push(d.id);
    else if (rng.chance(missP)) missed.push(d.id);
    else delivered.push(d.id);
  });
  const wrongDrops = missed.length - Math.max(0, ds.length - reach);
  let spotted = 0;
  for (let i = 0; i < threats.drones; i++) if (rng.chance(0.85 - 0.6 * k)) spotted++;
  const timeLeft = aborted ? 0 : Math.max(0, Math.round(available - needed));
  return {
    delivered,
    missed,
    stolen,
    wrongDrops,
    hitsTaken: hits,
    ufosDowned: downed,
    timeLeftSec: timeLeft,
    magicUsed,
    aborted,
    spotted,
  };
}
