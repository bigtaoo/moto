// G19: the crash tower. Rules, page and the race's part load when they are wanted. `ready` opens the door.

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'tower',
  ready: false,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/towerPage'),
};
