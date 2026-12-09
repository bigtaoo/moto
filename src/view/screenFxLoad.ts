// Fetches the screen-effects chunk (screenFx.ts: speed lines, the vignette, the hit flash and the wheel marks,
// S10) and holds it once it is here. In the first-screen bundle, so it is kept to this.

import { loadErrors } from '../loadErrors';

type ScreenFx = typeof import('./screenFx');
let mod: ScreenFx | null = null;
/** The fetch on its way, if one is. */
let wait: Promise<void> | null = null;

/**
 * The module, or null until it has loaded. A fetch that failed is tried again here, so a race built now goes
 * without and the next one has it (as sceneryLoad.ts does for the sky).
 */
export const screenFx = (): ScreenFx | null => {
  if (!mod && !wait) void loadScreenFx();
  return mod;
};

/** Starts the fetch; never rejects (a failure is counted and the game goes on). */
export function loadScreenFx(): Promise<void> {
  wait ??= import('./screenFx').then(
    (m) => {
      mod = m;
    },
    () => {
      wait = null;
      loadErrors.n++;
    },
  );
  return wait;
}
