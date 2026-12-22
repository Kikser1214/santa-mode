/** Planning-month actions: the list the UI renders, and applying one. */
import { BUILDING_KINDS, ELF_ROLES, GIFT_CATEGORIES, type GiftCategory } from '../core/types';
import { BAL, BUILDING_LABELS, ROLE_LABELS, SLEIGH_LABELS } from './config';
import { barracksCap, stableCap, totalElves, wageOf } from './economy';
import { checkGameOver } from './month';
import { SLEIGH_UPGRADES, type Action, type ActionOption, type Cost, type EffectLine, type GameState } from './types';
import { SimError, clone, log, normalise, yearMul } from './util';

const line = (stat: EffectLine['stat'], delta: number, text: string): EffectLine => ({ stat, delta, text });
const signed = (n: number) => `${n >= 0 ? '+' : ''}${Math.round(n)}`;

interface Def {
  key: string;
  group: ActionOption['group'];
  label: string;
  description: string;
  cost: Cost;
  effects: EffectLine[];
  /** Specific precondition; null when fine. */
  block: string | null;
  apply: (s: GameState) => void;
}

function cost(focus: number, bags = 0, spirit = 0): Cost {
  return { focus, bags: Math.round(bags), spirit: Math.round(spirit) };
}

function partyCost(s: GameState) {
  return Math.round(BAL.partyCost * yearMul(s.year, 0.1));
}

