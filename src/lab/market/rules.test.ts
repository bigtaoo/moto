// G15: the six stalls: what lies on them, for how long, and what taking it or drawing again does to the save.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameNow, raced, resetClock, SPARE_DAYS } from '../../clock';
import { parseSave, type Save } from '../../meta';
import { labEnd } from '../../raceEnd';
import { dayOf } from '../../metrics';
import { wearTier } from '../../shop';
import { owns, source } from '../../wardrobe';
import { price } from '../core/price';
import { Lab } from '../core/run';
import type { DeptId, Shell } from '../core/dept';
import { coreOf } from '../core/state';
import { memberOf } from '../crew/record';
import { pool } from '../box/draw';
import { pack } from '../gear/piece';
import { room } from '../mods/stars';

const sent = vi.hoisted(() => [] as { name: string; data: Record<string, unknown> }[]);
vi.mock('../../funnel', async (real) => ({
  ...(await real<typeof import('../../funnel')>()),
  event: (name: string, data: Record<string, unknown>) => sent.push({ name, data }),
}));

const { buy, costOf, freeCash, redraw, redrawCost, rules, visit } = await import('./rules');
const { FREE, FREE_AT, LOT, PRICE, REDRAW, REDRAW_GROWS, STALLS } = await import('./table');
type Good = import('./stock').Good;

const DAY = 86_400_000;
const T = Date.UTC(2026, 11, 24, 10);
const labOf = (...ids: DeptId[]): Lab => new Lab(ids.map((id): Shell => ({ id })));
const ALL = labOf('box', 'mods', 'crew', 'gear', 'market');
const NO_GEAR = labOf('box', 'mods', 'crew', 'market');
const NOTHING = labOf('market');

const saved = (market: unknown = { seed: 7, from: 60 }, more: object = {}, lab: object = {}): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      races: 60,
      played: 60,
      cash: 1e6,
      tier: 2,
      lab: { core: { played: 0 }, market, ...lab },
      ...more,
    }),
  );
const goods = (s: Save, now = T, l = ALL): Good[] => visit(s, now, l).stock.goods;
const full = { r0: 6, r1: 6, r2: 6, r3: 6, r4: 6, r5: 6, w0: 6, w1: 6, w2: 6, w3: 6, w4: 6, w5: 6, w6: 6, w7: 6 };

afterEach(() => {
  vi.useRealTimers();
});
beforeEach(() => {
  vi.useFakeTimers({ now: T, toFake: ['Date'] }); // a new save looks at the day: the real one is past T
  resetClock();
  sent.length = 0;
});

