// G08: what a finished contract pays, and what reputation gives. All of it through the ledger
// (src/lab/core/wallet.ts); the looks go into the wardrobe.

import { armsShown } from '../../garageRules';
import { give as own, type Look, SPONSOR_HATS, SPONSOR_PAINTS } from '../../wardrobe';
import type { LabSave } from '../core/dept';
import type { CardId } from '../core/state';
import { give } from '../core/wallet';
import { deal } from '../mods/deal';
import { doneBy, firstPrize } from './record';
import { type Deal, EXTRA, PAYS, REP_GIFT, repAt } from './terms';

export interface Paid {
  cash: number;
  data: number;
  iron: number;
  cards: [CardId, number][];
}

/** Cash of a contract, before what comes with it. */
export const cashOf = (save: LabSave, d: Deal): number => Math.round((firstPrize(save) * PAYS[d.z]) / 10) * 10;

/** Pay for contract `d`, the `n`-th done: the cards go to what is in use, the ride and a weapon in turn, and
 *  past their last star to whatever has room, or to the plates of the ride once nothing has (§3.3.206). */
export function pay(save: LabSave, d: Deal, n: number): Paid {
  const p: Paid = { cash: cashOf(save, d), data: 0, iron: 0, cards: [] };
  if (d.x === 'data') p.data = EXTRA.data;
  else if (d.x === 'iron') p.iron = 1;
  else {
    const rides = [save.garage.cur, ...save.garage.owned].map((i) => `r${i}` as CardId);
    const open = armsShown(save); // G17: not the weapons of classes to come
    const arms = Array.from({ length: open }, (_, i) => `w${(n + i) % open}` as CardId);
    p.cards = deal(save, n % 2 ? [...arms, ...rides] : [...rides, ...arms], EXTRA.cards, rides[0]);
  }
  give(
    save,
    { cash: p.cash, data: p.data, boxes: { iron: p.iron }, cards: Object.fromEntries(p.cards) },
    'sponsor.deal',
  );
  return p;
}

/** The looks reputation has earned and the wardrobe does not have yet, put into it. Asked after every race, so
 *  an old career's come with its first one. */
export function dress(save: LabSave): Look[] {
  const out: Look[] = [];
  doneBy(save).forEach((n, s) => {
    const { lv } = repAt(n);
    const looks: Look[] = [];
    if (lv >= REP_GIFT.paint) looks.push({ k: 'paint', i: SPONSOR_PAINTS[s] });
    if (lv >= REP_GIFT.hat) looks.push({ k: 'hat', i: SPONSOR_HATS[s] });
    out.push(...looks.filter((l) => own(save, l)));
  });
  return out;
}
