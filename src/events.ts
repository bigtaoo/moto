// T11 (§3.3.134): the timed events. One a UTC week, three to five days long, always ending with the week
// (Monday 00:00 UTC), so it never runs into the next one and the calendar reads the same for everyone.
// Each has its own set of rules, made only of what the race can already do -- one mutator from
// src/sim/fun.ts with the cup's boss, a weapon from the start or the pit's teammate -- so nothing in
// src/sim moves. Its own board is your own best five runs this week (Playgama's boards keep the best score
// ever, which an event that comes back would never beat); its own rewards are a first-run purse and three
// score goals, paid the moment they are reached. When the event ends, what was not reached is gone.

import type { Mutator } from './sim/fun';
import type { WeaponKind } from './sim/config';
import { spin } from './dice';
import { dayOf } from './metrics';
import { weekOf } from './weekly';
import { liveOf, type Live } from './live';
import { addPts, PTS } from './season';
import { isOpen } from './opens';
import type { Save } from './meta';
import type { Free } from './free';
import { eventDays } from './remote';

export interface Recipe {
  id: string;
  mut: Mutator;
  boss?: boolean;
  weapon?: WeaponKind;
  wingman?: boolean;
}

/** The rule sets, in the order the weeks walk them: every one once in eight weeks, never twice running. */
export const RECIPES: readonly Recipe[] = [
  { id: 'moonboss', mut: 'lowgrav', boss: true },
  { id: 'batpair', mut: 'bats', wingman: true },
  { id: 'chickhead', mut: 'bigheads', weapon: 'chicken' },
  { id: 'jam', mut: 'traffic', boss: true },
  { id: 'oilchase', mut: 'police', weapon: 'oil' },
  { id: 'noodlemoon', mut: 'lowgrav', weapon: 'noodle' },
  { id: 'bigboss', mut: 'bigheads', boss: true, wingman: true },
  { id: 'foamjam', mut: 'traffic', weapon: 'foam' },
];
const STEP = 3; // coprime with the eight: a walk, not a hash, so no week repeats the last

export interface EventWeek {
  /** The UTC week it belongs to (src/weekly.ts `weekOf`). */
  w: number;
  recipe: Recipe;
  /** Its first day and the day after its last (`dayOf` days), and its length. */
  from: number;
  to: number;
  days: number;
  /** The track every run of it uses, the same for everyone. */
  seed: number;
}

const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** The event of week `w` on its own days: 3-5 of them, ending as the week ends. */
export function eventOf(w: number): EventWeek {
  const days = 3 + (spin(w, 1) % 3);
  const to = 7 * w + 4; // the next week's Monday: week w starts on day 7w - 3
  return {
    w,
    recipe: RECIPES[mod(w * STEP, RECIPES.length)],
    from: to - days,
    to,
    days,
    seed: (spin(w, 2) % 99991) + 1,
  };
}

/** P13: the event of week `w` as it runs, on other days if our server moved it (src/remote.ts); null if it is off. */
export function heldEvent(w: number): EventWeek | null {
  const e = eventOf(w);
  const on = eventDays(w);
  if (on === undefined) return e;
  return on && { ...e, from: on.from, to: on.to, days: on.to - on.from };
}

const runs = (e: EventWeek | null, day: number): e is EventWeek => e !== null && day >= e.from && day < e.to;

/** The event running at `now`, if one is. */
export function liveEvent(now: number): EventWeek | null {
  const e = heldEvent(weekOf(now));
  return runs(e, dayOf(now)) ? e : null;
}

/** The next event to start after `now` (this week's if it has not begun, else the next week's that has one). */
export function nextEvent(now: number): EventWeek {
  let w = weekOf(now);
  let e = heldEvent(w);
  // it ends: only the weeks named one by one in the server's file can be off
  while (!e || dayOf(now) >= e.from) e = heldEvent(++w);
  return e;
}

/** Every event day from `day` for `n` days: for the More page's two-week calendar. */
export function calendar(day: number, n: number): { day: number; ev: EventWeek | null }[] {
  const out: { day: number; ev: EventWeek | null }[] = [];
  for (let d = day; d < day + n; d++) {
    const e = heldEvent(Math.floor((d + 3) / 7));
    out.push({ day: d, ev: runs(e, d) ? e : null });
  }
  return out;
}

/** The free race an event run is: the career's own stage and garage, no stake, the event's rules; `name` is the event's, for the race's pill. */
export function eventFree(save: Save, e: EventWeek, name = ''): Free {
  const r = e.recipe;
  return {
    div: save.div,
    tier: save.tier,
    stake: 0,
    mut: r.mut,
    ev: { w: e.w, id: r.id, name, seed: e.seed, boss: r.boss === true, weapon: r.weapon, wingman: r.wingman === true },
  };
}

/** The score goals, on the week's best run, and what each pays. */
export const EV_GOALS: readonly { at: number; cash: number; show: number; pts: number }[] = [
  { at: 800, cash: 400, show: 0, pts: 50 },
  { at: 1600, cash: 0, show: 600, pts: 100 },
  { at: 2600, cash: 0, show: 1200, pts: 150 },
];
/** The first run of an event's week, before the multiplier. */
export const EV_FIRST = 500;
/** How many runs the week's board keeps. */
export const EV_TOP = 5;

export interface EvOutcome {
  score: number;
  /** The week's best before this run, and whether this run beat it. */
  was: number;
  best: boolean;
  first: boolean;
  /** Goals this run reached (indices into EV_GOALS). */
  goals: number[];
  cash: number;
  show: number;
  /** Progress-track points this run added (its run and its goals). */
  pts: number;
  /** Where this run sits on the week's board (1-based), 0 if off it. */
  rank: number;
  top: number[];
}

/**
 * Settle an event run: the board, the first-run purse, the goals reached. `mult` is the day multiplier of
 * the stage the career is on (src/rewards.ts `dayMult`). A run whose event has ended (the race began on the
 * Sunday and finished on the Monday) is counted on the week it was ridden for only if that week is still
 * the save's; otherwise it pays its first-run purse and nothing more.
 */
export function settleEvent(save: Save, w: number, score: number, now: number, mult: number): EvOutcome {
  const l: Live = liveOf(save, now);
  const ev = l.ev;
  const same = ev.w === w;
  const was = same ? ev.best : 0;
  const first = !same || ev.runs === 0;
  const out: EvOutcome = {
    score,
    was,
    best: score > was,
    first,
    goals: [],
    cash: 0,
    show: 0,
    pts: 0,
    rank: 0,
    top: [],
  };
  if (first) out.cash += Math.round((EV_FIRST * mult) / 10) * 10;
  if (same) {
    ev.runs++;
    if (score > ev.best) {
      l.ept += score - ev.best;
      ev.best = score;
    }
    ev.top = [...ev.top, score].sort((a, b) => b - a).slice(0, EV_TOP);
    out.rank = ev.top.indexOf(score) + 1;
    out.top = ev.top;
    while (ev.got < EV_GOALS.length && ev.best >= EV_GOALS[ev.got].at) {
      const g = EV_GOALS[ev.got];
      out.goals.push(ev.got);
      out.cash += Math.round((g.cash * mult) / 10) * 10;
      out.show += g.show;
      out.pts += g.pts;
      ev.got++;
    }
  }
  if (isOpen(save, 'track')) out.pts += PTS.event;
  else out.pts = 0;
  addPts(save, l, out.pts);
  save.cash += out.cash;
  save.show += out.show;
  return out;
}
