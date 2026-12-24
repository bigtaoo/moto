// G16: the training ground. The rules (./rules.ts), the page and the row load when they are wanted.

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'train',
  ready: false,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/trainPage'),
  row: () => import('../../view/lab/trainRow'),
};
