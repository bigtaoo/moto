// The shared part: the player's block, power and the gap row (G03). It has
// a row and no rules, and stays quiet while no other department is built (src/lab/core/run.ts).

import type { Shell } from './dept';

export const shell: Shell = {
  id: 'core',
  ready: true,
  row: () => import('../../view/lab/gapRow'),
};
