import { describe, expect, it } from 'vitest';
import { newsOf, shelf } from './unlocks';
import { parseSave } from './meta';
import { DEPT_AT, isOpen, keptAt, LAB_READY, labOpen, LOBBY_AT, OLD_AT, OPEN_AT, SYSTEMS, T06_AT } from './opens';
import { SHELLS } from './lab/core/registry';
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
    for (let n = 0; n <= 60; n++) {
      const s = after(n);
      const news = newsOf(s, shelf(s));
      expect(news.length).toBeLessThanOrEqual(1);
      for (const x of news) if (x.kind === 'sys') seen.push(x.sys);
    }
    expect(seen).toEqual([
      'daily',
      'rides',
      'shift',
      'looks',
      'pit',
      'launch',
      'week',
      'free',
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
    const s = after(40);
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

  it('keeps nothing for a career that had not raced, and nothing extra once today’s table has it all', () => {
    expect(keptAt(0, OLD_AT)).toEqual([]);
    expect(keptAt(18, OLD_AT)).toEqual([]);
    expect(keptAt(22, T06_AT)).toEqual([]);
    expect(parseSave(JSON.stringify({ v: 5, races: 0 })).open).toEqual([]);
  });

  // G09 (§3.3.181): every save the first two tables can have written, at every length of career
  it('loses nothing a v5 or a v6 save had open, whatever its races', () => {
    for (let races = 0; races <= 60; races++) {
      const five = parseSave(JSON.stringify({ v: 5, races }));
      const six = parseSave(JSON.stringify({ v: 6, races }));
      const both = parseSave(JSON.stringify({ v: 6, races, open: keptAt(races, OLD_AT) }));
      for (const sys of SYSTEMS) {
        if (races >= OLD_AT[sys]) expect(isOpen(five, sys) && isOpen(both, sys), `v5 ${races} ${sys}`).toBe(true);
        if (races >= T06_AT[sys]) expect(isOpen(six, sys) && isOpen(both, sys), `v6 ${races} ${sys}`).toBe(true);
      }
      expect(new Set(both.open).size).toBe(both.open.length);
    }
  });

  it('drops junk in `open`', () => {
    expect(parseSave(JSON.stringify({ v: 6, races: 1, open: ['shift', 'nope', 3] })).open).toEqual(['shift']);
  });
});

describe('the lab’s doors (G09)', () => {
  it('open at most two a race, from the box on race 2 to the hunt on race 60', () => {
    const at = Object.values(DEPT_AT);
    for (const n of at) expect(at.filter((x) => x === n).length).toBeLessThanOrEqual(n === LOBBY_AT ? 3 : 2);
    expect([Math.min(...at), Math.max(...at)]).toEqual([2, 60]);
  });

  it('stand behind the More button only once a department is built', () => {
    expect(LAB_READY).toBe(SHELLS.some((s) => s.ready && s.id !== 'core' && s.id !== 'lobby'));
    expect(labOpen({ races: LOBBY_AT - 1 })).toBe(false);
    expect(labOpen({ races: LOBBY_AT })).toBe(LAB_READY);
  });
});
