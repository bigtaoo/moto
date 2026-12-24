// G11: the set charm of the gear store, hung on the player's ride once its chunk is in. A save without a gear
// store fetches nothing.

import { load } from '../lazy';
import type { Save } from '../meta';
import type { RiderView } from './rider';

export function hangCharm(view: { riders: RiderView[] }, save: Save): void {
  if (save.lab.gear)
    void load('charm', () => import('./lab/gearCharm'), { loud: false }).then((m) => m?.hang(view.riders[0], save));
}
