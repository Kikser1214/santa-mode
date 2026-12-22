/**
 * Santa Mode: the game shell. Boots the 3D town backdrop, routes between screens by sim phase,
 * autosaves, plays sound, and exposes window.__game for tests and screenshots.
 *
 *   play.html?seed=123      new game with that seed
 *   play.html?skipTitle=1   straight into the game (continues a save unless a seed is given)
 *   play.html?goto=mailroom jump to a phase via autoplay (title|planning|mailroom|night|reckoning|nextyear|gameover|victory|badges)
 *   play.html?month=6       with goto=planning: the bot plays the town up to that month first
 *   play.html?auto=1        Santa follows the arrow and the Night flies itself (autopilot)
 *   play.html?rate=4        with auto=1: the town runs that many times faster
 */
import { Group } from 'three';
import '../ui/style.css';
import { audio, type MusicTrack, type Sfx } from '../audio';
import { loadModels } from '../models';
import { NIGHT_MODELS, TOWN_MODELS } from '../models/sets';
import { runNight } from '../night';
import * as sim from '../sim';
import type { Decision, GameState, NightResult } from '../sim';
import { TownPlay } from '../town';
import { mountProps, type TownProps } from '../town/props';
import { rehearse } from '../town/rehearse';
import { GLORY, viewOf } from '../town/view';
import { createWorkshopScene, type WorkshopScene } from '../workshop';
import { briefingScreen } from '../ui/briefing';
import type { Ctx, Screen, ToastOpts } from '../ui/ctx';
import { h, installTextures, signed } from '../ui/dom';
import { endingScreen } from '../ui/ending';
import { guideBook, type Guide } from '../ui/guide';
import { mailroomScreen } from '../ui/mailroom';
import { badgeCollection, pauseMenu, settingsPanel, titleScreen } from '../ui/menus';
import { reckoningScreen } from '../ui/reckoning';
import { forceGameOver, forceVictory, playToMonth, playUntil } from './autoplay';
import { Game, peekSave, type Change } from './game';
import { applyVolumes, onGraphics, settings } from './settings';

type ScreenId = 'title' | 'town' | 'mailroom' | 'briefing' | 'flying' | 'reckoning' | 'end';

declare global {
  interface Window {
    __game?: unknown;
    __ready?: boolean;
  }
}

const q = new URLSearchParams(location.search);
const root = document.getElementById('app')!;
root.innerHTML = '';
installTextures(document.documentElement);
if (!document.querySelector('link[rel=icon]')) {
  const icon = document.createElement('link');
  icon.rel = 'icon';
  icon.href = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="#c2182b"/><text x="16" y="21" font-size="13" text-anchor="middle" fill="#f2b441" font-family="Georgia" font-weight="700">NP</text></svg>')}`;
  document.head.append(icon);
}

const game = new Game();

// ------------------------------------------------------------------ layers
const backdrop = h('div', { class: 'backdrop' });
const sceneHost = h('div', { class: 'scene' });
backdrop.append(sceneHost, h('div', { class: 'vignette' }));
const screenHost = h('div', { class: 'layer', style: 'z-index:2' });
const toasts = h('div', { class: 'toasts' });
const deltas = h('div', { class: 'deltas' });
root.append(backdrop, screenHost, toasts, deltas);

let scene: WorkshopScene | null = null;
let props: TownProps | null = null;
let town: TownPlay | null = null;
const splashText = document.querySelector('#splash span');
const LOADING = ['Waking up the elves', 'Thawing the reindeer', 'Finding the other boot', 'Hiding the van', 'Lighting the tree'];
function loading(k: number) {
  document.getElementById('splash')?.style.setProperty('--k', String(0.06 + 0.94 * k));
  if (splashText) splashText.textContent = LOADING[Math.min(LOADING.length - 1, Math.floor(k * LOADING.length))];
}
try {
  // models, then shaders
  performance.mark('boot:code');
  await loadModels(TOWN_MODELS, (k) => loading(0.6 * k));
  performance.mark('boot:models');
  // `warm=0` measures how it was without the rehearsal
  scene = createWorkshopScene(sceneHost, { cold: q.get('warm') !== '0', graphics: settings.graphics });
  onGraphics.add((g) => scene?.setGraphics?.(g));
  props = mountProps(scene);
  performance.mark('boot:scene');
} catch (e) {
  console.error('North Pole scene failed to start; using the plain backdrop.', e);
  scene = null;
}

