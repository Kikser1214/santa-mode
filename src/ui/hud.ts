/** The always-visible company dashboard: Bags, Spirit, Heat, Morale, month, Focus, End Month. */
import * as sim from '../sim';
import type { GameState } from '../sim';
import { BAL } from '../sim';
import type { Ctx } from './ctx';
import { fmt, glyph, h, signed } from './dom';

export interface StatRefs {
  el: HTMLElement;
  update(s: GameState): void;
}

function cell(stat: string, label: string, icon: string) {
  const val = h('div', { class: 'val num' });
  const sub = h('div', { class: 'sub' });
  const el = h('div', { class: `stat ${stat}`, 'data-stat': stat }, h('div', { class: 'lab' }, glyph(icon), label), val, sub);
  return { el, val, sub };
}

/** Bags / Spirit / Heat (/ Morale) cells. Used by planning and the mailroom. */
export function statCells(withMorale: boolean, mode: 'planning' | 'mailroom'): StatRefs {
  const bags = cell('bags', 'Bags', 'bags');
  const spirit = cell('spirit', 'Spirit', 'spirit');
  const heat = cell('heat', 'Heat', 'heat');
  const bar = h('div', { class: 'heatbar', title: 'Drones from 30, raids from 50, indicted at 100' }, h('i'), h('b', { style: 'left:30%' }), h('b', { style: 'left:50%' }), h('b', { style: 'left:80%' }));
  heat.el.insertBefore(bar, heat.sub);
  const morale = cell('morale', 'Morale', 'morale');
  const el = h('div', { class: 'stats-cells', style: 'display:flex' }, bags.el, spirit.el, heat.el, withMorale ? morale.el : null);
  return {
    el,
    update(s) {
      const st = sim.getStatus(s);
      bags.val.textContent = fmt(st.bags);
      bags.el.classList.toggle('red', st.bags < 0);
      if (mode === 'planning') {
        bags.sub.innerHTML = '';
        bags.sub.append('Month end ', h('b', { class: st.projectedNet >= 0 ? 'good' : 'bad' }, signed(st.projectedNet)));
        bags.el.title = `Wages and upkeep ${st.monthlyCosts}/month. Projected change at month end ${signed(st.projectedNet)}.`;
      } else {
        bags.sub.textContent = 'available to rush';
      }
      spirit.val.textContent = fmt(st.spirit);
      spirit.sub.textContent = `Magic on the Night ${fmt(st.magic)}`;
      spirit.el.title = 'Christmas magic. Comes from serving the Nice list. Half of it becomes sleigh magic on the Night.';
      heat.val.innerHTML = '';
      heat.val.append(fmt(st.heat), h('small', { style: 'font-size:13px;color:var(--snow-mute);font-weight:400' }, ' /100'));
      (bar.firstChild as HTMLElement).style.width = `${Math.min(100, st.heat)}%`;
      heat.el.classList.toggle('hot', st.heat >= 60);
      heat.el.classList.toggle('critical', st.heat >= 80);
      heat.sub.textContent = st.heat >= 80 ? 'Indicted at 100' : st.heat >= 50 ? 'Raids possible' : st.heat >= 30 ? 'Drones on the Night' : mode === 'planning' ? `Cools ${Math.round(Math.abs(st.heatDriftPerMonth) * 10) / 10}/month` : 'Quiet';
      heat.el.title = 'Attention from sleuths and the law. Drones from 30, raids from 50, indicted at 100.';
      morale.val.textContent = fmt(st.morale);
      morale.val.style.color = st.strike || st.morale < BAL.strikeBelow ? 'var(--chartred)' : st.morale < BAL.strikeBelow + 10 ? 'var(--warm)' : '';
      morale.sub.textContent = st.strike ? 'ON STRIKE' : `Strike below ${BAL.strikeBelow}`;
      morale.el.title = 'Elf morale. Below 35 they skim, below 25 they strike.';
    },
  };
}

export function buildTopbar(ctx: Ctx, onEndMonth: () => void) {
  const stats = statCells(true, 'planning');
  const monthVal = h('div', { class: 'val' });
  const monthSub = h('div', { class: 'sub' });
  const cal = h('div', { class: 'cal' });
  const calCell = h('div', { class: 'stat calendar' }, h('div', { class: 'lab' }, 'Calendar'), monthVal, cal);
  const pips = h('div', { class: 'focus-pips' });
  const focusSub = h('div', { class: 'sub' });
  const focusCell = h('div', { class: 'stat focus', 'data-stat': 'focus', title: 'Focus: what Santa can pay attention to this month. Most actions cost 1.' }, h('div', { class: 'lab' }, glyph('focus'), 'Focus'), pips, focusSub);
  const endBtn = h('button', { class: 'btn primary end-month', onclick: onEndMonth, title: 'Pay wages, run production, roll the calendar (Enter)' }, 'Close the month', h('span', { class: 'kbd' }, '⏎'));
  const menuBtn = h('button', { class: 'btn ghost iconbtn', title: 'Menu (Esc)', onclick: () => ctx.overlay('pause') }, glyph('menu'));
  const el = h(
    'div',
    { class: 'topbar' },
    h('div', { class: 'brand', onclick: () => ctx.overlay('pause'), title: 'Menu' }, h('div', { class: 'brand-seal' }, 'NP'), h('div', { class: 'brand-text' }, h('div', { class: 'brand-name' }, 'North Pole Holdings'), h('div', { class: 'brand-sub' }, 'Santa Mode · Ltd.'))),
    h('div', { class: 'stats' }, stats.el, calCell, focusCell),
    h('div', { class: 'endmonth' }, endBtn, menuBtn),
  );
  void monthSub;
  return {
    el,
    update(s: GameState) {
      stats.update(s);
      monthVal.innerHTML = '';
      monthVal.append(sim.MONTH_NAMES[s.month], h('small', { style: 'font-size:12px;color:var(--snow-mute);font-weight:400;font-family:var(--sans);margin-left:7px' }, `Christmas ${s.year} of ${BAL.campaignYears}`));
      cal.innerHTML = '';
      for (let m = 0; m < 12; m++) cal.append(h('i', { class: m === 11 ? 'xmas' : m < s.month ? 'done' : m === s.month ? 'now' : '', title: sim.MONTH_NAMES[m] }));
      const left = 11 - s.month;
      calCell.title = left > 0 ? `${left} planning month${left === 1 ? '' : 's'} until the letters arrive.` : 'December.';
      pips.innerHTML = '';
      for (let i = 0; i < s.focusMax; i++) pips.append(h('i', { class: i < s.focus ? 'on' : '' }));
      focusSub.textContent = `${s.focus} of ${s.focusMax} left`;
      endBtn.innerHTML = '';
      endBtn.append(s.month === 10 ? 'Close November' : 'Close the month', h('span', { class: 'kbd' }, '⏎'));
    },
  };
}
