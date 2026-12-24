// Research: crash data into numbers (G07, src/lab/core/dept.ts).

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'research',
  ready: true,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/researchPage'),
  row: () => import('../../view/lab/researchRow'),
};
