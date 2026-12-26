// What the progress track's cash scales by (T11, §3.3.134), for its page and its button (src/view/trackPage.ts,
// src/trackTake.ts). What the title gives is paid in src/backTake.ts since P05.

import { dayMult } from './rewards';
import * as L from './sim/ladder';
import type { Save } from './meta';

/** The day multiplier of the stage the career is on. */
export const liveMult = (save: Save): number => dayMult(L.stage(save.div, save.tier, save.endless).prize);
