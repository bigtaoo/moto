// §3.3.206: where cards given out go: to the stars first, and past the last star to the ride's plates.
import { describe, expect, it } from 'vitest';
import { parseSave } from '../../meta';
import { deal } from './deal';

const save = (stars: object, cards = {}) =>
  parseSave(JSON.stringify({ v: 7, lab: { mods: { stars }, core: { cards } } }));

describe('cards dealt', () => {
  it('go down the list, each as far as it has room', () => {
    expect(deal(save({ r0: 6 }), ['r0', 'w0', 'w1'], 5, 'r0')).toEqual([['w0', 5]]);
    // the last star of w0 is three cards away
    expect(deal(save({ w0: 5 }, { w0: 237 }), ['w0', 'w1'], 5, 'r0')).toEqual([
      ['w0', 3],
      ['w1', 2],
    ]);
  });

  it('wait for a plate on the ride when nothing has a star to get, and none is lost', () => {
    const s = save({ r0: 6, w0: 6, w1: 5 }, { w1: 238 });
    expect(deal(s, ['r0', 'w0'], 5, 'r0')).toEqual([['r0', 5]]);
    expect(deal(s, ['r0', 'w1'], 5, 'r0')).toEqual([
      ['w1', 2],
      ['r0', 3],
    ]);
    // the ride's own star takes some, its plates the rest: one line of it
    expect(deal(save({ r0: 5 }, { r0: 239 }), ['r0'], 5, 'r0')).toEqual([['r0', 5]]);
    expect(deal(s, ['r0', 'r0', 'w1', 'w1'], 1, 'r0')).toEqual([['w1', 1]]);
    expect(deal(s, ['r0'], 0, 'r0')).toEqual([]);
  });
});
