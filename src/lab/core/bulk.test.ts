// P12: several levels in one go. However many are bought at once, the save afterwards is to the letter the one that
// as many single buys leave; the count stops at the money, the cards, the data, the top and the lock.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { ahead, type Bulk } from './bulk';
import type { Purse } from './wallet';

const h = vi.hoisted(() => ({ events: [] as [string, Record<string, unknown>][] }));
vi.mock('../../funnel', () => ({
  event: (name: string, more: Record<string, unknown>) => h.events.push([name, more]),
}));

const mods = await import('../mods/rules');
const { MOST_PLATES, MOST_STARS } = await import('../mods/stars');
const research = await import('../research/rules');
const { LAYERS, LEVELS, MOST_BASIC } = await import('../research/tree');
const crew = await import('../crew/rules');
const gear = await import('../gear/rules');

interface Has {
  cash?: number;
  data?: number;
  cards?: object;
  lab?: object;
}
const LOTS = { r0: 1e6, w0: 1e6, m0: 1e6 };
/** A career that has everything open, by way of the parser: what is compared is what is kept. */
const make = ({ cash = 5e15, data = 1e9, cards = LOTS, lab = {} }: Has = {}): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      uid: 'someone',
      races: 200,
      cash,
      reborn: 6,
      lab: { ...lab, core: { played: 1, data, cards } },
    }),
  );
const copy = (s: Save): Save => JSON.parse(JSON.stringify(s));
const MAX: number[] = Array(LAYERS).fill(LEVELS);

interface Shop {
  /** What there is before the first buy. */
  lab?: object;
  ahead: (s: Save, most?: number) => Bulk;
  buy: (s: Save, n?: number) => boolean;
  top: number;
}
const SHOPS: Record<string, Shop> = {
  'a star': {
    ahead: (s, n) => mods.starsAhead(s, 'r0', n),
    buy: (s, n) => mods.raise(s, 'r0', n),
    top: MOST_STARS - 1,
  },
  'a plate': {
    lab: { mods: { stars: { r0: MOST_STARS } } },
    ahead: (s, n) => mods.platesAhead(s, 'r0', n),
    buy: (s, n) => mods.plate(s, 'r0', n),
    top: MOST_PLATES,
  },
  "a crew member's star": {
    ahead: (s, n) => crew.starsAhead(s, 0, n),
    buy: (s, n) => crew.raise(s, 0, n),
    top: MOST_STARS - 1,
  },
  'a layer of research': {
    ahead: (s, n) => research.levelsAhead(s, 'strike', 1, n),
    buy: (s, n) => research.buy(s, 'strike', 1, n),
    top: LEVELS,
  },
  'basic research': {
    lab: { research: { strike: MAX } },
    ahead: (s, n) => research.basicsAhead(s, 'strike', n),
    buy: (s, n) => research.buyBasic(s, 'strike', n),
    top: MOST_BASIC,
  },
};
const cashOf = (b: Bulk): number => b.cost.cash ?? 0;

beforeEach(() => {
  h.events.length = 0;
});

