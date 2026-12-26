// §3.3.246: while the clock is held (src/clock.ts) the pages that go by the week say no time left, and the tower's
// sign says something else in its place.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameNow, primeClock, raced, resetClock } from '../../clock';
import { loadLate } from '../../i18n/late';
import { dayOf } from '../../metrics';
import { weekEnd, weekOf } from '../../weekly';
import { weekEnds } from './weekEnds';

const DAY = 86_400_000;
const T = Date.UTC(2026, 11, 23, 15, 30);

describe('how long the week still runs', () => {
  beforeEach(async () => {
    await loadLate();
    vi.useFakeTimers({ now: T });
    resetClock();
  });
  afterEach(() => {
    resetClock();
    vi.useRealTimers();
  });

  it('is said in days and hours while the clock runs', () => {
    const now = gameNow();
    const hours = Math.floor((weekEnd(weekOf(now)) - now) / 3_600_000);
    const said = weekEnds(weekOf(now), now).match(/\d+/g)?.map(Number);
    expect(said).toEqual([Math.floor(hours / 24), hours % 24]);
  });

  it('is not said while the clock is held, and is again after a race', () => {
    primeClock(dayOf(T) - 3, 0);
    const now = gameNow();
    expect(now).toBe(T - 3 * DAY);
    expect(weekEnds(weekOf(now), now)).toBe('');
    raced();
    const then = gameNow();
    expect(weekEnds(weekOf(then), then)).toMatch(/\d/);
  });
});
