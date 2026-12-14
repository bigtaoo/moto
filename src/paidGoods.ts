// What the store's starter pack gives, and keeping it (T01, §3.3.116). The pack is bought once per player
// and stays theirs: its ride and hat come back after anything that clears the garage or the wardrobe (a
// rebuild, a deleted save, a restore on a save that lost them), and its cash is paid once, when
// `mon.starter` is first set. Lazy, like everything that sells or wipes.

import type { Save } from './meta';
import { VEHICLES, stage } from './sim/ladder';
import { PRIZE } from './sim/config';
import { rebornPay } from './career';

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

/**
 * T13 (§3.3.133): the small cash pack, a consumable (E6: one small pack, nothing else). It pays `wins` first
 * places at the player's own stage, rebuild multiplier and all (src/career.ts pays a race the same way), so
 * it is worth the same few races early and late: $1,200 at the first stage, about $13,000 at the last.
 * Cash cannot skip the climb: rides unlock by stage and upgrades are capped by season (src/sim/ladder.ts),
 * neither for sale. The starter pack's $5,000, ride and hat stay the better buy per dollar.
 */
export const PACK = { wins: 2 } as const;

/** What one cash pack pays this save now, rounded to ten. */
export const packCash = (save: Save): number =>
  Math.round((PACK.wins * PRIZE[0] * stage(save.div, save.tier, save.endless).prize * rebornPay(save.reborn)) / 10) *
  10;
