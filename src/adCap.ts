// T13 (§3.3.133): every rewarded ad that pays has a cap a UTC day, counted in `save.mon.ads` (kept through a
// deleted save, T01). S16's four off-race slots and T07's streak mend (src/adSlots.ts, lazy) had one; the
// two "double it" offers -- the results card's `double_cash` (src/raceEnd.ts) and the dummy launch's
// `launch_double` (src/app/launchMode.ts) -- had none. The count lives here, small and on the first screen,
// because the results card decides whether to draw its button before any lazy chunk is in.
// `streak_double` needs no count: the streak pays once a day and doubles once with it (`streak.doubled`).

import type { Save } from './meta';
import { today } from './daily';

/** The two "double it" offers and how many of each a UTC day. Numbers in docs/平衡表.md. */
export type Double = 'double_cash' | 'launch_double';
export const DOUBLE_CAP: Record<Double, number> = {
  /** A cup and a bit (a cup is 4 races, src/cup.ts): the first doubled races of a day are the bonus, and a
   *  long day of an ad after every race cannot double the money curve (§3.3.127 counts no doubles). */
  double_cash: 5,
  /** The launch pays a fraction of a race; its double is a side treat, capped lower. */
  launch_double: 3,
};

/** A day's count of each slot. */
export interface Ads {
  day: number;
  n: Record<string, number>;
}

/** The count of `day` in `save.mon.ads` (src/meta.ts `readMon` checked its fields); a new day starts afresh. */
export function adsOf(save: Save, day = today()): Ads {
  const a = save.mon.ads as Ads | undefined;
  return a && a.day === day && a.n && typeof a.n === 'object' ? a : { day, n: {} };
}

/** How many of `slot` the player has had today. */
export const adsToday = (save: Save, slot: string): number => adsOf(save).n[slot] ?? 0;

/** Count one more of `slot` for today. The caller saves. */
export function countAd(save: Save, slot: string): void {
  const a = adsOf(save);
  a.n[slot] = (a.n[slot] ?? 0) + 1;
  save.mon.ads = a;
}

/** Whether today's cap on a double offer is not spent yet. */
export const doubleLeft = (save: Save, slot: Double): boolean => adsToday(save, slot) < DOUBLE_CAP[slot];

/** G01: the crash lab's five offers (docs/养成系统方案.md §8.3), each one the player's own tap: a box's three
 *  things instead of one, the idle income doubled, the flea market drawn again, a contract swapped, a rally's
 *  warranty card back. The departments ask `labAdLeft` before showing the button and `countAd` once it paid. */
export type LabAd = 'box_all' | 'idle_double' | 'market_draw' | 'deal_swap' | 'rally_card';
export const LAB_AD_CAP: Record<LabAd, number> = {
  /** A long day opens eight or so boxes; the free pick stays the rule. */
  box_all: 5,
  /** The purse fills in 8 hours: three a day is every full one. */
  idle_double: 3,
  /** One a day (design §5.9); after it a redraw costs money. */
  market_draw: 1,
  deal_swap: 3,
  /** One a rally at most, which the rally itself counts. */
  rally_card: 3,
};

/** Whether today's cap on one of the lab's offers is not spent yet. */
export const labAdLeft = (save: Save, slot: LabAd): boolean => adsToday(save, slot) < LAB_AD_CAP[slot];
