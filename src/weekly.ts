// S14: the weekly tasks -- six a UTC week (Monday to Monday, the same weeks as the weekly mutator in
// src/sim/fun.ts), bigger than the day's three (src/daily.ts) and the same for everyone that week. Each one
// pays when it is done; all six give the week's prize, a look only the weeks give (src/wardrobe.ts EPIC).
// Pure functions over the save's `col.wk`, so they are tested; counted at a race's end by src/raceTally.ts.
//
// The clock: a week is `weekOf(gameNow())`, from UTC milliseconds, so the player's time zone never moves
// it. A clock put back a few days is held at the latest day seen (src/clock.ts), so nothing starts over and
// nothing pays twice; any other change of week starts that week afresh, as the next Monday would. Before
// §3.3.120 a saved week later than the clock's was kept, so a clock pushed years ahead and set right froze
// the tasks until that far week came.

import { EPIC, give, owns, type Look } from './wardrobe';
import type { WearSave } from './shop';
// Knockdowns in a row that make a chain for `chain`: the day's own number, not a copy of it (§3.3.120).
import { CHAIN_LINKS } from './daily';

export type WKind =
  | 'kos'
  | 'wins'
  | 'podium'
  | 'near'
  | 'shoves'
  | 'grudge'
  | 'pan'
  | 'races'
  | 'theme'
  | 'chain'
  | 'side'
  | 'boss';
/** How much of each a week asks for: a week is about 30-40 races for a player who comes most days. */
export const WGOALS: Record<WKind, number> = {
  kos: 120,
  wins: 3,
  podium: 8,
  near: 40,
  shoves: 25,
  grudge: 15,
  pan: 3,
  races: 15,
  theme: 3,
  chain: 6,
  side: 4,
  boss: 2,
};
const KINDS = Object.keys(WGOALS) as WKind[];
export const PER_WEEK = 6;
/** Cash for a task, times the stage's day multiplier (src/rewards.ts dayMult), and show money for a prize
 * that is already owned (every epic look in the save). */
export const WEEK_PAY = 400;
export const PRIZE_SHOW = 3000;

/** The UTC week (Monday 00:00 to Monday 00:00) an instant is in: day 0 (1970-01-01) was a Thursday. */
export const weekOf = (ms: number): number => Math.floor((Math.floor(ms / 86_400_000) + 3) / 7);
/** When week `w` ends (the next Monday 00:00 UTC), in ms. */
export const weekEnd = (w: number): number => ((w + 1) * 7 - 3) * 86_400_000;

export interface Weekly {
  week: number;
  /** Progress per task, in the order `tasksFor` gives them. */
  prog: number[];
  /** The week's prize was given. */
  prize: boolean;
}
export const newWeekly = (week: number): Weekly => ({ week, prog: Array(PER_WEEK).fill(0), prize: false });

/** The week's tasks: six different kinds, picked by the week number. `theme` is always one of them. */
export function tasksFor(week: number): WKind[] {
  let h = (week * 2246822519) >>> 0;
  const pool = KINDS.filter((k) => k !== 'theme');
  const out: WKind[] = ['theme'];
  while (out.length < PER_WEEK) {
    h = (Math.imul(h ^ (h >>> 13), 3266489917) + 0x7f4a7c15) >>> 0;
    out.push(pool.splice(h % pool.length, 1)[0]);
  }
  // the theme is not always first: its place moves with the week too
  const at = h % PER_WEEK;
  [out[0], out[at]] = [out[at], out[0]];
  return out;
}

/**
 * The state to use in `week`: the same week keeps what is stored, and any other starts afresh. A clock put
 * back a few days never asks for an earlier week (src/clock.ts holds it at the latest day seen), so a week
 * is not counted or paid twice; one far ahead in the save, from a clock set right again, no longer freezes
 * the tasks until it comes round (§3.3.120).
 */
export const weeklyFor = (w: Weekly | undefined, week: number): Weekly => (w && w.week === week ? w : newWeekly(week));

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

export interface WeekRow {
  kind: WKind;
  goal: number;
  prog: number;
  done: boolean;
}
export function weekRows(w: Weekly): WeekRow[] {
  return tasksFor(w.week).map((kind, i) => {
    const goal = WGOALS[kind];
    const prog = Math.min(goal, w.prog[i] ?? 0);
    return { kind, goal, prog, done: prog >= goal };
  });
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

/** The weekly state from a save's JSON (junk: a fresh `week`); then `weeklyFor` decides if it still holds. */
export function readWeekly(v: unknown, week: number): Weekly {
  const o = v as Partial<Weekly> | undefined;
  if (!o || typeof o !== 'object' || !Number.isInteger(o.week) || !Array.isArray(o.prog)) return newWeekly(week);
  const was = o.prog;
  const prog = Array.from({ length: PER_WEEK }, (_, i) => Math.max(0, Math.floor(Number(was[i]) || 0)));
  return weeklyFor({ week: o.week as number, prog, prize: o.prize === true }, week);
}
