// The game's clock (§3.3.120): the device's, except that it never runs backwards by a few days. The day's
// challenges, the login streak, the ad caps and the week's tasks are all keyed on the UTC day or week, so a
// clock put back a day used to hand them all out again. Without asking a server for the time, which the
// game does not do, the one thing it can know is the latest day it has seen; that is kept in the save.
//
// - The clock behind that day by up to HEAL_DAYS: the game holds at the latest day seen (the same time of
//   day, on that day) until the real one catches up. Nothing is paid twice.
// - Further behind than that: the day it had seen was the odd one out -- a clock pushed far ahead, then set
//   right -- so the device is believed again, and a week's tasks frozen on a week years away start over. That
//   too uses up one of SPARE_DAYS (§3.3.215): it reopens days gone by, so it cannot be had for nothing.
// - Pushed forward (§3.3.206): the days skipped are taken off SPARE_DAYS, and a race run gives one back. Never
//   more than there are, nor more than SPARE_DAYS: who was away stands on the real day at once. A jump past
//   HEAL_DAYS leaves the last one, to set a wrong clock right with (§3.3.215).
// - With none left it holds at the latest day seen, both ways, until a race is run. So a race a day is never
//   held, a clock moved about gives no more days than the races behind it, and nothing is taken away for it.
//   The price: who looks in after days away, day upon day without a race, waits for one race.
//
// Telemetry keeps the device's own clock (src/telemetry.ts, src/collect.ts): it reports what happened.

import { dayOf } from './metrics';

const DAY_MS = 86_400_000;
/** The furthest back the clock is held, in days; past it the device is believed. */
export const HEAL_DAYS = 7;

/** Days there may be beyond the races run. */
export const SPARE_DAYS = 7;
/** No more are saved up than this, a year's: nobody looks in for a year without a race. */
export const MOST_DAYS = 366;

/** The latest UTC day the game has seen (days since 1970), 0 before any. */
let seen = 0;
/** Days it may still go on by before a race is run. */
let left = SPARE_DAYS;

/** Whether a save's day has been read this session. */
let primed = false;

/** The save's latest day and what days it has left, read at load: the clock goes on from them. The first save read
 *  is believed over what was asked of the clock before it (a new save looks at the day while the old one is being
 *  read), or a reload would give the days back; after that only a later day counts, and of two saves of one day,
 *  this device's and the cloud's, the one with more left. */
export function primeClock(day: number, days = SPARE_DAYS): void {
  if (!Number.isFinite(day) || day <= 0 || (primed && day < seen)) return;
  left = primed && day === seen ? Math.max(left, days) : days;
  seen = Math.floor(day);
  primed = true;
}

/** The latest day seen and the days left, for the save. */
export const seenDay = (): number => seen;
export const daysLeft = (): number => left;

/** A race of any kind is over: worth one more new day. */
export function raced(): void {
  left = Math.min(MOST_DAYS, left + 1);
}

/** Tests only: forget every day seen. */
export function resetClock(): void {
  seen = 0;
  left = SPARE_DAYS;
  primed = false;
}

/** Now, in ms since 1970, as the game counts it: `ms` (the device's clock), held at the latest day seen. */
export function gameNow(ms = Date.now()): number {
  const d = dayOf(ms);
  const on = d - seen;
  // the first day there is costs nothing
  if (seen && on) {
    if (!left || (on < 0 && -on <= HEAL_DAYS)) return ms - on * DAY_MS;
    left -= on < 0 ? 1 : on > HEAL_DAYS ? Math.min(SPARE_DAYS, Math.max(1, left - 1)) : Math.min(on, left);
  }
  seen = d;
  return ms;
}

/** Whether the device is on a later day than the game, which waits for a race. */
export const holding = (ms = Date.now()): boolean => !left && dayOf(ms) > seen;
