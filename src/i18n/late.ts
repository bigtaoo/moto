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

type Loader = () => Promise<LateTable>;
const MORE: Record<Lang, Loader> = {
  en: () => import('./late/en.late').then((m) => m.LATE_EN),
  zh: () => import('./late/zh.late').then((m) => m.LATE),
  de: () => import('./late/de.late').then((m) => m.LATE),
  fr: () => import('./late/fr.late').then((m) => m.LATE),
  es: () => import('./late/es.late').then((m) => m.LATE),
  it: () => import('./late/it.late').then((m) => m.LATE),
  pt: () => import('./late/pt.late').then((m) => m.LATE),
  pl: () => import('./late/pl.late').then((m) => m.LATE),
  ru: () => import('./late/ru.late').then((m) => m.LATE),
  ja: () => import('./late/ja.late').then((m) => m.LATE),
  ko: () => import('./late/ko.late').then((m) => m.LATE),
  vi: () => import('./late/vi.late').then((m) => m.LATE),
  tr: () => import('./late/tr.late').then((m) => m.LATE),
  th: () => import('./late/th.late').then((m) => m.LATE),
  id: () => import('./late/id.late').then((m) => m.LATE),
};

const TABLES: Partial<Record<Lang, LateTable>> = {};
/** §3.3.216: what a race says, in English, from the lab's chunk (./late/spare.ts): read when no table is in. */
export const spare: Partial<LateTable> = {};
const pending = new Map<Lang, Promise<void>>();

/** Fetch a language's late words (once); resolves when `tl` reads them. Offline: English, if it is in. */
export function loadLate(lang: Lang = getLang()): Promise<void> {
  if (TABLES[lang]) return Promise.resolve();
  let p = pending.get(lang);
  if (!p) {
    // T02: through src/lazy.ts, quiet: tried once more, then counted and reported, and English stays
    p = load(`late.${lang}`, MORE[lang], { loud: false }).then((t) => {
      if (t) TABLES[lang] = t;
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
