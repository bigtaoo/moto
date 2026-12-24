// G18b: which races the licence classes' rules go to, as raceOpts writes them (src/sim/roads.ts CLASS_RULES has what
// each class adds, src/sim/classRules.test.ts what each does).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cupRaces, purseUp } from './cup';
import { parseSave, type Save } from './meta';
import { bare, labHook, raceOpts } from './raceOpts';
import { MUTATOR, weeklyMutator } from './sim/fun';
import { LEGEND } from './sim/roads';
import { gameNow } from './clock';

let cls = 0;
beforeEach(() => {
  labHook.block = () => ({ cls });
});
afterEach(() => {
  labHook.block = undefined;
});

const at = (c: number, race = 0, of = 4): Save => {
  cls = c;
  const s = parseSave(JSON.stringify({ v: 7, races: 60, tier: 1, reborn: c }));
  s.cup.race = race;
  s.cup.of = of;
  return s;
};
const cup = (s: Save) => raceOpts(s, { chase: false, n: 0, free: null });
const shift = (s: Save, n = 1) => raceOpts(s, { chase: true, n, free: null });
const free = (s: Save) => raceOpts(s, { chase: false, n: 0, free: { div: 0, tier: 0, stake: 0 } });

describe('two bosses', () => {
  it('are for the last race of a cup in class A and Legend, and nothing else', () => {
    for (const c of [3, LEGEND]) {
      expect([0, 1, 2, 3].map((r) => !!cup(at(c, r)).twin)).toEqual([false, false, false, true]);
      expect(cup(at(c, 3)).boss).toBe(true);
      expect(shift(at(c, 3)).twin).toBeUndefined();
      expect(free(at(c, 3)).twin).toBeUndefined();
    }
    for (const c of [0, 1, 2, 4, 5]) expect(cup(at(c, 3)).twin).toBeUndefined();
  });

  it('leave a cup of one race its one examiner', () => {
    const s = at(3, 0, 1);
    expect(cupRaces(s.cup)).toBe(1);
    expect(cup(s).twin).toBeUndefined();
  });
});

describe('the mutator', () => {
  const pays = (s: Save) => purseUp(s.cup, { mutator: cup(s).mutator ?? null, chase: false });

  it('stands in every cup race and shift of class S, and only the week’s own pays', () => {
    for (const c of [4, LEGEND]) {
      const all = [0, 1, 2, 3].map((r) => cup(at(c, r)).mutator);
      expect(new Set(all).size).toBe(4);
      expect(all[MUTATOR.race]).toBe(weeklyMutator(gameNow()));
      expect([0, 1, 2, 3].map((r) => pays(at(c, r)))).toEqual([false, true, false, false]);
      const s = at(c, MUTATOR.race);
      const evening = [1, 2, 3, 4, 5].map((n) => shift(s, n).mutator);
      expect(evening).not.toContain(undefined);
      expect(evening).not.toContain('police');
      expect(purseUp(s.cup, { mutator: evening[0] ?? null, chase: true })).toBe(false);
      expect(free(at(c)).mutator).toBeUndefined();
    }
  });

  it('is the week’s one in four in every other class, as it was', () => {
    for (const c of [0, 1, 2, 3, 5]) {
      expect([0, 1, 2, 3].map((r) => !!cup(at(c, r)).mutator)).toEqual([false, true, false, false]);
      expect(shift(at(c, 1)).mutator).toBeUndefined();
      expect([0, 1, 2, 3].map((r) => pays(at(c, r)))).toEqual([false, true, false, false]);
    }
  });
});

describe('§3.3.209: a race built without the lab rules', () => {
  const save = at(3);
  it('is a bare one where the lab counts, and only there', () => {
    const c = { chase: false, n: 0, free: null };
    expect(bare(save, c)).toBe(false); // the rules are in
    labHook.block = undefined;
    expect(bare(save, c)).toBe(true);
    expect(bare(save, { ...c, chase: true })).toBe(true);
    expect(bare(save, { ...c, daily: true })).toBe(false);
    expect(bare(save, { ...c, free: { div: 0, tier: 0, stake: 0 } })).toBe(false);
    expect(bare(parseSave(JSON.stringify({ v: 7, races: 3 })), c)).toBe(false);
  });

  it('has no examiner, so the licence office does not mark a race that was not its exam', () => {
    expect(cup(at(3, 0, 1)).boss).toBe(true);
    labHook.block = undefined;
    expect(cup(at(3, 0, 1)).boss).toBe(false);
    expect(cup(at(3, 3)).boss).toBe(true); // a cup's own finale keeps its boss
  });
});
