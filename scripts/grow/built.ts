// G01: what the growth model may count on: the departments whose shell says `ready` (src/lab/core/registry.ts), by
// directory name, and the content that is in the game with them (§3.3.203: the rides, the plating and the roads are
// all built). `core` is what the departments share, not one of them.

import { SHELLS } from '../../src/lab/core/registry';
import { CONTENT } from './depts';

export const BUILT: readonly string[] = [
  ...SHELLS.filter((s) => s.ready && s.id !== 'core').map((s) => s.id),
  ...CONTENT,
];
