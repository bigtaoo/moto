// P05: what waits for a player who comes back the next day, on one page, and what will wait tomorrow. Every row is a
// reward or a fact that was there before, by its own rules and at its own price: the gift (src/tomorrow.ts), the
// welcome back (src/welcome.ts), the sponsors' purse and the league's week (src/lab, read by whoever has it loaded:
// src/lab/lobby/back.ts), the streak (src/rewards.ts) and the day's challenges (src/daily.ts). Nothing here pays,
// notes or draws: src/backTake.ts pays, src/view/backPage.ts draws.

import { CHALLENGE_PAY, dailyFor, PER_DAY, rows } from './daily';
import type { BoxKind } from './lab/core/state';
import type { Save } from './meta';
import { dayOf } from './metrics';
import { DEPT_AT, isOpen } from './opens';
import { visit as streakVisit } from './rewards';
import { giftCash, giftDue, streakTomorrow, tmrMult } from './tomorrow';
import { backDue, type Gift, lastSeen } from './welcome';

const DAY = 86_400_000;

/** The sponsors' purse as it stands at a moment. */
export interface PurseRow {
  cash: number;
  hours: number;
  /** The hours it holds. */
  cap: number;
  full: boolean;
  /** There is enough in it to be taken, and enough for the ad that doubles it. */
  due: boolean;
  twice: boolean;
}
/** The league's week as it stands: `over`, one that is finished and has not been paid. */
export interface WeekRow {
  over: boolean;
  w: number;
  g: number;
  place: number;
  boxes: Partial<Record<BoxKind, number>>;
  gear: number;
  /** A group up, a group down, or neither, if it ended like this. */
  move: -1 | 0 | 1;
}
/** What the lab has to say; null where a department is shut or has nothing. */
export interface LabBack {
  purse: PurseRow | null;
  week: WeekRow | null;
}

/** A sum and how many times it is there: a day of a streak, or challenges. */
export interface Counted {
  n: number;
  pay: number;
}

/** The return page. What it shows is worked out once, when it opens, and paid as shown. */
export interface BackPlan {
  now: number;
  day: number;
  /** Days since the title was last seen; 0: not since yesterday, or never. */
  away: number;
  /** To be taken: the gift, the welcome back, the purse, the finished week. */
  gift: number;
  back: Gift | null;
  purse: PurseRow | null;
  week: WeekRow | null;
  /** To be read: the streak day the launch has already paid, the new challenges, the week that is on, and what a
   *  race today puts up for tomorrow. */
  streak: Counted | null;
  daily: Counted | null;
  on: WeekRow | null;
  next: number;
}

/** Whether the lab may have a row for this player: only then is any of its code fetched. */
export const labMayTell = (save: Save): boolean =>
  (['sponsor', 'league'] as const).some((id) => save.races >= (DEPT_AT[id] ?? Infinity) && !!save.lab[id]);

/** Whether the title has anything to ask at `now`: a gift, good or stale, or a new day. */
export const newDay = (save: Save, now: number): boolean =>
  giftDue(save.tmr, dayOf(now)) !== null || dayOf(now) > lastSeen(save);

const challenges = (save: Save, day: number): Counted | null => {
  if (!isOpen(save, 'daily')) return null;
  const n = rows(dailyFor(save.daily, day)).filter((r) => !r.done).length;
  return n ? { n, pay: Math.round(CHALLENGE_PAY * tmrMult(save)) } : null;
};

/** The page at `now`. A save is only read. `lab` is null when the lab is shut, or did not come: its money stays in
 *  its own department then. */
export function backPlan(save: Save, now: number, lab: LabBack | null): BackPlan {
  const day = dayOf(now);
  const vis = lastSeen(save);
  const away = vis > 0 && day > vis ? day - vis : 0;
  const s = save.streak;
  const mult = tmrMult(save);
  // looked at again on the same day, the lab's money waits where it always has
  const purse = away && lab?.purse?.due ? lab.purse : null;
  const week = lab?.week ?? null;
  return {
    now,
    day,
    away,
    gift: giftDue(save.tmr, day) === 'take' ? save.tmr.gc : 0,
    back: backDue(save, now, mult),
    purse,
    week: away && week?.over ? week : null,
    streak: s.day === day && s.pay > 0 ? { n: s.n, pay: s.pay } : null,
    daily: challenges(save, day),
    on: week && !week.over ? week : null,
    next: giftCash(streakTomorrow(s, day), mult),
  };
}

/** The cash on the page that is still to be taken. */
export const cashIn = (p: BackPlan): number => p.gift + (p.back?.cash ?? 0) + (p.purse?.cash ?? 0);

/** Whether there is anything to take: without it the page does not open. */
export const worth = (p: BackPlan): boolean => cashIn(p) > 0 || !!p.week;

/** What will be there tomorrow, as things stand after this race. */
export interface NextPlan {
  now: number;
  gift: number;
  streak: Counted;
  daily: Counted | null;
  purse: PurseRow | null;
  /** The league's week: `over`, its result is out by then. */
  week: WeekRow | null;
}

/** `lab` is the lab read a day from `now`. */
export function nextPlan(save: Save, now: number, lab: LabBack | null): NextPlan {
  const day = dayOf(now) + 1;
  const mult = tmrMult(save);
  const s = { ...save.streak };
  const pay = streakVisit(s, day, mult, save.races > 0);
  return {
    now,
    gift: save.tmr.g === day ? save.tmr.gc : 0,
    streak: { n: s.n, pay },
    daily: isOpen(save, 'daily') ? { n: PER_DAY, pay: Math.round(CHALLENGE_PAY * mult) } : null,
    purse: lab?.purse?.due ? lab.purse : null,
    week: lab?.week ?? null,
  };
}

/** The moment `nextPlan` wants the lab read at. */
export const tomorrowAt = (now: number): number => now + DAY;
/** The cash that is sure to be there. */
export const cashNext = (p: NextPlan): number => p.gift + p.streak.pay + (p.purse?.cash ?? 0);