function defFor(s: GameState, a: Action): Def {
  switch (a.type) {
    case 'hire': {
      const r = ROLE_LABELS[a.role];
      const wage = Math.round(wageOf(s, a.role));
      const full = totalElves(s) >= barracksCap(s);
      return {
        key: `hire:${a.role}`,
        group: 'elves',
        label: `Hire ${/^[aeiou]/i.test(r.name) ? 'an' : 'a'} ${r.name.toLowerCase()}`,
        description: r.desc,
        cost: cost(1, BAL.hireFee),
        effects: [line('elves', 1, `+1 ${r.name.toLowerCase()}`), line('bags', -wage, `-${wage} Bags/month wages`)],
        block: full ? `Barracks full (${totalElves(s)}/${barracksCap(s)}). Upgrade the Barracks.` : null,
        apply: (st) => {
          st.elves[a.role]++;
          st.yearStats.hired++;
          log(st, `Hired a ${r.name.toLowerCase()}. They asked about the dental plan.`);
        },
      };
    }
    case 'fire': {
      const r = ROLE_LABELS[a.role];
      const wage = Math.round(wageOf(s, a.role));
      return {
        key: `fire:${a.role}`,
        group: 'elves',
        label: `Fire ${/^[aeiou]/i.test(r.name) ? 'an' : 'a'} ${r.name.toLowerCase()}`,
        description: 'One month of severance. The others watch you do it.',
        cost: cost(0, wage),
        effects: [line('elves', -1, `-1 ${r.name.toLowerCase()}`), line('bags', wage, `saves ${wage} Bags/month`), line('morale', -BAL.fireMorale, `-${BAL.fireMorale} morale`)],
        block: s.elves[a.role] < 1 ? `You have no ${r.name.toLowerCase()}s.` : null,
        apply: (st) => {
          st.elves[a.role]--;
          st.morale -= BAL.fireMorale;
          st.yearStats.fired++;
          log(st, `Let a ${r.name.toLowerCase()} go. HR was a sticky note.`);
        },
      };
    }
    case 'build': {
      const b = BUILDING_LABELS[a.building];
      const lv = s.buildings[a.building];
      const next = lv + 1;
      const maxed = lv >= 3;
      const price = maxed ? 0 : BAL.buildCost[a.building][next];
      return {
        key: `build:${a.building}`,
        group: 'buildings',
        label: maxed ? `${b.name} (max level)` : lv === 0 ? `Build the ${b.name}` : `Upgrade ${b.name} to level ${next}`,
        description: maxed ? b.levels[3] : b.levels[next],
        cost: cost(1, price),
        effects: maxed ? [] : [line('other', 1, `${b.name} level ${next}`)],
        block: maxed ? 'Already at level 3.' : null,
        apply: (st) => {
          st.buildings[a.building] = next;
          log(st, lv === 0 ? `Built the ${b.name}.` : `${b.name} upgraded to level ${next}.`);
        },
      };
    }
    case 'overtime': {
      return {
        key: 'overtime',
        group: 'workshop',
        label: 'Mandatory overtime',
        description: 'The line runs 60% harder this month. The elves will remember.',
        cost: cost(1),
        effects: [line('stock', 0, '+60% production this month'), line('morale', -BAL.overtimeMorale, `-${BAL.overtimeMorale} morale`)],
        block: s.monthFlags.overtime ? 'Already ordered this month.' : s.elves.crafter < 1 ? 'No crafters.' : s.strike ? 'The elves are on strike.' : null,
        apply: (st) => {
          st.monthFlags.overtime = true;
          st.morale -= BAL.overtimeMorale;
          st.yearStats.overtime++;
          log(st, 'Overtime ordered. Somebody wrote "WAGMI?" on the break room wall.');
        },
      };
    }
    case 'research': {
      return {
        key: 'research',
        group: 'forecast',
        label: 'Commission market research',
        description: 'Pay a survey firm to ask strangers what they will want in December.',
        cost: cost(1, BAL.researchCost),
        effects: [line('intel', BAL.researchIntel, `+${Math.round(BAL.researchIntel * 100)}% forecast clarity`)],
        block: s.monthFlags.research ? 'Already commissioned this month.' : s.intel >= BAL.intelCap ? 'The forecast cannot get any sharper.' : null,
        apply: (st) => {
          st.monthFlags.research = true;
          st.intel += BAL.researchIntel;
          st.yearStats.researches++;
          log(st, 'Market research came back. 40% of respondents want "the old days".');
        },
      };
    }
    case 'buyReindeer': {
      const cap = stableCap(s);
      return {
        key: 'buyReindeer',
        group: 'sleigh',
        label: 'Buy a reindeer',
        description: `More pull: +${BAL.slotsPerReindeer} sleigh slots and a little speed.`,
        cost: cost(1, BAL.reindeerCost),
        effects: [line('reindeer', 1, '+1 reindeer'), line('other', BAL.slotsPerReindeer, `+${BAL.slotsPerReindeer} sleigh slots`), line('bags', -BAL.reindeerUpkeep, `-${BAL.reindeerUpkeep} Bags/month upkeep`)],
        block: s.reindeer >= cap ? `Stable full (${s.reindeer}/${cap}). Upgrade the Stable.` : null,
        apply: (st) => {
          st.reindeer++;
          st.training = Math.max(0, st.training - 4);
          log(st, 'A new reindeer. It bit a handler. Promising.');
        },
      };
    }
    case 'trainReindeer': {
      return {
        key: 'trainReindeer',
        group: 'sleigh',
        label: 'Run a training camp',
        description: 'Laps around the Pole in the dark. Better speed and handling.',
        cost: cost(1, BAL.trainCost),
        effects: [line('training', BAL.trainAmount, `+${BAL.trainAmount} training`)],
        block: s.monthFlags.trained ? 'Already ran a camp this month.' : s.training >= 100 ? 'Fully trained.' : null,
        apply: (st) => {
          st.monthFlags.trained = true;
          st.training += BAL.trainAmount;
          log(st, 'Training camp. Dasher threw up on Cupid.');
        },
      };
    }
    case 'upgradeSleigh': {
      const u = SLEIGH_LABELS[a.upgrade];
      const lv = s.sleigh[a.upgrade];
      const next = lv + 1;
      const maxed = lv >= 3;
      let block: string | null = maxed ? 'Already at level 3.' : null;
      if (!block && a.upgrade === 'timeslow' && s.buildings.lab < next) block = `Needs the Lab at level ${next}.`;
      return {
        key: `sleigh:${a.upgrade}`,
        group: 'sleigh',
        label: maxed ? `${u.name} (max)` : `${u.name} ${'I'.repeat(next)}`,
        description: u.desc,
        cost: cost(1, maxed ? 0 : BAL.sleighCost[next]),
        effects: maxed ? [] : [line('other', 1, `${u.name} level ${next}`)],
        block,
        apply: (st) => {
          st.sleigh[a.upgrade] = next;
          log(st, `Sleigh upgraded: ${u.name} ${'I'.repeat(next)}.`);
        },
      };
    }
    case 'job': {
      const j = s.jobs.find((x) => x.id === a.jobId);
      if (!j) throw new SimError(`No such job this month: ${a.jobId}`);
      let block: string | null = j.taken ? 'Already done this month.' : null;
      if (!block && j.requires && s.buildings[j.requires.building] < j.requires.level)
        block = `Needs the ${BUILDING_LABELS[j.requires.building].name}${j.requires.level > 1 ? ` at level ${j.requires.level}` : ''}.`;
      if (!block && j.kind === 'dirty' && s.monthFlags.laidLow) block = 'You are lying low this month.';
      const effects: EffectLine[] = [];
      if (j.bags > 0) effects.push(line('bags', j.bags, `+${j.bags} Bags`));
      if (j.spirit) effects.push(line('spirit', j.spirit, `${signed(j.spirit)} Spirit`));
      if (j.heat) effects.push(line('heat', j.heat, `${signed(j.heat)} Heat`));
      if (j.morale) effects.push(line('morale', j.morale, `${signed(j.morale)} morale`));
      return {
        key: `job:${j.id}`,
        group: 'jobs',
        label: j.name,
        description: j.description,
        cost: cost(1, j.bags < 0 ? -j.bags : 0),
        effects,
        block,
        apply: (st) => {
          const jj = st.jobs.find((x) => x.id === j.id)!;
          jj.taken = true;
          if (j.bags > 0) st.bags += j.bags;
          st.spirit += j.spirit;
          st.heat += j.heat;
          st.morale += j.morale;
          if (j.kind === 'dirty') st.yearStats.dirtyJobs++;
          else if (j.kind === 'clean') st.yearStats.cleanJobs++;
          else st.yearStats.legitJobs++;
          log(st, `Job done: ${j.name}.`);
        },
      };
    }
    case 'layLow': {
      // burns ALL remaining Focus; Heat drops per Focus burned
      const spend = Math.max(BAL.layLowFocus, s.focus);
      const cool = BAL.layLowHeatPerFocus * spend;
      return {
        key: 'layLow',
        group: 'other',
        label: 'Lay low',
        description: `Phones off, Backroom dark. Burns the rest of the month's Focus (${spend}); no dirty work until next month.`,
        cost: cost(spend),
        effects: [line('heat', -cool, `-${cool} Heat`)],
        block: s.monthFlags.laidLow ? 'Already lying low.' : s.heat <= 0 ? 'Nobody is looking at you.' : null,
        apply: (st) => {
          st.monthFlags.laidLow = true;
          st.heat -= cool;
          st.yearStats.layLows++;
          log(st, 'Laid low. Santa watched a documentary about himself.');
        },
      };
    }
    case 'party': {
      const m = BAL.partyMorale + BAL.partyMoralePerLounge * s.buildings.lounge;
      return {
        key: 'party',
        group: 'elves',
        label: 'Throw a party',
        description: 'Open bar, karaoke, an incident nobody will talk about.',
        cost: cost(1, partyCost(s)),
        effects: [line('morale', m, `+${m} morale`)],
        block: s.monthFlags.partied ? 'One party a month. The liver has limits.' : null,
        apply: (st) => {
          st.monthFlags.partied = true;
          st.morale += m;
          st.yearStats.parties++;
          if (st.strike && st.morale >= BAL.strikeEndAbove) {
            st.strike = false;
            log(st, 'The party ended the strike. Nobody remembers the vote.');
          } else log(st, 'A party. Two elves got engaged, one got a tattoo of your face.');
        },
      };
    }
    case 'pepTalk': {
      return {
        key: 'pepTalk',
        group: 'elves',
        label: 'Christmas pep talk',
        description: 'Santa does the voice. It costs him something real.',
        cost: cost(1, 0, BAL.pepTalkSpirit),
        effects: [line('morale', BAL.pepTalkMorale, `+${BAL.pepTalkMorale} morale`)],
        block: s.monthFlags.pepTalk ? 'Once a month, or it stops working.' : null,
        apply: (st) => {
          st.monthFlags.pepTalk = true;
          st.morale += BAL.pepTalkMorale;
          st.yearStats.pepTalks++;
          if (st.strike && st.morale >= BAL.strikeEndAbove) {
            st.strike = false;
            log(st, 'The pep talk worked. The strike is over.');
          } else log(st, 'Pep talk delivered. One elf cried. In a good way, probably.');
        },
      };
    }
    case 'launder': {
      const h = BAL.launderHeat + BAL.launderHeatPerVault * Math.max(0, s.buildings.vault - 1);
      return {
        key: 'launder',
        group: 'other',
        label: 'Clean the books',
        description: 'Route the dirty Bags through the Vault until they come out smelling of pine.',
        cost: cost(1, BAL.launderCost),
        effects: [line('heat', -h, `-${h} Heat`)],
        block: s.buildings.vault < 1 ? 'Needs the Vault.' : s.monthFlags.laundered ? 'Once a month.' : null,
        apply: (st) => {
          st.monthFlags.laundered = true;
          st.heat -= h;
          st.yearStats.launders++;
          log(st, 'Books cleaned. They are suspiciously clean.');
        },
      };
    }
    case 'setProduction': {
      return {
        key: 'setProduction',
        group: 'workshop',
        label: 'Set production',
        description: 'Assign the line. Free.',
        cost: cost(0),
        effects: [],
        block: null,
        apply: (st) => {
          for (const c of GIFT_CATEGORIES) {
            const v = a.plan[c];
            if (v !== undefined) st.production[c] = Math.max(0, Number.isFinite(v) ? v : 0);
          }
        },
      };
    }
  }
}

