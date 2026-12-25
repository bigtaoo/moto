// X04: a hunt set out on with the clock held (src/clock.ts). The run is what lets the clock go on, so it is of the
// week it really is; the one gone by is settled first. The league's own are in ../league/flow.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameNow, primeClock, raced, resetClock } from '../../clock';
import { type Free, freeHook } from '../../free';
import { parseSave } from '../../meta';
import { weekEnd, weekOf } from '../../weekly';
import type { Finish } from '../core/dept';
import type { Done } from './rules';
import { huntOf } from './state';
import { BOSSES, bossIn, LINES } from './table';

const h = vi.hoisted(() => ({ done: null as unknown }));
vi.mock('./ride', () => ({ huntOpts: () => ({}) }));
vi.mock('../core/sideEnd', () => ({
  addsNow: () => ({}),
  sideOver: (_c: unknown, _k: string, d: unknown) => (h.done = d),
}));
const { ride } = await import('./flow');
const { rules, runPay, turn } = await import('./rules');

const DAY = 86_400_000;
const SUN = weekEnd(weekOf(Date.UTC(2026, 11, 24))) - 60_000;
const W = weekOf(SUN);
const on = { name: 'x', rule: 'y', who: 'z', bar: () => ({ watch() {}, off() {} }), show: () => {} };

/** Set out at `at` and over at `end`, as src/raceEnd.ts has it, with the clock at Sunday and `left` days to go on by. */
function rideOut(at: number, end: number, hunt: object, score: number, left = 0) {
  primeClock(Math.floor(SUN / DAY), left);
  vi.setSystemTime(at);
  let went: Free | null = null;
  freeHook.go = (f) => {
    went = f;
    return true;
  };
  const s = parseSave(JSON.stringify({ v: 7, races: 60, lab: { hunt } }));
  turn(s, gameNow()); // the page, on its way in
  expect(ride(s, on)).toBe(true);
  const r = (went as unknown as Free).rally;
  r?.opts(s, 1);
  vi.setSystemTime(end);
  const before = s.cash;
  r?.done({ save: s } as never, { hunt: { score, bars: 1, blows: 1, bumps: 0 } } as never, 0);
  const now = gameNow(); // read before the day is given back
  raced();
  rules.settle?.(s, { kind: 'hunt', now } as Finish);
  return { s, p: huntOf(s), cash: s.cash - before, done: h.done as Done };
}

beforeEach(() => {
  resetClock();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  freeHook.go = undefined;
  resetClock();
});

describe('with the clock held', () => {
  it('the run counts for the week it is, and pays by the boss that was ridden', () => {
    const { s, p, cash, done } = rideOut(SUN + 2 * DAY, SUN + 2 * DAY + 90_000, { w: W, lv: 4, top: [900], n: 1 }, 800);
    expect([p.w, p.top, p.n, p.lv]).toEqual([W + 1, [800], 1, 4]);
    expect(p.old).toEqual([[W, 0]]);
    expect(done).toMatchObject({ counts: true, was: 0, is: 800 });
    expect(cash).toBe(runPay(4, BOSSES[bossIn(W)].div, 800));
    // and the page, opened after it, leaves it there
    turn(s, gameNow());
    expect(huntOf(s)).toMatchObject({ w: W + 1, top: [800], n: 1 });
  });

  it('the week gone by keeps its lines: none is paid again, and the boss goes up once', () => {
    const full = { w: W, lv: 4, top: [90_000, 80_000, 70_000], n: 3, got: LINES.length };
    const { p, cash, done } = rideOut(SUN + 9 * DAY, SUN + 9 * DAY + 90_000, full, 700);
    expect([p.w, p.top, p.n, p.got]).toEqual([W + 2, [700], 1, 0]);
    expect([p.lv, p.up]).toEqual([5, true]);
    expect(done.paid.n).toBe(0);
    // at the level it was ridden at, not the one gone up to since
    expect(cash).toBe(runPay(4, BOSSES[bossIn(W)].div, 700));
  });

  it('a race of another kind leaves the week to the next look, as it did', () => {
    const s = parseSave(JSON.stringify({ v: 7, races: 60, lab: { hunt: { w: W, lv: 4, top: [900], n: 1 } } }));
    rules.settle?.(s, { kind: 'cup', now: SUN } as Finish);
    expect(huntOf(s)).toMatchObject({ w: W, top: [900] });
  });
});

it('one that set out with the clock on is of the week it set out in, over Monday too (§3.3.205)', () => {
  const { p, done } = rideOut(SUN, SUN + 120_000, { w: W, lv: 4, top: [], n: 0 }, 800, 3);
  expect(done).toMatchObject({ counts: true, is: 800 });
  expect([p.w, p.top, p.old]).toEqual([W + 1, [], [[W, 0]]]);
});

it('and so is one whose clock is held only when it ends', () => {
  const { p, done } = rideOut(SUN, SUN + 120_000, { w: W, lv: 4, top: [], n: 0 }, 800);
  expect(done).toMatchObject({ counts: true, is: 800 });
  expect([p.w, p.top]).toEqual([W, [800]]);
});
