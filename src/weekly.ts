// S14: the weekly tasks -- six a UTC week (Monday to Monday, the same weeks as the weekly mutator in
// src/sim/fun.ts), bigger than the day's three (src/daily.ts) and the same for everyone that week. Each one
// pays when it is done; all six give the week's prize, a look only the weeks give (src/wardrobe.ts EPIC).
// Pure functions over the save's `col.wk`, so they are tested. This half is the calendar and the counts, which the
// title card reads; what a race adds and what a task pays is src/weekPay.ts (§3.3.262: it knows every look there is,
// and the first screen does not need them).
//
// The clock: a week is `weekOf(gameNow())`, from UTC milliseconds, so the player's time zone never moves
// it. A clock put back a few days is held at the latest day seen (src/clock.ts), so nothing starts over and
// nothing pays twice; any other change of week starts that week afresh, as the next Monday would. Before
// §3.3.120 a saved week later than the clock's was kept, so a clock pushed years ahead and set right froze
// the tasks until that far week came.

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

/** The weekly state from a save's JSON (junk: a fresh `week`); then `weeklyFor` decides if it still holds. */
export function readWeekly(v: unknown, week: number): Weekly {
  const o = v as Partial<Weekly> | undefined;
  if (!o || typeof o !== 'object' || !Number.isInteger(o.week) || !Array.isArray(o.prog)) return newWeekly(week);
  const was = o.prog;
  const prog = Array.from({ length: PER_WEEK }, (_, i) => Math.max(0, Math.floor(Number(was[i]) || 0)));
  return weeklyFor({ week: o.week as number, prog, prize: o.prize === true }, week);
}
