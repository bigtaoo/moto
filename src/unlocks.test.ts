import { describe, expect, it } from 'vitest';
import { newsOf, shelf, TAB_AT } from './unlocks';
import { parseSave } from './meta';
import { CHASE } from './sim/config';
import { VEHICLES } from './sim/ladder';

// S09: what a race opened, told in beats of its own on the results.

const after = (races: number) => {
  const s = parseSave(null);
  s.races = races;
  return s;
};

describe('what a race opened', () => {
  it('opens nothing on most races', () => {
    const s = after(1);
    expect(newsOf(s, shelf(s))).toEqual([]);
    const late = after(40);
    expect(newsOf(late, shelf(late))).toEqual([]);
  });

  it("names the garage's tabs and the shift on the race that opens them", () => {
    const r = after(TAB_AT.rides);
    expect(newsOf(r, shelf(r))).toContainEqual({ kind: 'rides' });
    const l = after(TAB_AT.looks);
    expect(newsOf(l, shelf(l))).toContainEqual({ kind: 'looks' });
    const c = after(CHASE.unlock);
    expect(newsOf(c, shelf(c))).toContainEqual({ kind: 'shift' });
  });

  it('names a ride the career has just reached, once', () => {
    const s = after(20);
    const before = shelf(s);
    expect(before).toEqual([0]);
    s.div = VEHICLES[1].rung;
    expect(newsOf(s, before)).toContainEqual({ kind: 'ride', v: 1 });
    expect(newsOf(s, shelf(s))).toEqual([]);
  });
});
