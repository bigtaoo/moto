// X05 lowered how far a licence class lets a slot's levels go. Levels bought under the old caps are kept, on every
// class, and none more is sold until the class goes past them.
import { describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';

vi.mock('../../funnel', () => ({ event: () => {} }));
const { pack } = await import('./piece');
const R = await import('./rules');
const { storeOf } = await import('./store');
const T = await import('./table');

/** A career of class `reborn` with a helmet on and these levels; `hundred`: from before §3.3.212, when the save did not say how many there were. */
const read = (reborn: number, lv: unknown[], hundred = false): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      reborn,
      races: 300,
      cash: 1e9,
      lab: {
        gear: {
          worn: [pack({ slot: 0, q: 0, set: 0, lines: [], washes: 0 })],
          lv,
          ...(hundred ? {} : { top: T.TOP_LEVEL }),
        },
        core: { played: 60 },
      },
    }),
  );
const again = (s: Save): Save => parseSave(JSON.stringify(s));
const classes = T.LEVELS.map((now, cls) => ({ cls, now, was: T.LEVELS_WAS[cls] }));
const lowered = classes.filter((c) => c.now < c.was);

describe('levels bought under the caps before X05', () => {
  it.each(classes)('class $cls: $was is read as it was, and after a store too', ({ cls, was }) => {
    const s = read(cls, [was, was, was, was, was, was]);
    expect(storeOf(s).lv).toEqual(Array(6).fill(was));
    expect(storeOf(again(s)).lv).toEqual(Array(6).fill(was));
    expect(storeOf(again(again(s))).lv).toEqual(Array(6).fill(was));
  });

  it.each(classes)('class $cls: from when there were a hundred, four for one, once', ({ cls, was }) => {
    const s = read(cls, [Math.floor(was / 4), 3], true);
    const lv = [Math.floor(was / 4) * 4, 12, 0, 0, 0, 0];
    expect(storeOf(s).lv).toEqual(lv);
    expect(storeOf(again(s)).lv).toEqual(lv);
  });

  it.each(classes)('class $cls: a broken save has no more than either cap', ({ cls, now, was }) => {
    const top = Math.max(now, was);
    expect(storeOf(read(cls, [top + 1, 1e6, -1, 'x'])).lv).toEqual([top, top, 0, 0, 0, 0]);
  });

  it('there are classes whose cap came down', () => {
    expect(lowered.length).toBeGreaterThan(0);
    expect(T.LEVELS[T.LEVELS.length - 1]).toBe(T.TOP_LEVEL);
  });

  it.each(lowered)('class $cls: past the cap no more is sold, and nothing is paid', ({ cls, was }) => {
    const s = read(cls, [was]);
    expect(R.levelsAhead(s, 0, 10)).toEqual({ n: 0, cash: 0 });
    expect(R.levelsFor(s, 0)).toEqual({ n: 0, cost: {} });
    for (const n of [1, 10]) expect(R.enhance(s, 0, n)).toBe(false);
    expect([storeOf(s).lv[0], s.cash]).toEqual([was, 1e9]);
  });

  it.each(lowered)('class $cls: the next licence goes on from the level kept', ({ cls, was }) => {
    const s = read(cls, [was]);
    storeOf(s);
    s.reborn = cls + 1;
    const next = R.levelsAhead(s, 0, 1);
    expect(next.n).toBe(1);
    expect(R.enhance(s, 0)).toBe(true);
    expect([storeOf(s).lv[0], s.cash]).toEqual([was + 1, 1e9 - next.cash]);
  });
});
