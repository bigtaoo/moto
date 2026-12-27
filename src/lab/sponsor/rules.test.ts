// G08: the contracts over a save: counted as src/raceTally.ts counts, paid by themselves, so many new ones a day.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetClock } from '../../clock';
import { dayOf } from '../../metrics';
import { parseSave, type Save } from '../../meta';
import { rebornPay } from '../../career';
import { promote } from '../../rebirth';
import { PRIZE } from '../../sim/config';
import { stage } from '../../sim/ladder';
import { World } from '../../sim/world';
import { owns, SPONSOR_HATS, SPONSOR_PAINTS } from '../../wardrobe';
import type { Finish } from '../core/dept';
import { coreOf } from '../core/state';
import { room } from '../mods/stars';

const sent = vi.hoisted(() => [] as { name: string; data: Record<string, unknown> }[]);
const weekly = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock('../../funnel', () => ({
  event: (name: string, data: Record<string, unknown>) => sent.push({ name, data }),
}));
vi.mock('../../weekPay', async (real) => {
  const m = await real<typeof import('../../weekPay')>();
  return {
    ...m,
    scoreWeek: (...a: Parameters<typeof m.scoreWeek>) => {
      weekly.push(a[1] as unknown as Record<string, unknown>);
      return m.scoreWeek(...a);
    },
  };
});

const { rules, take, swapDeal, countsOf } = await import('./rules');
const { boardAt, swap, swapCost } = await import('./board');
const { dealsOf, doneBy, firstPrize, reps } = await import('./record');
const { BOARD, EXTRA, PAYS } = await import('./terms');
const { cashOf } = await import('./pay');
const { tallyRace } = await import('../../raceTally');
type Note = import('./rules').Note;
type Deal = import('./terms').Deal;

const DAY = 86_400_000;
const T = Date.UTC(2026, 11, 24, 10);
const saved = (sponsor: object = {}, more: object = {}): Save =>
  parseSave(JSON.stringify({ v: 7, races: 30, played: 30, cash: 0, lab: { core: { played: 0 }, sponsor }, ...more }));
const world = (more: object = {}): World =>
  ({
    kos: 0,
    shoves: 0,
    grudgeKos: 0,
    revenge: 0,
    vehicle: 0,
    flair: { near: 0, best: 0 },
    player: { place: 9, weapon: null },
    ...more,
  }) as unknown as World;
const race = (w: World | null = world(), more: Partial<Finish> = {}): Finish => ({
  kind: 'cup',
  share: 1,
  w,
  place: 9,
  falls: 0,
  paid: 0,
  extra: 0,
  data: 0,
  now: T,
  ...more,
});
const run = (s: Save, f = race()): Note => rules.settle?.(s, f) as Note;
const deal = (k: Deal['k'], more: Partial<Deal> = {}): Deal => ({ k, s: 0, z: 0, p: 0, x: 'data', ...more });
/** Three contracts a race of 99 knockdowns, shoves and near misses finishes, whatever is drawn after them. */
const easy = (): Deal[] => [deal('kos'), deal('near'), deal('shoves')];
const wild = (now = T): Finish =>
  race(
    world({
      kos: 99,
      shoves: 99,
      grudgeKos: 99,
      flair: { near: 99, best: 9 },
      player: { place: 1, weapon: 'pan' },
    }),
    { falls: 99, now },
  );
const today = { day: dayOf(T), filled: 0, swaps: 0, n: 0 };

beforeEach(() => {
  sent.length = 0;
  weekly.length = 0;
  resetClock();
  vi.useFakeTimers();
  vi.setSystemTime(T);
});

describe('what a race counts', () => {
  it('is what the week was told of the same race', () => {
    const w = new World({ seed: 7 });
    w.kos = 7;
    w.shoves = 3;
    w.grudgeKos = 2;
    w.revenge = 1;
    w.flair.near = 4;
    w.flair.best = 5;
    w.player.place = 2;
    w.player.weapon = 'pan';
    tallyRace(saved(), w, 6, undefined, T);
    const week = weekly[0];
    const c = countsOf(race(w, { falls: 6 }));
    expect(week).toMatchObject({ kos: 7, shoves: 3, near: 4, chain: 5, grudge: 3, pan: true, place: 2 });
    for (const k of ['kos', 'shoves', 'near', 'chain', 'grudge', 'pan', 'place'] as const)
      expect(c?.[k], k).toBe(week[k]);
    expect(c?.falls).toBe(6);
  });

  it('moves the contracts by as much', () => {
    const s = saved({ ...today, deals: [deal('kos', { p: 2 }), deal('falls'), deal('podium')] });
    const n = run(s, race(world({ kos: 5, player: { place: 3, weapon: null } }), { falls: 4 }));
    expect(dealsOf(s, 3).map((d) => d.p)).toEqual([7, 4, 1]);
    expect(n.done).toEqual([]);
    expect(n.best?.k).toBe('podium');
  });

  it('has no place on a shift, and nothing at all without a world', () => {
    const s = saved({ ...today, deals: [deal('podium'), deal('races'), deal('kos')] });
    const w = world({ player: { place: 1, weapon: null } });
    run(s, race(w, { kind: 'shift' }));
    expect(dealsOf(s, 3).map((d) => d.p)).toEqual([0, 1, 0]);
    expect(run(s, race(null, { kind: 'launch', share: 0.1 }))).toEqual({ done: [], best: null, looks: [] });
    expect(dealsOf(s, 3).map((d) => d.p)).toEqual([0, 1, 0]);
  });
});

