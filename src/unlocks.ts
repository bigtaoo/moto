// What a cup race opened (S09): the garage's tabs, the security shift and new rides. The results screen
// shows each in a beat of its own, after the bill, instead of as one more line in it.

import { VEHICLES } from './sim/ladder';
import { CHASE } from './sim/config';
import type { Save } from './meta';
import { rideState } from './garageRules';

/** From which race the garage shows its rides, its looks and the pit (S13; the upgrades are there from the start). */
export const TAB_AT = { rides: 2, looks: 3, pit: 6 };

export type News = { kind: 'rides' } | { kind: 'looks' } | { kind: 'shift' } | { kind: 'ride'; v: number };

/** The rides the career has reached, bought or not. */
export const shelf = (save: Save): number[] => VEHICLES.map((_, i) => i).filter((i) => rideState(save, i) !== 'locked');

/** What this race opened: `save` is after it, `before` the shelf before it. */
export function newsOf(save: Save, before: number[]): News[] {
  const out: News[] = [];
  const n = save.races;
  if (n === TAB_AT.rides) out.push({ kind: 'rides' });
  if (n === TAB_AT.looks) out.push({ kind: 'looks' });
  if (n === CHASE.unlock) out.push({ kind: 'shift' });
  for (const v of shelf(save)) if (!before.includes(v)) out.push({ kind: 'ride', v });
  return out;
}
