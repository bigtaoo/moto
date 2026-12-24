// §3.3.213: how long a week still runs, as the four pages that ride by the week say it.

import { tl } from '../../i18n/late';
import { weekEnd } from '../../weekly';

/** "Ends in 2 d 5 h", in whole hours that are still left; never below nothing. */
export function weekEnds(week: number, now: number): string {
  const hours = Math.max(0, Math.floor((weekEnd(week) - now) / 3_600_000));
  return tl('wkEnds', { d: Math.floor(hours / 24), h: hours % 24 });
}
