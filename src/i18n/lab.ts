// G01: the crash lab's words. One table a department a language, src/i18n/lab/<dept>/<lang>.<dept>.ts, and one
// chunk a language with all of them (§3.3.216, vite.config.ts): as a chunk each they were seventeen requests to the
// lobby, and together they weigh what one screen may. A page and a row are drawn once they are in, so nobody sees
// English first; a language that did not come reads as English.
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

/** Each language's words on their way: whoever asks meanwhile waits for the same request. */
const coming = new Map<Lang, Promise<unknown>>();

const fetchLang = async (lang: Lang): Promise<void> => {
  const paths = Object.keys(FILES).filter((p) => p.includes(`/${lang}.`));
  const all = () => Promise.all(paths.map((p) => FILES[p]()));
  const got = await load(`lab.${lang}`, all, { loud: false });
  coming.delete(lang);
  if (got) for (const [i, p] of paths.entries()) tables.set(p, got[i]);
  else if (lang !== 'en') await loadWords('core', 'en');
};

/** Fetch the lab's words in the player's language (once), every department's; `id` is whose are wanted. Resolves
 *  when `wordsOf` reads them, or when they did not come; at once for a department without any. */
export async function loadWords(id: DeptId, lang: Lang = getLang()): Promise<void> {
  const at = file(id, lang);
  if (tables.has(at) || !FILES[at]) return;
  const p = coming.get(lang) ?? fetchLang(lang);
  coming.set(lang, p);
  await p;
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
