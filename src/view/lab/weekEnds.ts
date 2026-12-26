// §3.3.213: how long a week still runs, as the pages that go by the week say it.

import { holding } from '../../clock';
import { tl } from '../../i18n/late';
import { weekEnd } from '../../weekly';

/** "Ends in 2 d 5 h", in whole hours that are still left; never below nothing. Empty while the clock is held
 *  (src/clock.ts, §3.3.246): the page is then in a week gone by, and what is left of that one is no news. */
export function weekEnds(week: number, now: number): string {
  if (holding()) return '';
  const hours = Math.max(0, Math.floor((weekEnd(week) - now) / 3_600_000));
  return tl('wkEnds', { d: Math.floor(hours / 24), h: hours % 24 });
}
