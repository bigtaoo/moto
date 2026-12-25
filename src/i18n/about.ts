// P11: the words of the About page and of the pages behind it, a small chunk a language. The late tables
// (./late/) are at the 500 lines a file may have, and nobody on the way to a race needs these.

import { fill, getLang, type Lang } from '.';
import { load } from '../lazy';
import type { AboutKey, AboutTable } from './about/en.about';

const files = import.meta.glob<{ ABOUT: AboutTable }>('./about/*.about.ts');
const tables: Partial<Record<Lang, AboutTable>> = {};

/** Fetch the words of the language now spoken (once), or English if they do not come. Never rejects. */
export async function loadAbout(lang: Lang = getLang()): Promise<void> {
  if (tables[lang]) return;
  const m = await load(`about.${lang}`, files[`./about/${lang}.about.ts`], { loud: false });
  if (m) tables[lang] = m.ABOUT;
  else if (lang !== 'en') await loadAbout('en');
}

/** A word of these pages. With no table in at all (offline) it is the key: better than an empty button. */
export const ta = (k: AboutKey, vals: Record<string, string | number> = {}): string =>
  fill((tables[getLang()] ?? tables.en)?.[k] ?? k, vals);
