// Fetches the scenery chunk (scenery.ts: the sky and the landmarks, S07) and holds it once it is here. In the
// first-screen bundle, so it is kept to this.

import { loadErrors } from '../loadErrors';
import type { Stage } from './stage';

type Scenery = typeof import('./scenery');
let mod: Scenery | null = null;

/** The scenery module, or null until it has loaded (or if it failed to). */
export const scenery = (): Scenery | null => mod;

/** Starts the fetch and puts the sky up when it lands; never rejects (a failure is counted and the game goes on). */
export function loadScenery(stage: Stage): Promise<void> {
  return import('./scenery').then(
    (m) => {
      mod = m;
      m.install(stage);
    },
    () => {
      loadErrors.n++;
    },
  );
}
