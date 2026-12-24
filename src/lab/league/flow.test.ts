// §3.3.215: a page left open over Monday 0:00 UTC, and the race set out on from it.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resetClock } from '../../clock';
import { type Free, freeHook } from '../../free';
import { parseSave } from '../../meta';
import { weekEnd, weekOf } from '../../weekly';
import { ride } from './flow';
import { finish } from './rules';
import { leagueOf } from './state';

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
