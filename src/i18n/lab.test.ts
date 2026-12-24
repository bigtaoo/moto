// G01: the crash lab's words (src/i18n/lab/<dept>/), every department's the same way as the late tables
// (late.test.ts): every key in all fifteen languages, the same placeholders, nothing empty.
import { afterEach, describe, expect, it } from 'vitest';
import { CODES, setLang } from '.';
import { SHELLS } from '../lab/core/registry';
import { className, coreWord, loadWords, wordsOf } from './lab';

const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const files = import.meta.glob<Record<string, string>>('./lab/*/*.ts', { import: 'WORDS', eager: true });
const groups = [...new Set(Object.keys(files).map((p) => p.split('/')[2]))];

describe('the lab’s words', () => {
  it('are in directories named as the departments’ are', () => {
    expect(groups).toContain('core');
    const ids: string[] = SHELLS.map((s) => s.id);
    expect(groups.filter((g) => !ids.includes(g))).toEqual([]);
  });

  for (const g of groups)
    it(`${g}: every key in every language, the same placeholders, nothing empty`, () => {
      const en = files[`./lab/${g}/en.${g}.ts`];
      const names = Object.keys(files).filter((p) => p.startsWith(`./lab/${g}/`));
      expect(names.sort()).toEqual(CODES.map((c) => `./lab/${g}/${c}.${g}.ts`).sort());
      for (const p of names) {
        expect(Object.keys(files[p]).sort(), p).toEqual(Object.keys(en).sort());
        for (const [k, s] of Object.entries(files[p])) {
          expect(s.trim(), `${p} ${k}`).not.toBe('');
          expect(holes(s), `${p} ${k}`).toEqual(holes(en[k]));
        }
      }
    });
});

// G09: the lobby has every department's name, and each built one its own sign (src/view/lab/signPage.ts)
describe('the lobby’s words', () => {
  it('name every department, and each one with a page says on its sign what it is and where to start', () => {
    for (const s of SHELLS) {
      if (s.id === 'core' || s.id === 'lobby') continue;
      expect(files['./lab/lobby/en.lobby.ts'][s.id], s.id).toBeTruthy();
      if (!s.ready || !s.page) continue;
      expect(files[`./lab/${s.id}/en.${s.id}.ts`], s.id).toMatchObject({
        what: expect.any(String),
        first: expect.any(String),
      });
    }
  });
});

describe('reading them', () => {
  afterEach(() => setLang('en'));

  it('reads the player’s language, English until it is in, and nothing before either is', async () => {
    setLang('zh');
    expect(coreWord('data')).toBe('');
    await loadWords('core', 'en');
    expect(coreWord('data')).toBe(files['./lab/core/en.core.ts'].data);
    await loadWords('core');
    expect(coreWord('data')).toBe(files['./lab/core/zh.core.ts'].data);
    expect([className(2), className(6)]).toEqual([
      files['./lab/core/zh.core.ts'].class.replace('{c}', 'B'),
      files['./lab/core/zh.core.ts'].legend,
    ]);
  });

  it('has nothing to fetch for a department without words', async () => {
    await loadWords('hunt');
    expect(wordsOf<'x'>('hunt')('x')).toBe('');
  });
});
