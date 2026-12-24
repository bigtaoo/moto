// §3.3.215: a price that came out broken buys nothing, and a purse has a bottom and a top.
import { describe, expect, it } from 'vitest';
import { MOST_CASH, parseSave, type Save } from '../../meta';
import { CLASS_PRICE, priceAt } from './price';
import { coreOf } from './state';
import { can, give, type Purse, spend } from './wallet';

const make = (cash: number): Save =>
  parseSave(JSON.stringify({ v: 7, races: 60, cash, lab: { core: { played: 0, data: 50, cards: { r0: 5 } } } }));

describe('a price that came out broken', () => {
  it('is out of anybody’s reach, not free', () => {
    expect(priceAt(100, 0)).toBe(100);
    expect(priceAt(0, 3)).toBe(0);
    for (const base of [Number.NaN, -1, -1e9, Infinity, -Infinity])
      for (const cls of CLASS_PRICE.keys()) expect(priceAt(base, cls)).toBe(Infinity);
    for (const cls of [Number.NaN, -4, 99, 2.7]) expect(CLASS_PRICE.map((k) => k * 100)).toContain(priceAt(100, cls));
  });

  it('is refused by the ledger, whichever part of it is broken, and nothing moves', () => {
    const s = make(1e6);
    coreOf(s);
    const before = JSON.stringify(s);
    for (const n of [Number.NaN, -1, Infinity, -Infinity, priceAt(Number.NaN, 0)]) {
      const asked: Purse[] = [{ cash: n }, { data: n }, { cards: { r0: n } }, { cash: 10, data: n }];
      for (const p of asked) expect([can(s, p), spend(s, p, 'mods.star')]).toEqual([false, false]);
    }
    expect(JSON.stringify(s)).toBe(before);
    // nothing asked is nothing to pay, as it was
    expect([can(s, {}), can(s, { cash: 0, data: undefined })]).toEqual([true, true]);
  });

  it('is nothing when it is a prize', () => {
    const s = make(1000);
    for (const n of [Number.NaN, -5, Infinity]) give(s, { cash: n, data: n, cards: { r0: n } }, 'core.bonus');
    expect([s.cash, coreOf(s).data, coreOf(s).cards.r0]).toEqual([1000, 50, 5]);
  });
});

describe('the most cash there is', () => {
  it('is a number that can still be added to and spent from', () => {
    for (const cash of [1e308, 1.79e308, MOST_CASH * 2]) {
      const s = make(cash);
      expect(s.cash).toBe(MOST_CASH);
      give(s, { cash: 1e308 }, 'core.bonus');
      give(s, { cash: 1e308 }, 'core.bonus');
      expect(s.cash).toBe(MOST_CASH);
      expect(spend(s, { cash: 1 }, 'mods.star')).toBe(true);
      expect(s.cash).toBe(MOST_CASH - 1);
    }
    expect(Number.isSafeInteger(MOST_CASH * 2)).toBe(true);
    expect(make(-5).cash).toBe(0);
  });
});
