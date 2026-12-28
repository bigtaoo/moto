// §3.3.266: five saves as the web page's version before the third round (39cd92a7) wrote them, test lab and all
// (scripts/upgrade/webSaves.mjs says how each was played and what was set by hand; `node scripts/upgrade.mjs make`
// writes them again). What a player had there is had here, field by field; the browser half of it is
// scripts/upgrade.mjs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetClock } from './clock';
import { bayOf } from './lab/box/bay';
import { lab } from './lab/core/run';
import { isOpen, type Sys } from './opens';
import { parseSave, readSave } from './meta';
import { chooseSave } from './saveBoot';
import { SAVE_V } from './saveVersions';
import saves from './saveVersions.web.json';

type Raw = Record<string, unknown> & {
  uid: string;
  at: number;
  races: number;
  open: string[];
  ach: string[];
  prof: { rode: number[] };
  lab: Record<string, unknown> & { box: { out?: unknown } };
};
const KEY = 'pg:save';
/** Its src/opens.ts OPEN_AT. */
const WAS_AT: Record<Sys, number> = {
  daily: 1,
  rides: 3,
  shift: 7,
  looks: 9,
  pit: 10,
  launch: 11,
  week: 12,
  free: 16,
  book: 18,
  track: 20,
  events: 22,
};
const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

for (const [name, store] of Object.entries(saves as unknown as Record<string, Record<string, string>>)) {
  describe(`the web version's ${name} save`, () => {
    const was = JSON.parse(store[KEY]!) as Raw;
    // a minute after it was written: a day later the day's tasks are rightly new ones
    beforeEach(() => {
      resetClock();
      vi.useFakeTimers({ toFake: ['Date'], now: was.at + 60_000 });
    });
    afterEach(() => void vi.useRealTimers());

    it('is one that version wrote: version 7 already, with a lab and a crate open on the bench', () => {
      expect(was.v).toBe(SAVE_V);
      expect(was.lab.box.out).toBeTruthy();
    });

    it('is whole here: every field it had, the lab with them', () => {
      const now = plain(parseSave(store[KEY]!)) as unknown as Raw;
      // the medals are a set, in this version's order; and there may be more rides to count the runs of
      expect([...now.ach].sort()).toEqual([...was.ach].sort());
      now.ach = was.ach;
      expect(now.prof.rode.slice(was.prof.rode.length).every((n) => n === 0)).toBe(true);
      now.prof.rode.length = was.prof.rode.length;
      for (const k of Object.keys(was)) expect([k, now[k]]).toEqual([k, was[k]]);
    });

    it('keeps the lab as it was once the departments are in, and the crate shows what it showed', async () => {
      const s = parseSave(store[KEY]!);
      await lab.preload(true);
      expect(lab.whole).toBe(true);
      await lab.enter(s, Date.now());
      const { owned: _, ...now } = plain(s.lab) as Raw['lab'];
      const { owned: __, ...had } = was.lab;
      expect(now).toEqual(had);
      expect(plain(bayOf(s).out)).toEqual(was.lab.box.out);
      expect(s.cash).toBe(was.cash);
    });

    it('has every door open that was open there', () => {
      const s = parseSave(store[KEY]!);
      expect(s.open).toEqual(expect.arrayContaining(was.open));
      const shut = Object.entries(WAS_AT).filter(([k, at]) => was.races >= at && !isOpen(s, k as Sys));
      expect(shut).toEqual([]);
    });

    it('is still there when the slot is broken off half way: the backup it kept', () => {
      const bak = store[`${KEY}_bak`]!;
      const c = chooseSave({ ok: true, data: store[KEY]!.slice(0, 200), backup: bak });
      expect(readSave(bak).ok).toBe(true);
      expect([c.restored, c.corrupt, c.save.uid]).toEqual([true, true, was.uid]);
      expect(plain(c.save.lab)).toEqual((JSON.parse(bak) as Raw).lab);
    });
  });
}
