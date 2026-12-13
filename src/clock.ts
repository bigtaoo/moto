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
//
// Telemetry keeps the device's own clock (src/telemetry.ts, src/collect.ts): it reports what happened.

import { dayOf } from './metrics';

const DAY_MS = 86_400_000;
/** The furthest back the clock is held, in days; past it the device is believed. */
export const HEAL_DAYS = 7;

/** The latest UTC day the game has seen (days since 1970), 0 before any. */
let seen = 0;

/** The save's latest day, read at load: the clock holds at it as at any day seen this session. */
export function primeClock(day: number): void {
  if (Number.isFinite(day) && day > seen) seen = Math.floor(day);
}

/** The latest day seen, for the save. */
export const seenDay = (): number => seen;

/** Tests only: forget every day seen. */
export function resetClock(): void {
  seen = 0;
}

/** Now, in ms since 1970, as the game counts it: `ms` (the device's clock), held at the latest day seen. */
export function gameNow(ms = Date.now()): number {
  const d = dayOf(ms);
  if (d >= seen || seen - d > HEAL_DAYS) {
    seen = d;
    return ms;
  }
  return ms + (seen - d) * DAY_MS;
}
