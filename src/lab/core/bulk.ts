// P12: several levels in one go. However many, they cost what they would one by one: the sum of the very prices the
// single button asks, each at its own level, paid from the same purse under the same source.
import type { Save } from '../../meta';
import type { CardId } from './state';
import { can, type Purse } from './wallet';

/** How many levels the smaller of the two buttons is for. */
export const BULK = 5;

/** So many levels, and what they cost together. */
export interface Bulk {
  n: number;
  cost: Purse;
}

function plus(a: Purse, b: Purse): Purse {
  const cards = { ...a.cards };
  for (const [id, n] of Object.entries(b.cards ?? {}) as [CardId, number][]) cards[id] = (cards[id] ?? 0) + n;
  const sum: Purse = { cash: (a.cash ?? 0) + (b.cash ?? 0) };
  if (a.data || b.data) sum.data = (a.data ?? 0) + (b.data ?? 0);
  if (Object.keys(cards).length) sum.cards = cards;
  return sum;
}

/** The next levels `save` can pay for together, `most` of them if it is rich enough. `cost(k)` is the price of the
 *  `k`th from where it stands, the next one being the first. */
export function ahead(save: Save, most: number, cost: (k: number) => Purse): Bulk {
  let got: Bulk = { n: 0, cost: {} };
  while (got.n < most) {
    const sum = plus(got.cost, cost(got.n + 1));
    if (!can(save, sum)) break;
    got = { n: got.n + 1, cost: sum };
  }
  return got;
}
