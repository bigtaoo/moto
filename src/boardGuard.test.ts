import { describe, expect, it } from 'vitest';
import { DAILY_RUN_MAX, KO_RACE_MAX, dailyWrong, takedownsWrong } from './boardGuard';
import { parseSave } from './meta';

// S01: the leaderboard caps let every real score through and keep the impossible ones off.

const save = (o: { races?: number; kos?: number; firstDay?: number; dpts?: number }) => {
  const s = parseSave(null);
  s.races = o.races ?? 0;
  s.life.kos = o.kos ?? 0;
  s.firstDay = o.firstDay ?? 0;
  s.dpts = o.dpts ?? 0;
  return s;
};

describe('takedowns cap', () => {
  it('lets a real career through', () => {
    expect(takedownsWrong(save({ races: 1, kos: 6 }), 6)).toBeNull();
    expect(takedownsWrong(save({ races: 400, kos: 3000 }), 12)).toBeNull();
  });
  it('keeps off a race or a career past the cap', () => {
    expect(takedownsWrong(save({ races: 1, kos: KO_RACE_MAX + 1 }), KO_RACE_MAX + 1)).toBe('race');
    expect(takedownsWrong(save({ races: 2, kos: 99_999 }), 5)).toBe('life');
  });
});

describe('daily points cap', () => {
  it('lets a real run and a long run of days through', () => {
    expect(dailyWrong(save({ firstDay: 100, dpts: 4000 }), 4000, 100)).toBeNull();
    expect(dailyWrong(save({ firstDay: 100, dpts: 60 * 15_000 }), 15_000, 159)).toBeNull();
  });
  it('keeps off a run or a total no one can make', () => {
    expect(dailyWrong(save({ firstDay: 100, dpts: 50_000 }), DAILY_RUN_MAX + 1, 100)).toBe('run');
    expect(dailyWrong(save({ firstDay: 100, dpts: 3 * DAILY_RUN_MAX + 1 }), 9000, 102)).toBe('total');
  });
  it('without a first day only the run is checked', () => {
    expect(dailyWrong(save({ dpts: 10 ** 7 }), 9000, 100)).toBeNull();
  });
});