// ------------------------------------------------------------------ sound
let audioReady = false;
let track: MusicTrack = 'title';
function sfx(name: Sfx, volume?: number | { volume?: number; semis?: number }) {
  if (!audioReady) return;
  try {
    audio.sfx(name, typeof volume === 'number' ? { volume } : volume);
  } catch {
    /* audio is optional */
  }
}
function music(t: MusicTrack) {
  track = t;
  if (!audioReady) return;
  try {
    audio.music(t);
  } catch {
    /* ignore */
  }
}
function initAudio() {
  if (audioReady) return;
  try {
    audio.init();
    audioReady = true;
    applyVolumes();
    audio.music(track);
  } catch {
    /* ignore */
  }
}
window.addEventListener('pointerdown', initAudio, true);
window.addEventListener('keydown', initAudio, true);
let lastHover = 0;
root.addEventListener('pointerover', (e) => {
  const t = (e.target as HTMLElement).closest('.btn, .sx-btn, .act, .choice, .stamp-btn, .rail-tab, .pile-row, .mini');
  if (!t || (e.relatedTarget instanceof Node && t.contains(e.relatedTarget))) return;
  const now = performance.now();
  if (now - lastHover < 70) return;
  lastHover = now;
  sfx('hover', 0.35);
});

// ------------------------------------------------------------------ toasts and deltas
function toast(text: string, opts: ToastOpts = {}) {
  const sig = `${opts.head ?? ''}|${text}`;
  const prev = toasts.firstElementChild as (HTMLElement & { _sig?: string; _t?: number }) | null;
  if (prev && prev._sig === sig && !prev.classList.contains('out')) {
    clearTimeout(prev._t);
    prev._t = window.setTimeout(() => dismiss(prev), opts.ms ?? 5200);
    prev.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(0)' }], { duration: 180 });
    return;
  }
  const el: HTMLElement & { _sig?: string; _t?: number } = h(
    'div',
    { class: `toast ${opts.tone ?? ''}` },
    opts.head ? h('div', { class: 'h' }, opts.head) : null,
    text ? h('div', null, text) : null,
    opts.fx && opts.fx.length ? h('div', { class: 'fxs' }, opts.fx.map((f) => h('span', { class: f.good ? 'p' : 'n' }, f.text))) : null,
  );
  el._sig = sig;
  toasts.prepend(el);
  while (toasts.children.length > 3) toasts.lastElementChild?.remove();
  el._t = window.setTimeout(() => dismiss(el), opts.ms ?? 5200);
}
function dismiss(el: HTMLElement) {
  el.classList.add('out');
  setTimeout(() => el.remove(), 320);
}

type StatKey = 'bags' | 'spirit' | 'heat' | 'morale' | 'focus';
const STAT_NAMES: Record<StatKey, string> = { bags: 'Cash', spirit: 'Spirit', heat: 'Heat', morale: 'Morale', focus: 'Focus' };
function statDeltas(a: GameState, b: GameState) {
  const out: { k: StatKey; d: number }[] = [];
  for (const k of ['bags', 'spirit', 'heat', 'morale', 'focus'] as StatKey[]) {
    const d = Math.round((b[k] - a[k]) * 10) / 10;
    if (Math.abs(d) >= 0.5) out.push({ k, d });
  }
  return out;
}
const isGood = (k: StatKey, d: number) => (k === 'heat' ? d < 0 : d > 0);

