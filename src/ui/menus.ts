/** Title screen, pause menu, settings and the badge collection. */
import * as sim from '../sim';
import { BADGES } from '../sim';
import { badgeBook, peekSave } from '../app/game';
import { applyVolumes, onGraphics, saveSettings, settings } from '../app/settings';
import { COUNTERS } from './counters';
import type { Ctx, Screen } from './ctx';
import { h } from './dom';
import { HAT, art, big, bump, link, onFocusedButton, reduced, round } from './simple';

export function titleScreen(ctx: Ctx, onBadges: () => void, onSettings: () => void, onGuide: () => void): Screen {
  const save = peekSave();
  const resumable = !!save?.town && save.phase !== 'gameover' && save.phase !== 'victory';
  let gone = false;

  /** The game starts on this very press; the title only flies away on top of it. */
  const start = (go: () => void) => {
    if (gone) return;
    gone = true;
    ctx.sfx('bell');
    if (!reduced()) {
      const host = el.closest('#app') ?? document.body;
      const ghost = el.cloneNode(true) as HTMLElement;
      ghost.inert = true;
      ghost.classList.add('sx-ghost');
      host.append(ghost);
      const out = (sel: string, to: Keyframe) => ghost.querySelector(sel)?.animate([{}, to], { duration: 380, easing: 'cubic-bezier(.5,-.4,.9,.6)', fill: 'forwards' });
      out('.logo', { transform: 'translateY(-60vh) rotate(-6deg)' });
      out('.start', { transform: 'translateY(50vh)' });
      out('.corner', { opacity: 0 });
      out('.adult', { opacity: 0 });
      ghost.querySelector('.shade')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, fill: 'forwards' });
      setTimeout(() => ghost.remove(), 420);
    }
    go();
  };
  const play = () => start(() => (resumable ? ctx.continueGame() : ctx.newGame()));

  const when = save ? `Christmas ${save.year} · ${sim.MONTH_NAMES[save.phase === 'planning' || save.phase === 'event' ? save.month : 11]}` : '';
  const playBtn = big({ cls: 'red giant play', label: resumable ? 'Continue' : 'Play', sub: resumable ? when : undefined, key: 'Enter', onclick: play });
  let sure = 0;
  const fresh = big({
    cls: 'pale small fresh',
    label: 'New game',
    onclick: () => {
      // one press to ask, one to do it: a save is worth a second click
      if (!sure) {
        ctx.sfx('click');
        fresh.querySelector('.lb')!.textContent = 'Sure?';
        fresh.classList.add('sure');
        bump(fresh, 1.1);
        sure = window.setTimeout(() => {
          sure = 0;
          fresh.querySelector('.lb')!.textContent = 'New game';
          fresh.classList.remove('sure');
        }, 2600);
        return;
      }
      clearTimeout(sure);
      start(() => ctx.newGame());
    },
  });

  const el = h(
    'div',
    { class: 'screen' },
    h(
      'div',
      { class: 'sx sx-title' },
      h('div', { class: 'shade' }),
      h('h1', { class: 'logo', 'aria-label': 'Santa Mode' }, h('span', { class: 'a' }, h('i', { class: 'hat', html: HAT }), 'Santa'), h('span', { class: 'b' }, 'Mode')),
      h('div', { class: 'start' }, playBtn, resumable ? fresh : null),
      h('div', { class: 'corner' }, round('help', 'How to play', onGuide, 'help'), round('trophy', 'Badges', onBadges), round('gear', 'Settings', onSettings)),
      h('p', { class: 'adult' }, h('b', null, '18+'), 'Parody. Nothing on chain, no financial advice.'),
    ),
  );
  return {
    el,
    update() {},
    key(e) {
      if (onFocusedButton(e)) return false;
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) return play(), true;
      return false;
    },
    destroy: () => clearTimeout(sure),
  };
}

function modal(cls: string, close: () => void, title: string, ...kids: (Node | null)[]) {
  return h(
    'div',
    { class: 'sx-scrim', onclick: (e: Event) => e.target === e.currentTarget && close() },
    h('section', { class: `sx-sheet ${cls}`, role: 'dialog', 'aria-label': title }, h('header', null, h('h2', null, title), round('close', 'Close (Esc)', close)), ...kids),
  );
}