// §3.3.208: a promotion starts the seasons over, and every sum here went back to the first division's with them.
describe('the day of a promotion', () => {
  const at = (reborn: number, tier: number, div: number): Save => Object.assign(saved(), { reborn, tier, div });
  it('leaves what the sponsors pay where it was, until the new class passes it', () => {
    for (let r = 0; r < 8; r++) {
      const before = firstPrize(at(r, 2, 4));
      expect(firstPrize(at(r + 1, 0, 0))).toBe(before);
      expect(firstPrize(at(r + 1, 1, 2))).toBe(before);
      const last = firstPrize(at(r + 1, 2, 4));
      if (r < 6) expect(last).toBeGreaterThan(before);
      else expect(last).toBe(before); // Legend again
    }
  });
  it('or where the titles past the last season had it: the exam is only asked for after one (§3.3.215)', () => {
    for (const plus of [1, 3, 8]) {
      const s = at(0, 2, 4);
      for (let r = 0; r < 6; r++) {
        Object.assign(s, { tier: 2, div: 4, reach: 4, endless: plus });
        const before = firstPrize(s);
        expect(promote(s)?.n).toBe(r + 1);
        expect([firstPrize(s), s.endless], `class ${r + 1} from +${plus}`).toEqual([before, 0]);
        const back = parseSave(JSON.stringify(s)); // and after a reload
        expect(firstPrize(back)).toBe(before);
      }
    }
  });
  it('goes by the furthest division reached, not by the one picked for the next cup (X04)', () => {
    for (const [reborn, tier] of [
      [0, 0],
      [0, 2],
      [2, 2],
    ]) {
      const s = Object.assign(at(reborn, tier, 4), { reach: 4 });
      const far = firstPrize(s);
      expect(far).toBe(Math.round(PRIZE[0] * stage(4, tier).prize * rebornPay(reborn)));
      for (const div of [0, 1, 2, 3]) expect(firstPrize(Object.assign(s, { div })), `${tier}/${div}`).toBe(far);
    }
    // as far as he has come and no further: the divisions of the season he is in
    expect(firstPrize(Object.assign(at(0, 1, 0), { reach: 2 }))).toBe(firstPrize(at(0, 1, 2)));
  });
  it('starts no record for a career whose sponsors have not come yet, and reads a broken floor as none', () => {
    const s = at(0, 2, 4);
    delete s.lab.sponsor;
    s.endless = 1;
    promote(s);
    expect(s.lab.sponsor).toBeUndefined();
    const plain = firstPrize(at(1, 0, 0));
    for (const keep of [NaN, -5, 'x', null, 1e300, {}])
      expect(firstPrize(Object.assign(saved({ keep }), { reborn: 1 }))).toBe(plain);
  });
  it('still goes by the division, in the first class and past where the last one ended', () => {
    const pays = (r: number) => [0, 1, 2].flatMap((t) => [0, 1, 2, 3, 4].map((d) => firstPrize(at(r, t, d))));
    expect(pays(0)[0]).toBe(PRIZE[0]);
    expect(new Set(pays(0)).size).toBeGreaterThan(12);
    for (const r of [1, 3, 6]) {
      const p = pays(r);
      expect(p[14]).toBe(Math.round(PRIZE[0] * stage(4, 2).prize * rebornPay(r)));
      expect(p[13]).toBe(Math.round(PRIZE[0] * stage(3, 2).prize * rebornPay(r)));
    }
  });
});

