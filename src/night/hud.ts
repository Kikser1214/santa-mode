/**
 * The Night's DOM HUD. Four things stay on screen: time, gifts left, hearts, magic. Everything else
 * (one prompt, the next house's name, a warning, a score pop) appears only while it matters.
 */
import * as THREE from 'three';
import type { Prompt } from './coach';
import { clamp, fmtTime } from './util';

const CSS = /* css */ `
.snh { position:absolute; inset:0; pointer-events:none; font-family:"Trebuchet MS","Segoe UI",system-ui,sans-serif; color:#eef4fb; user-select:none; -webkit-user-select:none; overflow:hidden; touch-action:none; --pad:clamp(12px,2.2vmin,22px); }
.snh * { box-sizing:border-box; }
.snh svg { display:block; }
.snh-ink { text-shadow:0 2px 6px rgba(5,10,28,.85), 0 0 2px rgba(5,10,28,.9); }

.snh-clock { position:absolute; top:var(--pad); left:50%; transform:translateX(-50%); text-align:center; }
.snh-clock b { display:block; font-size:clamp(28px,5.4vmin,42px); letter-spacing:1px; color:#fff; font-variant-numeric:tabular-nums; line-height:1; }
.snh-dawn { width:clamp(120px,24vmin,190px); height:6px; margin:9px auto 0; border-radius:4px; background:linear-gradient(90deg,#26347a,#5a4f9f 45%,#d0707f 78%,#ffc46b); position:relative; box-shadow:0 1px 6px rgba(5,10,28,.6); }
.snh-dawn i { position:absolute; top:50%; width:16px; height:16px; margin:-8px 0 0 -8px; border-radius:50%; background:radial-gradient(circle at 40% 40%,#fff,#ffe2a4 45%,#ffb13d); box-shadow:0 0 12px #ffc46b; }
.snh-clock.low b { display:inline-block; padding:4px 14px 5px; border-radius:12px; background:#c2182b; text-shadow:none; animation:snh-beat .5s infinite alternate; }
@keyframes snh-beat { to { transform:scale(1.08); } }

.snh-gifts { position:absolute; top:var(--pad); left:var(--pad); display:flex; align-items:center; gap:10px; }
.snh-gifts svg { width:clamp(30px,5.6vmin,42px); height:auto; filter:drop-shadow(0 2px 5px rgba(5,10,28,.7)); }
.snh-gifts b { font-size:clamp(28px,5.4vmin,42px); line-height:1; color:#fff; font-variant-numeric:tabular-nums; }
.snh-gifts small { font-size:15px; opacity:.85; align-self:flex-end; margin-bottom:3px; }
.snh-gifts.bump svg { animation:snh-bump .45s; }
@keyframes snh-bump { 30% { transform:scale(1.35) rotate(-8deg); } }
.snh-combo { position:absolute; top:calc(var(--pad) + clamp(40px,7.4vmin,56px)); left:var(--pad); font-size:clamp(18px,3.2vmin,24px); font-weight:bold; color:#ffd36b; opacity:0; transform:translateX(-14px); transition:opacity .25s, transform .25s; }
.snh-combo.on { opacity:1; transform:none; }
.snh-combo.bump { animation:snh-bump2 .4s; }
@keyframes snh-bump2 { 30% { transform:scale(1.35); } }

.snh-hearts { position:absolute; top:var(--pad); right:var(--pad); display:flex; gap:6px; }
.snh-hearts svg { width:clamp(22px,4vmin,30px); height:auto; filter:drop-shadow(0 2px 4px rgba(5,10,28,.7)); }
.snh-hearts .off { opacity:.28; filter:grayscale(1); }
.snh-hearts.many svg { width:clamp(17px,2.9vmin,22px); }
.snh-hearts.bump { animation:snh-shake .4s; }
@keyframes snh-shake { 20% { transform:translateX(-7px); } 50% { transform:translateX(6px); } 80% { transform:translateX(-3px); } }
.snh-coal { position:absolute; top:calc(var(--pad) + clamp(32px,5.4vmin,42px)); right:var(--pad); display:flex; align-items:center; gap:7px; font-size:20px; font-weight:bold; opacity:0; transition:opacity .4s; }
.snh-coal small { font-size:15px; }
.snh-coal.out { color:#ff8a78; }
.snh-coal i { font-style:normal; }
@media (max-width:600px) { .snh-coal i { display:none; } }
.snh-coal.on { opacity:.95; }
.snh-coal svg { width:20px; height:20px; }

.snh-magic { position:absolute; left:50%; bottom:var(--pad); transform:translateX(-50%); display:flex; align-items:center; gap:9px; }
.snh-magic svg { width:22px; height:22px; filter:drop-shadow(0 0 6px #3df2ff); }
.snh-magic div { width:clamp(150px,30vmin,250px); height:11px; border-radius:6px; background:rgba(8,14,38,.62); box-shadow:inset 0 0 0 1px rgba(190,220,255,.22); overflow:hidden; }
.snh-magic i { display:block; height:100%; border-radius:6px; background:linear-gradient(90deg,#3df2ff,#a98bff); box-shadow:0 0 12px #3df2ff; transition:width .15s; }
.snh-magic.use div { box-shadow:0 0 16px rgba(61,242,255,.7), inset 0 0 0 1px #9ff6ff; }
.snh-magic.empty { opacity:.5; }

.snh-prompt { position:absolute; left:50%; top:clamp(66px,17%,190px); transform:translateX(-50%) translateY(8px); text-align:center; opacity:0; transition:opacity .18s, transform .18s; white-space:nowrap; }
.snh-prompt.on { opacity:1; transform:translateX(-50%); }
/* saucers come from above: words about them go below the sleigh, not on top of what you have to hit */
.snh-prompt.bad, .snh-prompt.alien { top:auto; bottom:clamp(96px,21%,176px); }
.snh-prompt .line { display:inline-flex; align-items:center; gap:12px; font-size:clamp(22px,4.6vmin,34px); font-weight:bold; padding:9px 20px; border-radius:14px; background:rgba(8,14,38,.72); border:2px solid currentColor; }
.snh-prompt .line span { color:#fff; }
.snh-prompt kbd { text-shadow:none; font:inherit; font-size:.82em; background:#fff; color:#0b1430; border-radius:8px; padding:2px 12px 3px; box-shadow:0 4px 0 #9fb0cf; }
.snh-prompt small { display:block; margin-top:8px; font-size:16px; color:#dfe9f5; }
.snh-prompt.gold { color:#f2b441; } .snh-prompt.good { color:#35e07a; } .snh-prompt.bad { color:#ff7a4a; } .snh-prompt.info { color:#3df2ff; } .snh-prompt.alien { color:#7dff5a; }
.snh-prompt.good.on kbd, .snh-prompt.bad.on kbd { animation:snh-press .5s infinite; }
@keyframes snh-press { 50% { transform:translateY(4px); box-shadow:0 0 0 #9fb0cf; } }
.snh-prompt .meter { height:6px; margin:8px auto 0; width:min(240px,60vw); background:rgba(255,255,255,.18); border-radius:3px; overflow:hidden; }
.snh-prompt .meter i { display:block; height:100%; background:currentColor; }

.snh-tag { position:absolute; left:0; top:0; will-change:transform; text-align:center; white-space:nowrap; font-weight:bold; }
.snh-tag > div { transform:translate(-50%,-100%); }
.snh-tag .who { font-size:16px; color:#ffd98c; }
.snh-tag .far { margin-top:2px; font-size:15px; color:#eef4fb; opacity:.9; font-variant-numeric:tabular-nums; }
.snh-tag.coal .who { color:#ff9a6e; }
.snh-tag.go .who { display:inline-block; font-size:24px; color:#06250f; background:#35e07a; padding:2px 14px; border-radius:10px; box-shadow:0 0 22px rgba(53,224,122,.8); text-shadow:none; }
.snh-tag .arrow { width:0; height:0; margin:0 auto 4px; border-left:12px solid transparent; border-right:12px solid transparent; border-bottom:21px solid #f2b441; filter:drop-shadow(0 0 5px #f2b441); }

.snh-foe { position:absolute; left:0; top:0; will-change:transform; }
.snh-foe > div { width:64px; height:64px; margin:-32px 0 0 -32px; border:3px solid #ff7a4a; border-radius:50%; box-shadow:0 0 14px rgba(255,122,74,.8), inset 0 0 14px rgba(255,122,74,.4); animation:snh-foe .7s infinite alternate; }
@keyframes snh-foe { to { transform:scale(.8); } }
/* nothing to throw at him right now. Never green: green means drop */
.snh-foe.idle > div { border:3px dashed #c3ccdd; box-shadow:none; animation:none; opacity:.6; }

.snh-pop { position:absolute; left:0; top:0; text-align:center; white-space:nowrap; font-weight:bold; will-change:transform; }
.snh-pop > div { transform:translate(-50%,-50%); animation:snh-pop 1.5s forwards cubic-bezier(.2,1.4,.4,1); }
.snh-pop b { display:block; font-size:clamp(30px,6.4vmin,50px); line-height:1; letter-spacing:1px; }
.snh-pop i { display:block; margin-top:5px; font-style:normal; font-size:clamp(20px,3.8vmin,28px); color:#fff; }
.snh-pop.good b { color:#5dffa0; } .snh-pop.gold b { color:#ffd45e; text-shadow:0 0 24px rgba(255,190,70,.9), 0 2px 6px rgba(5,10,28,.9); } .snh-pop.bad b { color:#ff6a74; } .snh-pop.soft b { font-size:clamp(20px,3.8vmin,27px); color:#cfe0f5; } .snh-pop.alien b { color:#9dff7a; }
@keyframes snh-pop { 0% { opacity:0; transform:translate(-50%,-10%) scale(.4); } 16% { opacity:1; transform:translate(-50%,-50%) scale(1.12); } 26% { transform:translate(-50%,-55%) scale(1); } 72% { opacity:1; } 100% { opacity:0; transform:translate(-50%,-150%) scale(.95); } }

.snh-sub { position:absolute; bottom:calc(var(--pad) + 34px); left:50%; transform:translateX(-50%); max-width:min(74%,680px); text-align:center; font-size:clamp(16px,2.8vmin,20px); color:#fff; opacity:0; transition:opacity .25s; }
.snh-sub em { color:#f2b441; font-style:normal; font-weight:bold; margin-right:8px; }
.snh-sub.on { opacity:1; }

.snh-title { position:absolute; top:27%; left:50%; transform:translate(-50%,-50%); text-align:center; white-space:nowrap; opacity:0; transition:opacity .35s; }
.snh-title.on { opacity:1; }
.snh-title h1 { margin:0; font-size:clamp(34px,9vmin,72px); letter-spacing:2px; color:#fff; text-shadow:0 0 34px rgba(242,180,65,.75), 0 4px 0 #c2182b, 0 6px 14px rgba(5,10,28,.7); }
.snh-title.dawn h1 { color:#ffd38a; text-shadow:0 0 30px rgba(255,196,107,.8), 0 4px 12px rgba(5,10,28,.7); }
.snh-title p { margin:10px 0 0; font-size:clamp(17px,3.2vmin,24px); }

.snh-cross { display:none; position:absolute; left:50%; top:50%; width:22px; height:22px; margin:-11px 0 0 -11px; border:2px solid rgba(255,255,255,.5); border-radius:50%; }
.snh.fp .snh-cross { display:block; }
.snh-flash, .snh-vig, .snh-slow { position:absolute; inset:0; opacity:0; }
.snh-flash { background:radial-gradient(ellipse at center, transparent 40%, rgba(255,77,90,.55)); }
.snh-vig { background:radial-gradient(ellipse at center, transparent 55%, rgba(61,242,255,.2)); transition:opacity .3s; }
.snh-slow { background:radial-gradient(ellipse at center, transparent 52%, rgba(169,139,255,.26)); transition:opacity .25s; }

.snh-touch { display:none; }
.snh.touch .snh-touch { display:block; }
.snh-btn { position:absolute; display:flex; flex-direction:column; align-items:center; justify-content:center; border-radius:50%; pointer-events:auto; touch-action:none; font-weight:bold; color:#fff; background:rgba(12,20,52,.6); border:3px solid rgba(223,233,245,.5); transition:transform .08s, background .15s, border-color .15s; }
.snh-btn.down { transform:scale(.9); }
.snh-btn svg { width:42%; height:auto; }
.snh-btn span { font-size:14px; margin-top:3px; }
.snh-act { right:calc(var(--pad) + 6px); bottom:calc(var(--pad) + 6px); width:112px; height:112px; }
.snh-act.drop { background:rgba(24,150,78,.88); border-color:#7dffb0; box-shadow:0 0 30px rgba(53,224,122,.75); }
.snh-act.coal { background:rgba(178,62,24,.88); border-color:#ffb08a; box-shadow:0 0 30px rgba(255,110,60,.7); }
.snh-boost { right:calc(var(--pad) + 132px); bottom:calc(var(--pad) + 2px); width:78px; height:78px; border-color:rgba(61,242,255,.6); }
.snh-boost.down { background:rgba(24,120,150,.85); }
.snh-pausebtn { top:calc(var(--pad) + clamp(62px,10vmin,76px)); right:var(--pad); width:44px; height:44px; border-width:2px; }
.snh-stick { position:absolute; left:0; top:0; width:124px; height:124px; margin:-62px 0 0 -62px; border-radius:50%; border:4px solid rgba(255,255,255,.75); background:rgba(11,16,40,.42); opacity:.8; }
.snh-stick.held { opacity:1; }
.snh-stick:not(.held) { left:calc(var(--pad) + 74px); top:auto; bottom:calc(var(--pad) + 8px); margin-bottom:0; }
.snh-stick i { position:absolute; left:50%; top:50%; width:52px; height:52px; margin:-26px 0 0 -26px; box-sizing:border-box; border:4px solid #0b1028; border-radius:50%; background:#ffd257; box-shadow:0 4px 0 rgba(5,9,22,.5); }
.snh.touch .snh-magic { left:auto; right:calc(var(--pad) + 6px); bottom:calc(var(--pad) + 128px); transform:none; }
.snh.touch .snh-magic div { width:clamp(110px,20vw,170px); }
.snh.touch .snh-sub { bottom:calc(var(--pad) + 34px); max-width:42%; }
@media (orientation:portrait) { .snh.touch .snh-sub { top:84px; bottom:auto; width:64%; max-width:64%; } }
.snh.talk .snh-sub { opacity:0; }

.snh-pause { position:absolute; inset:0; background:rgba(8,14,38,.74); display:none; align-items:center; justify-content:center; pointer-events:auto; overflow:auto; }
.snh-pause.on { display:flex; }
.snh-pause .box { padding:24px 30px; text-align:center; width:min(420px,92vw); background:linear-gradient(180deg,rgba(26,37,80,.96),rgba(11,20,48,.97)); border:1px solid rgba(242,180,65,.35); border-radius:16px; }
.snh-pause h2 { margin:0 0 14px; font-size:26px; color:#f2b441; }
.snh-pause button { display:block; width:100%; margin:8px 0; padding:11px; font:inherit; font-size:16px; color:#eef4fb; background:rgba(223,233,245,.08); border:1px solid rgba(223,233,245,.25); border-radius:10px; cursor:pointer; }
.snh-pause button:hover { background:rgba(242,180,65,.2); border-color:#f2b441; }
.snh-pause button.go { background:#c2182b; border-color:#ff7a86; font-weight:bold; font-size:19px; }
.snh-pause button.quit { color:#ff8a93; border-color:rgba(255,77,90,.5); }
.snh-pause p { margin:14px 0 0; font-size:14px; line-height:1.55; color:#c3d2ea; }
.snh-pause p b { color:#fff; }
.snh-fade { position:absolute; inset:0; background:#0b1430; opacity:0; transition:opacity .6s; }
.snh-debug { position:absolute; left:50%; bottom:2px; transform:translateX(-50%); font:12px monospace; color:#9fb8ff; opacity:.8; white-space:nowrap; }
`;

