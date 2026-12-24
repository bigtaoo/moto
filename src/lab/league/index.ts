// G20: the dummy league. Rules, page, row and the race's part load when they are wanted. `ready` opens the door.

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'league',
  ready: false,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/leaguePage'),
  row: () => import('../../view/lab/leagueRow'),
};
