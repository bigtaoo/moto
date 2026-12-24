import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  daysLeft,
  gameNow,
  HEAL_DAYS,
  holding,
  MOST_DAYS,
  primeClock,
  raced,
  resetClock,
  seenDay,
  SPARE_DAYS,
} from './clock';
import { dayOf } from './metrics';
import { dailyFor, newDaily } from './daily';
import { visit, newStreak } from './rewards';
import { parseSave } from './meta';
import { labEnd } from './raceEnd';

const DAY = 86_400_000;
const T = Date.UTC(2026, 11, 13, 15, 30);

describe('the game clock (§3.3.120)', () => {
  beforeEach(() => resetClock());

  it('runs with the device clock going forward', () => {
    expect(gameNow(T)).toBe(T);
    expect(gameNow(T + 3 * DAY)).toBe(T + 3 * DAY);
    expect(seenDay()).toBe(dayOf(T + 3 * DAY));
  });

  it('holds at the latest day seen when the clock is put back a few days', () => {
    gameNow(T);
    expect(dayOf(gameNow(T - DAY))).toBe(dayOf(T));
    expect(dayOf(gameNow(T - HEAL_DAYS * DAY))).toBe(dayOf(T));
    // the same time of day, on the day it holds at
    expect(gameNow(T - 2 * DAY - 3600_000)).toBe(T - 3600_000);
    // and it moves on once the real day passes the one it held at
    expect(gameNow(T + DAY)).toBe(T + DAY);
  });

  it('believes the device again once it is far behind: a clock pushed ahead and set right heals', () => {
    gameNow(T + 4000 * DAY); // someone tried the year 2037
    expect(gameNow(T)).toBe(T);
    expect(seenDay()).toBe(dayOf(T));
    expect(gameNow(T + DAY)).toBe(T + DAY);
  });

  it('holds at the day a save last saw, across a reload', () => {
    primeClock(dayOf(T));
    expect(dayOf(gameNow(T - DAY))).toBe(dayOf(T));
    primeClock(dayOf(T) - 5); // an older day changes nothing
    expect(seenDay()).toBe(dayOf(T));
    primeClock(NaN);
    expect(seenDay()).toBe(dayOf(T));
  });

  it("pays the day's challenges and the streak once across a clock put back a day", () => {
    const today = (ms: number) => dayOf(gameNow(ms));
    const d = newDaily(today(T));
    d.won = true;
    expect(dailyFor(d, today(T - DAY))).toBe(d);
    const s = newStreak();
    expect(visit(s, today(T), 1, true)).toBeGreaterThan(0);
    expect(visit(s, today(T - DAY), 1, true)).toBe(0);
    expect(visit(s, today(T), 1, true)).toBe(0);
  });
});