describe('what is on the stalls', () => {
  it('is one of each kind, the first free', () => {
    const g = goods(saved());
    expect(g.map((x) => x.k)).toEqual(['cards', 'cards', 'cards', 'cards', 'cards', 'look']);
    expect(g[FREE_AT]).toMatchObject({ n: FREE });
    expect(g[1]).toMatchObject({ n: LOT });
  });

  it('never leaves a stall empty, sells one card twice, or sells what cannot be used', () => {
    let s = 5;
    const rnd = (n: number): number => (s = (s * 48271) % 2147483647) % n;
    for (let k = 0; k < 1000; k++) {
      const stars = Object.fromEntries(Object.keys(full).map((id) => [id, 1 + rnd(6)]));
      const signed = [1, 2, 3, 4, 5, 6, 7].filter(() => rnd(3) === 0);
      const save = saved(
        { seed: rnd(1e9), from: 60 },
        { tier: rnd(4), paint: { cur: 0, owned: [0, 1 + rnd(5), 6] }, garage: { cur: 0, owned: [0, 1 + rnd(5)] } },
        { mods: { stars }, crew: { signed }, core: { played: 0, cards: { r0: rnd(240), w0: rnd(240) } } },
      );
      const l = [ALL, NO_GEAR, NOTHING][k % 3];
      const g = goods(save, T, l);
      expect(g).toHaveLength(STALLS.length);
      const ids: string[] = [];
      for (const x of g) {
        expect(x).toBeTruthy();
        if (x.k === 'cards') {
          ids.push(x.id);
          // past the sixth star only when no star anywhere takes that many (§3.3.206)
          if (room(save, x.id) < x.n) {
            expect(x.id[0]).not.toBe('m');
            const others = g.flatMap((y) => (y.k === 'cards' ? [y.id] : []));
            expect(pool(save).filter((id) => room(save, id) >= x.n && !others.includes(id))).toEqual([]);
          }
          if (x.id[0] === 'm') expect(memberOf(save, Number(x.id[1]))).toBe(true);
        }
        if (x.k === 'look') {
          expect(owns(save, { k: x.w, i: x.i })).toBe(false);
          expect(source(x.w, x.i)).toBe('shop');
          expect(wearTier(x.w, x.i)).toBeLessThanOrEqual(save.tier);
        }
        if (x.k === 'gear') expect(l).toBe(ALL);
      }
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('puts something else there while a department is shut', () => {
    expect(goods(saved(), T, NO_GEAR).map((g) => g.k)).toEqual(['cards', 'cards', 'cards', 'cards', 'cards', 'look']);
    expect(goods(saved(), T, NOTHING).map((g) => g.k)).toEqual(['cash', 'iron', 'iron', 'iron', 'iron', 'look']);
  });

  it('sells cards for the plates once everything has its stars, and keeps them there (§3.3.206)', () => {
    for (let seed = 0; seed < 50; seed++) {
      const done = saved({ seed, from: 60 }, { carry: 'pan' }, { mods: { stars: { ...full, m0: 6 } } });
      const g = structuredClone(goods(done));
      expect(g.map((x) => x.k)).toEqual(['cards', 'cards', 'cards', 'cards', 'cards', 'look']);
      const ids = g.flatMap((x) => (x.k === 'cards' ? [x.id] : []));
      // the ride in use and the weapon carried first: one that nobody uses has no use for a plate
      expect(ids.slice(0, 2)).toEqual(['r0', 'w0']);
      expect(new Set(ids).size).toBe(5);
      expect(goods(parseSave(JSON.stringify(done)))).toEqual(g);
      const had = coreOf(done).cards.w0 ?? 0;
      expect(buy(done, 1, g[1], T, ALL)).toBe(true);
      expect(coreOf(done).cards.w0).toBe(had + LOT);
      const again = redraw(done, visit(done, T, ALL).stock, true, T, ALL);
      expect(again && goods(done).filter((x) => x.k === 'cards')).toHaveLength(5);
    }
  });

  it('keeps a stall with cards of a two-digit weapon or ride (§3.3.206)', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 300; seed++) {
      const s = saved({ seed, from: 60 }, { reborn: 6, tier: 5, races: 900 });
      const g = structuredClone(goods(s));
      const again = parseSave(JSON.stringify(s));
      expect(visit(again, T, ALL)).toMatchObject({ fresh: false, stock: { goods: g } });
      for (const x of g) if (x.k === 'cards' && x.id.length > 2) seen.add(x.id);
    }
    expect(seen.size).toBeGreaterThan(0);
  });

  it('sells the cards of the crew once they are in it', () => {
    const at = (crew: object): string[] => {
      const ids = new Set<string>();
      for (let seed = 0; seed < 200; seed++)
        for (const g of goods(saved({ seed, from: 60 }, {}, { crew }))) if (g.k === 'cards') ids.add(g.id);
      return [...ids].filter((id) => id[0] === 'm');
    };
    expect(at({ signed: [3] })).toContain('m3');
    expect(at({ signed: [3] })).not.toContain('m4');
  });
});

describe('the day', () => {
  it('keeps its goods through reloads, races and new rides', () => {
    const s = saved();
    const first = structuredClone(goods(s));
    expect(visit(s, T + 3_600_000, ALL).fresh).toBe(false);
    const again = parseSave(JSON.stringify(s));
    again.races += 5;
    again.garage.owned.push(1, 2);
    again.tier = 3;
    expect(goods(again, T + 5 * 3_600_000)).toEqual(first);
    expect(goods(again, T + DAY)).not.toEqual(first);
  });

  it('puts other goods where one can no longer be used, the same each time', () => {
    const s = saved();
    const g = structuredClone(goods(s));
    const look = g[5] as Extract<Good, { k: 'look' }>;
    s[look.w].owned.push(look.i);
    const now = structuredClone(goods(s));
    expect(now.slice(0, 5)).toEqual(g.slice(0, 5));
    expect(now[5]).not.toEqual(look);
    expect(goods(parseSave(JSON.stringify(s)))).toEqual(now);
  });

  it('a clock pushed on runs out of new goods until a race is run', () => {
    const s = saved();
    let days = 0;
    let free = 0;
    for (let d = 0; d < 60; d++) {
      const now = gameNow(T + d * DAY);
      const { stock, fresh } = visit(s, now, ALL);
      if (fresh) days++;
      if (buy(s, FREE_AT, stock.goods[FREE_AT], now, ALL)) free++;
    }
    expect(days).toBe(SPARE_DAYS + 1); // the day it began, and those the clock had
    expect(free).toBe(SPARE_DAYS + 1);
    raced();
    expect(visit(s, gameNow(T + 60 * DAY), ALL).stock.day).toBe(dayOf(T + 60 * DAY));
  });

  it('has new goods every day for who runs side races only (§3.3.215)', async () => {
    const s = saved();
    const days = new Set<number>();
    vi.useFakeTimers({ toFake: ['Date'] });
    for (let d = 0; d < 40; d++) {
      vi.setSystemTime(T + d * DAY);
      days.add(visit(s, gameNow(), ALL).stock.day);
      await labEnd(s, (['free', 'tower', 'hunt', 'online'] as const)[d % 4], { w: null, falls: 0, paid: 0 });
    }
    vi.useRealTimers();
    expect(days.size).toBe(40);
    // and a save from before it, its own count of days used up
    const old = saved({ seed: 7, from: 60, days: 67, day: dayOf(T) - 1, goods: [] });
    expect(visit(old, T, ALL).stock.day).toBe(dayOf(T));
  });

  it('a clock put back shows the same goods, and gives nothing twice', () => {
    const s = saved();
    const { stock } = visit(s, T, ALL);
    expect(buy(s, FREE_AT, stock.goods[FREE_AT], T, ALL)).toBe(true);
    const back = visit(s, T - 3 * DAY, ALL).stock;
    expect(back.goods).toEqual(stock.goods);
    expect(back.sold).toEqual([FREE_AT]);
    // a year back: the day on record was the wrong one, and it counts as a new day like any other
    const far = visit(s, T - 365 * DAY, ALL).stock;
    expect(far.day).toBe(dayOf(T - 365 * DAY));
    // swinging back and forth is no way round the clock's limit
    resetClock();
    gameNow(T - 365 * DAY);
    let fresh = 0;
    for (let i = 0; i < 40; i++) if (visit(s, gameNow(i % 2 ? T - 365 * DAY : T), ALL).fresh) fresh++;
    expect(fresh).toBeLessThanOrEqual(SPARE_DAYS);
  });
});

describe('taking what is there', () => {
  it('pays, hands over and marks each kind', () => {
    const s = saved();
    const g = structuredClone(goods(s));
    for (let i = 0; i < g.length; i++) {
      const x = g[i];
      const cost = costOf(s, i, x);
      expect(cost).toBe(i === FREE_AT ? 0 : price(s, PRICE[x.k as 'cards']));
      const cash = s.cash;
      const before = structuredClone(coreOf(s));
      expect(buy(s, i, x, T, ALL)).toBe(true);
      expect(cash - s.cash).toBe(cost);
      if (x.k === 'cards') expect((coreOf(s).cards[x.id] ?? 0) - (before.cards[x.id] ?? 0)).toBe(x.n);
      if (x.k === 'iron') expect(coreOf(s).boxes.iron).toBe((before.boxes.iron ?? 0) + 1);
      if (x.k === 'look') expect(owns(s, { k: x.w, i: x.i })).toBe(true);
      expect(buy(s, i, x, T, ALL)).toBe(false);
      expect(s.cash).toBe(cash - cost);
    }
    expect(visit(s, T, ALL).stock.sold).toEqual([0, 1, 2, 3, 4, 5]);
    expect(visit(s, T, ALL).stock.goods).toEqual(g);
    expect(sent.filter((e) => e.name === 'market_buy')).toHaveLength(6);
    expect(sent[0].data).toMatchObject({ k: 'cards', at: 0, cash: 0, races: 60 });
  });

  it('hands over a piece of gear that lay there from before, or stood in for a look', () => {
    const s = saved();
    const { stock } = visit(s, T, ALL);
    const piece: Good = { k: 'gear', g: pack({ slot: 0, set: 1, q: 2, lines: [], washes: 0 }) };
    (s.lab.market as { goods: Good[] }).goods[3] = piece;
    expect(visit(s, T, ALL).stock.goods).toEqual(stock.goods.map((x, i) => (i === 3 ? piece : x)));
    const cash = s.cash;
    expect(buy(s, 3, piece, T, ALL)).toBe(true);
    expect(cash - s.cash).toBe(price(s, PRICE.gear));
    expect(coreOf(s).gear).toEqual([piece.g]);
  });

  it('pays the free money when nothing takes cards', () => {
    const s = saved();
    const [g] = goods(s, T, NOTHING);
    const had = s.cash;
    expect(buy(s, 0, g, T, NOTHING)).toBe(true);
    expect(s.cash - had).toBe(freeCash(s));
    expect(freeCash(s)).toBeGreaterThan(0);
  });

  it('does nothing without the money, or when the goods are not the ones shown', () => {
    const poor = saved(undefined, { cash: 10 });
    const g = goods(poor);
    const before = JSON.stringify(poor);
    expect(buy(poor, 1, g[1], T, ALL)).toBe(false);
    expect(redraw(poor, visit(poor, T, ALL).stock, false, T, ALL)).toBe(false);
    expect(JSON.stringify(poor)).toBe(before);
    const s = saved();
    const { stock } = visit(s, T, ALL);
    const shown = structuredClone(stock);
    expect(buy(s, 1, shown.goods[1], T + DAY, ALL)).toBe(false);
    expect(redraw(s, shown, false, T + DAY, ALL)).toBe(false);
    expect(buy(s, 9, shown.goods[1], T + DAY, ALL)).toBe(false);
    expect(s.cash).toBe(1e6);
    expect(sent).toHaveLength(0);
  });
});

describe('new goods today', () => {
  it('goes up by three twentieths, starts over the next day, and never brings the free stall back', () => {
    const s = saved();
    const at = (now = T) => visit(s, now, ALL).stock;
    const first = structuredClone(at());
    buy(s, FREE_AT, first.goods[0], T, ALL);
    buy(s, 1, first.goods[1], T, ALL);
    for (const times of [1, 1.15, 1.15 ** 2, 1.15 ** 3]) {
      expect(redrawCost(s, at())).toBe(price(s, REDRAW * times));
      expect(redraw(s, at(), false, T, ALL)).toBe(true);
      expect(at().sold).toEqual([FREE_AT]);
      expect(at().goods[0]).toEqual(first.goods[0]);
    }
    expect(at().goods.slice(1)).not.toEqual(first.goods.slice(1));
    expect(redrawCost(s, at(T + DAY))).toBe(price(s, REDRAW));
    expect(sent[sent.length - 1]).toMatchObject({ name: 'market_draw', data: { ad: 0, n: 4 } });
  });

  it('goes up a little faster in the Legend class, and the first time costs what it did (§3.3.259)', () => {
    const grows = (reborn: number): number => {
      const s = saved(undefined, { cash: 1e9, reborn });
      const { stock } = visit(s, T, ALL);
      expect(redrawCost(s, stock)).toBe(price(s, REDRAW));
      return redrawCost(s, { ...stock, paid: 10 }) / redrawCost(s, stock);
    };
    for (let cls = 0; cls < REDRAW_GROWS.length; cls++) {
      expect(grows(cls), String(cls)).toBeCloseTo((cls === 6 ? 1.16 : 1.15) ** 10, 2);
    }
    // endless seasons are Legend still
    expect(grows(9)).toBeCloseTo(1.16 ** 10, 2);
  });

  it('costs nothing for an ad, and leaves the price alone', () => {
    const s = saved(undefined, { cash: 0 });
    const { stock } = visit(s, T, ALL);
    const was = structuredClone(stock);
    expect(redraw(s, stock, true, T, ALL)).toBe(true);
    const now = visit(s, T, ALL).stock;
    expect(now.goods).not.toEqual(was.goods);
    expect(redrawCost(s, now)).toBe(redrawCost(s, was));
    expect(sent[sent.length - 1]).toMatchObject({ name: 'market_draw', data: { ad: 1, n: 1, cash: 0 } });
  });

  it('is never free, however often it was paid for', () => {
    const s = saved({ seed: 1, from: 60, day: dayOf(T), paid: 1e9, draws: 1e9 });
    expect(redrawCost(s, visit(s, T, ALL).stock)).toBeGreaterThan(1e7);
  });
});

describe('a save', () => {
  it('that is broken opens, with prices that are prices', () => {
    const day = dayOf(T);
    const bad: unknown[] = [
      null,
      [],
      'x',
      {},
      { seed: 'a', day: -3, goods: 5, sold: 'no', paid: null, draws: {}, days: NaN, from: 'z' },
      {
        seed: 1,
        day,
        from: 1e8,
        days: 0,
        goods: [{ k: 'cash' }, { k: 'cash' }, { k: 'cards', id: 'zz' }, { k: 'gear', g: -1 }],
      },
      {
        seed: 1,
        day,
        from: 0,
        goods: [{ k: 'iron' }, { k: 'look', w: 'paint', i: 999 }, null, { k: 'look', w: 'q', i: 1 }, 4],
      },
      { seed: 1, day, from: 0, goods: [], sold: [9, -1, 'a', 2, 2] },
    ];
    for (const b of bad) {
      const s = saved(b);
      const { stock } = visit(s, T, ALL);
      expect(stock.goods).toHaveLength(6);
      stock.goods.forEach((g, i) => {
        expect(g).toBeTruthy();
        if (i !== FREE_AT) expect(costOf(s, i, g)).toBeGreaterThan(0);
      });
      expect(redrawCost(s, stock)).toBeGreaterThan(0);
      expect(stock.sold.every((i) => i >= 0 && i < 6)).toBe(true);
    }
  });

  it('starts with a seed of its own, and a dot until the free one is taken', () => {
    const s = saved({});
    rules.first?.(s, 60);
    expect(s.lab.market).toMatchObject({ seed: expect.any(Number) });
    expect(rules.dot?.(s, T)).toBe(1);
    const { stock } = visit(s, T);
    buy(s, FREE_AT, stock.goods[FREE_AT], T);
    expect(rules.dot?.(s, T)).toBe(0);
    expect(rules.dot?.(s, T + DAY)).toBe(1);
  });
});
