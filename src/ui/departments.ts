/** The department sheets of the planning screen, all rendered from the sim's lists. */
import { BUILDING_KINDS, ELF_ROLES, GIFT_CATEGORIES, type BuildingKind, type GiftCategory } from '../core/types';
import * as sim from '../sim';
import { BAL, BUILDING_LABELS, CATEGORY_LABELS, ROLE_LABELS, SLEIGH_LABELS, SLEIGH_UPGRADES, type ActionOption, type GameState } from '../sim';
import type { Sfx } from '../audio';
import type { Ctx } from './ctx';
import { CAT_COLORS, costChips, effectChips, fmt, glyph, h, signed } from './dom';

export type TabId = 'staff' | 'workshop' | 'buildings' | 'sleigh' | 'jobs' | 'forecast' | 'office';

export const TABS: { id: TabId; label: string; icon: string; title: string; blurb: string }[] = [
  { id: 'staff', label: 'Staff', icon: 'staff', title: 'Human Resources', blurb: 'Elves cost wages every month. Unhappy elves skim, then strike.' },
  { id: 'workshop', label: 'Lines', icon: 'workshop', title: 'Production', blurb: 'Crafters turn Bags into stock. You are guessing what December wants.' },
  { id: 'buildings', label: 'Estate', icon: 'buildings', title: 'Real Estate', blurb: 'Everything is level 1 until you pay for it not to be.' },
  { id: 'sleigh', label: 'Sleigh', icon: 'sleigh', title: 'Fleet & Reindeer', blurb: 'Slots decide how many promises fit. Upgrades decide if you keep them.' },
  { id: 'jobs', label: 'Jobs', icon: 'jobs', title: 'Side Contracts', blurb: 'Off-season work. The offers change every month. So do your morals.' },
  { id: 'forecast', label: 'Intel', icon: 'forecast', title: 'December Forecast', blurb: 'Nobody knows what the letters will say. Some people know less than others.' },
  { id: 'office', label: 'Office', icon: 'office', title: "Santa's Office", blurb: 'Damage control, discretion and the books.' },
];

const TAB_GROUPS: Record<TabId, string[]> = {
  staff: ['elves'],
  workshop: ['workshop'],
  buildings: ['buildings'],
  sleigh: ['sleigh'],
  jobs: ['jobs'],
  forecast: ['forecast'],
  office: ['other'],
};

function sfxFor(o: ActionOption): Sfx {
  switch (o.action.type) {
    case 'hire':
      return 'hire';
    case 'build':
    case 'upgradeSleigh':
      return 'build';
    case 'party':
      return 'bell';
    case 'fire':
      return 'deny';
    default:
      return 'click';
  }
}

export function doAction(ctx: Ctx, o: ActionOption, row?: HTMLElement) {
  if (!o.enabled) {
    ctx.sfx('deny');
    if (row) {
      row.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 220 });
    }
    ctx.toast(o.reason ?? 'Not available.', { tone: 'bad', head: o.label });
    return;
  }
  ctx.act((s) => sim.applyAction(s, o.action), { label: o.label, kind: 'action', sfx: sfxFor(o) });
}

export function actionRow(ctx: Ctx, o: ActionOption, opts: { kind?: 'dirty' | 'clean' | 'legit'; hotkey?: string } = {}) {
  const row = h(
    'button',
    {
      class: `act ${o.enabled ? '' : 'off'} ${opts.kind ?? ''}`,
      title: o.enabled ? o.description : o.reason ?? '',
      'aria-disabled': o.enabled ? undefined : 'true',
      'data-key': o.key,
    },
    h('div', { class: 'lbl' }, opts.kind ? h('span', { class: `tag ${opts.kind}` }, opts.kind.toUpperCase()) : null, o.label),
    h('div', { class: 'costs' }, costChips(o.cost)),
    h('div', { class: 'desc' }, o.description),
    o.effects.length ? h('div', { class: 'effects' }, effectChips(o.effects)) : null,
    !o.enabled && o.reason ? h('div', { class: 'why' }, glyph('lock'), o.reason) : null,
  );
  row.addEventListener('click', () => doAction(ctx, o, row));
  return row;
}

function section(title: string, right?: string | Node) {
  return h('div', { class: 'section-title' }, h('span', { class: 'caps' }, title), right ? h('span', { class: 'r' }, right) : null);
}

function meter(p: number, color: string, title?: string) {
  return h('div', { class: 'meter', title }, h('i', { style: `width:${Math.max(0, Math.min(100, p * 100))}%;background:${color}` }));
}

// ------------------------------------------------------------------ tabs

