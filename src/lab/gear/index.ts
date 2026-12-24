// G11: the gear store. The rules (./rules.ts) and the page load when they are wanted. It opens with the first place
// gear comes from, the rally (G12): `ready` goes true there.

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'gear',
  ready: false,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/gearPage'),
};
