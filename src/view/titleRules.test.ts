import { describe, expect, it } from 'vitest';
import { parseSave } from '../meta';
import { DAILY_RACE_AT } from '../dailyRace';
import { OPEN_AT } from '../opens';
import { bookHas, freshSys, todayPick } from './titleRules';
import { colOf } from '../col';
import { entries } from '../book';

// T06: the title card's one thing for today, its dots and its "new" mark.

const at = (races: number) => {
  const s = parseSave(null);
  s.races = races;
  return s;
};

describe('the title card', () => {
  it('offers nothing for today before the challenges open', () => {
    expect(todayPick(at(OPEN_AT.daily - 1))).toBe(null);
  });

  it("offers the day's challenges, then today's race once it is open, then the week", () => {
    const s = at(OPEN_AT.daily);
    expect(todayPick(s)).toBe('daily');
    const r = at(DAILY_RACE_AT);
    expect(todayPick(r)).toBe('race');
    r.drace.runs = 1;
    expect(todayPick(r)).toBe('daily');
    // the day's challenges all done: nothing, until the week's tasks open; then those
    r.daily.prog = r.daily.prog.map(() => 1e6);
    expect(todayPick(r)).toBe(null);
    r.races = OPEN_AT.week;
    expect(todayPick(r)).toBe('week');
  });

  it('names a More-page system only on the race that opened it', () => {
    expect(freshSys(at(OPEN_AT.shift))).toBe('shift');
    expect(freshSys(at(OPEN_AT.shift + 0.5))).toBe(null);
    expect(freshSys(at(OPEN_AT.rides))).toBe(null); // a garage tab: told in the garage
    expect(freshSys(at(OPEN_AT.daily))).toBe(null); // the card's own today tile
    const kept = parseSave(JSON.stringify({ v: 5, races: 3 }));
    kept.races = OPEN_AT.shift;
    expect(freshSys(kept)).toBe(null);
  });

  it('puts a dot on the book only when a finished page has a prize to take', () => {
    const s = at(OPEN_AT.book);
    expect(bookHas(s)).toBe(false);
    const c = colOf(s);
    // every weapon met: the weapons page is finished and its prize is there
    for (const e of entries(s, c, 'w')) c.seen.w.push(e.id);
    expect(bookHas(s)).toBe(true);
    colOf(s).book.push('w'); // colOf writes a fresh copy back each read
    expect(bookHas(s)).toBe(false);
    expect(bookHas(at(OPEN_AT.book - 1))).toBe(false);
  });
});
