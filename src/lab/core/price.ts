// G01: what a thing costs in each licence class (docs/养成系统方案.md §4). Races pay more in a higher class, and
// every price in the lab goes up with it, so money buys about as much in the last class as in the first.

import type { Save } from '../../meta';
import { rebornPay } from '../../career';

/** D, C, B, A, S, SS, Legend. */
export const CLASS_PRICE: readonly number[] = [1, 1.8, 3, 5, 8.5, 14, 23];
export const TOP_CLASS = CLASS_PRICE.length - 1;

/** The licence class: careers rebuilt so far (`reborn`, which G10 turns into promotions), Legend at most. */
export const classOf = (save: Save): number => Math.min(TOP_CLASS, Math.max(0, Math.floor(save.reborn) || 0));

/** `base` dollars at class `cls`, in whole dollars. */
export const priceAt = (base: number, cls: number): number =>
  Math.round(base * CLASS_PRICE[Math.min(TOP_CLASS, Math.max(0, Math.floor(cls) || 0))]);

/** `base` dollars at the player's own class. Until G10 a rebuilt career's races still pay by `rebornPay` and not
 *  by the class table, so its prices go up by that as well: x1.2 where the table says x1.8. G10 swaps both for
 *  the licence table at once, and this becomes `priceAt(base, classOf(save))`. */
export const price = (save: Save, base: number): number => Math.round(base * rebornPay(save.reborn));
