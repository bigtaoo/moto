// G16: the numbers of the training ground -- sixty nodes that all do something, three trees that add nothing over
// the ceilings, gates, and a string in the save that is checked when it is read.
import { describe, expect, it } from 'vitest';
import { CAPS } from '../../sim/build';
import { foeOf, toBuild, total } from '../core/build';
import { LAYERS, LEVELS as RESEARCH_LEVELS, LINES, treeAdd } from '../research/tree';
import {
  addOf,
  canGrow,
  firstOf,
  GAIN,
  gainOf,
  GATES,
  grown,
  isBig,
  kindOf,
  LEVELS,
  missing,
  MOST,
  NODES,
  pack,
  payFor,
  POINTS,
  SIZE,
  spentAll,
  spentIn,
  stageOf,
  type Trained,
  treeGain,
  TREES,
  unpack,
  WASH,
  washBase,
  washStep,
  WASH_TOP,
  within,
} from './tree';

const FULL = Array<number>(SIZE).fill(LEVELS);
const NONE: Trained = { ride: [], fight: [], stunt: [] };
const nodes = Array.from({ length: SIZE }, (_, i) => i);

describe('the trees', () => {
  it('are three of twenty nodes, three levels each: 180 points', () => {
    for (const id of TREES) expect(NODES[id].flat()).toHaveLength(20);
    expect(TREES.length * SIZE * LEVELS).toBe(POINTS);
    // every tree is cut into the same stages: the gates are read off the first one
    for (const id of TREES) expect(NODES[id].map((s) => s.length)).toEqual(NODES.ride.map((s) => s.length));
  });

  it('have a big node of their own first behind each of the three gates', () => {
    expect(GATES).toEqual([0, 12, 30, 48]);
    for (const id of TREES)
      expect(nodes.filter((i) => isBig(kindOf(id, i)))).toEqual([firstOf(1), firstOf(2), firstOf(3)]);
    expect(new Set(TREES.flatMap((id) => NODES[id].flat().filter(isBig))).size).toBe(9);
  });

  it('can always be filled: the stages before a gate hold more than it asks for', () => {
    for (let s = 1; s < GATES.length; s++) expect(firstOf(s) * LEVELS).toBeGreaterThanOrEqual(GATES[s]);
    expect(nodes.map(stageOf).filter((s, i, a) => s !== a[i - 1])).toEqual([0, 1, 2, 3]);
    expect(stageOf(99)).toBe(3);
  });

  it('open a stage at 12, 30 and 48 points, and no node takes a fourth level', () => {
    const at = (n: number) =>
      [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3].map((x, i) => Math.min(x, Math.max(0, n - i * 3)));
    for (const s of [1, 2, 3]) {
      const i = firstOf(s);
      expect(missing(at(GATES[s] - 1), i)).toBe(1);
      expect(canGrow(at(GATES[s] - 1), i)).toBe(false);
      expect(canGrow(at(GATES[s]), i)).toBe(true);
    }
    expect(canGrow([3], 0)).toBe(false);
    for (const i of [-1, 20, 0.5, Number.NaN]) expect(canGrow([], i)).toBe(false);
  });
});

