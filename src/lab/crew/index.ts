// The crew: old rivals under contract, one to ride along and two in support (G13, docs/养成系统方案.md §5.7).

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'crew',
  ready: false,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/crewPage'),
  row: () => import('../../view/lab/crewRow'),
};
