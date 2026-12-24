// The licence office: seven classes and their exams (G10, src/lab/core/dept.ts).

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'licence',
  ready: false,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/licencePage'),
  row: () => import('../../view/lab/licenceRow'),
};
