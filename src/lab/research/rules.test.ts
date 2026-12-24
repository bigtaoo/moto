// G07: research in the save -- pay, back pay, buying, and a record that came in broken.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import type { World } from '../../sim/world';
import type { Finish, Shell } from '../core/dept';
import { lab } from '../core/run';
import { coreOf } from '../core/state';
import { give } from '../core/wallet';

const events = vi.hoisted(() => [] as unknown[]);
vi.mock('../../funnel', () => ({ event: (name: string, more: object) => events.push([name, more]) }));

const { buy, classNow, rules, treeOf } = await import('./rules');

const fresh = (record?: unknown): Save => {
  const s = parseSave(null);
  s.races = 10;
  if (record !== undefined) s.lab.research = record as Save['lab'][string];
  return s;
};
const rich = (record?: unknown): Save => {
  const s = fresh(record);
  give(s, { cash: 1e6, data: 1e5 }, 'core.bonus');
  return s;
};
const race = (more: Partial<Finish> = {}): Finish => ({
  kind: 'cup',
  share: 1,
  w: { kos: 5, shoves: 2, flair: { near: 3 } } as World,
  place: 4,
  falls: 2,
  paid: 900,
  extra: 0,
  data: 0,
  now: 1,
  ...more,
});

beforeEach(() => {
  events.length = 0;
  vi.restoreAllMocks();
});

describe('a race', () => {
  it('pays its crash data and tells the card what for', () => {
    const s = fresh();
    expect(rules.settle?.(s, race())).toEqual({ data: 45, deeds: { falls: 2, kos: 5, shoves: 2, near: 3 } });
    expect(coreOf(s).data).toBe(45);
  });

  it('without a world pays for the finish', () => {
    const s = fresh();
    expect(rules.settle?.(s, race({ kind: 'online', w: null, falls: 0, share: 0.5 }))).toMatchObject({ data: 5 });
  });

  it('counts the bonus the lab summed up', () => {
    expect(rules.settle?.(fresh(), race({ data: 200 }))).toMatchObject({ data: 54 });
  });
});

describe('a career older than the lab', () => {
  it('is paid most of a race’s data for each race it ran', () => {
    const s = fresh();
    rules.first?.(s, 100);
    expect(coreOf(s).data).toBe(4000);
    const young = fresh();
    rules.first?.(young, 0);
    expect(coreOf(young).data).toBe(0);
  });

  it('is paid once: a save with a record is not paid again', () => {
    const s = fresh();
    s.lab.core = { played: 100 };
    const doors = vi.spyOn(lab as unknown as { in: () => unknown }, 'in');
    doors.mockImplementation(() => [['research', rules]]);
    expect(lab.enter(s, 1)).toBe(true);
    expect(coreOf(s).data).toBe(4000);
    expect(lab.enter(s, 2)).toBe(false);
    expect(coreOf(s).data).toBe(4000);
  });
});

describe('buying', () => {
  it('takes the price, adds the level and says so', () => {
    const s = rich();
    expect(buy(s, 'strike', 1)).toBe(true);
    expect(treeOf(s).strike).toEqual([1]);
    expect([s.cash, coreOf(s).data]).toEqual([1e6 - 220, 1e5 - 15]);
    expect(events).toContainEqual(['res_buy', { line: 'strike', layer: 1, level: 1, cash: 220, data: 15 }]);
    expect(rules.add?.(s, 1)).toMatchObject({ attack: 5, defence: 0 });
  });

  it('goes up a layer after three levels and no further than the first three layers in class D', () => {
    const s = rich();
    expect(buy(s, 'drive', 2)).toBe(false);
    for (let t = 1; t <= 3; t++) for (let r = 1; r <= 5; r++) expect(buy(s, 'drive', t)).toBe(true);
    const had = s.cash;
    expect(buy(s, 'drive', 3)).toBe(false); // finished
    expect(buy(s, 'drive', 4)).toBe(false); // class C
    expect(buy(s, 'drive', 0)).toBe(false);
    expect(buy(s, 'drive', 16)).toBe(false);
    expect([s.cash, treeOf(s).drive]).toEqual([had, [5, 5, 5]]);
  });

  it('takes nothing from a player who is short of either', () => {
    const s = fresh();
    const had = s.cash;
    give(s, { cash: 5000, data: 14 }, 'core.bonus');
    expect(buy(s, 'structure', 1)).toBe(false);
    expect([s.cash, coreOf(s).data]).toEqual([had + 5000, 14]);
    expect(treeOf(s).structure).toEqual([]);
  });

  it('goes by class D until there is a licence hall, by the player’s own after', () => {
    const s = rich({ strike: [5, 5, 5] });
    s.reborn = 2;
    const shell = vi.spyOn(lab, 'shell').mockReturnValue(null);
    expect(classNow(s)).toBe(0);
    expect(buy(s, 'strike', 4)).toBe(false);
    shell.mockReturnValue({ id: 'licence', ready: true } as Shell);
    expect(classNow(s)).toBe(2);
    expect(buy(s, 'strike', 4)).toBe(true);
  });
});

describe('what it says of itself', () => {
  it('lists the next level of every open layer, cheapest first', () => {
    const s = fresh({ strike: [3] });
    const steps = rules.next?.(s, 1) ?? [];
    expect(steps.map((x) => x.key)).toEqual(['structure.1', 'drive.1', 'business.1', 'strike.2', 'strike.1']);
    expect(steps[3]).toMatchObject({ cost: { cash: 440, data: 30 }, add: { attack: 10, bowl: 4 }, open: true });
    expect(steps.every((x) => typeof x.name() === 'string')).toBe(true);
  });

  it('has a dot for what can be bought, and none for what cannot', () => {
    expect(rules.dot?.(fresh(), 1)).toBe(0);
    expect(rules.dot?.(rich(), 1)).toBe(4);
    expect(
      rules.dot?.(rich(Object.fromEntries(['structure', 'drive', 'strike', 'business'].map((k) => [k, [5, 5, 5]]))), 1),
    ).toBe(0);
  });
});

describe('a record that came in broken', () => {
  it('costs the broken line and nothing else', () => {
    const s = fresh({ structure: 'x', drive: [2, -1, 99, null, 1.7], strike: [4], business: Array(40).fill(5) });
    const t = treeOf(s);
    expect(t.structure).toEqual([]);
    expect(t.drive).toEqual([2, 0, 5, 0, 1]);
    expect(t.strike).toEqual([4]);
    expect(t.business).toHaveLength(15);
    expect(treeOf(fresh([1, 2]))).toEqual({ structure: [], drive: [], strike: [], business: [] });
    expect(rules.add?.(fresh(), 1)).toMatchObject({ attack: 0, defence: 0, top: 0 });
  });
});