describe.each(Object.entries(SHOPS))('%s', (_, shop) => {
  const start = (has: Has = {}): Save => {
    const s = make({ lab: shop.lab, ...has });
    // what a department puts in the save the first time it is asked (Mate in the crew) is not a purchase
    shop.ahead(s);
    return s;
  };

  it('costs bought together what it does one by one', () => {
    for (const n of [2, 3, 5, shop.top].filter((x) => x <= Math.min(shop.top, 60))) {
      const [one, all] = [start(), start()];
      const { cost } = shop.ahead(all, n);
      const from = all.cash;
      for (let i = 0; i < n; i++) expect(shop.buy(one), `${i + 1} of ${n}`).toBe(true);
      expect(shop.buy(all, n)).toBe(true);
      expect(all).toEqual(one);
      expect(from - all.cash).toBe(cost.cash);
    }
  });

  it('tells it once, with how many and the whole price', () => {
    const s = start();
    const { cost } = shop.ahead(s, 2);
    h.events.length = 0;
    shop.buy(s, 2);
    const told = h.events.filter(([name]) => name !== 'wallet');
    expect(told).toHaveLength(1);
    expect(told[0][1]).toMatchObject({ n: 2, cash: cost.cash });
    h.events.length = 0;
    shop.buy(s);
    expect(h.events.find(([name]) => name !== 'wallet')?.[1]).not.toHaveProperty('n');
  });

  it('stops at the money: enough for three to the dollar is three, a dollar less is two', () => {
    const three = cashOf(shop.ahead(start(), 3));
    expect(shop.ahead(start({ cash: three }))).toMatchObject({ n: 3, cost: { cash: three } });
    expect(shop.ahead(start({ cash: three - 1 })).n).toBe(2);
    const s = start({ cash: three - 1 });
    const was = copy(s);
    expect(shop.buy(s, 3)).toBe(false);
    expect(s).toEqual(was);
  });

  it('stops at the top, and offers nothing there', () => {
    const s = start();
    const all = shop.ahead(s);
    expect(all.n).toBe(shop.top);
    expect(shop.buy(s, shop.top + 1)).toBe(false);
    expect(shop.buy(s, shop.top)).toBe(true);
    expect([shop.ahead(s), shop.buy(s)]).toEqual([{ n: 0, cost: {} }, false]);
  });
});

describe('what else can run out', () => {
  it('is the cards: stars and plates stop where they are used up', () => {
    for (const [name, id] of [
      ['a star', 'r0'],
      ['a plate', 'r0'],
      ["a crew member's star", 'm0'],
    ]) {
      const { ahead: next, buy, lab } = SHOPS[name];
      const two = (next(make({ lab }), 2).cost.cards as Record<string, number>)[id];
      const s = make({ lab, cards: { [id]: two + 1 } });
      expect([next(s).n, buy(s, 3), buy(s, 2), next(s).n], name).toEqual([2, false, true, 0]);
      expect((s.lab.core as { cards: Record<string, number> }).cards[id]).toBe(1);
    }
  });

  it('is the data: research stops where it is used up', () => {
    for (const name of ['a layer of research', 'basic research']) {
      const { ahead: next, buy, lab } = SHOPS[name];
      const two = next(make({ lab }), 2).cost.data as number;
      const s = make({ lab, data: two });
      expect([next(s).n, buy(s, 3), buy(s, 2), next(s).n], name).toEqual([2, false, true, 0]);
    }
  });

  it('nothing is offered of a layer that is locked, or of a line that is not done', () => {
    const s = make();
    expect([research.levelsAhead(s, 'strike', 2).n, research.basicsAhead(s, 'strike').n]).toEqual([0, 0]);
    expect([research.buy(s, 'strike', 2, 2), research.buyBasic(s, 'strike', 2)]).toEqual([false, false]);
    expect(mods.platesAhead(s, 'r0').n).toBe(0);
  });
});

describe("a gear place's levels", () => {
  it('are as many as there is cash for, at what they cost one by one', () => {
    const [one, all] = [make({ lab: { gear: { worn: [337728] } } }), make({ lab: { gear: { worn: [337728] } } })];
    one.cash = 20_000;
    all.cash = 20_000;
    const { n, cost } = gear.levelsFor(all, 0);
    expect(n).toBeGreaterThan(5);
    for (let i = 0; i < n; i++) expect(gear.enhance(one, 0)).toBe(true);
    expect(gear.enhance(one, 0)).toBe(false);
    expect(gear.enhance(all, 0, n)).toBe(true);
    expect(all).toEqual(one);
    expect(20_000 - all.cash).toBe(cost.cash);
    expect(gear.levelsFor(all, 1).n).toBe(0);
  });
});

describe('the sum', () => {
  it('is of each price at its own level', () => {
    const cost = (k: number): Purse => ({ cash: 100 * k, cards: { r0: k } });
    const s = make({ cash: 600, cards: { r0: 6 } });
    expect(ahead(s, 9, cost)).toEqual({ n: 3, cost: { cash: 600, cards: { r0: 6 } } });
    expect(ahead(s, 2, cost)).toEqual({ n: 2, cost: { cash: 300, cards: { r0: 3 } } });
    expect(ahead(s, 0, cost)).toEqual({ n: 0, cost: {} });
  });
});
