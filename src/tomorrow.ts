// S19 (§3.3.146): the day after race 1. Two things ride on every finished race (any kind but an online one):
// - tomorrow's gift: the day's first race puts one up, shown on its results card and good on the next UTC
//   day only, taken from the title (src/view/backPage.ts) the next time the game is opened. It grows with the
//   stage (the day multiplier) and with the streak it rides on (src/rewards.ts `visit`, the mend's days
//   included), so it comes every day and is never a one-off. A day missed loses it; the next race gives a new one.
// - the day's three races: the third finished race of the UTC day pays, once a day.
// Rules here are pure over the save's `tmr`; `raceDay` and the gift's take also send their events.

import type { Save } from './meta';
import type { Streak } from './rewards';
import { dayMult } from './rewards';
import * as L from './sim/ladder';
import * as funnel from './funnel';

/** The gift before the day multiplier, what each day of the streak adds to it, and the day it stops growing. */
export const GIFT_PAY = 300;
export const GIFT_STEP = 0.25;
export const GIFT_TOP = 9;
/** The day's goal: races, and its pay before the day multiplier. */
export const DAY_RACES = 3;
export const DAY_PAY = 300;

export interface Tmr {
  /** The UTC day the waiting gift is good on (0: none waiting), and its cash. */
  g: number;
  gc: number;
  /** The UTC day the races are counted for, and how many. */
  d: number;
  n: number;
}

export const newTmr = (): Tmr => ({ g: 0, gc: 0, d: 0, n: 0 });

const whole = (v: unknown): number => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : 0);

/** The save's `tmr` as stored, anything odd in it read as nothing. */
export function readTmr(v: unknown): Tmr {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return { g: whole(o.g), gc: whole(o.gc), d: whole(o.d), n: whole(o.n) };
}

const round10 = (n: number): number => Math.round(n / 10) * 10;

/** The streak's day tomorrow, for a player who comes back then (today's visit counted or not). */
export const streakTomorrow = (s: Streak, day: number): number => (s.day === day ? s.n + 1 : 1);

/** The gift for a visit on streak day `n`, at day multiplier `mult`. */
export const giftCash = (n: number, mult: number): number =>
  round10(GIFT_PAY * mult * (1 + GIFT_STEP * (Math.min(Math.max(n, 1), GIFT_TOP) - 1)));

/** The goal's pay at day multiplier `mult`. */
export const dayPay = (mult: number): number => round10(DAY_PAY * mult);

/** The day multiplier of the stage the career is on (what the streak scales by too). */
export const tmrMult = (save: Save): number => dayMult(L.stage(save.div, save.tier, save.endless).prize);

export interface DayOut {
  /** Tomorrow's gift, when this race put it up; null when one was already waiting. */
  gift: { cash: number; n: number } | null;
  /** Races finished today, this one included. */
  n: number;
  /** The goal's pay, and whether this race met it (and was paid it). */
  cash: number;
  paid: boolean;
  /** Days late a waiting gift was found and dropped (0: none was). */
  lost: number;
}

/** A race is over on `day`: count it, pay the goal on the day's third, put tomorrow's gift up if none waits. */
export function countDay(t: Tmr, s: Streak, day: number, mult: number): DayOut {
  if (t.d !== day) {
    t.d = day;
    t.n = 0;
  }
  t.n++;
  const out: DayOut = { gift: null, n: t.n, cash: dayPay(mult), paid: t.n === DAY_RACES, lost: 0 };
  if (t.g > 0 && t.g < day) {
    out.lost = day - t.g;
    t.g = t.gc = 0;
  }
  // a gift good today and not taken yet (a tab left open over midnight, no title since) is left waiting
  if (t.g === 0) {
    const n = streakTomorrow(s, day);
    t.g = day + 1;
    t.gc = giftCash(n, mult);
    out.gift = { cash: t.gc, n };
  }
  return out;
}

/** What the title finds of the gift on `day`: one to take, one gone stale, or nothing. */
export const giftDue = (t: Tmr, day: number): 'take' | 'lost' | null =>
  t.g === 0 || t.g > day ? null : t.g === day ? 'take' : 'lost';

export interface Taken {
  cash: number;
  /** Today's streak day and what today's visit paid (shown with the gift), and the gift a race today puts up. */
  n: number;
  pay: number;
  next: number;
}

/** Take the gift waiting for `day` (paid here): null if there was none to take; a stale one is dropped. */
export function takeGift(save: Save, day: number): Taken | null {
  const t = save.tmr;
  const due = giftDue(t, day);
  if (due === 'lost') funnel.event('gift_lost', { late: Math.min(day - t.g, 30) });
  if (due !== 'take') {
    if (due) t.g = t.gc = 0;
    return null;
  }
  const s = save.streak;
  const mult = tmrMult(save);
  const got: Taken = {
    cash: t.gc,
    n: s.n,
    pay: s.day === day ? s.pay : 0,
    next: giftCash(streakTomorrow(s, day), mult),
  };
  save.cash += t.gc;
  t.g = t.gc = 0;
  funnel.event('gift_take', { cash: got.cash, n: got.n });
  return got;
}

export type RaceKind = 'cup' | 'free' | 'shift' | 'daily' | 'event';

/** A race of `kind` is over: counted, the goal paid into the save, the events sent. The caller stores the save. */
export function raceDay(save: Save, day: number, kind: RaceKind): DayOut {
  const out = countDay(save.tmr, save.streak, day, tmrMult(save));
  if (out.paid) {
    save.cash += out.cash;
    funnel.event('day3_done', { kind, cash: out.cash });
  }
  if (out.lost) funnel.event('gift_lost', { late: Math.min(out.lost, 30) });
  if (out.gift) funnel.event('gift_offer', { cash: out.gift.cash, n: out.gift.n, races: Math.min(save.races, 999) });
  return out;
}

/** Whole hours (at least 1) until the next UTC day, when the gift opens. */
export const hoursToTomorrow = (now: number): number => 24 - (Math.floor(now / 3_600_000) % 24);
