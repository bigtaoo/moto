// S14: what a race adds to the week's tasks (src/weekly.ts) and what they pay: cash a task, and the week's prize for
// all six. Counted at a race's end by src/raceTally.ts, moved a step by an ad (src/adSlots.ts), shown by
// src/view/weekPage.ts. §3.3.262: apart from the tasks themselves, because the prizes bring every look in the game
// (src/wardrobe.ts) and the title card, which only counts tasks, is on the first screen.

import { EPIC, give, owns, type Look } from './wardrobe';
import type { WearSave } from './shop';
// Knockdowns in a row that make a chain for `chain`: the day's own number, not a copy of it (§3.3.120).
import { CHAIN_LINKS } from './daily';
import { WGOALS, tasksFor, weekRows, type WKind, type Weekly } from './weekly';

/** Cash for a task, times the stage's day multiplier (src/rewards.ts dayMult), and show money for a prize
 * that is already owned (every epic look in the save). */
export const WEEK_PAY = 400;
export const PRIZE_SHOW = 3000;

/** What a race counts towards the week. */
export interface WeekRace {
  /** A cup race; side races (free, shift, daily) count only for `side` and `theme`. */
  cup: boolean;
  place: number;
  kos: number;
  shoves: number;
  near: number;
  chain: number;
  grudge: number;
  /** Crossed the line holding the frying pan. */
  pan: boolean;
  /** Knocked the boss down. */
  boss: boolean;
  /** A free race on this week's theme. */
  theme: boolean;
}

function amount(k: WKind, r: WeekRace): number {
  if (k === 'side') return r.cup ? 0 : 1;
  if (k === 'theme') return r.theme ? 1 : 0;
  if (!r.cup) return 0;
  switch (k) {
    case 'kos':
      return r.kos;
    case 'wins':
      return r.place === 1 ? 1 : 0;
    case 'podium':
      return r.place >= 1 && r.place <= 3 ? 1 : 0;
    case 'near':
      return r.near;
    case 'shoves':
      return r.shoves;
    case 'grudge':
      return r.grudge;
    case 'pan':
      return r.pan ? 1 : 0;
    case 'races':
      return 1;
    case 'chain':
      return r.chain >= CHAIN_LINKS ? 1 : 0;
    case 'boss':
      return r.boss ? 1 : 0;
  }
}

/** The look week `w` gives: its turn in EPIC, or the next one the save lacks; null once it has them all. */
export function prizeFor(week: number, save: WearSave): Look | null {
  for (let n = 0; n < EPIC.length; n++) {
    const l = EPIC[(((week + n) % EPIC.length) + EPIC.length) % EPIC.length];
    if (!owns(save, l)) return l;
  }
  return null;
}

export interface WeekOutcome {
  /** Tasks this race finished. */
  done: WKind[];
  cash: number;
  /** All six done with this race: the prize given (a look), or its show money when there was none left. */
  prize: Look | null;
  show: number;
}

/**
 * Count a finished race on `w` (changed in place) and pay what it finished: cash for each task (`mult`, the
 * stage's day multiplier) and the prize once all six are done. The caller adds `cash` and `show` to the save.
 */
export function scoreWeek(w: Weekly, r: WeekRace, mult: number, save: WearSave): WeekOutcome {
  const done: WKind[] = [];
  tasksFor(w.week).forEach((kind, i) => {
    const goal = WGOALS[kind];
    const was = w.prog[i] ?? 0;
    if (was >= goal) return;
    w.prog[i] = Math.min(goal, was + amount(kind, r));
    if (w.prog[i] >= goal) done.push(kind);
  });
  return paid(w, done, mult, save);
}

/** Pay for the tasks just `done` on `w`, and the prize if that finished all six. */
function paid(w: Weekly, done: WKind[], mult: number, save: WearSave): WeekOutcome {
  let prize: Look | null = null;
  let show = 0;
  if (!w.prize && weekRows(w).every((x) => x.done)) {
    w.prize = true;
    prize = prizeFor(w.week, save);
    if (prize) give(save, prize);
    else show = PRIZE_SHOW;
  }
  return { done, cash: done.length * Math.round(WEEK_PAY * mult), prize, show };
}

/** S16: how far one rewarded ad moves a task (src/adSlots.ts `week_step`): a fifth of it, rounded up. */
export const weekStep = (k: WKind): number => Math.ceil(WGOALS[k] / 5);

/**
 * S16: move task `i` one step (`weekStep`) for an ad, paying it, and the prize, as a race that did the
 * same would. Null when there is no such task or it is already done: nothing changes then.
 */
export function stepWeek(w: Weekly, i: number, mult: number, save: WearSave): WeekOutcome | null {
  const kind = tasksFor(w.week)[i];
  if (!kind) return null;
  const goal = WGOALS[kind];
  const was = w.prog[i] ?? 0;
  if (was >= goal) return null;
  w.prog[i] = Math.min(goal, was + weekStep(kind));
  return paid(w, w.prog[i] >= goal ? [kind] : [], mult, save);
}