describe('what a level gives', () => {
  it('is something in every node of every tree: a number of the block, or money or data after the race', () => {
    const block = (t: Trained) => toBuild(total([addOf(gainOf(t))]), 0, foeOf(0, 0));
    const race = { near: 1, ko: 1, fall: 1, stunt: 1 };
    // a level of data is half a record: over two falls it is one
    const pays = (t: Trained) => payFor(gainOf(t), { ...race, fall: 2 }, 1, 0);
    for (const id of TREES)
      for (const i of nodes)
        for (let n = 0; n < LEVELS; n++) {
          const before = { ...NONE, [id]: grown([], i, n) };
          const after = { ...NONE, [id]: grown([], i, n + 1) };
          expect([block(after), pays(after)], `${id} ${i}`).not.toEqual([block(before), pays(before)]);
        }
  });

  it('stays under the ceilings with every point there is and all of research', () => {
    const all = gainOf({ ride: FULL, fight: FULL, stunt: FULL });
    const lines = Object.fromEntries(
      LINES.map((l) => [l, Array(LAYERS).fill(RESEARCH_LEVELS)]),
    ) as unknown as Parameters<typeof treeAdd>[0];
    const t = total([addOf(all), treeAdd(lines)]);
    for (const k of ['accel', 'steer', 'push', 'chain', 'bowl'] as const)
      expect(1000 + t[k], k).toBeLessThanOrEqual(CAPS[k]);
  });

  it('gives each tree what it is for', () => {
    const [ride, fight, stunt] = TREES.map((id) => treeGain(id, FULL));
    for (const k of ['top', 'accel', 'steer', 'near'] as const)
      for (const other of [fight, stunt]) expect(ride[k]).toBeGreaterThan(other[k] ?? 0);
    for (const k of ['attack', 'defence', 'push', 'chain', 'ko'] as const)
      expect([ride[k], stunt[k]]).toEqual([undefined, undefined]);
    for (const k of ['bowl', 'fall', 'crash', 'stunt'] as const)
      expect([ride[k], fight[k]]).toEqual([undefined, undefined]);
    // a big node is worth several small ones
    expect(GAIN.pins.bowl).toBeGreaterThanOrEqual(5 * (GAIN.bowl.bowl ?? 0));
    expect(GAIN.combo.chain).toBeGreaterThanOrEqual(4 * (GAIN.chain.chain ?? 0));
  });

  it('puts none of the pay into the race’s block', () => {
    expect(Object.keys(addOf(treeGain('stunt', FULL))).sort()).toEqual(['accel', 'bowl']);
  });
});

describe('the pay', () => {
  const g = { near: 2, ko: 3, fall: 5, stunt: 7, crash: 10 };

  it('is so much each, to a limit, by the race’s share', () => {
    expect(payFor(g, { near: 1, ko: 1, fall: 1, stunt: 1 }, 1, 0)).toEqual({ cash: 17, data: 1 });
    expect(payFor(g, { near: 1, ko: 1, fall: 1, stunt: 1 }, 0.5, 0)).toEqual({ cash: 8.5, data: 0 });
    const most = payFor(g, MOST, 1, 0);
    expect(payFor(g, { near: 99, ko: 99, fall: 99, stunt: 99 }, 1, 0)).toEqual(most);
    expect(payFor(g, MOST, 1, 500).data).toBe(12);
    expect(payFor({}, MOST, 1, 0)).toEqual({ cash: 0, data: 0 });
  });
});

describe('taking the points back', () => {
  it('doubles every time and falls a step a week, never below the first price', () => {
    expect([0, 1, 2, 3].map(washBase)).toEqual([WASH, 2 * WASH, 4 * WASH, 8 * WASH]);
    expect([5, 6, 7, 8, 40].map((wk) => washStep(2, 5, wk))).toEqual([2, 1, 0, 0, 0]);
    expect(washBase(1e9)).toBe(WASH * 2 ** WASH_TOP);
    expect(washStep(1e9, 5, 6)).toBe(WASH_TOP - 1);
  });
});

describe('the string in the save', () => {
  it('goes there and back, short', () => {
    for (const l of [[], [3], [0, 2, 1], FULL]) expect(unpack(pack(l))).toEqual(l);
    expect(pack([1, 0, 0])).toBe('1');
    expect(pack(FULL)).toHaveLength(20);
  });

  it('is an empty tree when it is not one of ours', () => {
    // no figure past 3, no longer than a tree, no level behind a gate that could not have been open
    for (const v of [null, 7, {}, [3], 'x', '34', '-1', '3'.repeat(21), '000001', '330001', '000'])
      expect(unpack(v), String(v)).toEqual([]);
    expect(spentIn(unpack('333300001'))).toBe(13);
  });

  it('is cut to the points there are', () => {
    const t = { ride: [3, 3], fight: [2], stunt: [3] };
    expect(within(t, 11)).toBe(t);
    expect(within(t, 7)).toEqual({ ride: [3, 3], fight: [1], stunt: [0] });
    expect(spentAll(within({ ride: FULL, fight: FULL, stunt: FULL }, 100))).toBe(100);
  });
});
