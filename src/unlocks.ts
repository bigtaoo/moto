// What a cup race opened (S09): a system (T06: at most one a race, src/opens.ts) and new rides. The results
// screen shows each in a beat of its own, after the bill, instead of as one more line in it.

import { VEHICLES } from './sim/ladder';
import type { Save } from './meta';
import { rideState } from './garageRules';
import { openedBy, type Sys } from './opens';

export type News = { kind: 'sys'; sys: Sys } | { kind: 'ride'; v: number };

/** The rides the career has reached, bought or not. */
export const shelf = (save: Save): number[] => VEHICLES.map((_, i) => i).filter((i) => rideState(save, i) !== 'locked');

/** What this race opened: `save` is after it, `before` the shelf before it. A system an older save already
 *  had open (save v6 `open`) is not news. */
export function newsOf(save: Save, before: number[]): News[] {
  const out: News[] = [];
  const sys = openedBy(save.races);
  if (sys && !save.open.includes(sys)) out.push({ kind: 'sys', sys });
  for (const v of shelf(save)) if (!before.includes(v)) out.push({ kind: 'ride', v });
  return out;
}