function reasonFor(s: GameState, d: Def): string | null {
  if (s.phase !== 'planning') return s.phase === 'event' ? 'Resolve the event first.' : 'Not a planning month.';
  if (d.block) return d.block;
  if (s.focus < d.cost.focus) return `Needs ${d.cost.focus} Focus (you have ${s.focus}).`;
  if (d.cost.bags > 0 && s.bags < d.cost.bags) return `Needs ${d.cost.bags} Bags.`;
  if (d.cost.spirit > 0 && s.spirit < d.cost.spirit) return `Needs ${d.cost.spirit} Spirit.`;
  return null;
}

function toOption(s: GameState, a: Action): ActionOption {
  const d = defFor(s, a);
  const reason = reasonFor(s, d);
  return { key: d.key, action: a, group: d.group, label: d.label, description: d.description, cost: d.cost, effects: d.effects, enabled: !reason, reason: reason ?? undefined };
}

/** Every planning action for the current month, enabled or not, in display order. */
export function getAvailableActions(s: GameState): ActionOption[] {
  const acts: Action[] = [];
  for (const r of ELF_ROLES) acts.push({ type: 'hire', role: r });
  for (const r of ELF_ROLES) if (s.elves[r] > 0) acts.push({ type: 'fire', role: r });
  acts.push({ type: 'party' }, { type: 'pepTalk' });
  for (const b of BUILDING_KINDS) acts.push({ type: 'build', building: b });
  acts.push({ type: 'overtime' });
  acts.push({ type: 'research' });
  acts.push({ type: 'buyReindeer' }, { type: 'trainReindeer' });
  for (const u of SLEIGH_UPGRADES) acts.push({ type: 'upgradeSleigh', upgrade: u });
  for (const j of s.jobs) acts.push({ type: 'job', jobId: j.id });
  acts.push({ type: 'layLow' }, { type: 'launder' });
  return acts.map((a) => toOption(s, a));
}

export function describeAction(s: GameState, a: Action): ActionOption {
  return toOption(s, a);
}

/** Apply one planning action. Throws SimError if it is not allowed (check `enabled` first). */
export function applyAction(state: GameState, a: Action): GameState {
  const d = defFor(state, a);
  const reason = reasonFor(state, d);
  if (reason) throw new SimError(reason);
  const s = clone(state);
  s.focus -= d.cost.focus;
  s.bags -= d.cost.bags;
  s.spirit -= d.cost.spirit;
  d.apply(s); // computed from the pre-action state (e.g. lay low's Focus burn)
  if (a.type !== 'setProduction') s.yearStats.actions[a.type] = (s.yearStats.actions[a.type] ?? 0) + 1;
  normalise(s);
  checkGameOver(s);
  return s;
}

/** Convenience: same as applyAction with setProduction. */
export function setProduction(state: GameState, plan: Partial<Record<GiftCategory, number>>): GameState {
  return applyAction(state, { type: 'setProduction', plan });
}

