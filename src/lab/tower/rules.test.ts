// G19: a floor finished: what it pays, once; which floors are open; the week's ten; and that a floor left half way or a
// page closed on it leaves the save as it was.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { PRIZE } from '../../sim/config';
import { stage } from '../../sim/ladder';
import { rideCard } from '../box/draw';
import { coreOf } from '../core/state';
import type { LabSave } from '../core/dept';
import { floorOf } from './floors';
import { newTally, type Tally } from './judge';
import { rules } from './rules';
import * as R from './rules';
import { towerOf } from './run';
import * as T from './table';

const events: [string, Record<string, unknown>][] = [];
vi.mock('../../funnel', async (real) => ({
  ...(await real<typeof import('../../funnel')>()),
  event: (n: string, p: Record<string, unknown>) => events.push([n, p]),
}));

const WEEK = 3000;
const make = (tower: object = {}, more: object = {}): Save =>
  parseSave(JSON.stringify({ v: 7, races: 40, cash: 1000, lab: { tower }, ...more }));
/** Everything any condition could want, with `falls` falls. */
const best = (falls = 0): Tally => ({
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
  falls,
});
const run = (s: Save, no: number, tally = best(), place = 1, week = WEEK) =>
  R.finish(s, { no, week, tally, place }, () => 0.5);
const have = (s: Save) => ({ ...coreOf(s).boxes });

beforeEach(() => {
  events.length = 0;
});

describe('which floors are open', () => {
  it('the cleared ones and the next', () => {
    const t = towerOf(make({ s: '111' }));
    expect([0, 1, 3, 4, 5, 2.5].map((n) => R.canRide(t, n, WEEK))).toEqual([false, true, true, true, false, false]);
    expect(R.nextFloor(t, WEEK)).toBe(4);
  });

  it('over the top only the week’s next, and none when the ten are done', () => {
    const t = towerOf(make({ s: '1'.repeat(200), wk: { w: WEEK, n: 2 } }));
    expect([200, 202, 203, 204].map((n) => R.canRide(t, n, WEEK))).toEqual([true, false, true, false]);
    expect(R.nextFloor(t, WEEK + 1)).toBe(201);
    t.wk.n = 10;
    expect(R.nextFloor(t, WEEK)).toBeNull();
    expect(R.canRide(towerOf(make({ s: '1'.repeat(199) })), 201, WEEK)).toBe(false);
  });
});

describe('a floor finished', () => {
  it('pays the first clear once, and the place’s money every time', () => {
    const s = make();
    const pay = Math.round(PRIZE[0] * stage(floorOf(1).div, floorOf(1).tier).prize * T.PAY);
    const one = run(s, 1);
    expect(one).toMatchObject({ first: true, was: 0, now: 7, data: T.DATA, cash: pay });
    expect(one?.cards?.n).toBeGreaterThan(0);
    expect(coreOf(s).data).toBe(T.DATA);
    expect(s.cash).toBe(1000 + pay);
    const cash = s.cash;
    const two = run(s, 1);
    expect(two).toMatchObject({ first: false, was: 7, now: 7, data: 0, cards: null, gear: [], boxes: {} });
    expect([coreOf(s).data, s.cash]).toEqual([T.DATA, cash + pay]);
    expect(towerOf(s).s).toBe('7');
  });

  it('gives gear and an iron crate on every boss, in the place of the cards', () => {
    const s = make({ s: '1'.repeat(9) });
    const d = run(s, 10);
    expect(d).toMatchObject({ first: true, cards: null, boxes: { iron: 1 } });
    expect(have(s).iron).toBe(1);
    expect((d?.gear.length ?? 0) + (coreOf(s).gear?.length ?? 0)).toBeGreaterThan(0);
  });

  it('not cleared pays the place and opens nothing', () => {
    const s = make();
    const d = run(s, 1, newTally(), 8);
    expect(d).toMatchObject({ first: false, now: 0, data: 0 });
    expect(towerOf(s).s).toBe('');
    expect(events[0]).toEqual(['tower_floor', expect.objectContaining({ no: 1, ok: 0, first: 0, stars: 0, place: 8 })]);
  });

  it('adds up the stars of several rides, and takes none away', () => {
    const s = make({ s: '3' });
    run(s, 1, { ...best(5) });
    expect(towerOf(s).s).toBe('7');
    run(s, 1, newTally(), 8);
    expect(towerOf(s).s).toBe('7');
  });

  it('of one the save does not have open is nothing', () => {
    const s = make();
    const before = JSON.stringify(s);
    expect(run(s, 2)).toBeNull();
    expect(JSON.parse(JSON.stringify(s)).cash).toBe(JSON.parse(before).cash);
    expect(events).toEqual([]);
  });

  it('pays the star crates that are due, each once', () => {
    // 24 stars, and the twenty-fifth
    const s = make({ s: '77777777' });
    const d = run(s, 9, { ...best(9), kos: 9 }, 1);
    expect(d?.crates).toEqual(['paper']);
    expect(towerOf(s).got).toBe(1);
    expect(run(s, 9)?.crates).toEqual([]);
    expect(have(s).paper).toBe(1);
    // the last of all
    const end = make({ s: `${'7'.repeat(199)}1`, got: 23 });
    expect(run(end, 200)?.crates).toEqual(['safe']);
    expect(R.nextCrate(towerOf(end))).toBeNull();
  });

  it('keeps cards past the ride’s sixth star, for its plates (G22)', () => {
    const id = rideCard(make());
    const s = make({}, { lab: { tower: {}, core: { cards: { [id]: 1e6 } } } });
    const d = run(s, 1);
    const n = d?.cards?.n ?? 0;
    expect(n).toBeGreaterThan(0);
    expect(coreOf(s).cards[id]).toBe(1e6 + n);
    expect(s.cash).toBe(1000 + (d?.cash ?? 0));
  });
});

