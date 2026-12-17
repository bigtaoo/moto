import { describe, expect, it } from 'vitest';
import { parseSave, type Save } from './meta';
import { newStreak, visit } from './rewards';
import {
  countDay,
  DAY_RACES,
  dayPay,
  giftCash,
  giftDue,
  newTmr,
  raceDay,
  readTmr,
  streakTomorrow,
  takeGift,
} from './tomorrow';

// S19 (§3.3.146): tomorrow's gift and the day's three races.

const D = 20_000;
const fresh = (): Save => parseSave(null);

describe("tomorrow's gift", () => {
  it('grows with the streak day it will be taken on, stops at day 9, and scales with the stage', () => {
    expect(giftCash(1, 1)).toBe(300);
    expect(giftCash(2, 1)).toBe(380);
    expect(giftCash(9, 1)).toBe(900);
    expect(giftCash(30, 1)).toBe(900);
    expect(giftCash(0, 1)).toBe(300);
    expect(giftCash(2, 2)).toBe(750);
    expect(dayPay(1)).toBe(300);
  });

  it("counts tomorrow's streak day from today's visit, or starts over", () => {
    const s = newStreak();
    visit(s, D, 1, true);
    visit(s, D + 1, 1, true);
    expect(streakTomorrow(s, D + 1)).toBe(3);
    expect(streakTomorrow(s, D + 2)).toBe(1);
  });

  it("puts one gift up on the day's first race, good the next day only", () => {
    const t = newTmr();
    const s = newStreak();
    visit(s, D, 1, false);
    const a = countDay(t, s, D, 1);
    expect(a.gift).toEqual({ cash: 380, n: 2 });
    expect(t.g).toBe(D + 1);
    expect(countDay(t, s, D, 1).gift).toBeNull();
    expect(giftDue(t, D)).toBeNull();
    expect(giftDue(t, D + 1)).toBe('take');
    expect(giftDue(t, D + 2)).toBe('lost');
  });

  it('drops a gift a missed day made stale, and the race puts up a new one', () => {
    const t = newTmr();
    const s = newStreak();
    countDay(t, s, D, 1);
    const b = countDay(t, s, D + 3, 1);
    expect(b.lost).toBe(2);
    expect(b.gift?.n).toBe(1);
    expect(t.g).toBe(D + 4);
  });

  it('leaves a gift good today waiting when a race comes before the title (a tab open over midnight)', () => {
    const t = newTmr();
    const s = newStreak();
    countDay(t, s, D, 1);
    const b = countDay(t, s, D + 1, 1);
    expect(b.gift).toBeNull();
    expect(b.lost).toBe(0);
    expect(giftDue(t, D + 1)).toBe('take');
  });

  it("is paid once on its day, and says what today's streak paid and what a race today puts up", () => {
    const save = fresh();
    visit(save.streak, D, 1, true);
    raceDay(save, D, 'cup');
    visit(save.streak, D + 1, 1, true);
    const cash = save.cash;
    const g = takeGift(save, D + 1);
    expect(g).toEqual({ cash: 380, n: 2, pay: save.streak.pay, next: 450 });
    expect(save.cash).toBe(cash + 380);
    expect(takeGift(save, D + 1)).toBeNull();
    expect(save.cash).toBe(cash + 380);
  });

  it('pays nothing for a stale gift and clears it', () => {
    const save = fresh();
    raceDay(save, D, 'cup');
    const cash = save.cash;
    expect(takeGift(save, D + 5)).toBeNull();
    expect(save.cash).toBe(cash);
    expect(save.tmr.g).toBe(0);
  });
});

describe("the day's three races", () => {
  it('pays on the third race of the day, once, and counts again the next day', () => {
    const save = fresh();
    const cash = save.cash;
    const outs = [1, 2, 3, 4].map(() => raceDay(save, D, 'free'));
    expect(outs.map((o) => o.n)).toEqual([1, 2, 3, 4]);
    expect(outs.map((o) => o.paid)).toEqual([false, false, true, false]);
    expect(save.cash).toBe(cash + dayPay(1));
    const next = raceDay(save, D + 1, 'shift');
    expect(next.n).toBe(1);
    expect(DAY_RACES).toBe(3);
  });
});

describe('the stored record', () => {
  it('reads back what it wrote and anything odd as nothing', () => {
    expect(readTmr({ g: 5, gc: 300, d: 4, n: 2 })).toEqual({ g: 5, gc: 300, d: 4, n: 2 });
    expect(readTmr({ g: -1, gc: 'x', d: 1.5 })).toEqual({ g: 0, gc: 0, d: 0, n: 0 });
    expect(readTmr(null)).toEqual(newTmr());
    const s = parseSave(JSON.stringify({ races: 3, tmr: { g: 9, gc: 380, d: 8, n: 1 } }));
    expect(s.tmr).toEqual({ g: 9, gc: 380, d: 8, n: 1 });
  });
});
