// The trophy hall (G14, §3.3.193): mastery of the rides and weapons, a cup's medals, the feats and the shelf.

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'trophy',
  ready: false,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/trophyPage'),
  row: () => import('../../view/lab/trophyRow'),
  strip: () => import('../../view/lab/trophyStrip').then((m) => m.ready()),
};
