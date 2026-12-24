// The shared part: the player's block, power and the gap row (G03). It has
// a row and no rules, and only comes with another department's (src/lab/core/run.ts).

import type { Shell } from './dept';

export const shell: Shell = {
  id: 'core',
  row: () => import('../../view/lab/gapRow'),
};
