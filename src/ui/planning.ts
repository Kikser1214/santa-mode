/** January to November: the management screen over the 3D town. */
import type { BuildingKind } from '../core/types';
import { GIFT_CATEGORIES } from '../core/types';
import { HEADLINES } from '../data/flavor';
import * as sim from '../sim';
import type { GameState } from '../sim';
import type { Change } from '../app/game';
import type { Ctx, Screen } from './ctx';
import { TABS, renderTab, type TabId } from './departments';
import { h, fmt, glyph, signed, shuffled } from './dom';
import { eventModal } from './event';
import { buildTopbar } from './hud';
import { runTutorial, tutorialDone } from './tutorial';

export function tickerEl(seed: number) {
  const lines = shuffled(HEADLINES, seed);
  const run = h('div', { class: 'run' }, lines.map((l) => h('span', null, l)));
  run.style.setProperty('--dur', `${Math.max(60, lines.join(' ').length * 0.16)}s`);
  return h('div', { class: 'ticker' }, h('div', { class: 'label' }, 'North Pole Wire'), h('div', { class: 'track' }, run));
}

export function planningScreen(ctx: Ctx): Screen {
  let tab: TabId = 'staff';
  let selectedBuilding: BuildingKind | null = null;
  let modal: ReturnType<typeof eventModal> | null = null;
  let modalCard = '';
  let confirmEndUntil = 0;
  let tutorial: { cancel(): void } | null = null;
  let lastTab: TabId | null = null;

  const el = h('div', { class: 'screen planning' });
  const top = buildTopbar(ctx, () => endMonth());
  const warnings = h('div', { class: 'warnings' });
  const rail = h('div', { class: 'rail', role: 'tablist' });
  const head = h('div', { class: 'sheet-head' });
  const body = h('div', { class: 'sheet-body' });
  const dept = h('div', { class: 'dept' }, rail, h('div', { class: 'sheet' }, head, body));
  const side = h('div', { class: 'side' });
  const ticker = tickerEl(ctx.game.state?.seed ?? 1);
  el.append(top.el, warnings, dept, side, ticker);

  const railBtns = new Map<TabId, HTMLElement>();
  TABS.forEach((t, i) => {
    const b = h('button', { class: 'rail-tab', role: 'tab', 'data-tab': t.id, title: `${t.title} (${i + 1})`, onclick: (e: Event) => { setTab(t.id); (e.currentTarget as HTMLElement).blur(); } }, h('span', { class: 'n' }, String(i + 1)), glyph(t.icon), h('span', { class: 't' }, t.label));
    railBtns.set(t.id, b);
    rail.append(b);
  });

  const TAB_FOCUS: Partial<Record<TabId, BuildingKind>> = { staff: 'barracks', workshop: 'workshop', sleigh: 'stable', forecast: 'mailroom', office: 'vault', jobs: 'backroom' };
  function setTab(id: TabId) {
    if (id !== tab) ctx.sfx('click');
    tab = id;
    if (id !== 'buildings') selectedBuilding = null;
    const s = ctx.game.state!;
    const k = id === 'buildings' ? selectedBuilding : TAB_FOCUS[id] ?? null;
    ctx.scene?.focus(k && s.buildings[k] > 0 ? k : null);
    render(s);
  }

  function selectBuilding(k: BuildingKind | null) {
    selectedBuilding = k;
    ctx.scene?.focus(k);
    if (k) tab = 'buildings';
    render(ctx.game.state!);
    if (k) body.querySelector(`[data-building="${k}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  ctx.scene?.onPick((k) => {
    if (ctx.game.state?.phase !== 'planning') return;
    if (k) ctx.sfx('click');
    selectBuilding(k);
  });

  function endMonth() {
    const s = ctx.game.state!;
    if (s.phase !== 'planning') return;
    if (s.focus > 0 && performance.now() > confirmEndUntil) {
      confirmEndUntil = performance.now() + 3500;
      ctx.sfx('click');
      ctx.toast(`You still have ${s.focus} Focus this month. Unused Focus is lost. Close the month again to confirm.`, { head: 'Close the month?', tone: 'info', ms: 3500 });
      return;
    }
    confirmEndUntil = 0;
    ctx.act((st) => sim.endMonth(st), { kind: 'endMonth', label: `${sim.MONTH_NAMES[s.month]} closed`, sfx: 'month' });
  }

  function renderSide(s: GameState) {
    const st = sim.getStatus(s);
    const prev = sim.productionPreview(s);
    const income = st.projectedNet + st.monthlyCosts + prev.bags;
    side.innerHTML = '';
    const stockTotal = GIFT_CATEGORIES.reduce((a, c) => a + s.stock[c], 0);
    side.append(
      h(
        'div',
        { class: 'ledger' },
        h('h3', null, 'Month-end projection', h('span', { class: 'caps' }, sim.MONTH_NAMES[s.month].slice(0, 3))),
        h(
          'div',
          { class: 'lines' },
          h('div', null, h('span', null, 'Royalties & interest'), h('span', { class: 'good' }, signed(income))),
          h('div', null, h('span', null, 'Wages & upkeep'), h('span', { class: 'bad' }, signed(-st.monthlyCosts))),
          h('div', null, h('span', null, 'Materials'), h('span', { class: prev.bags ? 'bad' : '' }, signed(-prev.bags))),
          h('div', { class: 'total' }, h('span', null, 'Bags at month end'), h('span', { class: s.bags + st.projectedNet < 0 ? 'bad' : '' }, fmt(s.bags + st.projectedNet))),
          h('div', null, h('span', null, 'Heat drift'), h('span', { class: 'good' }, `${Math.round(st.heatDriftPerMonth * 10) / 10}`)),
        ),
      ),
      h(
        'div',
        { class: 'ledger sleighcard' },
        h('h3', null, 'Christmas readiness', h('span', { class: 'caps' }, `${11 - s.month} mo left`)),
        h(
          'div',
          { class: 'lines' },
          h('div', null, h('span', null, 'Sleigh slots'), h('span', null, String(st.sleighSlots))),
          h('div', null, h('span', null, 'Gifts in stock'), h('span', null, fmt(stockTotal))),
          h('div', null, h('span', null, 'Magic for the Night'), h('span', { style: 'color:var(--cyan)' }, fmt(st.magic))),
          h('div', null, h('span', null, 'Forecast'), h('span', null, `${sim.getForecast(s).clarity} · ${Math.round(s.intel * 100)}%`)),
        ),
      ),
      h(
        'div',
        { class: 'ledger logbox' },
        h('h3', null, 'Company log'),
        h(
          'div',
          { class: 'entries' },
          s.log.slice(-14).map((l) => h('div', { class: 'logline' }, h('span', { class: 'm' }, `${sim.MONTH_NAMES[l.month].slice(0, 3)}`), l.text)),
        ),
      ),
    );
    const entries = side.querySelector('.entries');
    if (entries) {
      entries.scrollTop = entries.scrollHeight;
      // on the first render the screen is not in the DOM yet, so scroll again once it is laid out
      requestAnimationFrame(() => (entries.scrollTop = entries.scrollHeight));
    }
  }

  function renderWarnings(s: GameState) {
    const st = sim.getStatus(s);
    warnings.innerHTML = '';
    for (const w of st.warnings) {
      const loud = /one more|walk out|critical|strike:/i.test(w) || st.negativeMonths >= 1;
      warnings.append(h('div', { class: `warning ${loud ? 'loud' : ''}` }, glyph('warn'), w));
    }
  }

  function render(s: GameState) {
    top.update(s);
    renderWarnings(s);
    for (const [id, b] of railBtns) b.classList.toggle('on', id === tab);
    const info = TABS.find((t) => t.id === tab)!;
    head.innerHTML = '';
    head.append(h('div', { class: 'caps' }, `Dept. ${TABS.indexOf(info) + 1} · ${info.label}`), h('h2', null, info.title), h('p', null, info.blurb));
    const scroll = body.scrollTop;
    body.innerHTML = '';
    body.classList.toggle('enter', lastTab !== tab);
    const actions = s.phase === 'planning' ? sim.getAvailableActions(s) : [];
    for (const n of renderTab(tab, { ctx, s, actions, selectedBuilding, selectBuilding })) body.append(n);
    if (lastTab === tab) body.scrollTop = scroll;
    lastTab = tab;
    renderSide(s);
    // event modal
    if (s.phase === 'event' && s.pendingEvent) {
      const id = s.pendingEvent.cardId + ':' + s.month;
      if (!modal || modalCard !== id) {
        modal?.el.remove();
        modal = eventModal(ctx, s, s.pendingEvent);
        modalCard = id;
        el.append(modal.el);
        ctx.sfx('event');
        tutorial?.cancel();
      }
    } else if (modal) {
      modal.el.remove();
      modal = null;
      modalCard = '';
    }
  }

  render(ctx.game.state!);
  const s0 = ctx.game.state!;
  const noTut = new URLSearchParams(location.search).get('tutorial') === '0';
  if (s0.year === 1 && s0.month === 0 && s0.phase === 'planning' && !tutorialDone() && !noTut) {
    setTimeout(() => {
      if (el.isConnected && !tutorial) tutorial = runTutorial(el.closest('#app') as HTMLElement ?? document.body, () => (tutorial = null));
    }, 500);
  }

  return {
    el,
    update(c: Change) {
      if (c.after.phase !== 'planning' && c.after.phase !== 'event') return;
      if (c.kind === 'endMonth' && c.before && c.after.month !== c.before.month) {
        // new month: reset tab scroll so offers read from the top
        body.scrollTop = 0;
      }
      render(c.after);
    },
    key(e) {
      if (modal) return modal.key(e);
      if (tutorial) return false;
      const n = Number(e.key);
      if (n >= 1 && n <= TABS.length && !e.ctrlKey && !e.altKey) {
        setTab(TABS[n - 1].id);
        return true;
      }
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLInputElement)) {
        endMonth();
        return true;
      }
      if (e.key === 'Enter' && e.ctrlKey) {
        endMonth();
        return true;
      }
      return false;
    },
    destroy() {
      tutorial?.cancel();
      ctx.scene?.onPick(() => {});
      ctx.scene?.focus(null);
    },
  };
}