export interface TabCtx {
  ctx: Ctx;
  s: GameState;
  actions: ActionOption[];
  selectedBuilding: BuildingKind | null;
  selectBuilding(k: BuildingKind | null): void;
}

export function renderTab(id: TabId, t: TabCtx): HTMLElement[] {
  switch (id) {
    case 'staff':
      return staffTab(t);
    case 'workshop':
      return workshopTab(t);
    case 'buildings':
      return buildingsTab(t);
    case 'sleigh':
      return sleighTab(t);
    case 'jobs':
      return jobsTab(t);
    case 'forecast':
      return forecastTab(t);
    case 'office':
      return officeTab(t);
  }
}

function groupRows(t: TabCtx, groups: string[], filter?: (o: ActionOption) => boolean) {
  return t.actions.filter((o) => groups.includes(o.group) && (!filter || filter(o))).map((o) => actionRow(t.ctx, o));
}

function staffTab(t: TabCtx) {
  const { s, ctx } = t;
  const st = sim.getStatus(s);
  const find = (type: string, role: string) => t.actions.find((o) => o.action.type === type && (o.action as { role?: string }).role === role);
  const rows = ELF_ROLES.map((role) => {
    const hire = find('hire', role);
    const fire = find('fire', role);
    const wage = hire?.effects.find((e) => /wage/i.test(e.text));
    const mini = (o: ActionOption | undefined, label: string, cls: string) => {
      if (!o) return null;
      const b = h('button', { class: `mini ${cls} ${o.enabled ? '' : 'off'}`, title: o.enabled ? o.effects.map((e) => e.text).join(' · ') : o.reason }, label, h('span', { class: 'c' }, o.cost.focus ? `${o.cost.focus}◆ ` : '', o.cost.bags ? fmt(o.cost.bags) : ''));
      b.addEventListener('click', () => doAction(ctx, o));
      return b;
    };
    return h(
      'tr',
      null,
      h('td', { class: 'cnt num' }, String(s.elves[role])),
      h('td', { class: 'role' }, ROLE_LABELS[role].name, h('small', null, ROLE_LABELS[role].desc, wage ? ` ${wage.text.replace(/^-/, '−').replace(' wages', '')} each.` : '')),
      h('td', { class: 'ops' }, mini(hire, 'Hire', 'hire'), mini(fire, 'Fire', 'fire')),
    );
  });
  const moraleColor = st.morale < BAL.strikeBelow ? 'var(--chartred)' : st.morale < 35 ? 'var(--warm)' : 'var(--green)';
  return [
    h(
      'div',
      { class: 'card' },
      h('div', { class: 'kv' }, h('span', { class: 'k' }, 'Elves on payroll'), h('span', { class: 'v' }, `${st.elves} / ${st.elfCap} beds`), h('span', { class: 'k' }, 'Wages and upkeep'), h('span', { class: 'v bad' }, `−${fmt(st.monthlyCosts)} / month`), h('span', { class: 'k' }, 'Morale'), h('span', { class: 'v', style: `color:${moraleColor}` }, `${fmt(st.morale)}${st.strike ? ' · ON STRIKE' : ''}`)),
      h('div', { style: 'margin-top:8px;position:relative' }, meter(st.morale / 100, moraleColor), h('div', { style: `position:absolute;left:${BAL.strikeBelow}%;top:-2px;bottom:-2px;width:1px;background:var(--chartred)`, title: 'Strike line' }), h('div', { style: 'position:absolute;left:35%;top:-2px;bottom:-2px;width:1px;background:var(--warm)', title: 'Skimming line' })),
      h('div', { class: 'muted', style: 'font-size:11.5px;margin-top:5px' }, `Skimming below 35, strike below ${BAL.strikeBelow}. Low Spirit drags it down.`),
    ),
    section('Roster', 'Hire costs Focus · firing is free, and remembered'),
    h('div', { class: 'card', style: 'padding:4px 10px' }, h('table', { class: 'roster' }, rows)),
    section('Keep them sweet'),
    ...groupRows(t, ['elves'], (o) => o.action.type !== 'hire' && o.action.type !== 'fire'),
  ];
}