describe('the week’s ten', () => {
  const top = (n = 0, w = WEEK) => make({ s: '1'.repeat(200), got: 8, wk: { w, n } });

  it('are cleared one by one, with gear and iron at the end, and begin anew with the week', () => {
    const s = top();
    for (let n = 1; n <= T.WEEKLY; n++) {
      const d = run(s, T.FLOORS + n);
      expect(d).toMatchObject({ first: true, data: T.DATA });
      expect(d?.boxes).toEqual(n === T.WEEKLY ? { iron: 1 } : {});
      expect(towerOf(s).wk).toEqual({ w: WEEK, n });
    }
    expect(run(s, T.FLOORS + T.WEEKLY)).toBeNull();
    expect(towerOf(s).s).toBe('1'.repeat(200));
    expect(run(s, T.FLOORS + 1, best(), 1, WEEK + 1)).toMatchObject({ first: true });
    expect(towerOf(s).wk).toEqual({ w: WEEK + 1, n: 1 });
  });

  it('pay once a week, wherever the clock goes (§3.3.206)', () => {
    let s = top();
    const again = (x: Save): Save => parseSave(JSON.stringify(x));
    for (let n = 1; n <= T.WEEKLY; n++) run(s, T.FLOORS + n);
    expect(run(s, T.FLOORS + 1, best(), 1, WEEK + 1)).toMatchObject({ first: true });
    s = again(s);
    // the clock put back into the week that is done: nothing left there, and nothing there is paid again
    expect(run(s, T.FLOORS + 1)).toBeNull();
    expect(run(s, T.FLOORS + T.WEEKLY)).toBeNull();
    // and the week after goes on where it stood
    expect(run(s, T.FLOORS + 1, best(), 1, WEEK + 1)).toBeNull();
    expect(run(s, T.FLOORS + 2, best(), 1, WEEK + 1)).toMatchObject({ first: true });
    // a week half done, left and come back to
    expect(run(s, T.FLOORS + 1, best(), 1, WEEK + 2)).toMatchObject({ first: true });
    expect(run(s, T.FLOORS + 3, best(), 1, WEEK + 1)).toMatchObject({ first: true });
    expect(towerOf(s)).toMatchObject({
      wk: { w: WEEK + 1, n: 3 },
      old: [
        [WEEK, T.WEEKLY],
        [WEEK + 2, 1],
      ],
    });
  });

  it('light the dot in the lobby until the week is begun', () => {
    const at = WEEK * 7 * 86_400_000 + 5 * 86_400_000;
    const dot = (s: Save) => rules.dot?.(s as LabSave, at);
    expect(dot(make({ s: '11' }))).toBe(0);
    expect(dot(top(0, 1))).toBe(1);
  });
});

describe('a page closed on a floor', () => {
  it('has nothing to come back to: the save reads as it did, and the floor is still the next', () => {
    const s = make({ s: '13' });
    const back = parseSave(JSON.stringify(s));
    rules.first?.(back as LabSave, 0);
    expect(towerOf(back)).toEqual(towerOf(s));
    expect(R.nextFloor(towerOf(back), WEEK)).toBe(3);
  });
});
