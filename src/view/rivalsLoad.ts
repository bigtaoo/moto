// Fetches the rivals' chunk -- what each one wears (looks.ts) and what each one says (talk.ts), §3.3.108 --
// and holds it once it is here. In the first-screen bundle, so it is kept to this.

import { loadErrors } from '../loadErrors';

type Rivals = {
  looks: typeof import('./looks');
  talk: typeof import('./talk');
  /** S14: the new hats and the back items (wardrobeModels.ts). */
  ward: typeof import('./wardrobeModels');
};
let mod: Rivals | null = null;
let wait: Promise<void> | null = null;

/** The modules, or null until they have loaded (a race built before then has bare, quiet rivals). */
export const rivals = (): Rivals | null => {
  if (!mod && !wait) void loadRivals();
  return mod;
};

/** Starts the fetch; never rejects (a failure is counted, and tried again on the next race). */
export function loadRivals(): Promise<void> {
  wait ??= Promise.all([import('./looks'), import('./talk'), import('./wardrobeModels')]).then(
    ([looks, talk, ward]) => {
      mod = { looks, talk, ward };
    },
    () => {
      wait = null;
      loadErrors.n++;
    },
  );
  return wait;
}
