// §3.3.219: the licence's numbers written out, and what they make of a save's rivals. rules.test.ts reads the same
// constants the code does, so a number changed by mistake moved both and nothing went red.
import { describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { blockOf, foeNow, metAt } from '../core/build';
import type { Shell } from '../core/dept';
import { ENDLESS, HARD, MET, SKIP_AT } from './numbers';

vi.mock('../../funnel', () => ({ event: () => {} }));
const { Lab } = await import('../core/run');
const { rules, skipPower } = await import('./rules');

const POWER: Shell = {
  id: 'research',
  rules: () => Promise.resolve({ rules: { add: () => ({ attack: 1500, defence: 1500 }) } }),
};
const lab = new Lab([POWER, { id: 'licence', rules: () => Promise.resolve({ rules }) }]);
await lab.preload();

/** A save in class `cls`, promoted by its own exams. */
const at = (cls: number, tier: number, more: object = {}): Save =>
  parseSave(
    JSON.stringify({ v: 7, races: 200, cash: 5000, reborn: cls, tier, lab: { licence: { earned: cls } }, ...more }),
  );

describe('the licence’s numbers', () => {
  it('are these', () => {
    expect(HARD).toEqual([
      [1, 1, 1],
      [1.4, 1.25, 1.1],
      [1.1, 1.03, 0.9],
      [1.2, 1.15, 1],
      [1.2, 1.15, 1],
      [1.2, 1.15, 1],
      [1.1, 1.04, 0.92],
    ]);
    expect([ENDLESS, MET, SKIP_AT]).toEqual([1.08, 0.95, 1.3]);
  });

  it('make these rivals, from the save to the whole number, a thousand being class D’s first', () => {
    const foes = [0, 1, 2, 3, 4, 5, 6].map((c) => [0, 1, 2].map((t) => Math.round(foeNow(at(c, t), c, t))));
    expect(foes).toEqual([
      [1000, 1130, 1270],
      [2002, 2025, 2002],
      [2255, 2318, 2295],
      [3480, 3737, 3750],
      [5100, 5463, 5500],
      [7260, 7820, 7700],
      [9295, 9984, 10_120],
    ]);
    expect(Math.round(foeNow(at(6, 2, { endless: 2 }), 6, 2))).toBe(11_804);
  });

  it('let a career held back up at 0.95 of them, and a cup be skipped at 1.3 times the recommended', () => {
    expect(Math.round(metAt(at(2, 0), 2))).toBe(2142);
    expect(skipPower(at(1, 0))).toBe(1767);
  });

  it('are what the race is really given: power 2500 against class B’s first season', () => {
    const b = blockOf(lab, at(2, 0), 0, 1);
    expect(b?.cls).toBe(2);
    // 2050, the sim's own number for them, times 2500/2255 to the fifth
    expect(b?.build?.dealt).toBe(3433);
  });
});
