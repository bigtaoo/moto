// G01: which departments the growth model may count on: the ones whose shell says `ready`
// (src/lab/core/registry.ts), by directory name. scripts/grow-sim.ts reads this, so a department joins the
// books the moment its card is done and not a day before. `core` is what they share, not one of them.

import { SHELLS } from '../../src/lab/core/registry';
import type { DeptId } from '../../src/lab/core/dept';

export const BUILT: readonly DeptId[] = SHELLS.filter((s) => s.ready && s.id !== 'core').map((s) => s.id);
