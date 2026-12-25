// The licence office's rules (G10, docs/养成系统方案.md §6.1). A career's class is `save.reborn`, D to Legend.
//
// The exam: once the class's Legend season is won, one race against a boss who is worth the next class's first
// season. In front of him at the line is a pass. The promotion waits for the player's own tap: a class can be
// stayed in, and its endless levels ridden on.
// The skip: from class C on, a career 1.3 times as strong as its season asks for may settle a whole cup in one
// race. First place takes it, at six tenths of the bonus (src/career.ts); anything else costs nothing.
//
// Either is a cup of a single race (src/rebirthRule.ts), whose last race, the boss race, is its first.

import { gameNow } from '../../clock';
import { type Cup, GATE_AT, newCup, readCup } from '../../cup';
import { event } from '../../funnel';
import { reached } from '../../garageRules';
import type { Save } from '../../meta';
import { examDue, LAST_CLASS, oneRace, sitting } from '../../rebirthRule';
import { promote, type Promoted } from '../../rebirth';
import { DIVISIONS } from '../../sim/ladder';
import { bare, foeOf, heldBack, metAt, raceClass } from '../core/build';
import { licencePieces } from '../box/table';
import { titleGear } from '../box/title';
import type { Finish, Rules } from '../core/dept';
import { LEVEL, power, recommended } from '../core/power';
import { classOf } from '../core/price';
import { lab, type Lab } from '../core/run';
import { count, part } from '../core/state';
import { give } from '../core/wallet';
import { SKIP_AT } from './numbers';

/** Safe crates for a career rebuilt before the licences: one for every two rebuilds, at most three. */
const BACK_PAY = 3;

export type Paper = 'exam' | 'skip';

/** The office's record. */
export interface Office {
  /** The class last reached by an exam. Not the save's own class: a career rebuilt before G10 (`heldBack`). */
  earned: number;
  /** The exam is passed and the new licence not taken yet. */
  passed: boolean;
  /** The single race that is on: which, and the races run when it was asked for. An exam also keeps the division,
   *  the near miss and the cup it took the career from, for `callOff` and for a reload (src/meta.ts); missing or
   *  broken, there is nothing to put back. Ridden, they are gone: the page says so before. */
  on: { paper: Paper; races: number; div?: number; gate?: number; cup?: Cup } | null;
  /** The races run when the last single race was settled: the crew pays no cards for it (§3.3.207). */
  done?: number;
}

export function officeOf(save: Save): Office {
  const r = part(save, 'licence') as Partial<Office>;
  if (count(r.earned) === null) r.earned = 0;
  r.passed = r.passed === true && examDue(save);
  const on = r.on as Office['on'] | undefined;
  if (!on || count(on.races) === null || (on.paper !== 'exam' && on.paper !== 'skip')) r.on = null;
  return r as Office;
}

/** The power the exam is a fair fight at. */
export const examPower = (save: Save): number => Math.round(foeOf(Math.min(LAST_CLASS, classOf(save) + 1), 0) * LEVEL);

/** The power from which the running season's cups can be skipped. */
export const skipPower = (save: Save): number => Math.ceil(recommended(classOf(save), save.tier) * SKIP_AT);

/**
 * Whether the next cup can be settled in one race. Not in class D, not with a cup begun or a near miss banked
 * (`save.gate`: a podium is enough for that one), not when the exam is next or past the last title. And only at
 * the furthest division reached: back down, one race would win the same promotion and its crate over and over
 * (§3.3.205).
 */
export const skipDue = (save: Save, now: number, l: Lab = lab): boolean =>
  classOf(save) > 0 &&
  save.cup.race === 0 &&
  !oneRace(save) &&
  !save.gate &&
  !save.endless &&
  save.div >= reached(save) &&
  raceClass(l, save) === classOf(save) &&
  power(l, save, now) >= skipPower(save);

/** Which single race is up next, asked for and not ridden yet. */
export const paperOf = (save: Save): Paper | null => (sitting(save) ? 'exam' : oneRace(save) ? 'skip' : null);

