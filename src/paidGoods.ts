// What the store's starter pack gives, and keeping it (T01, §3.3.116). The pack is bought once per player
// and stays theirs: its ride and hat come back after anything that clears the garage or the wardrobe (a
// rebuild, a deleted save, a restore on a save that lost them), and its cash is paid once, when
// `mon.starter` is first set. Lazy, like everything that sells or wipes.

import type { Save } from './meta';
import { VEHICLES } from './sim/ladder';

/** What the starter pack gives: a ride (index in VEHICLES), cash, and a hat (index in the wardrobe). */
export const STARTER = { ride: 2, cash: 5000, hat: 9 } as const;

/** Give back the starter pack's ride and hat if the save has bought it and lacks them. Whether it gave any. */
export function keepPaid(save: Save): boolean {
  if (save.mon.starter !== true) return false;
  let gave = false;
  if (VEHICLES[STARTER.ride] && !save.garage.owned.includes(STARTER.ride)) {
    save.garage.owned.push(STARTER.ride);
    gave = true;
  }
  if (!save.hat.owned.includes(STARTER.hat)) {
    save.hat.owned.push(STARTER.hat);
    gave = true;
  }
  return gave;
}
