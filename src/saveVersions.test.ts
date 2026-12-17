import { describe, it, expect } from 'vitest';
import { keptAt } from './opens';
import { parseSave, readSave } from './meta';
import { migrate, SAVE_V } from './saveVersions';
// Five v0 saves and what the reader made of them before S01, when it still guessed a save's age from its
// shape (captured from the old parseSave on 2026-12-08). The version table must give the same saves.
import v0 from './saveVersions.v0.json';

/** The fields that depend on today or on chance, which the snapshot left out. */
function comparable(raw: unknown, keepUid: boolean): Record<string, unknown> {
  const s = { ...(parseSave(JSON.stringify(raw)) as unknown as Record<string, unknown>) };
  delete s.daily;
  delete s.drace;
  delete s.streak;
  delete s.v;
  // S11's fields came after the snapshot (their own test is below)
  for (const k of ['musicVol', 'sfxVol', 'cb', 'keys', 'prof']) delete s[k];
  if (!keepUid) delete s.uid;
  // S13 (v2): fields the snapshot predates; a v0 save comes in never rebuilt, with nothing bought
  expect([s.reborn, s.pit]).toEqual([0, {}]);
  delete s.reborn;
  delete s.pit;
  // S14 (v3 -> v4): no back item, nothing collected
  expect([s.back, s.col]).toEqual([{ cur: 0, owned: [0] }, {}]);
  delete s.back;
  delete s.col;
  // S16 (still v4, an added field): nothing bought, no ads watched off the race
  expect(s.mon).toEqual({});
  delete s.mon;
  // T01 (v4 -> v5): every race run counts as played; when it was written is not known
  expect([s.played, s.at]).toEqual([s.races, 0]);
  delete s.played;
  delete s.at;
  // T05 (still v5, an added field): no latest day seen yet (src/clock.ts)
  expect(s.clock).toBe(0);
  delete s.clock;
  // T06 (v5 -> v6): the systems the old unlock table had already opened stay open (src/opens.ts)
  expect(s.open).toEqual(keptAt(s.races as number));
  delete s.open;
  // T11 (still v6, an added field): no track, event or welcome back yet (src/live.ts)
  expect(s.live).toEqual({});
  delete s.live;
  // S19 (still v6, an added field): no gift waiting, no races counted today (src/tomorrow.ts)
  expect(s.tmr).toEqual({ g: 0, gc: 0, d: 0, n: 0 });
  delete s.tmr;
  return s;
}

