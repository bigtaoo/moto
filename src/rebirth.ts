// The rebuild (S13, 返厂重造): a career that has won the Legend title goes back to the factory and starts
// again from the first stage with nothing -- no cash, no upgrades, one scooter -- for good: a badge, every
// race paying more from then on (career.ts `rebornPay`) and a paint no one else has. It repeats without end,
// each one asking a step further into the endless stages than the last.
//
// Rules only; the screen and its ceremony are src/view/rebirthScreen.ts. Not on the first screen.

import { storeSave, type Save } from './meta';
import * as funnel from './funnel';
import { TIERS } from './sim/ladder';
import { newCup } from './cup';
import { newFeud } from './feud';
import { rebornPay } from './career';
import { PAINTS } from './shop';
import { keepPaid } from './paidGoods';

/** The endless level (`save.endless`, "+N") the next rebuild asks for: +1 for the first, +2 the second... */
export const rebirthNeed = (save: Save): number => 1 + save.reborn;

/** Whether this career can go back to the factory now. */
export const canRebuild = (save: Save): boolean => save.tier === TIERS.length - 1 && save.endless >= rebirthNeed(save);

/** The paint rebuild number `n` gives (index into PAINTS), or -1 past the last one. */
export const rebirthPaint = (n: number): number => PAINTS.findIndex((p) => p.reborn === n);

export interface Rebuilt {
  /** The rebuild this was (1 the first). */
  n: number;
  /** What every race pays now, and paid before. */
  pay: number;
  was: number;
  /** The paint it gave (worn at once), or -1. */
  paint: number;
}

/**
 * Wipe the career and count the rebuild. What goes is what the career's money bought and what the climb
 * stood on: cash, upgrades, rides (not one bought in the store), the stage and season, the cup, the feuds, the
 * tune-up, the wear, a weapon packed, the pit's services for the next race (a running sponsor deal is lost with
 * its stake). What stays is the player's: what the store sold, the looks and the show purse, titles and records,
 * achievements, the days, the settings and a nameplate's week.
 */
export function rebuild(save: Save): Rebuilt | null {
  if (!canRebuild(save)) return null;
  const was = rebornPay(save.reborn);
  save.cash = 0;
  save.up = { top: 0, steer: 0, hp: 0 };
  save.garage = { cur: 0, owned: [0] };
  keepPaid(save); // T01: a ride the player paid real money for is not the career's to lose
  save.tier = 0;
  save.div = 0;
  save.reach = 0;
  save.endless = 0;
  save.gate = 0;
  save.cup = newCup();
  save.feud = newFeud();
  save.grudges = [];
  save.tune = { top: 0, steer: 0, hp: 0 };
  save.wear = 0;
  save.carry = null;
  save.pit = save.pit.plate ? { plate: save.pit.plate } : {};
  save.reborn++;
  const paint = rebirthPaint(save.reborn);
  if (paint >= 0) {
    if (!save.paint.owned.includes(paint)) save.paint.owned.push(paint);
    save.paint.cur = paint;
  }
  return { n: save.reborn, pay: rebornPay(save.reborn), was, paint };
}

/** T03: the rebuild screen's second tap. Rebuilt, saved at once (a tab closed in the middle of the ceremony
 *  still wakes up rebuilt) and reported with what the career had; null, and nothing kept, if it can't be. */
export function rebuildNow(save: Save): Rebuilt | null {
  const before = { cash: save.cash, races: save.races, endless: save.endless };
  const r = rebuild(save);
  if (!r) return null;
  storeSave(save);
  funnel.event('rebirth', { n: r.n, pay: r.pay, paint: r.paint, ...before });
  return r;
}
