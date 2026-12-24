// G01: the crash lab's words. One table a department a language, src/i18n/lab/<dept>/<lang>.<dept>.ts, each a
// chunk of its own: about 900 keys are coming, and one file a language would be past what a lazy chunk may
// weigh (docs/养成系统方案.md §8.2). A department's page and row are drawn once its table and the shared one
// (`core`) are in, so nobody sees English first; a table that did not come reads as English if that is in.
//
// Adding a department's words touches no shared file: put the fifteen tables in its directory, each
// exporting `WORDS`, and take a reader for the keys:
//
//   import type { BoxKey } from '../../i18n/lab/box/en.box';
//   const w = wordsOf<BoxKey>('box');   w('open'), w('left', { n: 3 })

import { fill, getLang, type Lang } from '.';
import { load } from '../lazy';
import type { DeptId } from '../lab/core/dept';
import type { CoreKey } from './lab/core/en.core';

type Table = Readonly<Record<string, string>>;

const FILES = import.meta.glob<Table>('./lab/*/*.ts', { import: 'WORDS' });
const tables = new Map<string, Table>();
const file = (id: DeptId, lang: Lang): string => `./lab/${id}/${lang}.${id}.ts`;

/** Fetch a department's words in the player's language (once). Resolves when `wordsOf` reads them, or when
 *  they did not come; at once for a department without any. */
export async function loadWords(id: DeptId, lang: Lang = getLang()): Promise<void> {
  const at = file(id, lang);
  if (tables.has(at)) return;
  const got = FILES[at] ? await load(`lab.${lang}.${id}`, FILES[at], { loud: false }) : null;
  if (got) tables.set(at, got);
  else if (lang !== 'en') await loadWords(id, 'en');
}

/** A reader for one department's words: the current language's, English's, or empty before either is in. */
export const wordsOf =
  <K extends string>(id: DeptId) =>
  (key: K, vars?: Record<string, string | number>): string => {
    const s = tables.get(file(id, getLang()))?.[key] ?? tables.get(file(id, 'en'))?.[key] ?? '';
    return vars ? fill(s, vars) : s;
  };

/** The words every department shares: the materials, power, the classes. */
export const coreWord = wordsOf<CoreKey>('core');

const CLASS = ['D', 'C', 'B', 'A', 'S', 'SS'] as const;
/** A licence class by its number, as a sign says it: "Class B", "Legend". */
export const className = (cls: number): string =>
  CLASS[cls] ? coreWord('class', { c: CLASS[cls] }) : coreWord('legend');

/** Several things said in one line, set apart as the language does it (§3.3.210): full width in Chinese and Japanese. */
export const listed = (items: readonly string[]): string =>
  items.join(({ zh: '，', ja: '、' } as Partial<Record<Lang, string>>)[getLang()] ?? ', ');