function workshopTab(t: TabCtx) {
  const { s, ctx } = t;
  const prev = sim.productionPreview(s);
  const values: Record<GiftCategory, number> = { ...s.production };
  const refs: Partial<Record<GiftCategory, { pct: HTMLElement; u: HTMLElement; input: HTMLInputElement }>> = {};
  const totals = { bags: h('b'), spirit: h('b'), heat: h('b') };
  const fill = (p: sim.ProductionPreview) => {
    for (const c of GIFT_CATEGORIES) {
      const r = refs[c];
      if (!r) continue;
      r.pct.textContent = `${Math.round(p.shares[c] * 100)}%`;
      r.u.innerHTML = '';
      r.u.append(h('b', null, p.units[c].toFixed(1)), ' units');
      r.input.style.setProperty('--p', `${(Number(r.input.value) / 10) * 100}%`);
    }
    totals.bags.textContent = `−${fmt(p.bags)}`;
    totals.spirit.textContent = p.spirit ? `−${p.spirit}` : '0';
    totals.heat.textContent = p.heat ? `+${p.heat}` : '0';
  };
  const plan = () => {
    const out: Partial<Record<GiftCategory, number>> = {};
    for (const c of GIFT_CATEGORIES) out[c] = values[c];
    return out;
  };
  const maxW = Math.max(1, ...GIFT_CATEGORIES.map((c) => s.production[c]));
  const scale = maxW > 10 ? 10 / maxW : 1;
  const rows = GIFT_CATEGORIES.map((c) => {
    const blocked = prev.blocked[c];
    const v = Math.round(s.production[c] * scale);
    values[c] = blocked ? 0 : v;
    const input = h('input', { type: 'range', min: '0', max: '10', step: '1', value: String(values[c]), class: 'slider', style: `--c:${CAT_COLORS[c]}`, 'aria-label': `${CATEGORY_LABELS[c]} weight` }) as HTMLInputElement;
    if (blocked) input.disabled = true;
    const pct = h('div', { class: 'pct' });
    const u = h('div', { class: 'u' });
    refs[c] = { pct, u, input };
    input.addEventListener('input', () => {
      values[c] = Number(input.value);
      try {
        fill(sim.productionPreview(sim.setProduction(s, plan())));
      } catch {
        /* ignore */
      }
    });
    input.addEventListener('change', () => {
      ctx.act((st) => sim.setProduction(st, plan()), { kind: 'production', label: 'Production plan' });
    });
    return h(
      'div',
      { class: `prod-row ${blocked ? 'blocked' : ''}`, title: blocked ?? `${CATEGORY_LABELS[c]}: ${prev.materialCost[c]} Bags of materials per unit` },
      h('div', { class: 'cat' }, h('span', { class: 'sw', style: `background:${CAT_COLORS[c]}` }), CATEGORY_LABELS[c]),
      blocked ? h('div', { class: 'why' }, blocked) : input,
      blocked ? null : pct,
      blocked ? null : u,
    );
  });
  const out: HTMLElement[] = [
    h(
      'div',
      { class: 'card' },
      h('div', { class: 'kv' }, h('span', { class: 'k' }, 'Crafters on the line'), h('span', { class: 'v' }, `${prev.crafters} / ${prev.crafterCap}`), h('span', { class: 'k' }, 'Overtime this month'), h('span', { class: 'v' }, s.monthFlags.overtime ? 'Yes (+60%)' : 'No')),
      s.strike ? h('div', { class: 'bad', style: 'margin-top:6px;font-weight:700' }, 'On strike: the line is stopped this month.') : null,
    ),
    section('Production mix', 'drag to weight · free'),
    h('div', { class: 'card', style: 'padding:6px 12px' }, rows),
    h(
      'div',
      { class: 'preview-total' },
      h('div', { title: 'Materials paid at month end' }, h('span', null, 'Materials'), totals.bags),
      h('div', { title: 'Miracles burn Spirit' }, h('span', null, 'Spirit'), totals.spirit),
      h('div', { title: 'Contraband makes Heat' }, h('span', null, 'Heat'), totals.heat),
    ),
    section('Warehouse', 'stock on hand'),
    stockGrid(s),
    section('Squeeze the line'),
    ...groupRows(t, ['workshop']),
  ];
  fill(prev);
  return out;
}

export function stockGrid(s: GameState) {
  return h(
    'div',
    { class: 'stock' },
    GIFT_CATEGORIES.map((c) => h('div', { title: CATEGORY_LABELS[c] }, h('span', null, h('i', { class: 'sw', style: `background:${CAT_COLORS[c]}` }), CATEGORY_LABELS[c]), h('b', { class: 'num' }, fmt(s.stock[c])))),
  );
}