function showDeltas(list: { k: StatKey; d: number }[]) {
  const rr = root.getBoundingClientRect();
  for (const { k, d } of list) {
    const cell = screenHost.querySelector(`[data-stat="${k}"]`) as HTMLElement | null;
    if (!cell) continue;
    const r = cell.getBoundingClientRect();
    const chip = h('div', { class: `delta-chip ${isGood(k, d) ? 'up' : 'down'}`, style: `left:${r.left - rr.left + r.width / 2}px;top:${r.bottom - rr.top - 4}px` }, `${signed(d, k === 'heat' || k === 'spirit' ? 1 : 0)}${k === 'focus' ? ' Focus' : ''}`);
    deltas.append(chip);
    setTimeout(() => chip.remove(), 2000);
    cell.classList.remove('flash-up', 'flash-down');
    void cell.offsetWidth;
    cell.classList.add(isGood(k, d) ? 'flash-up' : 'flash-down');
  }
}

function newLogLines(a: GameState, b: GameState) {
  if (!a.log.length) return b.log.slice(-3);
  const last = a.log[a.log.length - 1];
  for (let i = b.log.length - 1; i >= 0; i--) {
    const l = b.log[i];
    if (l.text === last.text && l.month === last.month && l.year === last.year) return b.log.slice(i + 1);
  }
  return b.log.slice(-3);
}

function feedback(c: Change) {
  const a = c.before;
  const b = c.after;
  if (!a || c.kind === 'new' || c.kind === 'load' || c.kind === 'autoplay' || c.kind === 'town') return;
  const ds = statDeltas(a, b);
  requestAnimationFrame(() => showDeltas(ds));
  const lines = newLogLines(a, b);
  const fx = ds.filter((x) => x.k !== 'focus').map((x) => ({ text: `${signed(x.d)} ${STAT_NAMES[x.k]}`, good: isGood(x.k, x.d) }));
  switch (c.kind) {
    case 'mail':
      if (lines.length) toast(lines.map((l) => l.text).join(' '), { head: c.label, fx, tone: /not who/i.test(lines.join(' ')) ? 'bad' : 'info' });
      break;
  }
}

// ------------------------------------------------------------------ workshop view
const NOBODY = sim.newTownGame(1);
function pushView(s: GameState | null) {
  // the playable town looks after its own view
  if (!scene || !s || town) return;
  try {
    // nobody has played yet: the town in its glory days, behind the title
    scene.setView(s === NOBODY ? GLORY : viewOf(s));
    if (props) {
      props.bench.shown = s === NOBODY || s.buildings.workshop > 0;
      props.dock.fill = s === NOBODY ? 0.9 : Math.min(1, (s.town?.sleigh ?? 0) / (60 + 25 * s.year));
    }
  } catch (e) {
    console.warn('workshop setView failed', e);
  }
}

// ------------------------------------------------------------------ routing
let titleOpen = q.get('skipTitle') !== '1';
let finalSeen = false;
let flying = false;
let current: { id: ScreenId; screen: Screen } | null = null;
let overlayEl: HTMLElement | null = null;
let overlayKind: string | null = null;

function screenFor(s: GameState | null): ScreenId {
  if (titleOpen || !s) return 'title';
  if (flying) return 'flying';
  switch (s.phase) {
    case 'planning':
    case 'event':
      return 'town';
    case 'mailroom':
      return 'mailroom';
    case 'night':
      return 'briefing';
    case 'reckoning':
      return 'reckoning';
    case 'gameover':
    case 'victory':
      return s.reckoning?.final && !finalSeen ? 'reckoning' : 'end';
  }
}

const MUSIC: Record<ScreenId, MusicTrack> = { title: 'title', town: 'planning', mailroom: 'mailroom', briefing: 'mailroom', flying: 'night', reckoning: 'reckoning', end: 'reckoning' };

/** January to November: Santa on foot in the 3D town. */
function townScreen(): Screen {
  if (!scene || !props) return { el: h('div', { class: 'no3d' }, 'This game needs WebGL. Turn on hardware acceleration and reload.'), update() {} };
  const play = new TownPlay({
    scene,
    props,
    state: game.state!,
    commit: (s) => game.set(s, { kind: 'town' }),
    finish: (s) => game.set(s, { kind: 'town' }),
    sfx: (n, o) => sfx(n, o),
    menu: () => overlay('pause'),
  });
  town = play;
  scene.play(() => play);
  if (q.get('auto') === '1') {
    play.auto = true;
    play.rate = Math.max(1, Math.min(12, Number(q.get('rate') ?? 1) || 1));
  }
  return {
    el: play.el,
    update() {},
    key: (e) => play.key(e),
    destroy() {
      play.destroy();
      town = null;
    },
  };
}