/** `town`: the counters on screen get their labels; where there is no room for that, they are listed here. */
export function pauseMenu(ctx: Ctx, close: () => void, onBadges: () => void, onSettings: () => void, onGuide: () => void, town = false) {
  return modal(
    'pause',
    close,
    'Paused',
    h(
      'div',
      { class: 'list' },
      big({ cls: 'red huge', label: 'Resume', key: 'Esc', onclick: close }),
      town ? h('ul', { class: 'legend' }, COUNTERS.map((c) => h('li', null, art(c.icon), h('span', null, h('b', null, c.name), ' ', c.what)))) : null,
      big({ cls: 'gold small', icon: 'help', label: 'How to play', key: 'H', onclick: onGuide }),
      h('div', { class: 'pair' }, big({ cls: 'pale small', icon: 'trophy', label: 'Badges', onclick: onBadges }), big({ cls: 'pale small', icon: 'gear', label: 'Settings', onclick: onSettings })),
      link('Save and quit', () => ctx.goTitle()),
    ),
  );
}

export function settingsPanel(close: () => void) {
  const slider = (key: 'master' | 'music' | 'sfx', label: string) => {
    const input = h('input', { type: 'range', min: '0', max: '100', value: String(Math.round(settings[key] * 100)), 'aria-label': label }) as HTMLInputElement;
    const paint = () => input.style.setProperty('--p', `${input.value}%`);
    paint();
    input.addEventListener('input', () => {
      settings[key] = Number(input.value) / 100;
      paint();
      applyVolumes();
      saveSettings();
    });
    return h('label', { class: 'set' }, h('span', null, label), input);
  };
  const quality = h('div', { class: 'seg' });
  const drawQuality = () => {
    quality.innerHTML = '';
    for (const q of ['auto', 'low', 'medium', 'high'] as const)
      quality.append(
        h(
          'button',
          {
            type: 'button',
            class: settings.graphics === q ? 'on' : '',
            'aria-pressed': String(settings.graphics === q),
            onclick: () => {
              settings.graphics = q;
              for (const f of onGraphics) f(q);
              saveSettings();
              drawQuality();
            },
          },
          q,
        ),
      );
  };
  drawQuality();
  const flip = h('button', { type: 'button', role: 'switch', class: `switch ${settings.invertPitch ? 'on' : ''}`, 'aria-checked': String(settings.invertPitch), 'aria-label': 'Invert flying' });
  flip.addEventListener('click', () => {
    settings.invertPitch = !settings.invertPitch;
    flip.classList.toggle('on', settings.invertPitch);
    flip.setAttribute('aria-checked', String(settings.invertPitch));
    saveSettings();
  });
  return modal(
    'settings',
    close,
    'Settings',
    h('div', { class: 'list' }, slider('master', 'Volume'), slider('music', 'Music'), slider('sfx', 'Sounds'), h('div', { class: 'set' }, h('span', null, 'Graphics'), quality), h('div', { class: 'set' }, h('span', null, 'Invert flying'), flip)),
  );
}

export function badgeCollection(ctx: Ctx, close: () => void) {
  const book = badgeBook();
  const cur = ctx.game.state?.career.badges ?? {};
  const count = (id: string) => Math.max(book[id]?.count ?? 0, cur[id]?.count ?? 0);
  const order = { feat: 0, style: 1, shame: 2 } as const;
  const list = [...BADGES].sort((a, b) => Number(count(b.id) > 0) - Number(count(a.id) > 0) || order[a.kind] - order[b.kind]);
  return modal(
    'badges-all',
    close,
    `Badges ${BADGES.filter((b) => count(b.id) > 0).length}/${BADGES.length}`,
    h(
      'div',
      { class: 'scroll grid' },
      list.map((b) => {
        const n = count(b.id);
        return h('div', { class: `bcard ${b.kind} ${n ? '' : 'locked'}` }, art('trophy'), h('div', null, h('b', null, b.name, n > 1 ? h('em', null, `×${n}`) : null), h('small', null, b.description)));
      }),
    ),
  );
}
