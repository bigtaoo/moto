import { describe, expect, it } from 'vitest';
import { classOf } from './lab/core/price';
import { parseSave } from './meta';
import { promote } from './rebirth';
import { examDue } from './rebirthRule';
import { SAVE_V } from './saveVersions';

// S13, G10: a save from before the classes existed, one that may take the exam's licence, and one after it
describe('saves before and after a promotion', () => {
  /** A Legend career that has won the title `titles` times, with everything a long career owns. */
  const late = (titles: number) => {
    const s = parseSave(null);
    Object.assign(s, { tier: 2, div: 4, reach: 4, endless: titles, cash: 90000, show: 7000, titles: 3 + titles });
    Object.assign(s, { races: 150, wear: 0.4, carry: 'bat', grudges: [2] });
    s.up = { top: 6, steer: 4, hp: 3 };
    s.garage = { cur: 3, owned: [0, 1, 2, 3] };
    s.paint = { cur: 5, owned: [0, 5] };
    s.pit = { insure: true, plate: 99999 };
    s.lab.research = { strike: [5, 5, 5] };
    return s;
  };

  it('reads a v1 save (no rebuilds, no pit) as a class D career', () => {
    const v1 = JSON.stringify({ v: 1, cash: 500, races: 40, tier: 2, endless: 2 });
    const s = parseSave(v1);
    expect(s.v).toBe(SAVE_V);
    expect(SAVE_V).toBe(7);
    expect(s.reborn).toBe(0);
    expect(s.pit).toEqual({});
    expect(s.cash).toBe(500);
    expect(examDue(s)).toBe(true);
  });

  it('is due on the Legend title, once, in every class but the last', () => {
    expect(examDue(late(0))).toBe(false);
    expect(promote(late(0))).toBeNull();
    const s = late(1);
    expect(examDue(s)).toBe(true);
    s.reborn = 5;
    expect(examDue(s)).toBe(true);
    s.reborn = 6;
    expect(examDue(s)).toBe(false);
    expect(promote(s)).toBeNull();
    // a career rebuilt more often than there are classes keeps its count and is in the last one
    s.reborn = 9;
    expect([examDue(s), classOf(s), parseSave(JSON.stringify(s)).reborn]).toEqual([false, 6, 9]);
  });

  it('takes the upgrade lines, the climb and the feuds, and leaves the money, the rides and the lab', () => {
    const s = late(1);
    const r = promote(s)!;
    expect(r).toMatchObject({ n: 1, was: 1, pay: 1.7 });
    const back = parseSave(JSON.stringify(s));
    expect(back).toMatchObject({
      reborn: 1,
      cash: 90000,
      tier: 0,
      div: 0,
      reach: 0,
      endless: 0,
      wear: 0,
      carry: 'bat',
    });
    expect(back.up).toEqual({ top: 0, steer: 0, hp: 0 });
    expect(back.tune).toEqual({ top: 0, steer: 0, hp: 0 });
    expect(back.garage).toEqual({ cur: 3, owned: [0, 1, 2, 3] });
    expect(back.lab.research).toEqual({ strike: [5, 5, 5] });
    expect(back.grudges).toEqual([]);
    expect(back.pit).toEqual({ insure: true, plate: 99999 });
    expect(back).toMatchObject({ show: 7000, titles: 4, races: 150 });
    expect(back.paint.cur).toBe(r.paint);
    expect(back.paint.owned).toEqual([0, 5, r.paint]);
    expect(examDue(back)).toBe(false);
  });
});
