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

/** A day kept in the save's live part, as it was read: anything else there counts as never. */
const dayIn = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) > 0 ? (v as number) : 0);
/** The last day the title was seen; 0: never. Read without touching the save, unlike `liveOf`. */
export const lastSeen = (save: Pick<Save, 'live'>): number => dayIn(save.live.vis);

/** What the title would give at `now`, had it been seen then: nothing is paid and nothing is noted (P05, the return
 *  page works its rows out before it pays any). Null when there is nothing to give. */
export function backDue(save: Save, now: number, mult: number): Gift | null {
  const was = lastSeen(save);
  const wbAt = dayIn(save.live.wbAt);
  const day = dayOf(now);
  // a first visit since this came in has nothing to measure from; nor does a day not later than the last
  if (was === 0 || day <= was) return null;
  const away = day - was;
  if (away < AWAY_DAYS || !welcomeOpen(save)) return null;
  if (wbAt > 0 && day - wbAt < WB_EVERY) return null;
  return { away, cash: round10(WB_CASH * mult), show: WB_SHOW, goalCash: round10(WB_GOAL_CASH * mult) };
}

/**
 * The title has been seen at `now`: note the day, and if the player has been away long enough, give the
 * welcome back (paid here, at once) and start its goal. Null when there is nothing to give.
 */
export function visit(save: Save, now: number, mult: number): Gift | null {
  const l = liveOf(save, now);
  const day = dayOf(now);
  const g = backDue(save, now, mult);
  if (day > l.vis) l.vis = day;
  if (!g) return null;
  l.wbAt = day;
  l.wb = { day, n: 0, paid: false };
  save.cash += g.cash;
  save.show += g.show;
  return g;
}

/** Whether the welcome back's goal is still running at `day`. */
export const goalOn = (b: Back | null, day: number): b is Back =>
  !!b && !b.paid && day >= b.day && day < b.day + WB_DAYS;

/** A race is over (src/raceTally.ts): count it towards the goal, pay the goal when it is met. The day is noted for a
 *  player too new for the welcome back, whose title does not.
 *  Returns the cash paid (0 most races). */
export function backRace(save: Save, now: number, mult: number): number {
  const l = liveOf(save, now);
  const day = dayOf(now);
  // P05: a race started before the return page was up does not take its day: the next title still opens it
  if (day > l.vis && !(l.vis && welcomeOpen(save))) l.vis = day;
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
