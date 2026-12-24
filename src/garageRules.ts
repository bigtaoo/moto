// The garage's rules: upgrade prices and the season's caps, the rides, and which division the next cup is
// run at. Split out of src/career.ts in 3.3.109.

import { cupRaces } from './cup';
import * as C from './sim/config';
import * as L from './sim/ladder';
import type { Save } from './meta';
import { tierName } from './names';
import { price } from './lab/core/price';

export type UpKey = 'top' | 'steer' | 'hp';

/**
 * T07 (§3.3.127): toughness, level by level, at the first rung. Its three levels open one a season, and at
 * sim/config's `upgradeCost` they came to $1,290 all told against top speed's $45,395 -- a purchase no one
 * had to think about. Now each is priced like the tune-ups, times the stage's purse to the 0.45, so a level
 * bought later in a season costs more: about $6,000 for the three, each bought as its season opens. The
 * first stays $250 at the first rung, which is the buy race 1's garage stop waits for (3.3.64). The third
 * was first 4800 ($7,870 at Legend's first rung): scripts/career.ts' bot, which tunes up with whatever it
 * has, never saved that much and sat forty cups in Legend's second division.
 */
export const HP_COST: readonly number[] = [250, 1200, 2400];
export const HP_CURVE = 0.45;
const hpCost = (save: Save): number =>
  Math.round(
    ((HP_COST[save.up.hp] ?? C.upgradeCost(save.up.hp)) *
      L.stage(save.div, save.tier, save.endless).prize ** HP_CURVE) /
      10,
  ) * 10;

/**
 * Price of the next level of an upgrade; null at the top, or at this season's cap (see `upgradeLock`). All three
 * lines are bought again in every licence class and go up with it (§3.3.208): class D is what it always was.
 */
export const upgradePrice = (save: Save, k: UpKey): number | null =>
  save.up[k] >= L.UPGRADE_CAP[save.tier][k] ? null : price(save, k === 'hp' ? hpCost(save) : C.upgradeCost(save.up[k]));

/** The season that opens the next level, when this one has it capped; null if open or maxed. */
export function upgradeLock(save: Save, k: UpKey): string | null {
  if (save.up[k] >= L.UPGRADE_MAX[k] || save.up[k] < L.UPGRADE_CAP[save.tier][k]) return null;
  const t = L.UPGRADE_CAP.findIndex((c) => c[k] > save.up[k]);
  return tierName(t);
}

export function buyUpgrade(save: Save, k: UpKey): boolean {
  const p = upgradePrice(save, k);
  if (p === null || save.cash < p) return false;
  save.cash -= p;
  save.up[k]++;
  return true;
}

/** The highest division reached this season. A save from before 3.3.69 is wherever it stands. */
export const reached = (save: Save): number => Math.max(save.div, save.reach);

/**
 * Run the next cup at another division of this season. Only between cups, and only somewhere already
 * reached: the ladder is still climbed in order, but a division once won stays open, so a player who
 * likes the Dust Bowl is not sent away from it for good by winning there (3.3.69). Nor with an exam or a skipped
 * cup asked for (a cup of one race): it is ridden where it was asked for, or called off (§3.3.205).
 */
export function pickDiv(save: Save, div: number): boolean {
  if (save.cup.race > 0 || cupRaces(save.cup) === 1 || div < 0 || div > reached(save) || div === save.div) return false;
  save.div = div;
  return true;
}

export type RideState = 'riding' | 'owned' | 'buy' | 'locked';

/** Whether the player is told of what licence class `cls` opens (G17): from the class before, and class C's in a
 *  first career's last season. */
const classShown = (save: Save, cls: number): boolean =>
  cls <= save.reborn + (save.reborn || save.tier >= L.TIERS.length - 1 ? 1 : 0);

/** Whether the garage has a card for it: the career's rides always, a licence class' (G17) from the class before. */
export function rideShown(save: Save, v: number): boolean {
  const cls = L.VEHICLES[v].cls;
  return cls === undefined || save.garage.owned.includes(v) || classShown(save, cls);
}

/** How many of the weapons, in their order, cards may be for: those open and the next class's (G17). */
export const armsShown = (save: Save): number =>
  Object.values(C.WEAPON).filter((w) => !w.cls || classShown(save, w.cls)).length;

export function rideState(save: Save, v: number): RideState {
  if (save.garage.cur === v) return 'riding';
  if (save.garage.owned.includes(v)) return 'owned';
  // G17: a licence class opens these; the class is the careers rebuilt (src/lab/core/price.ts classOf)
  const cls = L.VEHICLES[v].cls;
  if (cls !== undefined) return save.reborn >= cls ? 'buy' : 'locked';
  // what the career has reached, not where this cup happens to be run: dropping back a division to race
  // somewhere else must not take the next ride off the shelf
  return L.rung(reached(save), save.tier) >= L.VEHICLES[v].rung ? 'buy' : 'locked';
}

/** Buy (if need be, and affordable) and ride vehicle `v`. */
export function chooseRide(save: Save, v: number): boolean {
  const st = rideState(save, v);
  if (st === 'locked') return false;
  if (st === 'buy') {
    const price = L.VEHICLES[v].price;
    if (save.cash < price) return false;
    save.cash -= price;
    save.garage.owned.push(v);
  }
  save.garage.cur = v;
  return true;
}