const SVG = {
  gift: '<svg viewBox="0 0 40 40"><rect x="4" y="15" width="32" height="21" rx="3" fill="#c2182b"/><rect x="2" y="10" width="36" height="8" rx="3" fill="#e0283d"/><rect x="17" y="10" width="6" height="26" fill="#ffd36b"/><path d="M20 10C14 10 9 8 10 4.500 11 1 18 3 20 10 22 3 29 1 30 4.500 31 8 26 10 20 10Z" fill="none" stroke="#ffd36b" stroke-width="3" stroke-linejoin="round"/></svg>',
  heart: '<svg viewBox="0 0 32 29"><path d="M16 28C6 21 1 15 1 9 1 4 5 1 9 1c3 0 5.500 1.500 7 4 1.500-2.500 4-4 7-4 4 0 8 3 8 8 0 6-5 12-15 19Z" fill="#ff4d5a"/><path d="M8 5c-2 .5-3.500 2-3.500 4.500" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" opacity=".8"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 1l2.600 8.400L23 12l-8.400 2.600L12 23l-2.600-8.400L1 12l8.400-2.600Z" fill="#7df6ff"/></svg>',
  coal: '<svg viewBox="0 0 24 24"><path d="M5 7l6-4 8 3 3 7-5 8-10 0-5-7Z" fill="#2a2a34" stroke="#ff7a4a" stroke-width="2" stroke-linejoin="round"/><path d="M8 9l4-2 4 3" fill="none" stroke="#ff9a6e" stroke-width="1.600"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M14 1L4 14h6l-1 9 11-14h-7Z" fill="#7df6ff"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="5" height="16" rx="1.500" fill="#fff"/><rect x="14" y="4" width="5" height="16" rx="1.500" fill="#fff"/></svg>',
};

