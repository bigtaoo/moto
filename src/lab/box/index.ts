// G05: the test crates. The rules (./rules.ts), the page and the results card's row load when they are wanted.

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'box',
  ready: true,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/boxPage'),
  row: () => import('../../view/lab/boxRow'),
};
