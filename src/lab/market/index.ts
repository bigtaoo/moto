// The flea market: six stalls, new goods every day (G15, docs/养成系统方案.md §5.9).

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'market',
  ready: false,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/marketPage'),
};
