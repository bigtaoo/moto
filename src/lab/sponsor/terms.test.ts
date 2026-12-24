// G08: the tables: reputation, contract drawing and the price of a swap.
import { describe, expect, it } from 'vitest';
import {
  type Counts,
  DEAL_KINDS,
  type Deal,
  draw,
  GOALS,
  goalOf,
  idlePay,
  repAt,
  signedAt,
  starters,
  stepOf,
  swapPrice,
} from './terms';

const none: Counts = {
  cup: true,
  place: 9,
  kos: 0,
  shoves: 0,
  near: 0,
  chain: 0,
  grudge: 0,
  pan: false,
  falls: 0,
  ride: 0,
};
const deal = (k: Deal['k'], more: Partial<Deal> = {}): Deal => ({ k, s: 0, z: 0, p: 0, x: 'data', ...more });

describe('reputation', () => {
  it('takes n contracts for level n, and stops at ten', () => {
    expect([0, 1, 2, 3, 6, 54, 55, 900].map((n) => repAt(n).lv)).toEqual([0, 1, 1, 2, 3, 9, 10, 10]);
    expect(repAt(4)).toEqual({ lv: 2, have: 1, cost: 3 });
    expect(repAt(55)).toEqual({ lv: 10, have: 0, cost: 0 });
  });
  it('is with two in class D and one more in each class after', () => {
    expect([0, 1, 2, 3, 4].map((c) => signedAt(c).length)).toEqual([2, 3, 4, 5, 6]);
  });
});

describe('money', () => {
  it('pays 4% of a first prize an hour, and 2% more a level of reputation', () => {
    expect(idlePay(1000, 8, 0)).toBe(320);
    expect(idlePay(1000, 8, 10)).toBe(384);
  });
  it('doubles for every swap of the day, and is never nothing', () => {
    expect([0, 1, 2, 3].map((n) => swapPrice(1000, n))).toEqual([150, 300, 600, 1200]);
    expect(swapPrice(1, 0)).toBe(10);
    expect(Number.isFinite(swapPrice(1e6, 1e9))).toBe(true);
  });
});

describe('a contract', () => {
  it('moves by what it asks and nothing else', () => {
    const race = { ...none, place: 1, kos: 7, shoves: 2, near: 3, chain: 3, grudge: 4, pan: true, falls: 6, ride: 2 };
    const moved = Object.fromEntries(DEAL_KINDS.map((k) => [k, stepOf(deal(k, { v: 2 }), race)]));
    expect(moved).toEqual({
      kos: 7,
      podium: 1,
      wins: 1,
      crash: 1,
      falls: 6,
      shoves: 2,
      near: 3,
      grudge: 4,
      chain: 1,
      pan: 1,
      races: 1,
      ride: 1,
    });
    const idle = Object.fromEntries(DEAL_KINDS.map((k) => [k, stepOf(deal(k, { v: 2 }), none)]));
    expect(Object.entries(idle).filter(([, n]) => n)).toEqual([['races', 1]]);
  });
  it('wants the cup for a win, a place for a podium, and its own ride', () => {
    expect(stepOf(deal('wins'), { ...none, place: 1, cup: false })).toBe(0);
    expect(stepOf(deal('podium'), { ...none, place: 0 })).toBe(0);
    expect(stepOf(deal('ride', { v: 1 }), { ...none, place: 1, ride: 2 })).toBe(0);
    expect(stepOf(deal('crash'), { ...none, falls: 4 })).toBe(0);
  });
});

describe('drawing', () => {
  const full = Array(6).fill(0);
  it('never puts two of a kind up, and gives the same contract for the same number', () => {
    let on = starters();
    for (let n = 0; n < 400; n++) {
      const d = draw(n, on, [0, 1, 2], full, [0, 1, 2]);
      expect(d).toEqual(draw(n, on, [0, 1, 2], full, [0, 1, 2]));
      expect(on.some((o) => o.k === d.k)).toBe(false);
      expect(goalOf(d)).toBeGreaterThan(0);
      on = [...on.slice(1), d];
    }
  });
  it('comes to every kind and every extra, one iron box in three', () => {
    const all = Array.from({ length: 600 }, (_, n) => draw(n, [], [0, 1, 2, 3, 4, 5], full, [0, 3]));
    expect(new Set(all.map((d) => d.k)).size).toBe(DEAL_KINDS.length);
    expect(new Set(all.map((d) => d.s)).size).toBe(6);
    expect(all.filter((d) => d.x === 'iron')).toHaveLength(200);
    for (let i = 0; i < 600; i += 3) expect(new Set(all.slice(i, i + 3).map((d) => d.x)).size).toBe(3);
  });
  it('names a ride only when there is a choice, and one the player has', () => {
    const one = Array.from({ length: 200 }, (_, n) => draw(n, [], [0], full, [4]));
    expect(one.some((d) => d.k === 'ride')).toBe(false);
    const two = Array.from({ length: 200 }, (_, n) => draw(n, [], [0], full, [1, 4])).filter((d) => d.k === 'ride');
    expect(two.length).toBeGreaterThan(0);
    expect(two.every((d) => d.v === 1 || d.v === 4)).toBe(true);
  });
  it('leaves out a sponsor with no reputation left to give, until all are', () => {
    const some = Array.from({ length: 100 }, (_, n) => draw(n, [], [0, 1], [55, 0], [0]));
    expect(some.every((d) => d.s === 1)).toBe(true);
    const all = Array.from({ length: 100 }, (_, n) => draw(n, [], [0, 1], [55, 60], [0]));
    expect(new Set(all.map((d) => d.s)).size).toBe(2);
  });
  it('has three sizes of everything, each bigger or the same', () => {
    for (const [a, b, c] of Object.values(GOALS)) expect(a <= b && b <= c && a < c).toBe(true);
  });
});
