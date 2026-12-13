import { describe, it, expect } from 'vitest';
import {
  weekOf,
  weekEnd,
  tasksFor,
  weeklyFor,
  newWeekly,
  readWeekly,
  weekRows,
  scoreWeek,
  prizeFor,
  WGOALS,
  PER_WEEK,
  WEEK_PAY,
  PRIZE_SHOW,
  type WeekRace,
} from './weekly';
import { EPIC, owns, extend } from './wardrobe';
import { MUTATORS, weeklyMutator } from './sim/fun';
import type { WearSave } from './shop';
import { gameNow, resetClock, HEAL_DAYS } from './clock';

extend();

const race = (o: Partial<WeekRace> = {}): WeekRace => ({
  cup: true,
  place: 5,
  kos: 0,
  shoves: 0,
  near: 0,
  chain: 0,
  grudge: 0,
  pan: false,
  boss: false,
  theme: false,
  ...o,
});
const wear = (): WearSave => ({
  paint: { cur: 0, owned: [0] },
  hat: { cur: 0, owned: [0] },
  back: { cur: 0, owned: [0] },
});
/** A cup race that does every cup task a little, and a free race on the theme: enough of them finish any week. */
const big = race({ place: 1, kos: 500, shoves: 500, near: 500, chain: 9, grudge: 50, pan: true, boss: true });
const themed = race({ cup: false, theme: true });
const both = (w: ReturnType<typeof newWeekly>, save: WearSave) => {
  const a = scoreWeek(w, big, 1, save);
  const b = scoreWeek(w, themed, 1, save);
  return { cash: a.cash + b.cash, prize: a.prize ?? b.prize, show: a.show + b.show };
};

// Monday 2026-12-07 00:00 UTC
const MON = Date.UTC(2026, 11, 7);

describe('weekly tasks: the clock', () => {
  it('turns over at Monday 00:00 UTC, not a millisecond before', () => {
    expect(weekOf(MON - 1)).toBe(weekOf(MON) - 1);
    expect(weekOf(MON + 7 * 86_400_000 - 1)).toBe(weekOf(MON));
    expect(weekEnd(weekOf(MON))).toBe(MON + 7 * 86_400_000);
    expect(weekEnd(weekOf(MON) - 1)).toBe(MON);
    // 1970-01-01 was a Thursday: its week began on Monday 1969-12-29
    expect(weekOf(0)).toBe(0);
    expect(weekEnd(0)).toBe(Date.UTC(1970, 0, 5));
  });

  it('is the same week as the weekly mutator, so the theme and the tasks turn over together', () => {
    for (let ms = MON - 3 * 86_400_000; ms < MON + 30 * 86_400_000; ms += 3_600_000 * 7) {
      expect(weeklyMutator(ms)).toBe(MUTATORS[weekOf(ms) % MUTATORS.length]);
    }
  });

  it('does not care about the time zone: Sunday night in Los Angeles is already Monday in UTC', () => {
    // 2026-12-06 17:00 in UTC-8 is 2026-12-07 01:00 UTC; 2026-12-07 08:00 in UTC+9 is 2026-12-06 23:00 UTC
    expect(weekOf(Date.parse('2026-12-06T17:00:00-08:00'))).toBe(weekOf(MON));
    expect(weekOf(Date.parse('2026-12-07T08:00:00+09:00'))).toBe(weekOf(MON) - 1);
  });

  it('starts any other week afresh and keeps the same week', () => {
    const wk = weekOf(MON);
    const w = newWeekly(wk);
    scoreWeek(w, race({ kos: 10 }), 1, wear());
    w.prog = w.prog.map(() => 1);
    expect(weeklyFor(w, wk)).toBe(w);
    // an earlier week: a clock put back a few days never gets here (src/clock.ts holds it), so this is a
    // saved week far ahead of a clock set right again -- it must not freeze the tasks until then (§3.3.120)
    expect(weeklyFor(w, wk - 1)).toEqual(newWeekly(wk - 1));
    // clock put forward (or the next Monday): a fresh week
    const next = weeklyFor(w, wk + 1);
    expect(next).not.toBe(w);
    expect(next).toEqual(newWeekly(wk + 1));
    expect(weeklyFor(undefined, wk)).toEqual(newWeekly(wk));
  });

  it('pays nothing twice across a clock put back and forward again', () => {
    resetClock();
    const day = 86_400_000;
    // the week's Sunday; back to its Monday, and a day further into last week; the Sunday; HEAL_DAYS back
    const sun = MON + 6 * day + 3600_000;
    const wk = weekOf(sun);
    const save = wear();
    let w = newWeekly(wk);
    let cash = 0;
    let prizes = 0;
    for (const at of [sun, MON, MON - day, sun, sun - HEAL_DAYS * day]) {
      w = weeklyFor(w, weekOf(gameNow(at)));
      for (let n = 0; n < 20; n++) {
        const o = both(w, save);
        cash += o.cash;
        if (o.prize || o.show) prizes++;
      }
    }
    expect(cash).toBe(PER_WEEK * WEEK_PAY);
    expect(prizes).toBe(1);
  });
});

