// X04: a rally run set out on with the clock held (src/clock.ts). Its first stage lets the clock go on, so the run is
// of a week gone by from then on: its route stays, and it is among the best of the week it really is. The league's own
// are in ../league/flow.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameNow, primeClock, raced, resetClock } from '../../clock';
import { stakes } from '../../free';
import { parseSave, type Save } from '../../meta';
import { weekEnd, weekOf } from '../../weekly';
import { MODS } from './mods';
import { routeOf } from './route';
import * as R from './rules';
import { rallyOf } from './run';
import { STAGES } from './table';

const DAY = 86_400_000;
const SUN = weekEnd(weekOf(Date.UTC(2026, 11, 24))) - 60_000;
const W = weekOf(SUN);
const make = (): Save => parseSave(JSON.stringify({ v: 7, races: 40, cash: 10_000, lab: { rally: { clear: 0 } } }));
const again = (s: Save): Save => parseSave(JSON.stringify(s));
const runOf = (s: Save) => {
  const { run } = rallyOf(s);
  if (!run) throw new Error('no run');
  return run;
};

/** One stage and what every race does after it (src/raceEnd.ts): one more day the clock may come to. */
function ride(s: Save): R.Done {
  const offer = R.offerOf(s, []);
  if (offer) R.pick(s, offer.find((i) => !MODS[i].deed && !MODS[i].curse && !MODS[i].purse) ?? offer[0]);
  expect(R.setOff(s)).toBe(true);
  const d = R.finish(s, { place: 1, falls: 0, pts: 1000 }, () => 0.5);
  if (!d) throw new Error('no stage');
  gameNow();
  raced();
  return d;
}

beforeEach(() => {
  resetClock();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  resetClock();
});

describe('with the clock held', () => {
  const TUE = SUN + 2 * DAY;
  beforeEach(() => {
    primeClock(Math.floor(SUN / DAY), 0);
    vi.setSystemTime(TUE);
    expect(weekOf(gameNow())).toBe(W);
  });

  it('the run is among the best of the week it is, once, and those of the week gone by are gone', () => {
    const s = make();
    rallyOf(s).best = { w: W, top: [{ pts: 9e6, lv: 1, n: 8 }] };
    R.start(s, 1, 0, gameNow());
    for (let i = 0; i < STAGES; i++) ride(s);
    expect(weekOf(gameNow())).toBe(W + 1);
    expect(R.end(s)?.rank).toBe(1);
    expect(R.bestOf(s, gameNow())).toEqual([{ pts: 8000, lv: 1, n: 8 }]);
    expect(R.end(s)).toBeNull();
    expect(R.bestOf(s, gameNow())).toHaveLength(1);
  });

  it('letting it go half way loses nothing of the run and pays nothing twice, a reload after each stage too', () => {
    let s = make();
    const bet = stakes(s.cash)[0];
    const cash = s.cash;
    expect(R.start(s, 1, bet, gameNow())).toBe(true);
    const { seed } = runOf(s);
    let won = 0;
    for (const [i, { div }] of routeOf(W, 1).entries()) {
      const d = ride(s);
      expect([d.at, d.div]).toEqual([i, div]);
      won += d.cash;
      s = again(s);
      expect(weekOf(gameNow())).toBe(W + 1);
      expect(runOf(s)).toMatchObject({ w: W, seed, at: i + 1, slips: 2, stake: bet, cash: won, pts: 1000 * (i + 1) });
      expect(runOf(s).picks).toHaveLength(i);
      expect(s.cash).toBe(cash - bet + won);
    }
    const o = R.end(s);
    expect(o).toMatchObject({ won: true, stages: 8, cash: won, back: Math.round(bet * 1.8), rank: 1 });
    expect(s.cash).toBe(cash - bet + won + Math.round(bet * 1.8));
    expect(R.end(s)).toBeNull();
    expect(s.cash).toBe(cash - bet + won + Math.round(bet * 1.8));
    expect(R.bestOf(s, gameNow())).toHaveLength(1);
  });

  it('given up before the first stage, it leaves the week’s best alone', () => {
    const s = make();
    rallyOf(s).best = { w: W, top: [{ pts: 500, lv: 1, n: 1 }] };
    R.start(s, 1, 0, gameNow());
    expect(R.end(s)?.rank).toBe(0);
    expect(R.bestOf(s, gameNow())).toHaveLength(1);
  });

  it('a run set out on in time is of its own week, though the clock is held for a stage of it (§3.3.205)', () => {
    vi.setSystemTime(SUN);
    const s = make();
    R.start(s, 1, 0, gameNow());
    vi.setSystemTime(TUE);
    ride(s);
    expect(R.end(s)?.rank).toBe(1);
    expect(rallyOf(s).best.w).toBe(W);
  });
});

it('with the clock on, a run over Monday is of the week it set out in (§3.3.205)', () => {
  vi.setSystemTime(SUN);
  const s = make();
  R.start(s, 1, 0, gameNow());
  expect(JSON.stringify(runOf(s))).not.toContain('held');
  vi.setSystemTime(SUN + 120_000);
  ride(s);
  expect(R.end(s)?.rank).toBe(1);
  expect(rallyOf(s).best.w).toBe(W);
  expect(R.bestOf(s, gameNow())).toEqual([]);
});
