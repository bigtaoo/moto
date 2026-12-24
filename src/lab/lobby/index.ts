// G09: the lobby has no page of its own here -- it is the page behind the title's More button
// (src/view/lab/lobbyPage.ts), and the departments' pages are laid over it.

import type { Shell } from '../core/dept';

export const shell: Shell = {
  id: 'lobby',
  ready: true,
  rules: () => import('./rules'),
  row: () => import('../../view/lab/lobbyRow'),
  sign: () => import('../../view/lab/signPage'),
};
