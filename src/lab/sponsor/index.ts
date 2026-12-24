// The sponsors: the money that comes in while the game is shut, and their contracts (G08, docs/养成系统方案.md §5.5).

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'sponsor',
  ready: true,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/sponsorPage'),
  row: () => import('../../view/lab/sponsorRow'),
  // the lobby does not fetch the departments' words, so the strip brings its own
  strip: () => import('../../view/lab/sponsorStrip').then((m) => m.ready()),
};
