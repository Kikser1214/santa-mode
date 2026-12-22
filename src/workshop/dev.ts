/**
 * Dev page for the North Pole scene (workshop.html). `?view=empty|early|mid|late|strike|party|raid|december`
 * picks a preset; buttons switch live (so construction pops and crowd moves can be watched);
 * the corner shows draw calls from the stage. Fake side panels (`&panels=1`) show where the UI sits.
 */
import { loadModels } from '../models';
import { TOWN_MODELS } from '../models/sets';
import { createWorkshopScene, type WorkshopView } from './index';
import type { Quality } from '../render';

const ALL = (level: 1 | 2 | 3, active = true): WorkshopView['buildings'] =>
  (['workshop', 'mailroom', 'stable', 'lab', 'backroom', 'barracks', 'lounge', 'vault'] as const).map((kind) => ({ kind, level, active }));

const PRESETS: Record<string, WorkshopView> = {
  empty: { buildings: [], elves: {}, reindeer: 0, month: 0, mood: 'normal', spirit: 0.3, heat: 0 },
  early: {
    buildings: [
      { kind: 'workshop', level: 1, active: true },
      { kind: 'mailroom', level: 1, active: true },
      { kind: 'barracks', level: 1, active: true },
    ],
    elves: { crafter: 5, snitch: 1, quant: 1 },
    reindeer: 2,
    month: 1,
    mood: 'normal',
    spirit: 0.55,
    heat: 0.05,
  },
  mid: {
    buildings: [
      { kind: 'workshop', level: 2, active: true },
      { kind: 'mailroom', level: 2, active: true },
      { kind: 'barracks', level: 2, active: true },
      { kind: 'stable', level: 1, active: true },
      { kind: 'lounge', level: 1, active: true },
      { kind: 'lab', level: 1, active: false },
    ],
    elves: { crafter: 12, snitch: 3, quant: 3, handler: 2, accountant: 1 },
    reindeer: 5,
    month: 5,
    mood: 'normal',
    spirit: 0.6,
    heat: 0.3,
  },
  late: {
    buildings: ALL(3).map((b) => (b.kind === 'backroom' ? { ...b, level: 2 as const } : b)),
    elves: { crafter: 40, snitch: 8, quant: 6, handler: 5, fixer: 4, accountant: 3 },
    reindeer: 9,
    month: 9,
    mood: 'normal',
    spirit: 0.8,
    heat: 0.45,
  },
  strike: {
    buildings: ALL(2),
    elves: { crafter: 22, snitch: 4, quant: 3, handler: 3, fixer: 2, accountant: 2 },
    reindeer: 6,
    month: 7,
    mood: 'strike',
    spirit: 0.25,
    heat: 0.2,
  },
  party: {
    buildings: ALL(2),
    elves: { crafter: 18, snitch: 4, quant: 3, handler: 3, fixer: 2, accountant: 2 },
    reindeer: 6,
    month: 6,
    mood: 'party',
    spirit: 0.9,
    heat: 0.1,
  },
  raid: {
    buildings: ALL(3),
    elves: { crafter: 26, snitch: 5, quant: 4, handler: 3, fixer: 5, accountant: 3 },
    reindeer: 7,
    month: 8,
    mood: 'raid',
    spirit: 0.2,
    heat: 0.92,
    badSanta: true,
  },
  december: {
    buildings: ALL(3),
    elves: { crafter: 34, snitch: 7, quant: 5, handler: 5, fixer: 3, accountant: 3 },
    reindeer: 9,
    month: 11,
    mood: 'normal',
    spirit: 0.85,
    heat: 0.35,
  },
};

const q = new URLSearchParams(location.search);
const app = document.getElementById('app')!;
await loadModels(TOWN_MODELS);
const scene = createWorkshopScene(app, { quality: (q.get('quality') as Quality) ?? undefined });
let current = q.get('view') ?? 'mid';
scene.setView(PRESETS[current] ?? PRESETS.mid);
if (q.get('focus')) scene.focus(q.get('focus') as never);

// ---- UI
const css = document.createElement('style');
css.textContent = `
.wsdev{position:fixed;z-index:5;font:12px/1.3 ui-monospace,Consolas,monospace;color:#cfe0ff}
.wsdev.bar{left:50%;bottom:12px;transform:translateX(-50%);display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.wsdev.bar button{background:rgba(11,20,48,.85);color:#ffe2a3;border:1px solid rgba(242,180,65,.5);border-radius:6px;padding:5px 10px;font:inherit;cursor:pointer}
.wsdev.bar button.on{background:#f2b441;color:#0b1430}
.wsdev.stats{left:8px;bottom:8px;background:rgba(0,0,0,.45);padding:4px 8px;border-radius:4px;white-space:pre}
.wsdev.pick{right:8px;top:8px;background:rgba(0,0,0,.45);padding:4px 8px;border-radius:4px}
.wsdev.panel{top:0;bottom:0;width:33.3%;background:rgba(11,20,48,.55);border:1px dashed rgba(242,180,65,.35);pointer-events:none;z-index:2}
`;
document.head.appendChild(css);
const bar = document.createElement('div');
bar.className = 'wsdev bar';
document.body.appendChild(bar);
const buttons: HTMLButtonElement[] = [];
for (const name of Object.keys(PRESETS)) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => {
    current = name;
    scene.setView(PRESETS[name]);
    buttons.forEach((x) => x.classList.toggle('on', x.textContent === name));
    const u = new URL(location.href);
    u.searchParams.set('view', name);
    history.replaceState(null, '', u);
  };
  if (name === current) b.classList.add('on');
  buttons.push(b);
  bar.appendChild(b);
}
const pause = document.createElement('button');
pause.textContent = 'pause';
let paused = false;
pause.onclick = () => {
  paused = !paused;
  scene.setPaused(paused);
  pause.classList.toggle('on', paused);
};
bar.appendChild(pause);
const overview = document.createElement('button');
overview.textContent = 'overview';
overview.onclick = () => scene.focus(null);
bar.appendChild(overview);

if (q.get('panels')) {
  for (const side of ['left', 'right']) {
    const p = document.createElement('div');
    p.className = 'wsdev panel';
    p.style[side as 'left'] = '0';
    document.body.appendChild(p);
  }
}

const pickOut = document.createElement('div');
pickOut.className = 'wsdev pick';
pickOut.textContent = 'click a building';
document.body.appendChild(pickOut);
scene.onPick((k) => {
  pickOut.textContent = `picked: ${k ?? 'ground'}`;
  scene.focus(k);
});

const stats = document.createElement('div');
stats.className = 'wsdev stats';
document.body.appendChild(stats);
setInterval(() => {
  const s = scene.stats?.();
  if (s) stats.textContent = `${current} · ${s.calls} draw calls · ${(s.triangles / 1000).toFixed(0)}k tris · ${s.elves} elves · ${s.fps.toFixed(0)} fps · ${s.quality}`;
}, 400);

(window as unknown as { __workshop: unknown }).__workshop = { scene, PRESETS };
let frames = 0;
const ready = () => {
  if (++frames > 20) (window as unknown as { __ready: boolean }).__ready = true;
  else requestAnimationFrame(ready);
};
requestAnimationFrame(ready);