function build(id: ScreenId): Screen | null {
  switch (id) {
    case 'title':
      return titleScreen(ctx, () => overlay('badges'), () => overlay('settings'), () => overlay('guide'));
    case 'town':
      return townScreen();
    case 'mailroom':
      return mailroomScreen(ctx);
    case 'briefing':
      return briefingScreen(ctx);
    case 'reckoning':
      return reckoningScreen(ctx);
    case 'end':
      return endingScreen(ctx);
    case 'flying':
      return null;
  }
}

function route(c?: Change) {
  const id = screenFor(game.state);
  root.dataset.screen = id;
  // a new game or another save while the town is up needs a new town
  const fresh = id === 'town' && c && c.kind !== 'town';
  if (current && current.id === id && !fresh) {
    if (c) current.screen.update(c);
    return;
  }
  current?.screen.destroy?.();
  screenHost.innerHTML = '';
  screenHost.style.pointerEvents = id === 'town' ? 'none' : '';
  toasts.innerHTML = '';
  current = null;
  // the town has just let go of the scene: show the state the next screen is about
  if (id !== 'town') pushView(game.state);
  const sc = build(id);
  if (sc) {
    screenHost.append(sc.el);
    current = { id, screen: sc };
  }
  if (id !== 'flying') music(MUSIC[id]);
  backdrop.style.filter = id === 'mailroom' ? 'brightness(.5) blur(2px)' : '';
}

game.onError = (msg) => {
  sfx('deny');
  toast(msg, { tone: 'bad', head: 'Not possible' });
};
game.subscribe((c) => {
  // the town screen sets the scene itself when it opens
  if (screenFor(c.after) !== 'town') pushView(c.after);
  route(c);
  feedback(c);
});

// ------------------------------------------------------------------ overlays
let guide: Guide | null = null;
function overlay(kind: 'badges' | 'settings' | 'pause' | 'guide' | null) {
  if (overlayEl) {
    overlayEl.remove();
    overlayEl = null;
  }
  guide?.destroy();
  guide = null;
  const back = overlayKind === 'pause' ? 'pause' : null;
  overlayKind = kind;
  town?.setPaused(!!kind);
  // paused in the town: the counters come up in front of the dark, with their labels
  town?.hud.explain(kind === 'pause');
  root.classList.toggle('explain', kind === 'pause' && !!town);
  if (!kind) return;
  const close = () => overlay(null);
  if (kind === 'pause') overlayEl = pauseMenu(ctx, close, () => overlay('badges'), () => overlay('settings'), () => overlay('guide'), !!town);
  else if (kind === 'guide') overlayEl = (guide = guideBook(() => overlay(back), () => sfx('letter-open'))).el;
  else if (kind === 'settings') overlayEl = settingsPanel(close);
  else overlayEl = badgeCollection(ctx, close);
  overlayEl.style.zIndex = '30';
  root.append(overlayEl);
  sfx('click');
}

// ------------------------------------------------------------------ the Night
function randomSeed() {
  return (Date.now() ^ (performance.now() * 1000)) >>> 0;
}

