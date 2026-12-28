// §3.3.213: what a red dot in the lobby means, asked of every department there is (src/lab/core/dept.ts `Rules.dot`).

import { beforeAll, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { weekEnd, weekOf } from '../../weekly';
import { finish as rode, setOff, start } from '../rally/rules';
import { rallyOf, type Run } from '../rally/run';
import { STAGES } from '../rally/table';
import { allRules } from '../testRules';
import { lab } from './run';
import { SHELLS } from './registry';
import { can } from './wallet';

vi.mock('../../meta', async (orig) => ({ ...(await orig<typeof import('../../meta')>()), storeSave: () => {} }));

const NOW = Date.UTC(2026, 11, 24, 12);
/** A long career with every door open, its first pays made, and nothing in its pockets. */
const career = (): Save => {
  const s = parseSave(JSON.stringify({ v: 7, races: 400, played: 400, lab: { core: { played: 400, cls: 6 } } }));
  for (const d of SHELLS) lab.dot(s, d.id, NOW);
  s.cash = 0;
  return s;
};
const lit = (s: Save, now: number): string[] => SHELLS.map((d) => d.id).filter((id) => lab.dot(s, id, now) > 0);

/** The ways to race: open every week, and never a thing to take because of it. */
const RACES = ['rally', 'tower', 'league', 'hunt'];

beforeAll(allRules);

describe('the red dot', () => {
  it('says something is there to take or to better, never that a mode is open or a week is new', async () => {
    const s = career();
    await lab.settle(s, 'cup', { w: null, falls: 0, paid: 0, place: 1 }, NOW);
    for (const now of [NOW, weekEnd(weekOf(NOW)), weekEnd(weekOf(NOW) + 3)])
      expect(lit(s, now).filter((id) => RACES.includes(id))).toEqual([]);
  });

  it('is on the rally while one of three mods is to be taken, not while a stage is to be ridden', () => {
    const s = career();
    start(s, 1, 0, NOW);
    expect(lab.dot(s, 'rally', NOW)).toBe(0);
    setOff(s);
    rode(s, { place: 1, falls: 0, pts: 1000 });
    expect(lab.dot(s, 'rally', NOW)).toBe(1);
    // all eight ridden, and the page that pays the run closed before it did
    rallyOf(s).run = { ...(rallyOf(s).run as Run), at: STAGES, picks: Array(STAGES - 1).fill(0) };
    expect(lab.dot(s, 'rally', NOW)).toBe(1);
  });

  it('is on wherever an upgrade can be had now, but at the gear store, where one of the small levels nearly always can', () => {
    const s = career();
    s.cash = 1e9;
    const co = s.lab.core as Record<string, unknown>;
    for (const k of ['cards', 'data', 'parts', 'plates']) if (typeof co[k] === 'number') co[k] = 1e6;
    const now = lab.steps(s, NOW).filter(({ step }) => step.open && can(s, step.cost));
    const sells = [...new Set(now.map((x) => x.id))];
    expect(sells).toContain('research');
    expect(sells.filter((id) => id !== 'gear' && !lab.dot(s, id, NOW))).toEqual([]);
  });
});
