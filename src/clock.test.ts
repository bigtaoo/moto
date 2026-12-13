import { describe, it, expect, beforeEach } from 'vitest';
import { gameNow, primeClock, resetClock, seenDay, HEAL_DAYS } from './clock';
import { dayOf } from './metrics';
import { dailyFor, newDaily } from './daily';
import { visit, newStreak } from './rewards';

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
