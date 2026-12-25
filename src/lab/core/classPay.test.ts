// §3.3.219: what the class does to the money, in dollars written out: each of these multiplied by the wrong class
// would still have passed the tests that read the tables.
import { describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { coreOf } from './state';

vi.mock('../../funnel', () => ({ event: () => {} }));
const { wash, washCost, learn } = await import('../train/rules');
const tower = await import('../tower/rules');
const { floorOf } = await import('../tower/floors');
const { newTally } = await import('../tower/judge');
const league = await import('../league/rules');
const hunt = await import('../hunt/rules');
const { totalTo } = await import('../archive/road');

const make = (more: object): Save => parseSave(JSON.stringify({ v: 7, races: 200, cash: 0, ...more }));

describe('above class D', () => {
  it('washing the training costs 5,000 at class D and more in each, twice as much the second time', () => {
    const costs = [0, 1, 2, 3, 4, 5, 6].map((reborn) => washCost(make({ reborn }), 1));
    expect(costs).toEqual([5000, 9000, 16_250, 28_500, 47_000, 74_000, 125_000]);
    const s = make({ reborn: 1, cash: 9000, lab: { archive: { xp: totalTo(20), got: 20 } } });
    expect(learn(s, 'ride', 0)).toBe(true);
    expect(wash(s, 1)).toBe(true);
    expect(s.cash).toBe(0);
    expect(washCost(s, 1)).toBe(18_000);
  });

  it('the tower pays a class C floor in class C money, and its first clear once', () => {
    expect([28, 29].map((n) => floorOf(n).cls)).toEqual([0, 1]);
    const s = make({ lab: { tower: { s: '1'.repeat(28) } } });
    const best = {
      ...newTally(),
      kos: 9,
      shoves: 9,
      bats: 9,
      cones: 9,
      near: 9,
      jumps: 9,
      chain: 9,
      warned: 1,
      boss: 1,
    };
    const clear = () => tower.finish(s, { no: 29, week: 3000, tally: best, place: 1 }, () => 0.5);
    const first = clear();
    expect(first).toMatchObject({ cash: 514 });
    const { data } = coreOf(s);
    expect(data).toBe(25);
    clear();
    expect(coreOf(s).data).toBe(25);
    expect(s.cash).toBe(1028);
  });

  it('the league pays its groups by their class', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((g) => league.racePay(g, 0, 1))).toEqual([
      720, 1224, 2016, 3600, 5904, 8640, 13_680,
    ]);
  });

  it('the hunt pays a boss by its class, a full score or part of one', () => {
    expect([1, 4, 7, 19].map((lv) => hunt.runPay(lv, 0, 12_000))).toEqual([360, 612, 1008, 6840]);
    expect(hunt.runPay(4, 0, 6000)).toBe(306);
  });
});
