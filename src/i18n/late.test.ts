// S13: the late tables (src/i18n/late/) against English, the way i18n.test.ts holds the first screen's:
// every key in every language, the same placeholders, no empty strings. And `tl` itself: English until a
// language is in, then that language.
import { afterEach, describe, expect, it } from 'vitest';
import { CODES, setLang } from '.';
import { LATE_EN, type LateKey, type LateTable } from './late/en.late';
import { loadLate, lateReady, tl } from './late';

const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const tables = import.meta.glob<{ LATE: LateTable }>('./late/*.late.ts', { eager: true });
const keys = Object.keys(LATE_EN) as LateKey[];

describe('late tables', () => {
  it('has one table for every language but English', () => {
    const langs = Object.keys(tables)
      .map((p) => p.replace(/^.*\/(\w+)\.late\.ts$/, '$1'))
      .filter((l) => l !== 'en')
      .sort();
    expect(langs).toEqual(CODES.filter((c) => c !== 'en').sort());
  });

  for (const [path, mod] of Object.entries(tables)) {
    if (path.endsWith('/en.late.ts')) continue;
    it(`${path}: every key, the same placeholders, nothing empty`, () => {
      expect(Object.keys(mod.LATE).sort()).toEqual([...keys].sort());
      for (const k of keys) {
        const s = mod.LATE[k];
        expect(s.trim(), k).not.toBe('');
        expect(holes(s), k).toEqual(holes(LATE_EN[k]));
      }
    });
  }
});

describe('tl', () => {
  afterEach(() => setLang('en'));

  it('fills placeholders and reads English by default', async () => {
    setLang('en');
    await loadLate('en'); // T17: English is a chunk of its own too
    expect(tl('rbBadge', { n: 2 })).toContain('2');
    expect(lateReady()).toBe(true);
  });

  it('falls back to English until the language is loaded, then reads it', async () => {
    setLang('de');
    await loadLate('de');
    expect(lateReady()).toBe(true);
    expect(tl('pitTab')).toBe((tables['./late/de.late.ts'] as { LATE: LateTable }).LATE.pitTab);
  });
});
