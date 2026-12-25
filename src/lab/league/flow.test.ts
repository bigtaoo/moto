// §3.3.215: a page left open over Monday 0:00 UTC, and the race set out on from it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameNow, primeClock, raced, resetClock } from '../../clock';
import { type Free, freeHook } from '../../free';
import { parseSave } from '../../meta';
import { weekEnd, weekOf } from '../../weekly';
import type { Finish } from '../core/dept';
import { leagueOf } from './state';

const h = vi.hoisted(() => ({ done: null as unknown }));
vi.mock('../../dailyDay', () => ({ dailyScore: () => ({ total: 1000 }) }));
vi.mock('../core/sideEnd', () => ({
  addsNow: () => ({}),
  sideOver: (_c: unknown, _k: string, d: unknown) => (h.done = d),
}));
const { ride } = await import('./flow');
const { finish, racePay, rules } = await import('./rules');

const SUN = weekEnd(weekOf(Date.UTC(2026, 11, 24))) - 60_000;
const W = weekOf(SUN);

beforeEach(() => {
  resetClock();
  vi.useFakeTimers({ toFake: ['Date'], now: SUN });
});
afterEach(() => {
  vi.useRealTimers();
  freeHook.go = undefined;
});

it('is a race of the week it sets out in, and the week that ended is paid first', () => {
  let went: Free | null = null;
  freeHook.go = (f) => {
    went = f;
    return true;
  };
  const s = parseSave(JSON.stringify({ v: 7, races: 60, lab: { league: {} } }));
  finish(s, { w: W, div: 0, place: 1, pts: 5000, now: SUN });
  const on = { name: 'x', who: () => 'y', show: (() => {}) as never };
  expect(ride(s, on)).toBe(true);
  expect([leagueOf(s).w, leagueOf(s).top]).toEqual([W, [5000]]);
  vi.setSystemTime(SUN + 120_000);
  expect(ride(s, on)).toBe(true);
  const p = leagueOf(s);
  expect([p.w, p.top, p.n]).toEqual([W + 1, [], 0]);
  expect(p.last).toMatchObject({ w: W, pts: 5000, seen: false });
  expect(went).not.toBeNull();
});

// X04: with no day left over the clock stays on the day it had seen until a race is over (src/clock.ts), and that
// first race went to the week gone by with it.
describe('with the clock held', () => {
  const DAY = 86_400_000;
  const on = { name: 'x', who: () => 'y', show: (() => {}) as never };
  /** Set out at `at`, the clock at Sunday with nothing left; the race is over, as src/raceEnd.ts has it, at `end`. */
  const rideOut = (at: number, end: number, league: object = {}) => {
    primeClock(Math.floor(SUN / DAY), 0);
    vi.setSystemTime(at);
    let went: Free | null = null;
    freeHook.go = (f) => {
      went = f;
      return true;
    };
    const s = parseSave(JSON.stringify({ v: 7, races: 60, lab: { league } }));
    expect(ride(s, on)).toBe(true);
    expect(leagueOf(s).w).toBe(W);
    vi.setSystemTime(end);
    const before = s.cash;
    const w = { divIndex: 1, player: { place: 1 } };
    (went as unknown as Free).rally?.done({ save: s } as never, w as never, 0);
    const now = gameNow(); // read before the day is given back
    raced();
    rules.settle?.(s, { now } as Finish);
    return { s, p: leagueOf(s), cash: s.cash - before };
  };

  it('the race counts for the week it is, and the week gone by is paid first', () => {
    const group = { w: W, g: 1, top: [900_000], n: 4 };
    const { s, p, cash } = rideOut(SUN + 2 * DAY, SUN + 2 * DAY + 60_000, group);
    expect([p.w, p.top, p.n]).toEqual([W + 1, [1000], 1]);
    expect(p.last).toMatchObject({ w: W, g: 1, place: 1, pts: 900_000, move: 1 });
    expect(p.paid).toEqual([W]);
    // for the group it was ridden in, though the player has gone up since
    expect([p.g, cash]).toEqual([2, racePay(1, 1, 1)]);
    // and the page, opened after it, leaves it there
    expect(rules.dot?.(s, gameNow())).toBe(1);
    expect(leagueOf(s).top).toEqual([1000]);
  });

  it('with nothing ridden in the week gone by there is nothing to pay', () => {
    const { p } = rideOut(SUN + 9 * DAY, SUN + 9 * DAY + 60_000);
    expect([p.w, p.top, p.last, p.paid]).toEqual([W + 2, [1000], null, []]);
  });

  it('one that set out on a day the clock was on is of that week, though the clock is held when it ends (§3.3.205)', () => {
    const { p } = rideOut(SUN, SUN + 120_000, { w: W, g: 0, top: [], n: 0 });
    expect([p.w, p.top]).toEqual([W, [1000]]);
  });
});
