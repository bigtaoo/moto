// G07: research in the save -- pay, back pay, buying, and a record that came in broken.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import type { World } from '../../sim/world';
import type { Finish, Shell } from '../core/dept';
import { lab } from '../core/run';
import { coreOf } from '../core/state';
import { give, spend } from '../core/wallet';

const events = vi.hoisted(() => [] as unknown[]);
vi.mock('../../funnel', () => ({ event: (name: string, more: object) => events.push([name, more]) }));

const { basicOpen, basicsOf, buy, buyBasic, classNow, rules, treeOf } = await import('./rules');
const { basicCost, basicStep, LINES, lineAdd, MOST_BASIC } = await import('./tree');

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
    expect([s.cash, coreOf(s).data]).toEqual([1e6 - 180, 1e5 - 15]);
    expect(events).toContainEqual(['res_buy', { line: 'strike', layer: 1, level: 1, cash: 180, data: 15 }]);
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
    shell.mockReturnValue({ id: 'licence' } as Shell);
    expect(classNow(s)).toBe(2);
    expect(buy(s, 'strike', 4)).toBe(true);
  });
});

describe('what it says of itself', () => {
  it('lists the next level of every open layer, cheapest first', () => {
    const s = fresh({ strike: [3] });
    const steps = rules.next?.(s, 1) ?? [];
    expect(steps.map((x) => x.key)).toEqual(['structure.1', 'drive.1', 'business.1', 'strike.2', 'strike.1']);
    expect(steps[3]).toMatchObject({ cost: { cash: 360, data: 30 }, add: { attack: 10, bowl: 4 }, open: true });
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

describe('basic research (G22)', () => {
  const DONE = Array(15).fill(5);
  const all = Object.fromEntries(LINES.map((k) => [k, DONE]));
  const far = (record: object): Save => {
    const s = rich({ ...all, ...record });
    give(s, { cash: 1e9, data: 1e6 }, 'core.bonus');
    s.reborn = 6;
    vi.spyOn(lab, 'shell').mockReturnValue({ id: 'licence' } as Shell);
    return s;
  };

  it('opens on its own line, when the last level of its thirteenth layer is bought', () => {
    const s = far({ drive: [...Array(12).fill(5), 4] });
    expect(LINES.map((k) => basicOpen(s, k))).toEqual([true, false, true, true]);
    expect(buyBasic(s, 'drive')).toBe(false);
    expect(buy(s, 'drive', 13)).toBe(true);
    expect(buyBasic(s, 'drive')).toBe(true);
    expect(basicsOf(s)).toEqual({ structure: 0, drive: 1, strike: 0, business: 0 });
  });

  it('stands beside the last two layers, which are still for sale, and takes nothing from them (§3.3.259)', () => {
    const s = far({ strike: Array(13).fill(5) });
    const was = rules.add?.(s, 1)?.attack ?? 0;
    expect(buyBasic(s, 'strike')).toBe(true);
    expect(buy(s, 'strike', 14)).toBe(true);
    expect(treeOf(s).strike).toEqual([...Array(13).fill(5), 1]);
    expect(rules.add?.(s, 1)?.attack).toBe(was + 80 + 70);
    const keys = (rules.next?.(s, 1) ?? []).map((x) => x.key);
    expect(keys).toEqual(expect.arrayContaining(['strike.14', 'strike.basic']));
  });

  it('takes the price, adds the level and says so, and leaves the layers alone', () => {
    const s = far({});
    const [cash, data, was] = [s.cash, coreOf(s).data, rules.add?.(s, 1)];
    expect(buyBasic(s, 'strike')).toBe(true);
    const cost = basicCost(1);
    expect([s.cash, coreOf(s).data]).toEqual([cash - cost.cash, data - cost.data]);
    expect(events).toContainEqual(['res_buy', { line: 'strike', layer: 16, level: 1, ...cost }]);
    expect(treeOf(s)).toEqual(all);
    expect(rules.add?.(s, 1)).toEqual({ ...was, attack: (was?.attack ?? 0) + 80 });
    expect(basicsOf(parseSave(JSON.stringify(s))).strike).toBe(1);
  });

  it('takes nothing from a player who is short of either', () => {
    const s = far({});
    spend(s, { data: coreOf(s).data - 1199 }, 'research');
    const was = JSON.stringify(s);
    expect(buyBasic(s, 'strike')).toBe(false);
    expect(JSON.stringify(s)).toBe(was);
  });

  it('is the next step of every finished line, and there is always one more', () => {
    const steps = rules.next?.(far({ basic: { strike: 40 } }), 1) ?? [];
    expect(steps.map((x) => x.key).sort()).toEqual(LINES.map((k) => `${k}.basic`).sort());
    const strike = steps.find((x) => x.key === 'strike.basic');
    expect(strike).toMatchObject({ cost: basicCost(41), add: basicStep('strike', 41), open: true });
    expect(steps.every((x) => typeof x.name() === 'string')).toBe(true);
    expect(rules.dot?.(far({}), 1)).toBe(4);
  });

  it('counts only what a save can have bought', () => {
    const zero = { structure: 0, drive: 0, strike: 0, business: 0 };
    for (const basic of [undefined, null, 7, 'x', [], { strike: -3 }, { strike: 'x' }, { strike: MOST_BASIC + 1 }])
      expect(basicsOf(fresh({ ...all, basic })), JSON.stringify(basic)).toEqual(zero);
    expect(basicsOf(fresh('x'))).toEqual(zero);
    // a line that has lost its layers has lost what stood on them
    const s = fresh({ strike: [5], basic: { strike: 9 } });
    expect(rules.add?.(s, 1)?.attack).toBe(lineAdd('strike', [5]).attack);
    expect(basicOpen(far({ basic: { strike: MOST_BASIC } }), 'strike')).toBe(false);
  });
});
