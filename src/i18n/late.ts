// S13: text that only lazy screens read -- the pit, the rebuild and its ceremony. The first screen's
// tables (src/i18n/en.ts and the language chunks) are at their budget, so these words come with the
// screens that use them: English in this chunk, each other language a small chunk of its own, fetched when
// one of those screens opens. Until it is in, the English reads.
// T17 (§3.3.142): English is a chunk of its own too. Bundled into this module it was downloaded by every
// player, who then fetched their own language on top; now each player fetches exactly one table. English
// starts loading the moment this module does, and every screen that reads these words waits for
// `loadLate()` (`withLate` below, or its own await) before it draws, so nobody sees a gap.

import { fill, getLang, type Lang } from '.';
import type { LateKey, LateTable } from './late/en.late';
import { load } from '../lazy';

export type { LateKey };

type Loader = () => Promise<{ LATE: LateTable }>;
const MORE: Record<Lang, Loader> = {
  en: () => import('./late/en.late'),
  zh: () => import('./late/zh.late'),
  de: () => import('./late/de.late'),
  fr: () => import('./late/fr.late'),
  es: () => import('./late/es.late'),
  it: () => import('./late/it.late'),
  pt: () => import('./late/pt.late'),
  pl: () => import('./late/pl.late'),
  ru: () => import('./late/ru.late'),
  ja: () => import('./late/ja.late'),
  ko: () => import('./late/ko.late'),
  vi: () => import('./late/vi.late'),
  tr: () => import('./late/tr.late'),
  th: () => import('./late/th.late'),
  id: () => import('./late/id.late'),
};

const TABLES: Partial<Record<Lang, LateTable>> = {};
/** Read when no table is in. §3.3.216: what a race says, in English, from the lab's chunk (./late/spare.ts); X02: the
 *  garage's labels (./late/bare.ts). */
export const spare: Partial<LateTable> = {};
const pending = new Map<Lang, Promise<void>>();

/** Fetch a language's late words (once); resolves when `tl` reads them. Offline: English, if it is in. */
export function loadLate(lang: Lang = getLang()): Promise<void> {
  if (TABLES[lang]) return Promise.resolve();
  let p = pending.get(lang);
  if (!p) {
    // T02: through src/lazy.ts, quiet: tried once more, then counted and reported, and English stays
    p = load(`late.${lang}`, MORE[lang], { loud: false }).then((t) => {
      if (t) TABLES[lang] = t.LATE;
      else {
        pending.delete(lang);
        if (lang !== 'en') return loadLate('en'); // §3.3.216: it stays only if it is here
      }
    });
    pending.set(lang, p);
  }
  return p;
}

/**
 * `imp`, resolved only once the current language's late words are in too: for a screen whose text is in the late
 * tables (since §3.3.118 the garage, the menu, the launch, the podium, the scenes, the daily page), so it never
 * draws in English first.
 */
export function withLate<T>(imp: () => Promise<T>): () => Promise<T> {
  return () => Promise.all([imp(), loadLate()]).then(([m]) => m);
}

/** Whether the current language's late words are in. */
export const lateReady = (): boolean => TABLES[getLang()] !== undefined;

void loadLate();

/** `t` for the late keys: the current language once loaded, English until then (empty before either). */
export function tl(key: LateKey, vars?: Record<string, string | number>): string {
  const lang = getLang();
  const table = TABLES[lang];
  if (!table) void loadLate(lang);
  const s = table?.[key] ?? TABLES.en?.[key] ?? spare[key] ?? '';
  return vars ? fill(s, vars) : s;
}
