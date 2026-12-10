import { describe, it, expect } from 'vitest';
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
  if (!keepUid) delete s.uid;
  // S13 (v2): fields the snapshot predates; a v0 save comes in never rebuilt, with nothing bought
  expect([s.reborn, s.pit]).toEqual([0, {}]);
  delete s.reborn;
  delete s.pit;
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

  it('tells a broken save from a missing one', () => {
    expect(readSave(null).ok).toBe(true);
    expect(readSave('').ok).toBe(true);
    expect(readSave('{"cash":12').ok).toBe(false);
    expect(readSave('[1,2]').ok).toBe(false);
    expect(readSave('"text"').ok).toBe(false);
    expect(readSave('{"cash":"junk"}')).toMatchObject({ ok: true, save: { cash: 0 } });
  });
});