function buildingsTab(t: TabCtx) {
  const { s } = t;
  return BUILDING_KINDS.map((k) => {
    const lv = s.buildings[k];
    const lab = BUILDING_LABELS[k];
    const opt = t.actions.find((o) => o.action.type === 'build' && (o.action as { building: string }).building === k);
    const card = h(
      'div',
      { class: `bld ${lv ? '' : 'empty'} ${t.selectedBuilding === k ? 'sel' : ''}`, 'data-building': k },
      h('div', { class: 'name' }, lab.name, lv ? null : h('span', { class: 'chip fx', style: 'font-family:var(--sans)' }, 'Empty plot')),
      h('div', { class: 'lv', title: `Level ${lv} of 3` }, [1, 2, 3].map((i) => h('i', { class: i <= lv ? 'on' : '' }))),
      h('div', { class: 'now' }, lv ? `Level ${lv}: ${lab.levels[lv]}` : 'Not built.'),
      opt ? h('div', { class: 'up' }, actionRow(t.ctx, opt)) : lv >= 3 ? h('div', { class: 'now', style: 'color:var(--gold)' }, 'Fully upgraded.') : null,
    );
    card.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.act')) return;
      t.selectBuilding(t.selectedBuilding === k ? null : k);
    });
    return card;
  });
}

function sleighTab(t: TabCtx) {
  const { s } = t;
  const st = sim.getStatus(s);
  const sl = sim.getSleighStats(s);
  const levels = SLEIGH_UPGRADES.map((u) => h('span', { class: 'k' }, SLEIGH_LABELS[u].name)).flatMap((k, i) => [k, h('span', { class: 'v' }, s.sleigh[SLEIGH_UPGRADES[i]] ? `Level ${s.sleigh[SLEIGH_UPGRADES[i]]}` : '—')]);
  return [
    h(
      'div',
      { class: 'card' },
      h(
        'div',
        { class: 'kv' },
        h('span', { class: 'k' }, 'Sleigh slots (gifts + coal)'),
        h('span', { class: 'v', style: 'color:var(--gold)' }, String(st.sleighSlots)),
        h('span', { class: 'k' }, 'Reindeer'),
        h('span', { class: 'v' }, `${st.reindeer} / ${st.reindeerCap} stalls`),
        h('span', { class: 'k' }, 'Top speed'),
        h('span', { class: 'v' }, `${Math.round(sl.topSpeed)} m/s`),
        h('span', { class: 'k' }, 'Handling'),
        h('span', { class: 'v' }, `${Math.round(sl.handling * 100)}%`),
        h('span', { class: 'k' }, 'Armour'),
        h('span', { class: 'v' }, `${sl.armor} hits`),
        h('span', { class: 'k' }, 'Coal ammo'),
        h('span', { class: 'v' }, `${sl.coalAmmo} lumps`),
        h('span', { class: 'k' }, 'Magic in the tank'),
        h('span', { class: 'v', style: 'color:var(--cyan)' }, `${st.magic}`),
      ),
      h('div', { style: 'margin-top:10px' }, h('div', { class: 'kv' }, h('span', { class: 'k' }, 'Training'), h('span', { class: 'v' }, `${Math.round(s.training)} / 100`)), h('div', { style: 'margin-top:5px' }, meter(s.training / 100, 'var(--gold)'))),
    ),
    h('div', { class: 'card' }, h('div', { class: 'kv' }, levels)),
    section('Fleet orders'),
    ...groupRows(t, ['sleigh']),
  ];
}

function jobsTab(t: TabCtx) {
  const { s, ctx } = t;
  const rows = t.actions
    .filter((o) => o.group === 'jobs')
    .map((o) => {
      const job = s.jobs.find((j) => j.id === (o.action as { jobId?: string }).jobId);
      return actionRow(ctx, o, { kind: job?.kind });
    });
  const taken = s.jobs.filter((j) => j.taken);
  return [
    h('div', { class: 'card', style: 'font-size:12.5px;color:var(--snow-dim);line-height:1.5' }, h('span', { class: 'tag dirty' }, 'DIRTY'), 'Bags up, Heat up, Spirit down. ', h('span', { class: 'tag clean' }, 'CLEAN'), 'Spirit up, Bags down. ', h('span', { class: 'tag legit' }, 'LEGIT'), 'Boring money.'),
    section("This month's offers", `${rows.length} open${taken.length ? ` · ${taken.length} taken` : ''}`),
    ...(rows.length ? rows : [h('div', { class: 'card muted' }, 'Nothing on the table. New offers next month.')]),
  ];
}

