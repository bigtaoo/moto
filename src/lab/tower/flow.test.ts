// X04: a floor of the week's ten set off for with the clock held (src/clock.ts). It stays one of the ten it was shown
// among, unlike a league race (../league/flow.test.ts): a floor is paid at the flag and has no table to be on, so
// nothing is lost with the week gone by, and the ten of the week it really is are all still there.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameNow, primeClock, raced, resetClock } from '../../clock';
import { type Free, freeHook } from '../../free';
import { parseSave, type Save } from '../../meta';
import { weekEnd, weekOf } from '../../weekly';
import { floorOf } from './floors';
import type { Tally } from './judge';
import type { Done } from './rules';
import { towerOf, weekly } from './run';
import { FLOORS, WEEKLY } from './table';

const h = vi.hoisted(() => ({ done: null as unknown, bits: 1 }));
vi.mock('./ride', () => ({ floorOpts: () => ({}) }));
vi.mock('./judge', async (real) => ({
  ...(await real<typeof import('./judge')>()),
  judge: (_f: unknown, _t: Tally) => ({ met: true, placed: true, falls: 0, downs: 0, stars: h.bits }),
}));
vi.mock('../core/sideEnd', () => ({
  addsNow: () => ({}),
  sideOver: (_c: unknown, _k: string, d: unknown) => (h.done = d),
}));
const { ride } = await import('./flow');
const { nextFloor } = await import('./rules');

const DAY = 86_400_000;
const SUN = weekEnd(weekOf(Date.UTC(2026, 11, 24))) - 60_000;
const W = weekOf(SUN);
const on = { name: () => 'x', rule: () => 'y', show: () => {} };
const top = (n: number): Save =>
  parseSave(JSON.stringify({ v: 7, races: 60, lab: { tower: { s: '7'.repeat(FLOORS), got: 24, wk: { w: W, n } } } }));
const next = (s: Save): number | null => nextFloor(towerOf(s), weekOf(gameNow()));

/** The floor that is next, ridden and over, as src/raceEnd.ts has it; null where there is none to ride. */
function climb(s: Save): Done | null {
  let went: Free | null = null;
  freeHook.go = (f) => {
    went = f;
    return true;
  };
  h.done = null;
  if (!ride(s, next(s) ?? FLOORS + WEEKLY, on)) return null;
  const r = (went as unknown as Free).rally;
  r?.opts(s, 1);
  vi.advanceTimersByTime(60_000);
  r?.done({ save: s, home: () => {} } as never, { player: { place: 1 } } as never, 0);
  gameNow();
  raced();
  return h.done as Done | null;
}

beforeEach(() => {
  resetClock();
  vi.useFakeTimers();
  h.bits = 1;
  primeClock(Math.floor(SUN / DAY), 0);
  vi.setSystemTime(SUN + 2 * DAY);
  expect(weekOf(gameNow())).toBe(W);
});
afterEach(() => {
  vi.useRealTimers();
  freeHook.go = undefined;
  resetClock();
});

describe('with the clock held', () => {
  it('the floor on the page is the one ridden, and is paid there and then', () => {
    const s = top(4);
    const d = climb(s);
    expect(d?.f).toEqual(floorOf(FLOORS + 5, W));
    expect([d?.first, (d?.data ?? 0) > 0, d?.cards !== null]).toEqual([true, true, true]);
    expect(weekly(towerOf(s), W)).toBe(5);
  });

  it('the ten of the week it is are all there after it, each paid once, over a reload too', () => {
    let s = top(9);
    expect(climb(s)?.gear.length).toBeGreaterThan(0); // the last of the week gone by, with its gear
    expect(weekOf(gameNow())).toBe(W + 1);
    for (let n = 1; n <= WEEKLY; n++) {
      s = parseSave(JSON.stringify(s));
      expect(next(s)).toBe(FLOORS + n);
      expect(climb(s)).toMatchObject({ first: true, f: { no: FLOORS + n } });
    }
    expect(climb(s)).toBeNull();
    expect([weekly(towerOf(s), W), weekly(towerOf(s), W + 1)]).toEqual([WEEKLY, WEEKLY]);
  });

  it('only the one floor can be had of the week gone by', () => {
    const s = top(4);
    climb(s);
    expect(next(s)).toBe(FLOORS + 1);
    climb(s);
    expect(towerOf(s)).toMatchObject({ wk: { w: W + 1, n: 1 }, old: [[W, 5]] });
  });

  it('one not cleared gives no floor of either week', () => {
    h.bits = 0;
    const s = top(4);
    expect(climb(s)).toMatchObject({ first: false, data: 0 });
    expect([weekly(towerOf(s), W), next(s)]).toEqual([4, FLOORS + 1]);
  });
});