describe('a contract done', () => {
  it('pays there and then, once, and says so', () => {
    const s = saved({ ...today, deals: easy() });
    const n = run(s, race(world({ kos: 25 })));
    expect(n.done).toHaveLength(1);
    expect(s.cash).toBe(Math.round((firstPrize(s) * PAYS[0]) / 10) * 10);
    expect(n.done[0]).toMatchObject({ lv: 1, up: true, paid: { cash: s.cash, data: 20 } });
    expect(coreOf(s).data).toBe(20);
    expect(doneBy(s)).toEqual([1, 0, 0, 0, 0, 0]);
    expect(sent.filter((e) => e.name === 'deal_done').map((e) => e.data)).toEqual([
      { k: 'kos', s: 0, lv: 1, cash: s.cash, n: 1, races: 30 },
    ]);
    const cash = s.cash;
    run(s);
    expect(s.cash).toBe(cash);
  });

  it('gives the box and the cards it named, the cards to what is in use', () => {
    const s = saved({ ...today, filled: 6, deals: [deal('kos', { x: 'iron' }), deal('near', { x: 'cards' })] });
    const n = run(s, race(world({ kos: 99, flair: { near: 99, best: 0 } })));
    expect(n.done.map((d) => [d.paid.iron, d.paid.cards])).toEqual([
      [1, []],
      [0, [['r0', 3]]],
    ]);
    expect(coreOf(s).boxes.iron).toBeGreaterThanOrEqual(1);
    expect(coreOf(s).cards.r0).toBeGreaterThanOrEqual(3);
  });

  it('keeps cards nothing has room for: the ride is plated with them (§3.3.206)', () => {
    const s = saved({ ...today, deals: [deal('kos', { x: 'cards' })] });
    const cards = coreOf(s).cards as Record<string, number>;
    const ids = [...s.garage.owned.map((i) => `r${i}`), ...Array.from({ length: 12 }, (_, i) => `w${i}`)];
    for (const id of ids as 'r0'[]) cards[id] = (cards[id] ?? 0) + room(s, id);
    const had = cards.r0;
    const n = run(s, race(world({ kos: 25 })));
    expect(n.done[0].paid.cards).toEqual([['r0', EXTRA.cards]]);
    expect(n.done[0].paid.cash).toBe(cashOf(s, deal('kos', { x: 'cards' })));
    expect(coreOf(s).cards.r0).toBe(had + EXTRA.cards);
    expect(room(s, 'r0')).toBe(0);
  });
});

describe('the board', () => {
  it('is refilled at once, and no more than six times a day', () => {
    const s = saved({ ...today, deals: easy() });
    let done = 0;
    for (let i = 0; i < 40; i++) done += run(s, wild()).done.length;
    // the three it began with, and six more
    expect(done).toBe(3 + BOARD.perDay);
    expect(dealsOf(s, 3)).toEqual([]);
    expect(boardAt(s, T + 13 * 3_600_000).deals).toEqual([]);
    // the next day has six of its own, three of them up already
    const b = boardAt(s, T + DAY);
    expect(b.deals).toHaveLength(3);
    expect(b.filled).toBe(3);
    let next = 0;
    for (let i = 0; i < 40; i++) next += run(s, wild(T + DAY)).done.length;
    expect(next).toBe(BOARD.perDay);
  });

  it('does not begin a day again when the clock is put back', () => {
    const s = saved({ ...today, deals: [], filled: BOARD.perDay });
    for (const back of [1, 2, 7]) expect(boardAt(s, T - back * DAY).deals).toEqual([]);
    run(s, race(world(), { now: T - 2 * DAY }));
    expect(boardAt(s, T).deals).toEqual([]);
    // a clock that was years ahead does not keep it shut
    expect(boardAt(s, T - 400 * DAY).deals).toHaveLength(3);
  });

  it('has a fourth place at level 30', () => {
    const s = saved({ ...today });
    expect(boardAt(s, T).deals).toHaveLength(3);
    s.lab.archive = { xp: 1e7, got: 1 };
    expect(boardAt(s, T).deals).toHaveLength(4);
  });

  it('is only read by whoever looks', () => {
    const s = saved({ ...today });
    const was = JSON.stringify(s);
    expect(boardAt(s, T)).toEqual(boardAt(s, T));
    expect(JSON.stringify(s)).toBe(was);
  });
});

describe('a swap', () => {
  const rich = (): Save => saved({ ...today, deals: easy() }, { cash: 1e6 });
  it('costs money, twice as much each time, and the first price again the day after', () => {
    const s = rich();
    const costs: number[] = [];
    for (let i = 0; i < 3; i++) {
      const cash = s.cash;
      expect(swapDeal(s, dealsOf(s, 3)[0].k)).toBe(true);
      costs.push(cash - s.cash);
    }
    expect(costs[0]).toBeGreaterThan(0);
    expect(costs[1] / costs[0]).toBeCloseTo(2, 0);
    expect(costs[2] / costs[1]).toBeCloseTo(2, 0);
    expect(swapCost(s, boardAt(s, T + DAY))).toBe(costs[0]);
    expect(swapCost(s, boardAt(s, T - DAY))).toBeGreaterThan(costs[2]);
  });
  it('brings another kind in the same place, and is not one of the six', () => {
    const s = rich();
    expect(swap(s, T, 'near')).toBe(true);
    const b = boardAt(s, T);
    expect(b.deals.map((d) => d.k)).toEqual(['kos', expect.not.stringMatching(/^(kos|near|shoves)$/), 'shoves']);
    expect(b.filled).toBe(0);
  });
  it('is free with an ad, and leaves the price alone', () => {
    const s = saved({ ...today, deals: easy() });
    const cost = swapCost(s, boardAt(s, T));
    expect(swap(s, T, 'kos', true)).toBe(true);
    expect(s.cash).toBe(0);
    expect(swapCost(s, boardAt(s, T))).toBe(cost);
  });
  it('does nothing without the money, or for a contract that is gone', () => {
    const s = saved({ ...today, deals: easy() });
    expect(swap(s, T, 'kos')).toBe(false);
    expect(swap(s, T, 'pan', true)).toBe(false);
    expect(dealsOf(s, 3)).toEqual(easy());
  });
});

