// The game's clock (§3.3.120): the device's, except that it never runs backwards by a few days. The day's
// challenges, the login streak, the ad caps and the week's tasks are all keyed on the UTC day or week, so a
// clock put back a day used to hand them all out again. Without asking a server for the time, which the
// game does not do, the one thing it can know is the latest day it has seen; that is kept in the save.
//
// - The clock behind that day by up to HEAL_DAYS: the game holds at the latest day seen (the same time of
//   day, on that day) until the real one catches up. Nothing is paid twice.
// - Further behind than that: the day it had seen was the odd one out -- a clock pushed far ahead, then set
//   right -- so the device is believed again, and a week's tasks frozen on a week years away start over.
//   The price: a clock put back more than HEAL_DAYS does reopen the days in between.
// - Pushed forward (§3.3.206): each new day the game comes to, whether the next one or one a year on, uses up
//   one of SPARE_DAYS, and a race run gives one back. With none left it holds at the latest day seen until a
//   race is run. So being away costs a day however long it was, a race a day is never held, and a clock
//   pushed on day after day gives no more than the races behind it. Nothing is taken away for it.
//
// Telemetry keeps the device's own clock (src/telemetry.ts, src/collect.ts): it reports what happened.

import { dayOf } from './metrics';

const DAY_MS = 86_400_000;
/** The furthest back the clock is held, in days; past it the device is believed. */
export const HEAL_DAYS = 7;

/** New days there may be beyond the races run. The flea market counts its days of goods by the same number. */
export const SPARE_DAYS = 7;
/** No more are saved up than this, a year's: nobody looks in for a year without a race. */
export const MOST_DAYS = 366;

/** The latest UTC day the game has seen (days since 1970), 0 before any. */
let seen = 0;
/** New days it may still come to before a race is run. */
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
  // set right from far ahead it is believed with no days left too, or it would hold there for years
  if (d === seen || seen - d > HEAL_DAYS || (d > seen && left > 0)) {
    if (seen && d !== seen) left = Math.max(0, left - 1); // the first day there is costs nothing
    seen = d;
    return ms;
  }
  return ms + (seen - d) * DAY_MS;
}
