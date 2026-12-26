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
 * T13 (§3.3.133): the cash packs, consumables; P08 (§3.3.250) made the one three. Each pays this many first
 * places at the player's own stage, licence class and all (src/career.ts pays a race the same way), so it is
 * worth the same races early and late: the small one $1,200 at the first stage, $12,960 at the last of class D,
 * twelve times that at the last of SS (docs/平衡表.md has all three). The bigger the pack, the more cash a dollar
 * buys, as long as the console prices the medium under 3.5 times the small and the large under 3.5 times the medium.
 * Cash cannot skip the climb: rides unlock by stage and upgrades are capped by season (src/sim/ladder.ts),
 * neither for sale. For a new player the starter pack's $5,000, ride and hat stay the better buy.
 */
export const PACKS = { cash_pack_small: 2, cash_pack_medium: 7, cash_pack_large: 25 } as const;
export type Pack = keyof typeof PACKS;
export const PACK_IDS = Object.keys(PACKS) as Pack[];
export const isPack = (id: unknown): id is Pack => PACK_IDS.includes(id as Pack);

/** What the cash pack `id` pays this save now, rounded to ten. */
export const packCash = (save: Save, id: Pack): number =>
  Math.round((PACKS[id] * PRIZE[0] * stage(save.div, save.tier, save.endless).prize * rebornPay(save.reborn)) / 10) *
  10;
