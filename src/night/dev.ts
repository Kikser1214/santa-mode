/**
 * night.html: The Night on its own with a sample manifest.
 *   ?year=1  sets sensible defaults for that year of the real game; any of them can be overridden:
 *   ?seed=  ?deliveries=  ?duration=  ?ufos= ?turrets= ?drones= ?magic= ?speed= ?handling= ?armor= ?coal=
 *   ?auto=1  ?view=fp  ?quality=low|medium|high  ?debug=1  ?bad=1  ?reindeer=  ?fresh=1 (forget the lessons)
 */
import type { GiftCategory, NightDelivery, NightSetup } from '../core/types';
import { createRng } from '../core/rng';
import type { Quality } from '../render';
import { nightSeconds } from '../sim';
import { runNight } from './index';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) && !Number.isNaN(Number(q.get(k))) ? Number(q.get(k)) : d);

const NICE = ['diamondhands_dana', 'rugged_again_ron', 'honestdev.eth', 'gm_grandma', 'still_holding_hal', 'normie_nate', 'bagholder_bea', 'ser_please', 'dip_buyer_dee', 'paperhands_pete', 'wen_lambo_walt', 'cope_queen', 'chart_guy_gus'];
const NAUGHTY = ['xX_BundleKing_Xx', 'cabal_carl', 'rugpull_rita', 'snipooor', 'paid_kol_kev', 'insider_ivy', 'devwallet_dumps'];
const CATS: GiftCategory[] = ['toys', 'tech', 'luxury', 'copium', 'miracles'];

function sampleSetup(): NightSetup {
  const seed = num('seed', 2026);
  const rng = createRng(seed).fork('dev');
  const n = Math.max(1, Math.round(num('deliveries', 10)));
  const deliveries: NightDelivery[] = [];
  for (let i = 0; i < n; i++) {
    const naughty = rng.chance(0.35);
    const coal = naughty && rng.chance(0.45);
    deliveries.push({
      id: `d${i}`,
      letterId: `L${i}`,
      from: naughty ? NAUGHTY[i % NAUGHTY.length] : NICE[i % NICE.length],
      alignment: naughty ? 'naughty' : 'nice',
      payload: coal ? 'coal' : 'gift',
      category: naughty && !coal ? rng.pick(['luxury', 'tech', 'contraband'] as GiftCategory[]) : rng.pick(CATS),
      tier: rng.int(1, 3) as 1 | 2 | 3,
    });
  }
  const year = Math.max(1, Math.round(num('year', 1)));
  const up = Math.min(3, year - 1); // sleigh upgrades bought by then
  const reindeer = num('reindeer', Math.min(9, 2 + year));
  return {
    seed,
    year,
    deliveries,
    sleigh: {
      topSpeed: num('speed', Math.min(70, 34 + 1.5 * reindeer + 5 * up)),
      handling: num('handling', 0.38 + 0.13 * up),
      armor: num('armor', 2 + 2 * Math.min(2, up)),
      coalAmmo: num('coal', 6 + 5 * Math.min(2, up)),
    },
    threats: { ufos: num('ufos', Math.round(1 + 1.2 * year)), turrets: num('turrets', Math.round(2 + 1.5 * year)), drones: num('drones', year > 1 ? year : 0) },
    durationSec: num('duration', nightSeconds(year, n)),
    magic: num('magic', 40),
    reindeer,
    badSanta: q.get('bad') === '1',
  };
}

async function main() {
  const app = document.getElementById('app')!;
  if (q.get('fresh') === '1') localStorage.removeItem('santa-mode.night');
  for (;;) {
    app.innerHTML = '';
    const result = await runNight(app, sampleSetup(), {
      auto: q.get('auto') === '1',
      firstPerson: q.get('view') === 'fp',
      quality: (q.get('quality') as Quality) || undefined,
      debug: q.get('debug') === '1',
    });
    (window as any).__nightResult = result;
    const box = document.createElement('div');
    box.style.cssText =
      'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:Trebuchet MS,system-ui,sans-serif;color:#dfe9f5;background:#0b1430';
    box.innerHTML = `<div style="background:#1a2550;border:1px solid #f2b44155;border-radius:12px;padding:24px 30px;min-width:420px">
      <h2 style="margin:0 0 12px;color:#f2b441;letter-spacing:4px">NIGHT RESULT</h2>
      <pre style="margin:0;font-size:13px;line-height:1.5;color:#dfe9f5">${JSON.stringify(result, null, 2)}</pre>
      <button id="again" style="margin-top:16px;padding:10px 18px;font:inherit;font-size:15px;background:#c2182b;color:#fff;border:0;border-radius:8px;cursor:pointer">Fly again</button></div>`;
    app.appendChild(box);
    await new Promise<void>((r) => (box.querySelector('#again') as HTMLButtonElement).addEventListener('click', () => r()));
  }
}

void main();
