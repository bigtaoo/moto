// §3.3.264: for the tests that need every department's rules. `lab.preload` gives up on them after eight seconds
// (src/lazy.ts `LATE`), as a race must; on a machine with other work the modules behind them can take longer than that
// to be read, and the test went on with a lab that had none. This waits for the modules themselves: then the preload has
// nothing left to wait for. One that cannot be loaded fails here, with its own error.

import { SHELLS } from './core/registry';
import { lab } from './core/run';

export async function allRules(): Promise<void> {
  await Promise.all(SHELLS.map((s) => s.rules?.()));
  await lab.preload(true);
}
