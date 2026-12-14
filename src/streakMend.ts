// T07 (§3.3.127): mending a login streak broken by one missed day. On the day the player comes back after
// missing exactly one, the run they had (`Streak.lost`, set by rewards.ts `visit`) can be put back -- for
// cash, priced off the stage and the run's length, or for a rewarded ad (src/adSlots.ts 'streak_mend') --
// once a UTC week. Today then counts as the day after the run, and pays as that day would have; the
// difference is paid on the spot. Rules over the save; the button is on the streak's calendar
// (src/view/weekPage.ts).

import { storeSave, type Save } from './meta';
import { dayMult, STREAK_PAY, type Streak } from './rewards';
import { stage } from './sim/ladder';
import { weekOf } from './weekly';
import { today } from './daily';
import * as funnel from './funnel';

const DAY = 86_400_000;

export const MEND = {
  /**
   * The price per day of the run (up to a week's worth), times the day's multiplier: a 7-day run is
   * $1,050 at the first stage. Mending it is worth today's day-8 pay over day 1's and the climb back
   * through days 2-7 the player does not have to do again, about $3,500 at the same stage; a 2-day run
   * costs $300 against about $800. Worth it, never free.
   */
  perDay: 150,
  days: 7,
};

const mult = (save: Save): number => dayMult(stage(save.div, save.tier, save.endless).prize);

/** Whether today's visit broke a run that can be mended now: it is still today, and none was this week. */
export const mendable = (s: Streak, day = today()): boolean =>
  s.lost > 0 && s.day === day && s.n === 1 && s.mendWk !== weekOf(day * DAY);

/** What mending costs in cash, rounded to ten. */
export const mendPrice = (save: Save): number =>
  Math.round((MEND.perDay * mult(save) * Math.min(save.streak.lost, MEND.days)) / 10) * 10;

/**
 * Put the run back and pay today's difference (twice, if the day's pay was already doubled by an ad).
 * Returns the cash it paid, or null if there is nothing to mend.
 */
export function mend(save: Save, day = today()): number | null {
  const s = save.streak;
  if (!mendable(s, day)) return null;
  s.n = s.lost + 1;
  s.lost = 0;
  s.mendWk = weekOf(day * DAY);
  // a day that paid nothing (a new player's tutorial day) keeps paying nothing
  if (!s.pay) return 0;
  const pay = Math.round(STREAK_PAY[Math.min(s.n, STREAK_PAY.length) - 1] * mult(save));
  const more = Math.max(0, pay - s.pay) * (s.doubled ? 2 : 1);
  s.pay = pay;
  save.cash += more;
  return more;
}

/** Mend for cash: what it paid back, or null if it can't be mended or the cash is short. */
export function mendForCash(save: Save, day = today()): number | null {
  if (!mendable(save.streak, day)) return null;
  const price = mendPrice(save);
  if (save.cash < price) return null;
  save.cash -= price;
  return mend(save, day);
}

/**
 * Mend from a button, by cash or for a watched ad, keep it and say so (`streak_mend`). Whether it was mended.
 * The ad's slot keeps the save itself after the grant (src/adSlots.ts); the cash one is kept here.
 */
export function mendNow(save: Save, via: 'cash' | 'ad'): boolean {
  const lost = save.streak.lost;
  const cost = via === 'cash' ? mendPrice(save) : 0;
  const paid = via === 'cash' ? mendForCash(save) : mend(save);
  if (paid === null) return false;
  if (via === 'cash') storeSave(save);
  funnel.event('streak_mend', { via, lost, n: save.streak.n, cost, paid });
  return true;
}
