// What a race pays (§3.3.208), as the game settles it: src/career.ts `settleRace` for the career's cups, and for a
// side mode the mode's own function (`Mode.pay`). The class multiplies the place prize and nothing else; what the
// showing off earns goes to a purse of its own, for looks, and is no part of this wallet.

import { rebornPay } from '../../src/career';
import { type Daily, newDaily, type RaceStats, scoreDaily } from '../../src/daily';
import { DAILY_PAY } from '../../src/dailyRace';
import { dayMult } from '../../src/rewards';
import { shiftPay } from '../../src/shift';
import { GRUDGE_BONUS, KO_BONUS, PRIZE, SHOVE_BONUS } from '../../src/sim/config';
import { MUTATOR } from '../../src/sim/fun';
import { stage } from '../../src/sim/ladder';

const RUNNERS = PRIZE.length - 1;

/** What a cell's division prize is, the endless seasons' share and all. Kept: the game lays out the road with it. */
const prizes = new Map<string, number>();
export function cellPrize(div: number, tier: number, plus = 0): number {
  const key = `${div},${tier},${plus}`;
  const was = prizes.get(key);
  if (was !== undefined) return was;
  const { prize } = stage(div, tier, plus);
  prizes.set(key, prize);
  return prize;
}

/** Where a cup race is run, and what the player did in it. */
export interface CupRace {
  cls: number;
  tier: number;
  div: number;
  plus: number;
  place: number;
  kos: number;
  shoves: number;
  grudge: number;
  /** Which race of its cup, from 0; -1 for one that is in none: an exam, a skip, a first-timer's. */
  race: number;
}

/** A cup race. Fines and what a feud pays are left out: a few dollars each way, and nothing here knows of them. */
export const cupPay = (r: CupRace): number =>
  Math.round(
    PRIZE[r.place - 1] *
      cellPrize(r.div, r.tier, r.plus) *
      (r.race === MUTATOR.race ? MUTATOR.prize : 1) * // the week's own race (src/cup.ts `purseUp`)
      rebornPay(r.cls),
  ) +
  r.kos * KO_BONUS +
  r.shoves * SHOVE_BONUS +
  r.grudge * GRUDGE_BONUS;

/** What a day of the career adds to its races: three challenges and the first win (src/daily.ts), none of them by
 *  the class, and the daily race, paid once. */
export interface Today {
  daily: Daily;
  raced: boolean;
  /** Ads watched, by slot. */
  ads: Record<string, number>;
}
export const newToday = (day: number): Today => ({ daily: newDaily(day), raced: false, ads: {} });

/** The day's challenges a cup race finished, and the first win. */
export function dailyPay(t: Today, r: RaceStats & { tier: number; div: number; plus: number }): number {
  const { cash, firstWin } = scoreDaily(t.daily, r, dayMult(cellPrize(r.div, r.tier, r.plus)));
  return cash + firstWin;
}

/** The other free ways to play: the day's own race, once a day, and the night shift. No class in either. */
export function freePay(t: Today, prize: number, rng: () => number): number {
  if (!t.raced) {
    t.raced = true;
    return Math.round(DAILY_PAY * dayMult(prize));
  }
  // four to all seven of the runners caught
  return shiftPay(RUNNERS - Math.floor(rng() * 4), RUNNERS, prize);
}