describe('a clock pushed on (§3.3.206)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: T, toFake: ['Date'] });
    resetClock();
  });
  afterEach(() => vi.useRealTimers());
  /** How many of `n` days in a row the clock stands on a day it had not seen. */
  const news = (n: number, from = T): number => {
    let got = 0;
    for (let i = 1; i <= n; i++) {
      const was = seenDay();
      gameNow(from + i * DAY);
      if (seenDay() !== was) got++;
    }
    return got;
  };

  it('runs out of new days until a race is run, and a race is worth one', () => {
    gameNow(T);
    expect(news(60)).toBe(SPARE_DAYS);
    const day = seenDay();
    // it holds as it does when put back: the same time of day, on the last day it came to
    expect(gameNow(T + 60 * DAY + 3_600_000)).toBe(day * DAY + ((T + 3_600_000) % DAY));
    raced();
    expect(gameNow(T + 60 * DAY)).toBe(T + 60 * DAY);
    expect(news(9, T + 60 * DAY)).toBe(0);
  });

  it('charges a time away by the days skipped, and the day of coming back is the real one (§3.3.215)', () => {
    // a day is a day; a long time away takes most of what there is and leaves one, to be set right with
    for (const [had, away, then] of [
      [7, 1, 6],
      [7, 3, 4],
      [7, 7, 0],
      [7, 8, 1],
      [7, 400, 1],
      [2, 400, 1],
      [1, 400, 0], // never less than one, or a jump of eight days would be free for ever
      [1, 5, 0], // and fewer than were skipped are enough: whoever comes back stands on the real day
      [100, 30, 100 - SPARE_DAYS],
    ]) {
      resetClock();
      primeClock(dayOf(T), had);
      expect(gameNow(T + away * DAY)).toBe(T + away * DAY);
      expect(daysLeft(), `${had} left, ${away} away`).toBe(then);
    }
  });

  it('gives no more days than it has left, whatever the steps', () => {
    for (const step of [1, 2, 7, 8, 70]) {
      resetClock();
      gameNow(T);
      let got = 0;
      for (let i = 1; i <= 100; i++) {
        const was = seenDay();
        gameNow(T + i * step * DAY);
        if (seenDay() !== was) got++;
      }
      expect(got, `steps of ${step}`).toBeLessThanOrEqual(SPARE_DAYS);
      if (step <= HEAL_DAYS) expect(got * step).toBeLessThanOrEqual(SPARE_DAYS + step - 1);
    }
  });

  it('put back eight days again and again, it goes no further than its days either (§3.3.215)', () => {
    for (const had of [0, 1, SPARE_DAYS]) {
      resetClock();
      primeClock(dayOf(T), had);
      let got = 0;
      for (let i = 1; i <= 50; i++) {
        const was = seenDay();
        gameNow(T - i * 8 * DAY);
        if (seenDay() !== was) got++;
      }
      expect(got).toBe(had);
    }
  });

  it('a clock really wrong is right again once set right, on the spot or after one race', () => {
    for (const wrong of [4000, 30, 8]) {
      resetClock();
      gameNow(T);
      gameNow(T + wrong * DAY);
      expect(gameNow(T)).toBe(T);
      // out of days when it went wrong: it holds, and a race sets it right
      resetClock();
      primeClock(dayOf(T), 1);
      gameNow(T + wrong * DAY);
      expect(dayOf(gameNow(T))).toBe(dayOf(T) + wrong);
      raced();
      expect(gameNow(T)).toBe(T);
      expect(seenDay()).toBe(dayOf(T));
    }
    // and one years behind, a flat battery's: back to today, and tomorrow is there after a race
    resetClock();
    gameNow(T);
    gameNow(T - 4000 * DAY);
    expect(gameNow(T)).toBe(T);
    raced();
    expect(gameNow(T + DAY)).toBe(T + DAY);
  });

  it('says when it holds for want of a race', () => {
    gameNow(T);
    expect(holding(T + DAY)).toBe(false);
    primeClock(dayOf(T) + 1, 0);
    expect(holding(T + DAY)).toBe(false);
    expect(holding(T + 2 * DAY)).toBe(true);
    raced();
    expect(holding(T + 2 * DAY)).toBe(false);
  });

  it('never stops who runs a race a day, and saves up no more than a year', () => {
    gameNow(T);
    for (let i = 1; i <= 1000; i++) {
      raced();
      expect(gameNow(T + i * DAY)).toBe(T + i * DAY);
    }
    for (let i = 0; i < 1000; i++) raced();
    expect(daysLeft()).toBe(MOST_DAYS);
  });

  it('swung there and back finds no way round, and is right again in the end', () => {
    gameNow(T);
    let got = 0;
    for (let i = 0; i < 60; i++) {
      const was = seenDay();
      gameNow(T + (i % 2 ? 0 : 400 + i) * DAY);
      if (seenDay() > was) got++;
    }
    expect(got).toBeLessThanOrEqual(SPARE_DAYS);
    // out of days on a day years ahead: the clock set right is believed after a race
    raced();
    expect(gameNow(T)).toBe(T);
  });

  it('is kept in the save, and a reload gives nothing back', () => {
    const save = (more: object): string => JSON.stringify({ v: 7, clock: dayOf(T), ...more });
    parseSave(save({ clockLeft: 2 }));
    expect(news(30)).toBe(2);
    resetClock();
    parseSave(save({ clockLeft: 0 }));
    expect(gameNow(T + DAY)).toBe(T);
    // the day after, opened anew: the new save made while the old one is read is not what counts
    resetClock();
    vi.setSystemTime(T + DAY);
    parseSave(save({ clockLeft: 0 }));
    expect(gameNow()).toBe(T);
    vi.setSystemTime(T);
    // a save from before it, or a broken one: as a new one
    for (const clockLeft of [undefined, null, 'x', -3, NaN, {}]) {
      resetClock();
      expect(parseSave(save({ clockLeft })).clockLeft).toBe(SPARE_DAYS);
      expect(news(30)).toBe(SPARE_DAYS);
    }
    resetClock();
    expect(parseSave(save({ clockLeft: 1e9 })).clockLeft).toBe(MOST_DAYS);
  });

  it('goes by races of every kind', async () => {
    parseSave(JSON.stringify({ v: 7, clock: dayOf(T), clockLeft: 0 }));
    const s = parseSave(null);
    for (const kind of ['cup', 'free', 'online', 'tower', 'hunt'] as const) {
      const had = daysLeft();
      await labEnd(s, kind, { w: null, falls: 0, paid: 0 });
      expect(daysLeft()).toBe(had + 1);
    }
  });
});
