import { describe, expect, it } from 'vitest';
import { CODES } from '.';
import { PAGE_WORDS } from './pageWords';

const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('pageWords', () => {
  it('has every language, each with the English keys and placeholders', () => {
    expect(Object.keys(PAGE_WORDS).sort()).toEqual([...CODES].sort());
    const en = PAGE_WORDS.en;
    for (const [code, table] of Object.entries(PAGE_WORDS)) {
      expect(Object.keys(table).sort(), code).toEqual(Object.keys(en).sort());
      for (const k of Object.keys(en) as (keyof typeof en)[]) {
        expect(table[k].trim().length, `${code}.${k}`).toBeGreaterThan(0);
        expect(holes(table[k]), `${code}.${k}`).toEqual(holes(en[k]));
      }
    }
  });
});
