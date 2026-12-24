// G08: the board of contracts. A finished one makes room for a new one, up to so many a UTC day; a place still
// empty when the day is over is filled the next. `boardAt` works that out without touching the save, so the
// page shows the board as it is today even before a race is run; whatever changes it writes it down.

import { HEAL_DAYS } from '../../clock';
import { dayOf } from '../../metrics';
import { contractSlots } from '../archive/levels';
import type { LabSave } from '../core/dept';
import { classOf } from '../core/price';
import { count } from '../core/state';
import { spend } from '../core/wallet';
import { dealsOf, doneBy, firstPrize, rec } from './record';
import { BOARD, type Deal, draw, signedAt, swapPrice } from './terms';

export interface Board {
  deals: Deal[];
  /** The UTC day the two counts are for. */
  day: number;
  /** New contracts put up today, and contracts swapped for money. */
  filled: number;
  swaps: number;
  /** Contracts drawn in the career; the next one is worked out from it. */
  n: number;
}

const next = (save: LabSave, b: Board, on: readonly Deal[]): Deal =>
  draw(b.n++, on, signedAt(classOf(save)), doneBy(save), save.garage.owned);

/** Fill what is empty, as far as today goes. */
export function fill(save: LabSave, b: Board): void {
  const slots = contractSlots(save);
  while (b.deals.length < slots && b.filled < BOARD.perDay) {
    b.deals.push(next(save, b, b.deals));
    b.filled++;
  }
}

/** The board at `now`. Pure. */
export function boardAt(save: LabSave, now: number): Board {
  const r = rec(save);
  const day = dayOf(now);
  const was = count(r.day) ?? 0;
  // the day on record holds while the clock is a little behind it, as src/clock.ts does
  const same = was >= day && was - day <= HEAL_DAYS;
  const b: Board = {
    deals: dealsOf(save, contractSlots(save)),
    day: same ? was : day,
    filled: same ? (count(r.filled) ?? 0) : 0,
    swaps: same ? (count(r.swaps) ?? 0) : 0,
    n: count(r.n) ?? 0,
  };
  fill(save, b);
  return b;
}

export function putBoard(save: LabSave, b: Board): void {
  Object.assign(rec(save), b);
}

export const swapCost = (save: LabSave, b: Board): number => swapPrice(firstPrize(save), b.swaps);

/** Swap the contract of kind `k` for another one, for money or (`free`) for an ad. False: it is not there any
 *  more, or there is not enough money. */
export function swap(save: LabSave, now: number, k: Deal['k'], free = false): boolean {
  const b = boardAt(save, now);
  const i = b.deals.findIndex((d) => d.k === k);
  if (i < 0) return false;
  if (!free) {
    if (!spend(save, { cash: swapCost(save, b) }, 'sponsor.swap')) return false;
    b.swaps++;
  }
  b.deals[i] = next(save, b, b.deals);
  putBoard(save, b);
  return true;
}