describe('save versions', () => {
  for (const [name, fx] of Object.entries(v0.fx)) {
    it(`reads the v0 save "${name}" as the old reader did`, () => {
      const expected = (v0.out as Record<string, Record<string, unknown>>)[name];
      expect(comparable(fx, 'uid' in expected)).toEqual(expected);
    });
  }

  it('stamps a migrated save with the current version, and a fresh one too', () => {
    expect(parseSave(JSON.stringify(v0.fx.midCareer)).v).toBe(SAVE_V);
    expect(parseSave(null).v).toBe(SAVE_V);
  });

  it('runs the steps once: a v1 save is not refunded or re-guessed a second time', () => {
    const once = parseSave(JSON.stringify(v0.fx.before342));
    const twice = parseSave(JSON.stringify(once));
    expect(twice.cash).toBe(once.cash);
    expect(twice.cup).toEqual(once.cup);
  });

  it('keeps a mid-career v1 cup at full length even with no race on the counter', () => {
    // the 3.3.60 guess would have shortened this one; a versioned save says what it is
    const s = parseSave(null);
    s.cup = { race: 0, pts: s.cup.pts };
    expect(parseSave(JSON.stringify(s)).cup.of).toBeUndefined();
  });

  it('leaves a save from a newer build at its own version', () => {
    expect(migrate({ v: SAVE_V + 3, cash: 5 }).v).toBe(SAVE_V + 3);
    expect(parseSave(JSON.stringify({ v: SAVE_V + 3, cash: 5 })).v).toBe(SAVE_V + 3);
  });

  it('keeps the achievements a v0 save won under their pre-3.3.35 names', () => {
    expect(parseSave(JSON.stringify({ ach: ['kos25', 'kos1000', 'firstKo'] })).ach.sort()).toEqual([
      'firstKo',
      'koLife',
      'koRace',
    ]);
  });

  it('v1 -> v2 puts the races already run on the ride in the garage', () => {
    const s = parseSave(JSON.stringify({ v: 1, races: 12, garage: { cur: 2, owned: [0, 2] } }));
    expect(s.v).toBe(SAVE_V);
    expect(s.prof.rode[2]).toBe(12);
    expect(s.prof.rode.reduce((a, b) => a + b, 0)).toBe(12);
    expect(s.prof.chain).toBe(0);
    expect(s.musicVol).toBe(1);
    expect(s.keys).toBe(0);
    // run once: a v2 save keeps what it counted
    s.prof.rode[0] = 3;
    expect(parseSave(JSON.stringify(s)).prof.rode[0]).toBe(3);
    // and a v0 save goes through both steps
    expect(parseSave(JSON.stringify({ races: 4 })).prof.rode[0]).toBe(4);
  });

  it('v3 -> v4 adds the back items and the collection, and keeps everything else as it was', () => {
    const v3 = {
      v: 3,
      cash: 1234,
      races: 40,
      reborn: 1,
      pit: { deal: 'kos' },
      paint: { cur: 6, owned: [0, 1, 6] },
      hat: { cur: 5, owned: [0, 2, 5] },
      ach: ['debut', 'win'],
    };
    const raw = migrate(JSON.parse(JSON.stringify(v3)));
    expect(raw.v).toBe(SAVE_V);
    expect(raw.back).toEqual({ cur: 0, owned: [0] });
    expect(raw.col).toEqual({});
    for (const k of Object.keys(v3).filter((k) => k !== 'v'))
      expect(raw[k]).toEqual((v3 as Record<string, unknown>)[k]);
    const s = parseSave(JSON.stringify(v3));
    expect([s.cash, s.races, s.reborn, s.paint.cur, s.hat.cur, s.ach]).toEqual([1234, 40, 1, 6, 5, ['debut', 'win']]);
    expect(s.back).toEqual({ cur: 0, owned: [0] });
    // what S14 adds is kept on the round trip: a hat past the first screen's list, a back item, the collection
    s.hat = { cur: 14, owned: [0, 14] };
    s.paint = { cur: 12, owned: [0, 12] };
    s.back = { cur: 4, owned: [0, 4] };
    s.col = { wk: { week: 2900, prog: [1, 2, 3, 4, 5, 6], prize: false } };
    const again = parseSave(JSON.stringify(s));
    expect([again.hat, again.paint, again.back, again.col]).toEqual([s.hat, s.paint, s.back, s.col]);
    // run once: a v4 save is not reset
    expect(migrate({ v: 4, back: { cur: 2, owned: [0, 2] } }).back).toEqual({ cur: 2, owned: [0, 2] });
    // a junk collection is dropped, not thrown on
    expect(parseSave(JSON.stringify({ v: 4, col: [1, 2] })).col).toEqual({});
  });

  it('S16 keeps what was bought and the day ad count on the round trip (it came with no version bump)', () => {
    const s = parseSave(JSON.stringify({ v: 4 }));
    expect(s.mon).toEqual({});
    s.mon = { noAds: true, starter: true, ads: { day: 20800, n: { free_tune: 1 } }, trial: 2 };
    const again = parseSave(JSON.stringify(s));
    expect(again.v).toBe(SAVE_V);
    expect(again.mon).toEqual(s.mon);
    expect(parseSave(JSON.stringify({ v: 4, mon: 'junk' })).mon).toEqual({});
  });

  it('v4 -> v5 (T01) counts the races already run as played, and leaves the write time at 0', () => {
    const raw = migrate({ v: 4, races: 37, cash: 5 });
    expect([raw.v, raw.played, raw.at, raw.cash]).toEqual([SAVE_V, 37, 0, 5]);
    expect(parseSave(JSON.stringify({ v: 4, races: 37 })).played).toBe(37);
    // a v0 save goes through every step
    const old = parseSave(JSON.stringify({ cash: 10, races: 5 }));
    expect([old.v, old.played]).toEqual([SAVE_V, 5]);
    // run once: a v5 save keeps its own count (a wipe kept it past `races`)
    expect(parseSave(JSON.stringify({ v: 5, races: 2, played: 30, at: 99 }))).toMatchObject({ played: 30, at: 99 });
  });

  it('tells a broken save from a missing one', () => {
    expect(readSave(null).ok).toBe(true);
    expect(readSave('').ok).toBe(true);
    expect(readSave('{"cash":12').ok).toBe(false);
    expect(readSave('[1,2]').ok).toBe(false);
    expect(readSave('"text"').ok).toBe(false);
    expect(readSave('{"cash":"junk"}')).toMatchObject({ ok: true, save: { cash: 0 } });
  });
});
