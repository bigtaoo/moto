// G16: the training ground in the save -- points off the dummy's level, training, taking it all back, the pay, and
// a record that came in broken.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import type { World } from '../../sim/world';
import { totalTo } from '../archive/road';
import { blockOf } from '../core/build';
import type { Finish, LabSave } from '../core/dept';
import { Lab } from '../core/run';
import { coreOf } from '../core/state';
import { give } from '../core/wallet';

const events = vi.hoisted(() => [] as unknown[]);
vi.mock('../../funnel', () => ({ event: (name: string, more: object) => events.push([name, more]) }));

const { earned, free, learn, rules, trained, wash, washCost } = await import('./rules');
const { canGrow, POINTS, SIZE, spentAll, spentIn, TREES, WASH } = await import('./tree');
type TreeId = (typeof TREES)[number];

const WEEK = 7 * 86_400_000;
const MONDAY = Date.UTC(2026, 11, 21);
/** A save whose dummy is on level `lv`. */
const at = (lv: number, record?: unknown): Save => {
  const s = parseSave(null);
  s.races = 40;
  s.lab.archive = { xp: totalTo(lv), got: lv } as Save['lab'][string];
  if (record !== undefined) s.lab.train = record as Save['lab'][string];
  return s;
};
const rich = (s: Save): Save => {
  give(s, { cash: 1e9 }, 'core.bonus');
  return s;
};
/** Everything that will go into one tree. */
const fill = (s: Save, id: TreeId): Save => {
  for (let i = 0; i < SIZE; i++) while (canGrow(trained(s)[id], i) && learn(s, id, i));
  return s;
};
const race = (more: Partial<Finish> = {}): Finish =>
  ({
    kind: 'cup',
    share: 1,
    w: { kos: 5, flair: { near: 3, bowls: 2, taunts: 1 } } as World,
    place: 4,
    falls: 2,
    paid: 900,
    extra: 0,
    data: 0,
    now: MONDAY,
    ...more,
  }) as Finish;

beforeEach(() => {
  events.length = 0;
});

describe('the points', () => {
  it('are one a level from the tenth on, no more than there are nodes for, and are not kept anywhere', () => {
    expect([1, 9, 10, 11, 40, 189, 300].map((lv) => earned(at(lv)))).toEqual([0, 0, 1, 2, 31, 180, 180]);
    expect(rules.open?.(at(9), MONDAY)).toBe(false);
    expect(rules.open?.(at(10), MONDAY)).toBe(true);
    expect(rules.dot?.(at(12), MONDAY)).toBe(3);
    const old = parseSave(null);
    expect([earned(old), free(old), rules.open?.(old, MONDAY)]).toEqual([0, 0, false]);
    expect(old.lab.train).toBeUndefined();
  });

  it('go into a node that is open and not full, one or as many as it takes', () => {
    const s = at(15);
    expect(learn(s, 'fight', 0)).toBe(true);
    expect(learn(s, 'fight', 0, true)).toBe(true);
    expect(trained(s)).toEqual({ ride: [], fight: [3], stunt: [] });
    expect(free(s)).toBe(3);
    expect(events).toEqual([
      ['train_up', { tree: 'fight', node: 0, kind: 'attack', level: 1, left: 5 }],
      ['train_up', { tree: 'fight', node: 0, kind: 'attack', level: 3, left: 3 }],
    ]);
    const was = JSON.stringify(s);
    expect(learn(s, 'fight', 0)).toBe(false);
    expect(learn(s, 'fight', 5)).toBe(false);
    expect(JSON.stringify(s)).toBe(was);
    expect(learn(s, 'ride', 1, true)).toBe(true);
    expect(learn(s, 'ride', 0)).toBe(false);
    expect(free(s)).toBe(0);
  });

  it('fill all three trees exactly, in under 150 bytes', () => {
    const s = at(189);
    for (const id of TREES) fill(s, id);
    expect(spentAll(trained(s))).toBe(POINTS);
    expect(free(s)).toBe(0);
    wash(rich(s), MONDAY);
    for (const id of TREES) fill(s, id);
    expect(JSON.stringify(s.lab.train).length).toBeLessThan(150);
  });
});

