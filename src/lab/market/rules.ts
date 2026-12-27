// G15: the flea market (docs/养成系统方案.md §5.9): six stalls a day, the first one free, the others for cash at the
// price of the player's class, and new goods for money that cost more each time, or once a day for
// an ad. What it sells it makes itself, like every department. It only ever takes cash: it buys nothing back, takes
// no cards, gear or crash data for anything, and sells no crash data (docs/不做清单.md).

import { gameNow } from '../../clock';
import { event } from '../../funnel';
import type { Save } from '../../meta';
import { give as giveLook } from '../../wardrobe';
import { newSeed } from '../box/bay';
import type { LabSave, Rules } from '../core/dept';
import { climb } from '../core/climb';
import { classOf, price } from '../core/price';
import { type Lab, lab } from '../core/run';
import { part } from '../core/state';
import { give, type Source, spend } from '../core/wallet';
import { grantPieces } from '../gear/grant';
import { unpack } from '../gear/piece';
import { type Good, redrawn, type Stock, stockAt } from './stock';
import { FREE, FREE_AT, FREE_CASH, PRICE, REDRAW, REDRAW_GROWS, REDRAW_TOP } from './table';

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Write the market down. True: it was not that already. */
function write(save: Save, s: Stock): boolean {
  const p = part(save, 'market');
  const was = Object.keys(s).map((k) => p[k]);
  if (same(was, Object.values(s))) return false;
  Object.assign(p, s);
  return true;
}

/** The player is at the market: today's goods, written down so that they stay. `fresh`: the save has changed. */
export function visit(save: Save, now = gameNow(), l: Lab = lab): { stock: Stock; fresh: boolean } {
  const stock = stockAt(save, now, l);
  return { stock, fresh: write(save, stock) };
}

/** What stall `i` asks for its good, in dollars; 0 for the free one. */
export const costOf = (save: LabSave, i: number, g: Good): number =>
  i === FREE_AT || g.k === 'cash' ? 0 : price(save as Save, PRICE[g.k]);

/** The free stall's money, while the mod bay is shut (§3.3.206: with it open there are always cards). */
export const freeCash = (save: LabSave): number => price(save as Save, FREE_CASH) * FREE;

function hand(save: Save, g: Good, src: Source): void {
  if (g.k === 'cards') give(save, { cards: { [g.id]: g.n } }, src);
  else if (g.k === 'iron') give(save, { boxes: { iron: 1 } }, src);
  else if (g.k === 'cash') give(save, { cash: freeCash(save) }, src);
  else if (g.k === 'look') giveLook(save, { k: g.w, i: g.i });
  else {
    const piece = unpack(g.g);
    if (piece) grantPieces(save, [piece], src);
  }
}

const named = (g: Good): string => (g.k === 'cards' ? g.id : g.k === 'look' ? `${g.w}${g.i}` : '');

/** Take what is on stall `i`, which the page showed as `shown`, and pay for it. False, and nothing moved: it is not
 *  what lies there now (midnight went by), it is gone, or the money is short. The caller stores the save. */
export function buy(save: Save, i: number, shown: Good, now = gameNow(), l: Lab = lab): boolean {
  const { stock } = visit(save, now, l);
  const g = stock.goods[i];
  if (!g || stock.sold.includes(i) || !same(g, shown)) return false;
  const cash = costOf(save, i, g);
  const src: Source = i === FREE_AT ? 'market.free' : 'market.buy';
  if (cash && !spend(save, { cash }, src)) return false;
  hand(save, g, src);
  write(save, { ...stock, sold: [...stock.sold, i] });
  event('market_buy', { k: g.k, id: named(g), at: i, cash, races: save.races });
  return true;
}

/** How much dearer new goods get each time, at the player's class. */
export const redrawGrows = (save: LabSave): number => REDRAW_GROWS[classOf(save as Save)];

/** What new goods cost now. */
export const redrawCost = (save: LabSave, s: Stock): number =>
  price(save as Save, climb(REDRAW, redrawGrows(save), s.paid, REDRAW_TOP));

/** New goods on the five stalls that cost money: paid for, or free for an ad watched (`ad`), which leaves the price
 *  where it is. `shown` is the market as the page had it. False, and nothing moved: the money is short, or the day
 *  went by meanwhile and there are new goods anyway. The caller stores the save, and counts the ad. */
export function redraw(save: Save, shown: Stock, ad = false, now = gameNow(), l: Lab = lab): boolean {
  const { stock } = visit(save, now, l);
  const cash = ad ? 0 : redrawCost(save, stock);
  if (!ad && (stock.day !== shown.day || stock.paid !== shown.paid || !spend(save, { cash }, 'market.draw'))) {
    return false;
  }
  const next = redrawn(save, { ...stock, paid: stock.paid + (ad ? 0 : 1) }, now, l);
  write(save, next);
  event('market_draw', { ad: ad ? 1 : 0, n: next.draws, cash });
  return true;
}

export const rules: Rules = {
  first(save) {
    Object.assign(part(save, 'market'), { seed: newSeed() });
  },
  /** The free stall, until it is taken. */
  dot: (save, now) => (stockAt(save as Save, now).sold.includes(FREE_AT) ? 0 : 1),
};
