// G21: the bounty hunt. Rules, page and the race's part load when they are wanted. `ready` opens the door. It has no
// row on the results cards: a line pays on the hunt's own result, at the run that crosses it.

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'hunt',
  ready: false,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/huntPage'),
};
