// P11: the About page's tables against English, as late.test.ts holds the late ones.
import { afterEach, describe, expect, it } from 'vitest';
import { CODES, setLang } from '.';
import { loadAbout, ta } from './about';
import { ABOUT as EN, type AboutKey, type AboutTable } from './about/en.about';

const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const tables = import.meta.glob<{ ABOUT: AboutTable }>('./about/*.about.ts', { eager: true });
const keys = Object.keys(EN) as AboutKey[];

describe("the About page's words", () => {
  afterEach(() => setLang('en'));

  it('are there in every language', () => {
    expect(Object.keys(tables).sort()).toEqual(CODES.map((c) => `./about/${c}.about.ts`).sort());
  });

  for (const [path, { ABOUT }] of Object.entries(tables))
    it(`${path}: every key, the same placeholders, nothing empty, no markup`, () => {
      expect(Object.keys(ABOUT).sort()).toEqual([...keys].sort());
      for (const k of keys) {
        expect(ABOUT[k].trim(), k).not.toBe('');
        expect(holes(ABOUT[k]), k).toEqual(holes(EN[k]));
        expect(ABOUT[k], k).not.toMatch(/[<>&]/);
      }
    });

  it('are read once they are in, with what goes into them', async () => {
    setLang('de');
    await loadAbout();
    expect(ta('about')).toBe('Über das Spiel');
    expect(ta('fbLink', { what: 'X' })).toContain('X');
  });
});