function forecastTab(t: TabCtx) {
  const { s } = t;
  const f = sim.getForecast(s);
  const st = sim.getStatus(s);
  const blur = Math.max(0, (1 - f.intel) * 5);
  const maxU = Math.max(6, ...GIFT_CATEGORIES.map((c) => Math.max(f.units[c].high, f.stock[c])));
  const rr = (label: Node | string, lo: number, hi: number, max: number, color: string, mark?: number, valText?: string) =>
    h(
      'div',
      { class: 'range-row' },
      h('div', { class: 'lbl' }, label),
      h(
        'div',
        { class: 'range' },
        h('div', { class: 'band', style: `left:${(lo / max) * 100}%;width:${Math.max(1.5, ((hi - lo) / max) * 100)}%;--c:${color};filter:blur(${blur}px)` }),
        mark !== undefined ? h('div', { class: 'stockmark', style: `left:${Math.min(100, (mark / max) * 100)}%`, 'data-l': String(mark) }) : null,
      ),
      h('div', { class: 'val' }, valText ?? `${lo}–${hi}`),
    );
  return [
    h(
      'div',
      { class: 'card' },
      h('div', { class: 'fog-head' }, h('div', { class: `clarity ${f.clarity}` }, f.clarity), h('div', { style: 'flex:1' }, h('div', { class: 'kv' }, h('span', { class: 'k' }, 'Forecast sharpness'), h('span', { class: 'v' }, `${Math.round(f.intel * 100)}%`)), h('div', { style: 'margin-top:5px' }, meter(f.intel, 'linear-gradient(90deg,#6f7fa0,#3df2ff)')), h('div', { class: 'muted', style: 'font-size:11.5px;margin-top:4px' }, `+${Math.round(st.intelPerMonth * 100)}% a month from quants and the Mailroom`))),
    ),
    section('December, as far as we can tell'),
    h(
      'div',
      { class: 'card', style: 'padding:8px 12px' },
      rr('Letters', f.letters.low, f.letters.high, Math.max(40, f.letters.high + 4), 'rgba(223,233,245,.55)', st.sleighSlots, `${f.letters.low}–${f.letters.high}`),
      rr('Naughty', Math.round(f.naughtyShare.low * 100), Math.round(f.naughtyShare.high * 100), 100, 'rgba(255,61,129,.7)', undefined, `${Math.round(f.naughtyShare.low * 100)}–${Math.round(f.naughtyShare.high * 100)}%`),
      h('div', { class: 'legend' }, h('span', null, h('i', { style: 'background:rgba(223,233,245,.55)' }), 'likely range'), h('span', null, h('i', { class: 's' }), 'your sleigh slots')),
    ),
    section('Gift units wanted vs. stock'),
    h(
      'div',
      { class: 'card', style: 'padding:8px 12px' },
      GIFT_CATEGORIES.map((c) => rr(h('span', null, h('i', { class: 'sw', style: `display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px;background:${CAT_COLORS[c]}` }), CATEGORY_LABELS[c]), f.units[c].low, f.units[c].high, maxU, CAT_COLORS[c], f.stock[c])),
      h('div', { class: 'legend' }, h('span', null, h('i'), 'wanted if you served everyone'), h('span', null, h('i', { class: 's' }), 'in stock')),
    ),
    section('From the quants'),
    h('ul', { class: 'quant-notes' }, f.notes.map((n) => h('li', null, n))),
    section('Buy clarity'),
    ...groupRows(t, ['forecast']),
  ];
}

function officeTab(t: TabCtx) {
  const { s } = t;
  const st = sim.getStatus(s);
  const known = new Set(Object.values(TAB_GROUPS).flat());
  return [
    h(
      'div',
      { class: 'card' },
      h(
        'div',
        { class: 'kv' },
        h('span', { class: 'k' }, 'Heat'),
        h('span', { class: `v ${st.heat >= 60 ? 'bad' : ''}` }, `${fmt(st.heat)} / 100`),
        h('span', { class: 'k' }, 'Cools by itself'),
        h('span', { class: 'v' }, `${Math.round(Math.abs(st.heatDriftPerMonth) * 10) / 10} / month`),
        h('span', { class: 'k' }, 'Fixers on staff'),
        h('span', { class: 'v' }, String(s.elves.fixer)),
        h('span', { class: 'k' }, 'Red month-ends in a row'),
        h('span', { class: `v ${s.negativeMonths ? 'bad' : ''}` }, `${s.negativeMonths} / 2`),
      ),
      h('div', { class: 'muted', style: 'font-size:11.5px;margin-top:8px;line-height:1.5' }, 'Drones fly from Heat 30, raids start at 50, indictment at 100. Forty percent of Heat is forgiven every New Year.'),
    ),
    section('Discretion'),
    ...groupRows(t, ['other']),
    ...t.actions.filter((o) => !known.has(o.group)).map((o) => actionRow(t.ctx, o)),
  ];
}

export function signedBags(n: number) {
  return signed(n);
}
