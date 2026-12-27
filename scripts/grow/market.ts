// The flea market: six stalls a day, the first one free (docs/养成系统方案.md §5.9), on the game's own table
// (src/lab/market/table.ts, G15).

import { climb } from '../../src/lab/core/climb';
import * as T from '../../src/lab/market/table';
import { DEPT_AT } from '../../src/opens';
import { count, source } from '../../src/wardrobe';
import { type Buy, type Dept, type Gift, give, own, PRICE, type State, watchAd, watching } from './model';

const OPENS = DEPT_AT.market ?? 30;
/** Every look the garage sells. The show purse buys some of them too, which is left out: it only makes the stall
 *  run dry sooner. */
const LOOKS = (['paint', 'hat', 'back'] as const).reduce(
  (n, k) => n + Array.from({ length: count(k) }, (_, i) => i).filter((i) => i > 0 && source(k, i) === 'shop').length,
  0,
);
const PAID = T.STALLS.flatMap((stall) => (stall === 'free' ? [] : [stall]));

interface Mine {
  sold: boolean[];
  paid: number;
  looks: number;
}
const fresh = (): boolean[] => PAID.map(() => false);

/** What is on a stall now: the game's stand-ins (src/lab/market/stock.ts) for what cannot be had. */
function goodOf(s: State, stall: (typeof PAID)[number]): { gift: Gift; cash: number; power: boolean } {
  const gear = { gift: { gear: 1 }, cash: T.PRICE.gear, power: true };
  const cards = { gift: { cards: T.LOT }, cash: T.PRICE.cards, power: true };
  const spare = s.has.has('gear') ? gear : cards;
  if (stall === 'cards') return cards;
  if (stall === 'gear') return spare;
  if (stall === 'iron') return { gift: { box: 'iron' }, cash: T.PRICE.iron, power: true };
  return own<Mine>(s, 'market').looks < LOOKS ? { gift: {}, cash: T.PRICE.look, power: false } : spare;
}

export const market: Dept = {
  dir: 'market',
  start(s) {
    s.at.market = { sold: fresh(), paid: 0, looks: 0 } satisfies Mine;
  },
  open: (s) => s.cups >= OPENS && s.has.has('mods'),
  day(s) {
    Object.assign(own<Mine>(s, 'market'), { sold: fresh(), paid: 0 });
    give(s, '集市', { cards: T.FREE });
  },
  buys(s) {
    const m = own<Mine>(s, 'market');
    const out: Buy[] = [];
    PAID.forEach((stall, i) => {
      if (m.sold[i]) return;
      const { gift, cash, power } = goodOf(s, stall);
      out.push({
        sink: '集市',
        cash: cash * PRICE[s.cls],
        power,
        rank: 2,
        take: () => {
          m.sold[i] = true;
          if (!power) m.looks++;
          give(s, '集市', gift);
        },
      });
    });
    if (!out.length && watching(s, 'market_draw'))
      out.push({
        sink: '集市',
        cash: 0,
        power: false,
        rank: 0,
        take: () => {
          watchAd(s, 'market_draw');
          m.sold = fresh();
        },
      });
    else if (!out.length)
      out.push({
        sink: '集市',
        cash: climb(T.REDRAW * PRICE[s.cls], T.REDRAW_GROWS[s.cls], m.paid, T.REDRAW_TOP),
        power: false,
        rank: 2.5,
        take: () => {
          m.sold = fresh();
          m.paid++;
        },
      });
    return out;
  },
};
