// Fetches the rivals' chunk -- what each one wears (looks.ts) and what each one says (talk.ts), §3.3.108; the
// new weapons, the bosses' moves and the rides' knacks (gear.ts, §3.3.110) --
// and holds it once it is here. In the first-screen bundle, so it is kept to this.

import { load } from '../lazy';

type Rivals = {
  looks: typeof import('./looks');
  talk: typeof import('./talk');
  gear: typeof import('./gear');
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
  wait ??= load(
    'rivals',
    () => Promise.all([import('./looks'), import('./talk'), import('./gear'), import('./wardrobeModels')]),
    { loud: false },
  ).then((m) => {
    if (!m) return void (wait = null);
    const [looks, talk, gear, ward] = m;
    mod = { looks, talk, gear, ward };
    talk.gearText(); // the shop and the garage name the new weapons and knacks from it (§3.3.110)
  });
  return wait;
}
