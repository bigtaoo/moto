// §3.3.217: why a button that costs cash is dead, on the button itself.

import '../../style.labpage.css';
import { money } from '../../i18n';
import { coreWord } from '../../i18n/lab';
import type { Save } from '../../meta';

/** "$300 short", under the price; nothing when there is enough. */
export const short = (save: Save, cash: number): string =>
  save.cash < cash ? `<small class="labshort">${coreWord('gapShort', { n: money(cash - save.cash) })}</small>` : '';
