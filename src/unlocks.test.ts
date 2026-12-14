import { describe, expect, it } from 'vitest';
import { newsOf, shelf } from './unlocks';
import { parseSave } from './meta';
import { isOpen, OPEN_AT, SYSTEMS, keptAt } from './opens';
import { shiftOpen } from './shift';
import { freeOpen } from './free';
import { dailyRaceOpen } from './dailyRace';
import { VEHICLES } from './sim/ladder';
import { migrate } from './saveVersions';

// S09: what a race opened, told in beats of its own on the results. T06: one system a race at most.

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

  it('opens at most one system a race, each on its own race, in the order of the table', () => {
    const seen: string[] = [];
    for (let n = 0; n <= 12; n++) {
      const s = after(n);
      const news = newsOf(s, shelf(s));
      expect(news.length).toBeLessThanOrEqual(1);
      for (const x of news) if (x.kind === 'sys') seen.push(x.sys);
    }
    expect(seen).toEqual([
      'daily',
      'rides',
      'shift',
      'launch',
      'free',
      'week',
      'looks',
      'pit',
      'book',
      'track',
      'events',
    ]);
    expect(new Set(Object.values(OPEN_AT)).size).toBe(SYSTEMS.length);
  });

  it('flips every gate exactly on its race', () => {
    for (const sys of SYSTEMS) {
      expect(isOpen(after(OPEN_AT[sys] - 1), sys)).toBe(false);
      expect(isOpen(after(OPEN_AT[sys]), sys)).toBe(true);
    }
    expect(shiftOpen(after(OPEN_AT.shift - 1))).toBe(false);
    expect(shiftOpen(after(OPEN_AT.shift))).toBe(true);
    expect(freeOpen(after(OPEN_AT.free - 1))).toBe(false);
    expect(freeOpen(after(OPEN_AT.free))).toBe(true);
    expect(dailyRaceOpen(after(OPEN_AT.free))).toBe(true);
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

describe('an older save keeps what it had open (save v6)', () => {
  it('keeps the shift, the free race, the week and the looks a v5 save had at race 3', () => {
    const raw = { v: 5, races: 3 };
    migrate(raw);
    const s = parseSave(JSON.stringify(raw));
    for (const sys of ['daily', 'rides', 'shift', 'launch', 'free', 'week', 'looks', 'book'] as const)
      expect(isOpen(s, sys)).toBe(true);
    expect(isOpen(s, 'pit')).toBe(false);
    expect(freeOpen(s) && shiftOpen(s) && dailyRaceOpen(s)).toBe(true);
  });

  it('does not tell a kept system again when the new table reaches it', () => {
    const s = parseSave(JSON.stringify({ v: 5, races: 3 }));
    s.races = OPEN_AT.shift;
    expect(newsOf(s, shelf(s))).toEqual([]);
  });

  it('keeps nothing for a career that had not raced, and nothing extra past the tenth race', () => {
    expect(keptAt(0)).toEqual([]);
    expect(keptAt(10)).toEqual([]);
    expect(parseSave(JSON.stringify({ v: 5, races: 0 })).open).toEqual([]);
  });

  it('drops junk in `open`', () => {
    expect(parseSave(JSON.stringify({ v: 6, races: 1, open: ['shift', 'nope', 3] })).open).toEqual(['shift']);
  });
});
