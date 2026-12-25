// G08: the idle money is worked out from the save and the time, and no way of moving the clock pays more of it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameNow, raced, resetClock, SPARE_DAYS } from '../../clock';
import { parseSave, type Save } from '../../meta';
import { fillPurse, healPurse, purse, takePurse } from './idle';
import { firstPrize } from './record';
import { idlePay } from './terms';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T = Date.UTC(2026, 11, 24, 10);
const saved = (sponsor: object, more: object = {}): Save =>
  parseSave(JSON.stringify({ v: 7, races: 30, played: 30, lab: { core: { played: 0 }, sponsor }, ...more }));

afterEach(() => {
  vi.useRealTimers();
});
beforeEach(() => {
  vi.useFakeTimers({ now: T, toFake: ['Date'] }); // a new save looks at the day: the real one is past T
  resetClock();
});

describe('the purse', () => {
  it('is a pure function of the save and the time', () => {
    const s = saved({ at: T - 3 * HOUR });
    const was = JSON.stringify(s);
    const p = purse(s, T);
    expect(purse(s, T)).toEqual(p);
    expect(p).toMatchObject({ hours: 3, cap: 8, full: false, left: 5 * HOUR });
    expect(p.cash).toBe(idlePay(firstPrize(s), 3, 0));
    expect(JSON.stringify(s)).toBe(was);
  });

  it('stops at eight hours, and at more with the research', () => {
    const s = saved({ at: T - 5 * DAY });
    expect(purse(s, T)).toMatchObject({ hours: 8, full: true, left: 0 });
    expect(purse(s, T, 4)).toMatchObject({ hours: 12, cap: 12 });
    expect(purse(s, T, -4).cap).toBe(8);
  });

  it('pays more for reputation, and by the division the player is in now', () => {
    const at = T - 8 * HOUR;
    const plain = purse(saved({ at }), T).cash;
    expect(purse(saved({ at, done: [55, 0, 0, 0, 0, 0] }), T).cash).toBe(Math.floor(plain * 1.2));
    expect(purse(saved({ at }, { div: 3 }), T).cash).toBeGreaterThan(plain);
  });

  it('writes nothing down but the moment it was emptied', () => {
    const s = saved({ at: T - 8 * HOUR });
    const cash = s.cash;
    const paid = takePurse(s, T);
    expect(s.cash - cash).toBe(paid);
    expect(paid).toBeGreaterThan(0);
    expect(s.lab.sponsor).toEqual({ at: T });
    expect(takePurse(s, T)).toBe(0);
    expect(takePurse(s, T + 5 * 60_000)).toBe(0);
    expect(purse(s, T + HOUR).hours).toBe(1);
  });

  it('pays twice for an ad', () => {
    const one = saved({ at: T - 8 * HOUR });
    const two = saved({ at: T - 8 * HOUR });
    expect(takePurse(two, T, 0, true)).toBe(2 * takePurse(one, T));
  });
});

describe('the clock', () => {
  it('put back pays nothing, and what is in the purse stays', () => {
    const s = saved({ at: T });
    expect(purse(s, T - 3 * HOUR)).toMatchObject({ hours: 0, cash: 0 });
    expect(takePurse(s, T - 3 * HOUR)).toBe(0);
    expect(s.lab.sponsor).toEqual({ at: T });
    // the days back that src/clock.ts holds: the time stands still, and so does the purse
    vi.useFakeTimers();
    vi.setSystemTime(T);
    gameNow();
    vi.setSystemTime(T - 2 * DAY);
    expect(purse(s, gameNow()).cash).toBe(0);
    vi.useRealTimers();
  });

  it('pushed ahead pays one purse, and nothing more until that day has come', () => {
    const s = saved({ at: T });
    expect(purse(s, T + 3 * DAY).hours).toBe(8);
    expect(takePurse(s, T + 3 * DAY)).toBeGreaterThan(0);
    for (const h of [0, 8, 24, 71]) {
      healPurse(s, T + h * HOUR);
      expect(takePurse(s, T + h * HOUR)).toBe(0);
    }
    expect(purse(s, T + 3 * DAY + 2 * HOUR).hours).toBe(2);
  });

  it('that was years ahead and is right again does not freeze it', () => {
    const s = saved({ at: T + 3000 * DAY });
    healPurse(s, T);
    expect(purse(s, T).cash).toBe(0);
    expect(purse(s, T + 16 * HOUR).full).toBe(true);
  });

  it('moved about however it likes never pays more than its furthest day and one purse', () => {
    // a few hundred clocks: every jump there is, healed and emptied each time
    const jumps = [2 * HOUR, -3 * HOUR, 9 * HOUR, 8 * DAY, -8 * DAY, 30 * DAY, -30 * DAY, 400 * DAY, -400 * DAY, -DAY];
    let x = 7;
    for (let run = 0; run < 40; run++) {
      const s = saved({});
      fillPurse(s, T);
      let now = T;
      let far = T;
      let hours = 0;
      for (let i = 0; i < 60; i++) {
        x = (x * 1103515245 + 12345) % 2147483648;
        now = Math.max(T, now + jumps[x % jumps.length]);
        far = Math.max(far, now);
        healPurse(s, now);
        const p = purse(s, now);
        if (takePurse(s, now)) hours += p.hours;
        expect(hours).toBeLessThanOrEqual((far - T) / HOUR + 8);
      }
    }
  });
});

describe('a broken record', () => {
  it('starts the purse again at the next race, and pays nothing before', () => {
    for (const at of [undefined, null, '2020', -5, 0, [], {}, Number.POSITIVE_INFINITY]) {
      const s = saved({ at });
      expect(purse(s, T)).toMatchObject({ hours: 0, cash: 0 });
      healPurse(s, T);
      expect(purse(s, T + HOUR).hours).toBe(1);
    }
  });
  it('can be the whole of it', () => {
    for (const lab of [undefined, null, 3, { sponsor: 'x' }, { sponsor: [] }]) {
      const s = parseSave(JSON.stringify({ v: 7, races: 3, lab }));
      expect(purse(s, T).cash).toBe(0);
      healPurse(s, T);
      expect(purse(s, T + 9 * HOUR).full).toBe(true);
    }
  });
});

describe('a clock pushed on day after day (§3.3.206)', () => {
  it('fills no more purses than the clock has days for, until a race is run', () => {
    const s = saved({ at: T });
    gameNow(T);
    /** Purses taken over `n` days of pushing it on, looking in every eight hours. */
    const push = (from: number, n: number): number => {
      let got = 0;
      for (let h = 8; h <= n * 24; h += 8) {
        const now = gameNow(from + h * HOUR);
        const p = purse(s, now);
        if (p.full && takePurse(s, now)) got++;
      }
      return got;
    };
    const first = push(T, 60);
    expect(first).toBeLessThanOrEqual((SPARE_DAYS + 1) * 3);
    expect(first).toBeGreaterThanOrEqual(SPARE_DAYS * 3 - 1);
    expect(push(T + 60 * DAY, 30)).toBe(0);
    raced();
    expect(push(T + 90 * DAY, 30)).toBeLessThanOrEqual(3);
  });
});
