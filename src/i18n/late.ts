// S13: text that only lazy screens read -- the pit, the rebuild and its ceremony. The first screen's
// tables (src/i18n/en.ts and the language chunks) are at their budget, so these words come with the
// screens that use them: English in this chunk, each other language a small chunk of its own, fetched when
// one of those screens opens. Until it is in, the English reads.

import { getLang, num, type Lang } from '.';
import { LATE_EN, type LateKey, type LateTable } from './late/en.late';
import { load } from '../lazy';

export type { LateKey };

type Loader = () => Promise<LateTable>;
const MORE: Record<Exclude<Lang, 'en'>, Loader> = {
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

const TABLES: Partial<Record<Lang, LateTable>> = { en: LATE_EN };
const pending = new Map<Lang, Promise<void>>();

/** Fetch the current language's late words (once); resolves when `tl` reads them. Offline: English stays. */
export function loadLate(lang: Lang = getLang()): Promise<void> {
  if (TABLES[lang] || lang === 'en') return Promise.resolve();
  let p = pending.get(lang);
  if (!p) {
    // T02: through src/lazy.ts, quiet: tried once more, then counted and reported, and English stays
    p = load(`late.${lang}`, MORE[lang], { loud: false }).then((t) => {
      if (t) TABLES[lang] = t;
      else pending.delete(lang);
    });
    pending.set(lang, p);
  }
  return p;
}

/** Whether the current language's late words are in (or English, which always is). */
export const lateReady = (): boolean => TABLES[getLang()] !== undefined;

/** `t` for the late keys: the current language once loaded, English until then. */
export function tl(key: LateKey, vars?: Record<string, string | number>): string {
  const lang = getLang();
  const table = TABLES[lang];
  if (!table) void loadLate(lang);
  const s = table?.[key] ?? LATE_EN[key];
  return vars
    ? s.replace(/\{(\w+)\}/g, (m, k: string) =>
        k in vars ? (typeof vars[k] === 'number' ? num(vars[k] as number) : String(vars[k])) : m,
      )
    : s;
}
