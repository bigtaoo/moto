// T11 (§3.3.134): the welcome back. A player who has been away three days or more finds a gift on the title
// and a short goal -- three races in three days -- that pays again. At most one in seven days, so a clock
// pushed forward for it buys one gift a week at most; a clock set back never lowers the last day seen
// (src/live.ts), so it can neither give a second one nor reopen a goal.

import { dayOf } from './metrics';
import { welcomeOpen } from './opens';
import { liveOf, type Back } from './live';
import { addPts } from './season';
import type { Save } from './meta';

/** Days away before the welcome back, and the days between two of them. */
export const AWAY_DAYS = 3;
export const WB_EVERY = 7;
/** The gift, before the day multiplier, and its show money. */
export const WB_CASH = 600;
export const WB_SHOW = 300;
/** The goal: races, the days to ride them in, and what it pays. */
export const WB_RACES = 3;
export const WB_DAYS = 3;
export const WB_GOAL_CASH = 800;
export const WB_GOAL_PTS = 150;

const round10 = (n: number): number => Math.round(n / 10) * 10;

export interface Gift {
  away: number;
  cash: number;
  show: number;
  /** The goal's pay, shown with the gift. */
  goalCash: number;
}

/**
 * The title has been seen at `now`: note the day, and if the player has been away long enough, give the
 * welcome back (paid here, at once) and start its goal. Null when there is nothing to give.
 */
export function visit(save: Save, now: number, mult: number): Gift | null {
  const l = liveOf(save, now);
  const day = dayOf(now);
  const was = l.vis;
  if (day > was) l.vis = day;
  // a first visit since this came in has nothing to measure from; nor does a day not later than the last
  if (was === 0 || day <= was) return null;
  const away = day - was;
  if (away < AWAY_DAYS || !welcomeOpen(save)) return null;
  if (l.wbAt > 0 && day - l.wbAt < WB_EVERY) return null;
  l.wbAt = day;
  l.wb = { day, n: 0, paid: false };
  const g: Gift = { away, cash: round10(WB_CASH * mult), show: WB_SHOW, goalCash: round10(WB_GOAL_CASH * mult) };
  save.cash += g.cash;
  save.show += g.show;
  return g;
}

/** Whether the welcome back's goal is still running at `day`. */
export const goalOn = (b: Back | null, day: number): b is Back =>
  !!b && !b.paid && day >= b.day && day < b.day + WB_DAYS;

/** A race is over (src/raceTally.ts): note the day, count it towards the goal, pay the goal when it is met.
 *  Returns the cash paid (0 most races). */
export function backRace(save: Save, now: number, mult: number): number {
  const l = liveOf(save, now);
  const day = dayOf(now);
  if (day > l.vis) l.vis = day;
  const b = l.wb;
  if (!goalOn(b, day)) return 0;
  b.n++;
  if (b.n < WB_RACES) return 0;
  b.paid = true;
  const cash = round10(WB_GOAL_CASH * mult);
  save.cash += cash;
  addPts(save, l, WB_GOAL_PTS);
  return cash;
}
