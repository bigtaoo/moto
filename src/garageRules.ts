// The garage's rules: upgrade prices and the season's caps, the rides, and which division the next cup is
// run at. Split out of src/career.ts in 3.3.109.

import * as C from './sim/config';
import * as L from './sim/ladder';
import type { Save } from './meta';
import { tierName } from './names';

export type UpKey = 'top' | 'steer' | 'hp';

/** Price of the next level of an upgrade; null at the top, or at this season's cap (see `upgradeLock`). */
export const upgradePrice = (save: Save, k: UpKey): number | null =>
  save.up[k] >= L.UPGRADE_CAP[save.tier][k] ? null : C.upgradeCost(save.up[k]);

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
 * likes the Dust Bowl is not sent away from it for good by winning there (3.3.69).
 */
export function pickDiv(save: Save, div: number): boolean {
  if (save.cup.race > 0 || div < 0 || div > reached(save) || div === save.div) return false;
  save.div = div;
  return true;
}

export type RideState = 'riding' | 'owned' | 'buy' | 'locked';

export function rideState(save: Save, v: number): RideState {
  if (save.garage.cur === v) return 'riding';
  if (save.garage.owned.includes(v)) return 'owned';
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