describe('taking them back', () => {
  const whole = new Lab([{ id: 'train', ready: true, rules: async () => ({ rules }) }]);

  it('leaves the race’s block as it was before the first point', async () => {
    await whole.preload();
    const block = (s: Save) => blockOf(whole, s, 0, MONDAY);
    for (const id of TREES) {
      const s = rich(at(100));
      const before = block(s);
      fill(s, id);
      expect(spentIn(trained(s)[id])).toBe(60);
      expect(block(s)).not.toEqual(before);
      expect(wash(s, MONDAY)).toBe(true);
      expect(block(s)).toEqual(before);
      expect(free(s)).toBe(91);
    }
  });

  it('costs twice as much each time, a step less every Monday', () => {
    const s = rich(at(20));
    const pay = (now: number) => {
      learn(s, 'ride', 0);
      const cost = washCost(s, now);
      const had = s.cash;
      expect(wash(s, now)).toBe(true);
      expect(had - s.cash).toBe(cost);
      return cost / WASH;
    };
    expect([pay(MONDAY), pay(MONDAY), pay(MONDAY + 1)]).toEqual([1, 2, 4]);
    expect(washCost(s, MONDAY + WEEK - 1) / WASH).toBe(8);
    expect(washCost(s, MONDAY + WEEK) / WASH).toBe(4);
    expect(pay(MONDAY + WEEK)).toBe(4);
    expect(washCost(s, MONDAY + 9 * WEEK) / WASH).toBe(1);
    expect(events[events.length - 1]).toEqual(['train_wash', { points: 1, cash: 4 * WASH, step: 3 }]);
  });

  it('does not keep a dear price over a clock that was put ahead', () => {
    const s = rich(at(20));
    for (let i = 0; i < 2; i++) {
      learn(s, 'ride', 0);
      wash(s, MONDAY + 500 * WEEK);
    }
    // the clock is right again: this week as it was, and from the next race on it falls as it should
    expect(washCost(s, MONDAY) / WASH).toBe(4);
    rules.settle?.(s, race());
    expect(washCost(s, MONDAY + WEEK) / WASH).toBe(2);
    expect(washCost(s, MONDAY + 2 * WEEK) / WASH).toBe(1);
  });

  it('does nothing with nothing trained, or without the money', () => {
    const s = rich(at(20));
    expect(wash(s, MONDAY)).toBe(false);
    learn(s, 'stunt', 0);
    s.cash = WASH - 1;
    const was = JSON.stringify(s);
    expect(wash(s, MONDAY)).toBe(false);
    expect(JSON.stringify(s)).toBe(was);
  });
});

describe('after a race', () => {
  it('pays for what is trained, and says for how many', () => {
    const s = at(40);
    expect(rules.settle?.(s, race())).toEqual({ cash: 0, data: 0, for: {} });
    learn(s, 'stunt', 0, true); // $9 a fall
    learn(s, 'stunt', 2, true); // 1.5 crash data a fall
    learn(s, 'ride', 1, true); // $6 a near miss
    const [cash, data] = [s.cash, coreOf(s).data];
    expect(rules.settle?.(s, race())).toEqual({ cash: 36, data: 3, for: { fall: 2, near: 3 } });
    expect([s.cash - cash, coreOf(s).data - data]).toEqual([36, 3]);
    learn(s, 'stunt', 3, true); // $9 a stunt: two bowled over and a taunt
    learn(s, 'fight', 2, true); // $6 a knockdown
    expect(rules.settle?.(s, race())).toMatchObject({ cash: 93, for: { fall: 2, stunt: 3, ko: 5, near: 3 } });
  });

  it('pays the falls of a race that has no world left, and data alone says falls', () => {
    const s = at(40);
    learn(s, 'stunt', 2, true);
    learn(s, 'ride', 1);
    expect(rules.settle?.(s, race({ w: undefined, falls: 4 } as Partial<Finish>))).toEqual({
      cash: 0,
      data: 6,
      for: { fall: 4 },
    });
  });
});

describe('a save that came in broken', () => {
  it('costs only the tree that is broken', () => {
    const s = at(40, { ride: '33', fight: '39x', stunt: 7, wash: 'no' });
    expect(trained(s)).toEqual({ ride: [3, 3], fight: [], stunt: [] });
    expect(washCost(s, MONDAY)).toBe(WASH);
    expect(learn(s, 'fight', 0)).toBe(true);
    expect(trained(s)).toEqual({ ride: [3, 3], fight: [1], stunt: [] });
  });

  it('trains no more than was earned', () => {
    const s = at(12, { ride: '33333333333333333333' });
    expect(spentAll(trained(s))).toBe(3);
    expect(free(s)).toBe(0);
    expect(learn(s, 'ride', 1)).toBe(false);
  });

  it('is none at all: nothing added, nothing thrown', () => {
    for (const v of [null, 4, 'x', [], { wash: [-1, 'a'] }]) {
      const s = at(12, v);
      expect(rules.add?.(s, MONDAY)).toEqual({});
      expect(washCost(s as LabSave, MONDAY)).toBe(WASH);
      expect(() => rules.settle?.(s, race())).not.toThrow();
    }
  });
});

describe('in the race', () => {
  it('a full rider brings speed, pick-up and handling, and nothing else', () => {
    const s = fill(at(100), 'ride');
    const add = rules.add?.(s, MONDAY) ?? {};
    expect(add).toEqual({ top: 645, accel: 132, steer: 45 });
  });
});