/** What the action button does this moment. */
export type Act = 'drop' | 'coal' | null;

export interface HudView {
  timeLeft: number;
  dawn: number;
  magic: number;
  magicMax: number;
  hearts: number;
  heartsMax: number;
  /** Lumps left, or -1 while nothing out there needs coal. */
  coal: number;
  boosting: boolean;
  slow: boolean;
  left: number;
  combo: number;
  prompt: Prompt | null;
  beam: number;
  beamHelp: string;
  lit: number;
  storm: boolean;
  /** Key presses do not arrive: the page needs a click first. */
  deaf: boolean;
  view: string;
  act: Act;
  ready: boolean;
  /** Finger stick, container pixels. */
  stick: { x0: number; y0: number; x: number; y: number } | null;
}

export type PopKind = 'good' | 'gold' | 'bad' | 'soft' | 'alien';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html?: string) {
  const e = document.createElement(tag);
  e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** Restart a one-shot CSS animation class. */
function bump(e: HTMLElement) {
  e.classList.remove('bump');
  void e.offsetWidth;
  e.classList.add('bump');
}

export interface HudActions {
  resume(): void;
  pause(): void;
  quit(): void;
  toggleInvert(): boolean;
  isInverted(): boolean;
  toggleView(): void;
}

export class Hud {
  readonly root: HTMLDivElement;
  readonly actionBtn: HTMLElement;
  readonly boostBtn: HTMLElement;
  readonly debug: HTMLElement;
  private style: HTMLStyleElement;
  private clock: HTMLElement;
  private clockT: HTMLElement;
  private dawnI: HTMLElement;
  private gifts: HTMLElement;
  private giftsN: HTMLElement;
  private comboEl: HTMLElement;
  private hearts: HTMLElement;
  private coalEl: HTMLElement;
  private magicEl: HTMLElement;
  private magicBar: HTMLElement;
  private promptEl: HTMLElement;
  private tag: HTMLElement;
  private tagWho: HTMLElement;
  private tagFar: HTMLElement;
  private tagArrow: HTMLElement;
  private foe: HTMLElement;
  private pops: { el: HTMLElement; pos: THREE.Vector3 | null; t: number }[] = [];
  private popRoot: HTMLElement;
  private sub: HTMLElement;
  private title: HTMLElement;
  private flash: HTMLElement;
  private vig: HTMLElement;
  private slowEl: HTMLElement;
  private pauseEl: HTMLElement;
  private invertBtn: HTMLElement;
  private fade: HTMLElement;
  private stick: HTMLElement;
  private subTimer = 0;
  private textTimer = 0;
  private titleTimer = 0;
  private flashV = 0;
  private last = { left: -1, combo: 0, hearts: '', coal: -2, prompt: '', act: '', who: '', far: '' };
  private v3 = new THREE.Vector3();
  private dir = new THREE.Vector3();

  constructor(container: HTMLElement, private actions: HudActions) {
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.appendChild(this.style);
    const r = (this.root = document.createElement('div'));
    r.className = 'snh';
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    container.appendChild(r);

    this.vig = el('div', 'snh-vig', r);
    this.slowEl = el('div', 'snh-slow', r);
    this.flash = el('div', 'snh-flash', r);
    this.foe = el('div', 'snh-foe', r, '<div></div>');
    this.tag = el('div', 'snh-tag', r);
    const tagIn = el('div', 'snh-ink', this.tag);
    this.tagArrow = el('div', 'arrow', tagIn);
    this.tagWho = el('div', 'who', tagIn);
    this.tagFar = el('div', 'far', tagIn);
    el('div', 'snh-cross', r);

    this.clock = el('div', 'snh-clock', r);
    this.clockT = el('b', 'snh-ink', this.clock, '0:00');
    this.dawnI = el('i', '', el('div', 'snh-dawn', this.clock));
    this.gifts = el('div', 'snh-gifts snh-ink', r, SVG.gift);
    this.giftsN = el('b', '', this.gifts, '0');
    el('small', '', this.gifts, 'left');
    this.comboEl = el('div', 'snh-combo snh-ink', r);
    this.hearts = el('div', 'snh-hearts', r);
    this.coalEl = el('div', 'snh-coal snh-ink', r);
    this.magicEl = el('div', 'snh-magic', r, SVG.star);
    this.magicBar = el('i', '', el('div', '', this.magicEl));

    this.sub = el('div', 'snh-sub snh-ink', r);
    this.promptEl = el('div', 'snh-prompt', r);
    this.popRoot = el('div', '', r);
    this.title = el('div', 'snh-title', r);

    const touch = el('div', 'snh-touch', r);
    this.stick = el('div', 'snh-stick', touch, '<i></i>');
    this.boostBtn = el('div', 'snh-btn snh-boost', touch, `${SVG.bolt}<span>BOOST</span>`);
    this.actionBtn = el('div', 'snh-btn snh-act', touch, `${SVG.gift}<span>DROP</span>`);
    const pb = el('div', 'snh-btn snh-pausebtn', touch, SVG.pause);
    pb.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      actions.pause();
    });

    this.fade = el('div', 'snh-fade', r);
    this.debug = el('div', 'snh-debug', r);

    this.pauseEl = el('div', 'snh-pause', r);
    const box = el('div', 'box', this.pauseEl, '<h2>Paused</h2>');
    const button = (cls: string, label: string, fn: () => void) => {
      const b = el('button', cls, box, label);
      b.addEventListener('click', fn);
      return b;
    };
    button('go', 'Keep flying', () => actions.resume());
    button('', 'Switch camera', () => actions.toggleView());
    this.invertBtn = button('', '', () => {
      actions.toggleInvert();
      this.labelInvert();
    });
    button('quit', 'Abandon the Night', () => actions.quit());
    el('p', '', box, '<b>A D</b> or <b>← →</b> steer · <b>Space</b> drop and throw · <b>Shift</b> boost<br>Also: <b>W S</b> height · <b>Q</b> slow time · <b>F</b> coal · <b>E C</b> speed · <b>V</b> camera');
    this.labelInvert();
  }

  private labelInvert() {
    this.invertBtn.textContent = `Invert up and down: ${this.actions.isInverted() ? 'on' : 'off'}`;
  }

  setTouch(on: boolean) {
    this.root.classList.toggle('touch', on);
  }
  setPaused(on: boolean) {
    this.pauseEl.classList.toggle('on', on);
    if (on) this.labelInvert();
  }
  /** Big words in the sky. `seconds` 0 keeps them until the next call. */
  showTitle(title: string, line = '', seconds = 0, dawn = false) {
    this.title.innerHTML = title ? `<h1>${esc(title)}</h1>${line ? `<p class="snh-ink">${esc(line)}</p>` : ''}` : '';
    this.title.classList.toggle('dawn', dawn);
    this.title.classList.toggle('on', !!title);
    this.titleTimer = seconds;
  }
  /** A word that pops up in the world (at `at`) or in the upper middle of the screen. */
  pop(text: string, line: string, kind: PopKind, at: THREE.Vector3 | null = null) {
    const e = el('div', `snh-pop ${kind}`, this.popRoot, `<div class="snh-ink"><b>${esc(text)}</b>${line ? `<i>${esc(line)}</i>` : ''}</div>`);
    // Two at most, and never two in the same spot.
    for (const p of this.pops) if (!p.pos === !at) p.t = 9;
    this.pops.push({ el: e, pos: at ? at.clone() : null, t: 0 });
  }
  bark(text: string) {
    this.sub.innerHTML = `<em>Santa</em>${esc(text)}`;
    this.sub.classList.add('on');
    this.subTimer = 2.6 + text.length * 0.03;
  }
  hurt() {
    this.flashV = 1;
    bump(this.hearts);
  }
  fadeOut() {
    this.fade.style.opacity = '1';
  }

  update(dt: number, v: HudView) {
    this.subTimer -= dt;
    if (this.subTimer <= 0) this.sub.classList.remove('on');
    if (this.titleTimer > 0 && (this.titleTimer -= dt) <= 0) this.title.classList.remove('on');
    this.flashV = Math.max(0, this.flashV - dt * 2.5);
    this.flash.style.opacity = String(this.flashV);
    this.vig.style.opacity = v.boosting ? '1' : '0';
    this.slowEl.style.opacity = v.slow ? '1' : '0';
    this.root.classList.toggle('fp', v.view === 'first');
    this.stick.classList.toggle('held', !!v.stick);
    if (v.stick) {
      this.stick.style.transform = `translate(${v.stick.x0}px, ${v.stick.y0}px)`;
      const dx = clamp(v.stick.x - v.stick.x0, -44, 44);
      const dy = clamp(v.stick.y - v.stick.y0, -44, 44);
      (this.stick.firstElementChild as HTMLElement).style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (this.stick.style.transform) {
      // back to its corner, where the next thumb finds it
      this.stick.style.transform = '';
      (this.stick.firstElementChild as HTMLElement).style.transform = '';
    }

    this.drawPrompt(v);
    const act = v.act ?? '';
    if (act !== this.last.act) {
      this.last.act = act;
      this.actionBtn.className = `snh-btn snh-act ${act}`;
      const coal = act === 'coal';
      this.actionBtn.innerHTML = `${coal ? SVG.coal : SVG.gift}<span>${coal ? 'THROW' : 'DROP'}</span>`;
    }

    this.textTimer -= dt;
    if (this.textTimer > 0) return;
    this.textTimer = 1 / 12;
    this.clockT.textContent = fmtTime(v.timeLeft);
    this.clock.classList.toggle('low', v.timeLeft < 30);
    this.dawnI.style.left = `${(v.dawn * 100).toFixed(1)}%`;
    this.magicBar.style.width = `${(100 * v.magic) / Math.max(1, v.magicMax)}%`;
    this.magicEl.classList.toggle('use', v.boosting || v.slow);
    this.magicEl.classList.toggle('empty', v.magic <= 0);
    if (v.left !== this.last.left) {
      if (this.last.left >= 0) bump(this.gifts);
      this.last.left = v.left;
      this.giftsN.textContent = String(v.left);
    }
    if (v.combo !== this.last.combo) {
      if (v.combo > this.last.combo && v.combo > 1) bump(this.comboEl);
      this.last.combo = v.combo;
      this.comboEl.classList.toggle('on', v.combo > 1);
      if (v.combo > 1) this.comboEl.textContent = `×${v.combo} combo`;
    }
    const hearts = `${v.hearts}/${v.heartsMax}`;
    if (hearts !== this.last.hearts) {
      this.last.hearts = hearts;
      this.hearts.classList.toggle('many', v.heartsMax > 5);
      this.hearts.innerHTML = Array.from({ length: v.heartsMax }, (_, i) => (i < v.hearts ? SVG.heart : SVG.heart.replace('<svg', '<svg class="off"'))).join('');
    }
    if (v.coal !== this.last.coal) {
      this.last.coal = v.coal;
      this.coalEl.classList.toggle('on', v.coal >= 0);
      this.coalEl.classList.toggle('out', v.coal === 0);
      if (v.coal >= 0) this.coalEl.innerHTML = v.coal ? `${SVG.coal}${v.coal} <small>coal</small>` : `${SVG.coal}<small>no coal<i>: dodge!</i></small>`;
    }
  }

  /** One slot for everything that asks for attention: danger first, then the lesson. */
  private drawPrompt(v: HudView) {
    let cls = '';
    let html = '';
    let meter = 0;
    const line = (inner: string) => `<div class="line snh-ink">${inner}</div>`;
    const lesson = v.prompt;
    if (v.deaf) {
      cls = 'gold';
      html = line('<kbd>Click</kbd><span>and your keys work again</span>');
    } else if (lesson && lesson.lesson !== 'steer' && lesson.lesson !== 'boost') {
      cls = lesson.tone;
      html = line(`<kbd>${lesson.key}</kbd><span>${lesson.text}</span>`);
    } else if (v.beam > 0.04) {
      cls = 'alien';
      html = `${line(`<span>${v.beamHelp}</span>`)}<div class="meter"><i></i></div>`;
      meter = v.beam;
    } else if (v.lit > 0.04) {
      cls = 'info';
      html = `${line('<span>Get out of the searchlight!</span>')}<div class="meter"><i></i></div>`;
      meter = v.lit;
    } else if (v.storm) {
      cls = 'info';
      html = line('<span>Storm wall: turn back</span>');
    } else if (lesson) {
      cls = lesson.tone;
      html = line(`${lesson.key ? `<kbd>${lesson.key}</kbd>` : ''}<span>${lesson.text}</span>`) + (lesson.sub ? `<small class="snh-ink">${lesson.sub}</small>` : '');
    }
    const key = cls + html;
    if (key !== this.last.prompt) {
      // Santa keeps quiet on small screens while the game is telling the player something.
      this.root.classList.toggle('talk', !!html && this.root.classList.contains('touch'));
      this.last.prompt = key;
      // Keep the old words while the box fades out.
      if (html) this.promptEl.innerHTML = html;
      this.promptEl.className = `snh-prompt ${cls || this.promptEl.className.replace(/snh-prompt|on/g, '').trim()}${html ? ' on' : ''}`;
    }
    if (html && meter) {
      const m = this.promptEl.querySelector('.meter i') as HTMLElement | null;
      if (m) m.style.width = `${Math.min(100, meter * 100)}%`;
    }
  }
  /** The words on screen right now (tests read it like a player would). */
  get promptText() {
    return this.promptEl.classList.contains('on') ? (this.promptEl.textContent ?? '') : '';
  }

  private project(p: THREE.Vector3, cam: THREE.PerspectiveCamera, w: number, h: number) {
    const behind = this.v3.copy(p).sub(cam.position).dot(cam.getWorldDirection(this.dir)) < 0.5;
    this.v3.copy(p).project(cam);
    let x = (this.v3.x * 0.5 + 0.5) * w;
    let y = (-this.v3.y * 0.5 + 0.5) * h;
    if (behind) {
      x = w - x;
      y = h - y;
    }
    return { x, y, behind };
  }

  /**
   * Things that sit on the world: the next house's name, a ring on the threat the action button
   * would hit, and score pops. Returns where the house is on screen, for tests.
   */
  world(
    dt: number, cam: THREE.PerspectiveCamera, w: number, h: number,
    house: { pos: THREE.Vector3; who: string; dist: number; coal: boolean; go: boolean } | null,
    foe: { pos: THREE.Vector3; ready: boolean } | null,
  ): { x: number; y: number; on: boolean } | null {
    let seen: { x: number; y: number; on: boolean } | null = null;
    if (house) {
      const p = this.project(house.pos, cam, w, h);
      const on = !p.behind && p.x > 0 && p.x < w && p.y > 0 && p.y < h;
      seen = { x: p.x, y: p.y, on };
      const fp = this.root.classList.contains('fp');
      // Third person has the gold arrow over the sleigh for this; the cockpit gets one at the edge.
      const show = on || fp;
      this.tag.style.display = show ? 'block' : 'none';
      if (show) {
        const mx = 90;
        const x = clamp(p.x, mx, w - mx);
        // upright phones have Santa's line under the clock
        const y = clamp(p.behind ? h * 0.5 : p.y, h > w && this.root.classList.contains('touch') ? 176 : 130, h - 90);
        this.tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        // The prompt wins over the name when they would sit on top of each other.
        const top = clamp(h * 0.17, 66, 190);
        const under = !!this.promptText && Math.abs(x - w / 2) < 210 && y > top - 8 && y < top + 130;
        this.tag.style.opacity = under ? '0' : '1';
        this.tagArrow.style.display = on ? 'none' : 'block';
        if (!on) this.tagArrow.style.transform = `rotate(${p.x < w / 2 ? -90 : 90}deg)`;
        const who = house.go ? 'DROP!' : house.who;
        const far = house.go ? '' : `${Math.round(house.dist / 5) * 5} m`;
        if (who !== this.last.who) this.tagWho.textContent = this.last.who = who;
        if (far !== this.last.far) this.tagFar.textContent = this.last.far = far;
        this.tag.classList.toggle('go', house.go);
        this.tag.classList.toggle('coal', house.coal);
      }
    } else this.tag.style.display = 'none';

    if (foe) {
      const p = this.project(foe.pos, cam, w, h);
      this.foe.style.display = 'block';
      this.foe.classList.toggle('idle', !foe.ready);
      this.foe.style.transform = `translate(${clamp(p.x, 40, w - 40).toFixed(1)}px, ${clamp(p.behind ? 0 : p.y, h < 500 ? 78 : 104, h - 40).toFixed(1)}px)`;
    } else this.foe.style.display = 'none';

    for (const p of this.pops) {
      p.t += dt;
      if (p.t > 1.5) {
        p.el.remove();
        continue;
      }
      let x = w / 2;
      let y = h * 0.34;
      if (p.pos) {
        const s = this.project(p.pos, cam, w, h);
        x = clamp(s.behind ? w / 2 : s.x, 130, w - 130);
        y = clamp(s.behind ? h * 0.72 : s.y, h * 0.42, h * 0.8);
      }
      p.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    this.pops = this.pops.filter((p) => p.t <= 1.5);
    return seen;
  }

  dispose() {
    this.root.remove();
    this.style.remove();
  }
}
