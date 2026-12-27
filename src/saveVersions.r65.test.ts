// §3.3.257: five saves as r65, the version live before the lab, wrote them (scripts/upgrade/saves.mjs says how each
// was played and what was set by hand; `node scripts/upgrade.mjs make` writes them again). What a player had there
// is had here, field by field; the browser half of it is scripts/upgrade.mjs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keptAt, T06_AT } from './opens';
import { parseSave, readSave } from './meta';
import { chooseSave } from './saveBoot';
import { SAVE_V } from './saveVersions';
import saves from './saveVersions.r65.json';

type Raw = Record<string, unknown> & {
  uid: string;
  at: number;
  races: number;
  played: number;
  open: string[];
  ach: string[];
  prof: { rode: number[] };
};
const KEY = 'pg:save';

for (const [name, store] of Object.entries(saves as unknown as Record<string, Record<string, string>>)) {
  describe(`r65's ${name} save`, () => {
    const was = JSON.parse(store[KEY]!) as Raw;
    // a minute after it was written: a day later the day's tasks are rightly new ones
    beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: was.at + 60_000 }));
    afterEach(() => void vi.useRealTimers());

    it('is one r65 wrote: version 6, and no lab', () => {
      expect(was.v).toBe(6);
      expect(was.lab).toBeUndefined();
    });

    it('is whole here: every field it had, but for the version and the doors', () => {
      const now = JSON.parse(JSON.stringify(parseSave(store[KEY]!))) as Raw;
      expect(now.v).toBe(SAVE_V);
      // the medals are a set, in this version's order; and there are more rides to count the runs of
      expect([...now.ach].sort()).toEqual([...was.ach].sort());
      now.ach = was.ach;
      expect(now.prof.rode.slice(was.prof.rode.length).every((n) => n === 0)).toBe(true);
      now.prof.rode.length = was.prof.rode.length;
      for (const k of Object.keys(was)) if (k !== 'v' && k !== 'open') expect([k, now[k]]).toEqual([k, was[k]]);
      expect(now.lab).toEqual({ core: { played: was.played } });
    });

    it('has every door open that was open there', () => {
      const open = parseSave(store[KEY]!).open;
      expect(open).toEqual(expect.arrayContaining([...was.open, ...keptAt(was.races, T06_AT)]));
    });

    it('is still there when the slot is broken off half way: the backup r65 kept', () => {
      const bak = store[`${KEY}_bak`]!;
      const c = chooseSave({ ok: true, data: store[KEY]!.slice(0, 200), backup: bak });
      expect(readSave(bak).ok).toBe(true);
      expect([c.restored, c.corrupt, c.save.uid]).toEqual([true, true, was.uid]);
      expect(c.save.races).toBe((JSON.parse(bak) as Raw).races);
    });
  });
}