describe('the looks', () => {
  it('come at reputation 3 and 6 with each, once, to an old career too', () => {
    const s = saved({ ...today, done: [6, 21, 5, 0, 0, 55] });
    const n = run(s);
    expect(n.looks).toEqual([
      { k: 'paint', i: SPONSOR_PAINTS[0] },
      { k: 'paint', i: SPONSOR_PAINTS[1] },
      { k: 'hat', i: SPONSOR_HATS[1] },
      { k: 'paint', i: SPONSOR_PAINTS[5] },
      { k: 'hat', i: SPONSOR_HATS[5] },
    ]);
    expect(owns(s, { k: 'hat', i: SPONSOR_HATS[5] })).toBe(true);
    expect(run(s).looks).toEqual([]);
  });
});

describe('the first time', () => {
  it('has a full purse, three contracts, and the reputation of an old career but not its money', () => {
    const s = saved({}, { races: 60 });
    const cash = s.cash;
    rules.first?.(s, 60);
    expect(s.cash).toBe(cash);
    expect(reps(s)).toBeGreaterThan(0);
    expect(dealsOf(s, 3).map((d) => d.k)).toEqual(['kos', 'podium', 'crash']);
    expect(rules.dot?.(s, T)).toBe(1);
    expect(take(s)).toBeGreaterThan(0);
    expect(sent[sent.length - 1]).toMatchObject({ name: 'idle_take', data: { h: 8, x2: 0, races: 60 } });
    expect(rules.dot?.(s, T)).toBe(0);
    expect(take(s)).toBe(0);
    expect(sent.filter((e) => e.name === 'idle_take')).toHaveLength(1);
  });
  it('gives nobody more reputation than twelve contracts', () => {
    const s = saved({});
    rules.first?.(s, 9999);
    expect(doneBy(s).reduce((a, n) => a + n, 0)).toBe(12);
  });
});

describe('the dot', () => {
  it('is for a full purse, never for a contract: those pay by themselves', () => {
    expect(rules.dot?.(saved({ ...today, deals: easy(), at: T }), T)).toBe(0);
    expect(rules.dot?.(saved({ ...today, deals: easy(), at: T - 7 * 3_600_000 }), T)).toBe(0);
    expect(rules.dot?.(saved({ ...today, deals: [], at: T - 9 * 3_600_000 }), T)).toBe(1);
  });
});

describe('a broken record', () => {
  it('loses what is broken, pays nothing for it, and keeps the rest', () => {
    const s = saved({
      ...today,
      done: [3, -4, 'x', null, 1.5],
      deals: [
        deal('kos', { p: 5 }),
        deal('kos', { p: 9 }),
        { ...deal('near'), k: 'gold' },
        deal('near', { z: 9 }),
        deal('near', { s: 77 }),
        deal('ride', { v: 5 }),
        null,
        'near',
        deal('shoves', { p: -3 }),
        deal('falls', { p: 900 }),
      ],
    });
    expect(doneBy(s)[0]).toBe(3);
    expect(doneBy(s)[1]).toBe(0);
    expect(dealsOf(s, 3).map((d) => [d.k, d.p])).toEqual([
      ['kos', 5],
      ['shoves', 0],
      ['falls', 12],
    ]);
  });
  it('of any shape still races', () => {
    for (const sponsor of [
      { deals: 7, done: 7, day: 'x', filled: -1, swaps: null, n: 'x', heals: {} },
      { deals: {}, done: {}, day: 1e300, filled: 1e300, swaps: 1e300, n: 1e300 },
      { day: -1, n: -7 },
    ]) {
      const s = saved(sponsor);
      expect(() => run(s, wild())).not.toThrow();
      expect(Number.isFinite(s.cash)).toBe(true);
      expect(Number.isFinite(swapCost(s, boardAt(s, T)))).toBe(true);
      expect(take(s)).toBe(0);
    }
  });
});
