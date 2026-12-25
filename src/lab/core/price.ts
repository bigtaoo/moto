// G01: what a thing costs in each licence class (docs/养成系统方案.md §4). Races pay more in a higher class, and
// every price in the lab goes up with it, so money buys about as much in the last class as in the first.

import type { Save } from '../../meta';
import { CLASS_PRICE } from '../../sim/classes';

/** D, C, B, A, S, SS, Legend. Kept with the sim, whose rides are priced by it too. */
export { CLASS_PRICE };
export const TOP_CLASS = CLASS_PRICE.length - 1;

/** The licence class: promotions so far (`reborn`, src/rebirth.ts), Legend at most. */
export const classOf = (save: Save): number => Math.min(TOP_CLASS, Math.max(0, Math.floor(save.reborn) || 0));

/** `base` dollars at class `cls`, in whole dollars. A base that came out broken or below 0 is out of anybody's reach,
 *  not free (§3.3.215). */
export const priceAt = (base: number, cls: number): number =>
  Math.round((base >= 0 ? base : Infinity) * CLASS_PRICE[Math.min(TOP_CLASS, Math.max(0, Math.floor(cls) || 0))]);

/** `base` dollars at the player's own class. */
export const price = (save: Save, base: number): number => priceAt(base, classOf(save));
