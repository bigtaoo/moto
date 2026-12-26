import { describe, expect, it } from 'vitest';
import { LOOKS, parseSave, readSave, storeSave } from './meta';
import { SAVE_V } from './saveVersions';
import { store } from './saveStore';
import { cupRaces } from './cup';
import * as S from './shop';
import { count } from './wardrobe';
import './wardrobeMore';

// T01 (§3.3.116): what a save may hold is checked against what this build has, and a save from a newer
// build keeps what this one does not know when it is written back.

const raw = (o: Record<string, unknown>) => JSON.stringify({ v: SAVE_V, ...o });

describe('reading a save, at its edges (T01)', () => {
  it('caps the cup at its last race and takes points only as whole numbers, 0 or more', () => {
    const s = parseSave(raw({ cup: { race: 99, pts: [5, -3, 2.5, 'x', 7] } }));
    expect(s.cup.race).toBe(cupRaces(s.cup));
    expect(s.cup.pts.slice(0, 5)).toEqual([5, 0, 0, 0, 7]);
  });

  it('checks paint, hat and back against their own lists with the wardrobe in', () => {
    expect(count('paint')).toBe(LOOKS.paint);
    expect(count('hat')).toBe(LOOKS.hat);
    expect(count('back')).toBe(LOOKS.back);
    expect(S.PAINTS.length).toBe(LOOKS.paint);
    const s = parseSave(
      raw({
        paint: { cur: 14, owned: [14, 129, 199] },
        hat: { cur: 29, owned: [19, 29, 63] },
        back: { cur: 7, owned: [7, 8, 63] },
      }),
    );
    expect(s.paint).toEqual({ cur: 14, owned: [0, 14] });
    expect(s.hat).toEqual({ cur: 0, owned: [0, 19] });
    expect(s.back).toEqual({ cur: 7, owned: [0, 7] });
  });

  it('reads the store and ad fields one by one', () => {
    const good = parseSave(
      raw({ mon: { noAds: true, starter: true, trial: 3, ads: { day: 9, n: { free_tune: 2 } } } }),
    );
    expect(good.mon).toEqual({ noAds: true, starter: true, trial: 3, ads: { day: 9, n: { free_tune: 2 } } });
    const junk = parseSave(
      raw({ mon: { noAds: 'yes', starter: 1, trial: 999, ads: { day: 9, n: { free_tune: -1, test_ride: 1 } } } }),
    );
    expect(junk.mon).toEqual({ ads: { day: 9, n: { test_ride: 1 } } });
    expect(parseSave(raw({ mon: { trial: 1.5, ads: { n: {} } } })).mon).toEqual({});
  });

  it('writes back what a newer build put in its save, and nothing extra for one of its own', () => {
    const sent: string[] = [];
    const was = store.write;
    store.write = (json: string) => void sent.push(json);
    try {
      const newer = readSave(JSON.stringify({ v: SAVE_V + 1, cash: 40, gizmo: { a: 1 }, perk: 3 })).save;
      expect(newer.v).toBe(SAVE_V + 1);
      storeSave(newer);
      const back = JSON.parse(sent[0]);
      expect(back.gizmo).toEqual({ a: 1 });
      expect(back.perk).toBe(3);
      expect(back.cash).toBe(40);
      const mine = parseSave(raw({ cash: 40, gizmo: 1 }));
      storeSave(mine);
      expect(JSON.parse(sent[1]).gizmo).toBeUndefined();
    } finally {
      store.write = was;
    }
  });

  it('stamps every write with its time', () => {
    const s = parseSave(null);
    const was = store.write;
    store.write = () => {};
    try {
      storeSave(s);
    } finally {
      store.write = was;
    }
    expect(s.at).toBeGreaterThan(1_700_000_000_000);
  });
});
