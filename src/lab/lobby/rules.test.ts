// G09: which doors a results card names, and how many.
import { describe, expect, it, vi } from 'vitest';
import { parseSave } from '../../meta';
import type { DeptId, Finish } from '../core/dept';
import { doorsOf } from '../core/doors';
import { lab } from '../core/run';
import { MOST_NEW, newDoors, rules } from './rules';

const at = (races: number) => {
  const s = parseSave(null);
  s.races = races;
  return s;
};

describe('the doors a race opened', () => {
  it('are named once, at most two on one card, the rest on the next', () => {
    const s = at(4);
    const open: DeptId[] = ['archive', 'mods', 'licence'];
    expect(newDoors(s, open)).toEqual(['archive', 'mods']);
    expect(newDoors(s, open)).toEqual(['licence']);
    expect(newDoors(s, open)).toEqual([]);
    expect(MOST_NEW).toBe(2);
  });

  it('are not named on the card the lobby comes on: that is the crate’s (§3.3.273)', () => {
    const s = at(2);
    expect(newDoors(s, ['box', 'mods'])).toEqual([]);
    s.races = 3;
    expect(newDoors(s, ['box', 'mods'])).toEqual(['mods']);
    s.races = 4;
    expect(newDoors(s, ['archive', 'box', 'mods'])).toEqual(['archive']);
  });

  it('leave out the crate bay, which speaks for itself', () => {
    const s = at(4);
    expect(newDoors(s, ['archive', 'box'])).toEqual(['archive']);
    expect(doorsOf(s).told).toEqual(['box', 'archive']);
  });

  it('are not named to a career older than the lab: it finds them ringed', () => {
    const open = (['archive', 'box', 'mods'] as const).map((id) => ({ id }));
    const doors = vi.spyOn(lab, 'doors').mockReturnValue(open);
    const s = at(120);
    rules.first?.(s, 120);
    expect(doorsOf(s)).toEqual({ told: ['archive', 'box', 'mods'], seen: [] });
    expect(rules.settle?.(s, { now: 1 } as Finish)).toEqual([]);
    const young = at(4);
    rules.first?.(young, 4);
    expect(rules.settle?.(young, { now: 1 } as Finish)).toEqual(['archive', 'mods']);
    doors.mockRestore();
  });

  it('survive a save that came in broken', () => {
    const s = parseSave(JSON.stringify({ v: 7, races: 9, lab: { lobby: { told: 'x', seen: ['box', 3, 'box'] } } }));
    expect(doorsOf(s)).toEqual({ told: [], seen: ['box'] });
  });
});
