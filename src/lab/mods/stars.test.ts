import { describe, expect, it } from 'vitest';
import { parseSave } from '../../meta';
import { room, STAR_CARDS, starsOf } from './stars';

const save = (mods: unknown, cards = {}) => parseSave(JSON.stringify({ v: 7, lab: { mods, core: { cards } } }));

describe('stars', () => {
  // the numbers themselves (docs/养成系统方案.md §5.3): the hundred hours were measured with them, and a change of one
  // has to be made there too. The simulator takes this very table, so to hold the two together says nothing (§3.3.213)
  it('are the ones the hundred hours were measured with', () => {
    expect(STAR_CARDS).toEqual([4, 20, 50, 110, 240]);
    expect(STAR_CARDS.reduce((a, b) => a + b)).toBe(424);
  });

  it('are one to six whatever the save says', () => {
    const s = save({ stars: { r0: 3, w1: 99, w2: 'x', r1: -4 } });
    expect((['r0', 'w1', 'w2', 'r1', 'r5'] as const).map((id) => starsOf(s, id))).toEqual([3, 6, 1, 1, 1]);
    expect(starsOf(save(undefined), 'r0')).toBe(1);
    expect(starsOf(save({ stars: 7 }), 'r0')).toBe(1);
  });

  it('leave room for as many cards as the rest of them cost, less those in hand', () => {
    const s = save({ stars: { r0: 3, w1: 6, r2: 6 } }, { r0: 40, w3: 900, r2: 5, w4: 4 });
    expect((['r0', 'w1', 'w3', 'r2', 'w4', 'r5'] as const).map((id) => room(s, id))).toEqual([360, 0, 0, 0, 420, 424]);
  });
});