/** Ask for the exam or the skip: the career's next cup race is that one. The caller stores the save. */
export function sit(save: Save, paper: Paper, now: number, l: Lab = lab): boolean {
  if (paper === 'exam' ? !examDue(save) || officeOf(save).passed : !skipDue(save, now, l)) return false;
  const o = officeOf(save);
  const { races, div, gate, cup } = save;
  if (paper === 'exam') {
    // asked for again after a reload dropped the race: what the first asking put away still stands
    o.on = o.on?.paper === paper && o.on.races === races ? o.on : { paper, races, div, gate, cup };
    save.div = DIVISIONS.length - 1;
    save.gate = 0; // a near miss of the endless cup this breaks off
  } else o.on = { paper, races };
  save.cup = newCup(1);
  return true;
}

/** Call it off: the ordinary cup again, where the exam found it. */
export function callOff(save: Save): void {
  const o = officeOf(save);
  if (oneRace(save)) save.cup = readCup(o.on?.cup);
  if (o.on?.paper === 'exam') {
    const div = count(o.on.div);
    const gate = count(o.on.gate);
    if (div !== null && div <= reached(save)) save.div = div;
    if (gate !== null && gate < GATE_AT) save.gate = gate;
  }
  o.on = null;
}

/** What the results card's row says about the race. */
export interface Marked {
  paper: Paper;
  won: boolean;
}

/** Mark the race just settled, if it was one of the office's. */
function mark(save: Save, f: Finish): Marked | null {
  const o = officeOf(save);
  const { on } = o;
  if (!on || f.kind !== 'cup' || !f.w) return null;
  o.on = null;
  // another race was ridden in between, after a reload: that one was an ordinary cup's
  if (save.races !== on.races + 1 || f.w.boss < 0) return null;
  o.done = save.races;
  const at = { cls: classOf(save), power: power(lab, save, f.now), place: f.place };
  if (on.paper === 'skip') {
    const won = f.place === 1;
    event('skip_cup', { ...at, tier: f.w.div.tier, div: f.w.divIndex, won: won ? 1 : 0 });
    return { paper: 'skip', won };
  }
  const won = f.place < f.w.placeOf(f.w.riders[f.w.boss]);
  if (won) o.passed = true;
  event('class_exam', { ...at, asked: examPower(save), won: won ? 1 : 0 });
  return { paper: 'exam', won };
}

/** Take the licence the exam was passed for. The caller stores the save. */
export function takeLicence(save: Save, now: number): Promoted | null {
  const o = officeOf(save);
  if (!o.passed) return null;
  const at = { races: save.races, endless: save.endless, cash: save.cash, power: power(lab, save, now) };
  const p = promote(save);
  if (!p) return null;
  o.passed = false;
  o.on = null;
  o.earned = save.reborn;
  give(save, { boxes: { safe: 1 } }, 'licence');
  titleGear(save, licencePieces(classOf(save)), 'licence');
  event('class_up', { cls: p.n, pay: p.pay, paint: p.paint, ...at });
  return p;
}

/** The power a career held back needs to meet the rivals of its own class, or 0: it does already. As the page counts
 *  power, which is more than what the class goes by (`bare`): the weapon packed, the speed. */
export function heldPower(save: Save, l: Lab = lab): number {
  if (!heldBack(save)) return 0;
  const [mine, asks] = [bare(l, save), metAt(save, classOf(save))];
  return mine < asks ? Math.ceil((asks * power(l, save, gameNow())) / mine) : 0;
}

export const rules: Rules = {
  /** From the second season on: the exam is something to ride for by then. A career past class D always. */
  open: (s) => s.reborn > 0 || s.tier > 0,
  first(s) {
    const save = s as Save;
    officeOf(save);
    const safe = Math.min(BACK_PAY, Math.ceil(save.reborn / 2));
    if (safe > 0) give(save, { boxes: { safe } }, 'licence');
  },
  settle: (s, f) => mark(s as Save, f),
  /** One: a licence to take, or an exam the player is up to. */
  dot(s, now) {
    const save = s as Save;
    const o = officeOf(save);
    return o.passed || (examDue(save) && !sitting(save) && power(lab, save, now) >= examPower(save)) ? 1 : 0;
  },
};
