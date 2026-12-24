// The archive: the dummy's level and what each new one gives (G04, docs/养成系统方案.md §5.1).

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'archive',
  ready: false,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/archivePage'),
  row: () => import('../../view/lab/archiveRow'),
};