function flyNight(opts: { auto?: boolean } = {}) {
  const s = game.state;
  if (!s || s.phase !== 'night' || flying) return;
  const setup = sim.getNightSetup(s);
  if (!setup) return;
  flying = true;
  overlay(null);
  route();
  screenHost.innerHTML = '';
  scene?.setPaused(true);
  const host = h('div', { class: 'night-host' });
  root.append(host);
  sfx('bell');
  let p: Promise<NightResult>;
  try {
    p = runNight(host, setup, { auto: opts.auto ?? q.get('auto') === '1', graphics: settings.graphics, invertPitch: settings.invertPitch });
  } catch (e) {
    console.error(e);
    host.remove();
    flying = false;
    scene?.setPaused(false);
    toast('The Night failed to start. Simulating it instead.', { tone: 'bad', head: 'Technical difficulties' });
    skipNight();
    return;
  }
  p.then((result) => {
    host.remove();
    flying = false;
    scene?.setPaused(false);
    window.__ready = true;
    game.run((x) => sim.applyNightResult(x, result), { kind: 'night', label: 'The Night' });
  }).catch((e) => {
    console.error(e);
    host.remove();
    flying = false;
    scene?.setPaused(false);
    skipNight();
  });
}

/** The elves drive: worse than nearly anybody who flies it himself. */
function skipNight(skill = 0.15) {
  const s = game.state;
  if (!s || s.phase !== 'night') return;
  const setup = sim.getNightSetup(s)!;
  const r = sim.simulateNight(setup, skill, s.year);
  sfx('bell');
  game.run((x) => sim.applyNightResult(x, r), { kind: 'night', label: 'Simulated Night' });
}

// ------------------------------------------------------------------ ctx
const ctx: Ctx = {
  game,
  act(fn, meta = {}) {
    const ok = game.run(fn, { label: meta.label, kind: meta.kind });
    if (ok && meta.sfx) sfx(meta.sfx);
    return ok;
  },
  toast,
  sfx: (n) => sfx(n),
  overlay,
  goTitle() {
    overlay(null);
    titleOpen = true;
    route();
    pushView(game.state ?? peekSave() ?? NOBODY);
  },
  newGame(seed) {
    overlay(null);
    titleOpen = false;
    finalSeen = false;
    game.newGame(seed ?? (q.has('seed') && !game.state ? Number(q.get('seed')) : randomSeed()));
  },
  continueGame() {
    overlay(null);
    titleOpen = false;
    finalSeen = false;
    if (!game.load()) {
      game.newGame(randomSeed());
      return;
    }
  },
  flyNight: () => flyNight(),
  skipNight: () => skipNight(),
  finishCampaign() {
    finalSeen = true;
    route();
  },
  scene,
};

// ------------------------------------------------------------------ keyboard
window.addEventListener('keydown', (e) => {
  if (flying) return;
  if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
  if (overlayEl) {
    if (guide?.key(e)) e.preventDefault();
    else if (e.key === 'Escape') {
      overlay(overlayKind !== 'pause' ? (current?.id === 'title' || current?.id === 'end' || current?.id === 'reckoning' ? null : 'pause') : null);
      e.preventDefault();
    } else if (overlayKind === 'pause' && e.key.toLowerCase() === 'b') overlay('badges');
    else if (overlayKind === 'pause' && e.key.toLowerCase() === 'h') overlay('guide');
    return;
  }
  if (current?.screen.key?.(e)) {
    e.preventDefault();
    return;
  }
  if (e.key === 'Escape' && (current?.id === 'town' || current?.id === 'mailroom' || current?.id === 'briefing')) {
    overlay('pause');
    e.preventDefault();
  }
});

// ------------------------------------------------------------------ test hooks
function setState(s: GameState, kind = 'autoplay') {
  overlay(null);
  titleOpen = false;
  game.set(s, { kind });
  return s.phase;
}
function ensure(seed?: number) {
  if (!game.state) game.newGame(seed ?? (q.has('seed') ? Number(q.get('seed')) : 7));
  return game.state!;
}
function seedArg() {
  return q.has('seed') ? Number(q.get('seed')) : game.state?.seed ?? 7;
}

