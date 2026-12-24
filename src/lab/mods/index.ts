// The mod bay: stars for rides and weapons (G06; the crew's come with G12, plating with G22).

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'mods',
  ready: true,
  rules: () => import('./rules'),
  page: () => import('../../view/lab/modsPage'),
};
