/** Before the Night: houses, sunrise, trouble, FLY. */
import * as sim from '../sim';
import type { Change } from '../app/game';
import type { Ctx, Screen } from './ctx';
import { h } from './dom';
import { art, big, link, onFocusedButton, plural, type ArtName } from './simple';

/** The whole Night in one line. Only until the first one is flown. */
function controls() {
  const key = (k: string) => h('kbd', null, k);
  const one = (what: string, ...how: (Node | string)[]) => h('span', null, h('b', null, what), ...how);
  if (matchMedia('(pointer: coarse)').matches) return h('div', { class: 'how' }, one('Steer', 'left thumb'), one('Drop', 'tap on green'), one('Boost', 'hold the button'));
  return h('div', { class: 'how' }, one('Steer', 'mouse or ', key('A'), key('D')), one('Drop', 'click or ', key('Space')), one('Boost', key('Shift')));
}

export function briefingScreen(ctx: Ctx): Screen {
  const s = ctx.game.state!;
  const setup = sim.getNightSetup(s)!;
  const houses = setup.deliveries.length;
  const sec = Math.round(setup.durationSec);
  const t = setup.threats;
  const threats = (
    [
      ['ufo', t.ufos, 'saucer'],
      ['cannon', t.turrets, 'snow cannon'],
      ['drone', t.drones, 'police drone'],
    ] as [ArtName, number, string][]
  ).filter((x) => x[1] > 0);

  let left = false;
  const fly = () => {
    if (left) return;
    left = true;
    ctx.flyNight();
  };
  const skip = () => {
    if (left) return;
    left = true;
    ctx.skipNight();
  };

  const el = h(
    'div',
    { class: 'screen' },
    h(
      'div',
      { class: 'sx sx-center' },
      h(
        'section',
        { class: 'sx-card brief', role: 'dialog', 'aria-label': 'The Night' },
        h('small', { class: 'eyebrow' }, '24 December'),
        h(
          'div',
          { class: 'two' },
          h('div', null, art('house'), h('b', null, houses), h('span', null, houses === 1 ? 'house' : 'houses')),
          h('div', null, art('sun'), h('b', null, `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`), h('span', null, 'until sunrise')),
        ),
        h('div', { class: 'threats' }, !houses ? 'Nobody is waiting for you. The Board will notice.' : threats.length ? threats.map(([icon, n, name]) => h('span', null, art(icon), plural(n, name))) : 'Nobody is out there. Suspicious.'),
        houses && s.year === 1 ? controls() : null,
        houses
          ? big({ cls: 'red giant fly', label: 'Fly', key: 'Enter', title: 'Fly the Night (Enter)', onclick: fly })
          : big({ cls: 'red giant fly', label: 'Stay in bed', key: 'Enter', title: 'Nothing to deliver (Enter)', onclick: skip }),
        houses ? link('Skip the flight (the elves drive, some gifts get lost)', skip, 'K') : null,
      ),
    ),
  );
  return {
    el,
    update(_c: Change) {},
    key(e) {
      if (onFocusedButton(e)) return false;
      if (e.key === 'Enter' && !e.repeat) return houses ? fly() : skip(), true;
      if (e.key.toLowerCase() === 'k') return skip(), true;
      return false;
    },
  };
}
