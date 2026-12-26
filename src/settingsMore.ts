// The second settings page's changes (S11), kept and reported like the first page's (src/settings.ts),
// but in the page's own chunk: only view/moreOpts.ts imports this. It does not import src/settings.ts:
// a lazy chunk that did made rolldown split four shared chunks out of the entry, +1.2 kB on the first
// screen (3.3.107).

import { parseSave, storeSave, type Save } from './meta';
import * as funnel from './funnel';
import { keepPaid } from './paidGoods';
import { strikeBook } from './payBook';

/** Kept and reported, the same as src/settings.ts does it. */
function kept(save: Save, name: string, value: string | boolean): void {
  storeSave(save);
  funnel.event('settings_changed', { setting: name, value });
}

/** What a deleted save keeps: the player's settings, and the analytics' player id and session count (not progress);
 *  T01: and the races run ever (`played`), so this save stays ahead of a copy from before the wipe. */
const KEEP = [
  'uid',
  'sessions',
  'firstDay',
  'muted',
  'musicOff',
  'sfxOff',
  'hapticsOff',
  'quality',
  'lang',
  'calm',
  'musicVol',
  'sfxVol',
  'cb',
  'keys',
  'played',
] as const;

export const changeMore = {
  /** A volume, 0..1. */
  vol: (s: Save, which: 'music' | 'sfx', v: number): void => {
    s[which === 'music' ? 'musicVol' : 'sfxVol'] = v;
    kept(s, `${which}Vol`, String(v));
  },
  cb: (s: Save, on: boolean): void => {
    s.cb = on;
    kept(s, 'cb', on);
  },
  keys: (s: Save, n: number): void => {
    s.keys = n;
    kept(s, 'keys', String(n));
  },
  fullscreen: (s: Save, on: boolean): void => kept(s, 'fullscreen', on),
  /**
   * Every bit of progress gone: a fresh save, with KEEP carried over, is stored over it. T01: what the store
   * sold stays, goods included, and so do today's ad counts (`mon`); only a ride lent for the next race goes.
   * The cash of the packs goes too, for good (§3.3.241): the launch right after this strikes it from the receipt.
   */
  wipe: (s: Save): Save => {
    const fresh = parseSave(null) as unknown as Record<string, unknown>;
    for (const k of KEEP) fresh[k] = s[k];
    const f = fresh as unknown as Save;
    f.mon = { ...s.mon };
    delete f.mon.trial;
    strikeBook(f.mon);
    keepPaid(f);
    kept(f, 'wipe', true);
    return f;
  },
};
