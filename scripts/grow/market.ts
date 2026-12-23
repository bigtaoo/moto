// The flea market: six stalls a day, the first one free (docs/养成系统方案.md §5.9). First numbers.

import { type Buy, type Dept, type Gift, give, own, PRICE } from './model';

const FREE = 3;
/** The five other stalls: what is on them and the price in class D. */
const STALLS: [Gift, number][] = [
  [{ cards: 6 }, 1500],
  [{ cards: 6 }, 1500],
  [{ gear: 1 }, 3000],
  [{ box: 'iron' }, 4000],
  [{}, 2500],
];
const REFRESH = 1500;

interface Mine {
  sold: boolean[];
  refreshed: number;
}
const fresh = () => STALLS.map(() => false);

export const market: Dept = {
  dir: 'market',
  start(s) {
    s.at.market = { sold: fresh(), refreshed: 0 } satisfies Mine;
  },
  open: (s) => s.races >= 20,
  day(s) {
    s.at.market = { sold: fresh(), refreshed: 0 } satisfies Mine;
    give(s, '集市', { cards: FREE });
  },
  buys(s) {
    const m = own<Mine>(s, 'market');
    const out: Buy[] = [];
    STALLS.forEach(([gift, cash], i) => {
      if (m.sold[i]) return;
      out.push({
        sink: '集市',
        cash: cash * PRICE[s.cls],
        power: i < 4,
        rank: 2,
        take: () => {
          m.sold[i] = true;
          give(s, '集市', gift);
        },
      });
    });
    if (!out.length)
      out.push({
        sink: '集市',
        cash: REFRESH * PRICE[s.cls] * 2 ** m.refreshed,
        power: false,
        rank: 2.5,
        take: () => {
          m.sold = fresh();
          m.refreshed++;
        },
      });
    return out;
  },
};