describe('weekly tasks: the list', () => {
  it('gives six different kinds a week, always the theme, the same for the same week, varied over weeks', () => {
    const seen = new Set<string>();
    const at = new Set<number>();
    for (let wk = 2900; wk < 2960; wk++) {
      const k = tasksFor(wk);
      expect(k).toHaveLength(PER_WEEK);
      expect(new Set(k).size).toBe(PER_WEEK);
      expect(k).toContain('theme');
      expect(tasksFor(wk)).toEqual(k);
      k.forEach((x) => seen.add(x));
      at.add(k.indexOf('theme'));
    }
    expect(seen.size).toBe(Object.keys(WGOALS).length);
    expect(at.size).toBeGreaterThan(2);
  });

  it('counts side races only for side and theme, and cup races for everything else', () => {
    let wk = 2900;
    while (!(tasksFor(wk).includes('side') && tasksFor(wk).includes('races'))) wk++;
    const w = newWeekly(wk);
    const k = tasksFor(wk);
    scoreWeek(w, race({ cup: false, kos: 50, theme: true }), 1, wear());
    expect(w.prog[k.indexOf('side')]).toBe(1);
    expect(w.prog[k.indexOf('theme')]).toBe(1);
    expect(w.prog[k.indexOf('races')]).toBe(0);
    scoreWeek(w, race({ kos: 4 }), 1, wear());
    expect(w.prog[k.indexOf('races')]).toBe(1);
    expect(w.prog[k.indexOf('side')]).toBe(1);
  });

  it('pays each task once, at the stage multiplier, and the rows stop at the goal', () => {
    let wk = 2900;
    while (!tasksFor(wk).includes('races')) wk++;
    const w = newWeekly(wk);
    let cash = 0;
    let paid = 0;
    for (let n = 0; n < WGOALS.races + 5; n++) {
      const o = scoreWeek(w, race(), 2.5, wear());
      if (o.done.includes('races')) paid++;
      cash += o.cash;
    }
    expect(paid).toBe(1);
    expect(cash).toBe(Math.round(WEEK_PAY * 2.5));
    const row = weekRows(w).find((r) => r.kind === 'races')!;
    expect(row).toEqual({ kind: 'races', goal: WGOALS.races, prog: WGOALS.races, done: true });
  });
});

describe('weekly tasks: the prize', () => {
  it("gives the week's epic look with the sixth task, then the next one missing, then show money", () => {
    const save = wear();
    const wk = 2900;
    const want = prizeFor(wk, save)!;
    expect(want).toEqual(EPIC[wk % EPIC.length]);
    const w = newWeekly(wk);
    let got = null;
    for (let n = 0; n < 20 && !got; n++) got = both(w, save).prize;
    expect(got).toEqual(want);
    expect(owns(save, want)).toBe(true);
    // the same week's prize is never given again
    expect(both(w, save)).toEqual({ prize: null, show: 0, cash: 0 });
    // a week whose turn is a look already owned gives the next one
    const next = prizeFor(wk, save)!;
    expect(next).toEqual(EPIC[(wk + 1) % EPIC.length]);
    // with every epic owned, a finished week pays show money instead
    for (const l of EPIC) save[l.k].owned.push(l.i);
    expect(prizeFor(wk, save)).toBeNull();
    const w2 = newWeekly(wk + 1);
    let show = 0;
    for (let n = 0; n < 20; n++) show += both(w2, save).show;
    expect(show).toBe(PRIZE_SHOW);
  });
});

describe('weekly tasks: the save', () => {
  it('reads junk as a fresh week and keeps a good one', () => {
    const wk = 2950;
    for (const junk of [undefined, null, 3, 'x', {}, { week: 'a', prog: [] }, { week: wk, prog: 'no' }])
      expect(readWeekly(junk, wk)).toEqual(newWeekly(wk));
    expect(readWeekly({ week: wk, prog: [1, -4, 'x', 2.7], prize: true }, wk)).toEqual({
      week: wk,
      prog: [1, 0, 0, 2, 0, 0],
      prize: true,
    });
    // a saved week that is over: the new week
    expect(readWeekly({ week: wk - 1, prog: [5, 5, 5, 5, 5, 5], prize: true }, wk)).toEqual(newWeekly(wk));
    // a saved week from the future: the clock was pushed ahead and set right (one put back a few days is
    // held by src/clock.ts and never asks for an earlier week), so the week in front of the player starts
    expect(readWeekly({ week: wk + 2, prog: [5], prize: false }, wk)).toEqual(newWeekly(wk));
    expect(readWeekly({ week: wk + 5000, prog: [5, 5, 5, 5, 5, 5], prize: true }, wk)).toEqual(newWeekly(wk));
  });
});
