import { describe, it, expect } from 'vitest';
import { mend, mendable, mendForCash, mendPrice, MEND } from './streakMend';
import { dayMult, STREAK_PAY, visit } from './rewards';
import { parseSave } from './meta';
import { weekOf } from './weekly';
import * as L from './sim/ladder';

const DAY = 86_400_000;
// a Monday, so the days after it stay in its UTC week
const MON = (() => {
  let d = 20_000;
  while (weekOf(d * DAY) === weekOf((d - 1) * DAY)) d++;
  return d;
})();

/** A save that ran `n` days to `MON - 2`, missed `MON - 1` and came back on `MON`. */
function broken(n: number, cash = 100_000) {
  const s = parseSave(null);
  s.cash = cash;
  for (let d = MON - 1 - n; d < MON - 1; d++) visit(s.streak, d, 1, true);
  visit(s.streak, MON, 1, true);
  return s;
}

describe('the streak mend (T07)', () => {
  it('knows a run one missed day broke, and only that', () => {
    const s = broken(5);
    expect(s.streak).toMatchObject({ n: 1, lost: 5 });
    expect(mendable(s.streak, MON)).toBe(true);
    expect(mendable(s.streak, MON + 1)).toBe(false); // only on the day it broke
    const two = parseSave(null);
    for (let d = MON - 5; d < MON - 2; d++) visit(two.streak, d, 1, true);
    visit(two.streak, MON, 1, true); // two days missed
    expect(two.streak.lost).toBe(0);
    const one = broken(1); // a one-day run is nothing to mend
    expect(one.streak.lost).toBe(0);
  });

  it('puts the run back and pays today as the day after it', () => {
    const s = broken(5);
    const cash = s.cash;
    const paid = mend(s, MON)!;
    expect(s.streak).toMatchObject({ n: 6, lost: 0, mendWk: weekOf(MON * DAY) });
    expect(paid).toBe(STREAK_PAY[5] - STREAK_PAY[0]);
    expect(s.cash).toBe(cash + paid);
    expect(s.streak.pay).toBe(STREAK_PAY[5]);
    // a day an ad had doubled gets the difference twice
    const d = broken(5);
    d.streak.doubled = true;
    expect(mend(d, MON)).toBe(2 * (STREAK_PAY[5] - STREAK_PAY[0]));
  });

  it('mends once a UTC week', () => {
    const s = broken(4);
    expect(mend(s, MON)).not.toBeNull();
    // the run goes on, a day is missed again later the same week
    visit(s.streak, MON + 1, 1, true);
    visit(s.streak, MON + 3, 1, true);
    expect(s.streak.lost).toBe(6);
    expect(mendable(s.streak, MON + 3)).toBe(false);
    expect(mend(s, MON + 3)).toBeNull();
  });

  it('costs more for a longer run and a later stage, up to a week of days, and needs the cash', () => {
    const short = broken(2);
    const long = broken(9);
    expect(mendPrice(short)).toBe(2 * MEND.perDay);
    expect(mendPrice(long)).toBe(MEND.days * MEND.perDay);
    const far = broken(9);
    far.div = L.DIVISIONS.length - 1;
    far.tier = L.TIERS.length - 1;
    const mult = dayMult(L.stage(far.div, far.tier).prize);
    expect(mendPrice(far)).toBe(Math.round((MEND.days * MEND.perDay * mult) / 10) * 10);
    const poor = broken(3, 10);
    expect(mendForCash(poor, MON)).toBeNull();
    expect(poor.cash).toBe(10);
    const rich = broken(3);
    const before = rich.cash;
    const paid = mendForCash(rich, MON)!;
    expect(rich.cash).toBe(before - 3 * MEND.perDay + paid);
  });

  it('reads an old save without the new fields', () => {
    const s = parseSave(JSON.stringify({ streak: { day: 9, n: 3, pay: 30, doubled: false } }));
    expect(s.streak).toMatchObject({ lost: 0, mendWk: 0 });
    expect(mendable(s.streak, 9)).toBe(false);
  });
});