const api = {
  state: () => game.state,
  status: () => (game.state ? sim.getStatus(game.state) : null),
  screen: () => current?.id ?? (flying ? 'flying' : null),
  summary: () => (game.state?.december ? sim.getMailroomSummary(game.state) : null),
  dispatch: {
    newGame: (seed?: number) => ctx.newGame(seed),
    investigate: (id: string) => ctx.act((s) => sim.investigate(s, id), { kind: 'mail' }),
    decide: (id: string, d: Decision) => ctx.act((s) => sim.decide(s, id, d), { kind: 'mail' }),
    rushGifts: (n: number) => ctx.act((s) => sim.rushGifts(s, n), { kind: 'mail' }),
    lockManifest: () => ctx.act((s) => sim.lockManifest(s).state, { kind: 'lock' }),
    simulateNight: (skill = 0.5) => skipNight(skill),
    applyNightResult: (r: NightResult) => ctx.act((s) => sim.applyNightResult(s, r), { kind: 'night' }),
    startNextYear: () => ctx.act((s) => sim.openTownYear(sim.startNextYear(s)), { kind: 'year' }),
    finishCampaign: () => ctx.finishCampaign(),
  },
  /** The bot plays the town up to month `m` (0 = January). */
  autoplay: (m = 1) => setState(playToMonth(ensure(), m)),
  /** The live play layer: auto, rate, trouble(kind), pos... */
  town: () => town,
  goto(phase: string) {
    const seed = seedArg();
    finalSeen = false;
    const fresh = () => sim.newTownGame(seed);
    const from = () => (game.state && game.state.phase !== 'gameover' && game.state.phase !== 'victory' ? game.state : fresh());
    switch (phase) {
      case 'title':
        ctx.goTitle();
        return 'title';
      case 'badges':
        overlay('badges');
        return 'badges';
      case 'planning':
        return setState(q.has('month') ? playToMonth(fresh(), Number(q.get('month'))) : fresh());
      case 'mailroom':
        return setState(playUntil(from(), (x) => x.phase === 'mailroom'));
      case 'night':
      case 'briefing':
        return setState(playUntil(from(), (x) => x.phase === 'night'));
      case 'reckoning':
        return setState(playUntil(from(), (x) => x.phase === 'reckoning'));
      case 'nextyear':
        return setState(playUntil(playUntil(from(), (x) => x.phase === 'reckoning'), (x) => x.phase === 'planning'));
      case 'gameover':
        finalSeen = true;
        return setState(forceGameOver(seed));
      case 'final': {
        const v = forceVictory(seed);
        return v ? setState(v) : 'none';
      }
      case 'victory': {
        const v = forceVictory(seed);
        finalSeen = true;
        return v ? setState(v) : 'none';
      }
    }
    return 'unknown phase';
  },
  flyNight: (opts?: { auto?: boolean }) => flyNight(opts),
  skipNight: () => skipNight(),
  save: () => (game.state ? sim.saveGame(game.state) : null),
  load: () => game.load(),
  overlay,
  title: () => ctx.goTitle(),
  /** North Pole backdrop: last frame's draw calls, triangles, elves, fps and quality. */
  sceneStats: () => scene?.stats?.() ?? null,
  stage: () => scene?.kit.stage ?? null,
};
window.__game = api;

// ------------------------------------------------------------------ boot
async function boot() {
  const skip = q.get('skipTitle') === '1';
  if (q.has('seed') && skip) {
    game.newGame(Number(q.get('seed')) >>> 0);
  } else if (skip) {
    if (!game.load()) game.newGame(randomSeed());
  } else {
    pushView(peekSave() ?? NOBODY);
  }
  route();
  if (q.has('goto')) api.goto(q.get('goto')!);
  performance.mark('boot:view');
  if (scene && q.get('warm') !== '0') {
    try {
      await rehearse(scene, (k) => loading(0.6 + 0.4 * k));
    } catch (e) {
      // only costs a hitch later, but the scene waits for a rehearsal before it draws
      console.error('Rehearsal failed', e);
      await scene.rehearse(new Group()).catch(() => {});
    }
  }
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      window.__ready = true;
      performance.mark('boot:ready');
      const splash = document.getElementById('splash');
      splash?.classList.add('out');
      setTimeout(() => splash?.remove(), 400);
      // the Night's models come in quietly while he plays the town
      setTimeout(() => void loadModels(NIGHT_MODELS).catch(() => {}), 4000);
    }),
  );
}
void boot();
