// §3.3.257: a second note of the rides, paints and hats that r65, the version before the lab, has no row for. Its
// readSave drops them from `garage`, `paint` and `hat`, and its first write makes that the save: a release taken
// back, or a page of it still open somewhere, and what was bought is gone. `lab` it does not know and keeps whole,
// so the note stands there, and what it says the player owns is given back when the lab next takes the save in.

import type { Save } from '../../meta';
import { LOOKS } from '../../meta';
import { VEHICLES } from '../../sim/ladder';
import { isRec } from './state';

/** The first number r65 has no row for, and the first this version has none for. */
const PAST = {
  garage: [6, VEHICLES.length],
  paint: [21, LOOKS.paint],
  hat: [20, LOOKS.hat],
} as const;
const KINDS = ['garage', 'paint', 'hat'] as const;

/** Make the note and the save say the same: each has whatever either had. True: the save has changed.
 *  This version never takes a ride or a look away (its rebirth keeps the garage), so more is always right. */
export function keepOwned(save: Save): boolean {
  const was = isRec(save.lab.owned) ? save.lab.owned : {};
  const note: Record<string, number[]> = {};
  let changed = false;
  for (const k of KINDS) {
    const [from, to] = PAST[k];
    const past = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= from && (v as number) < to;
    const list = was[k];
    const noted = new Set((Array.isArray(list) ? list : []).filter(past));
    const owned = save[k].owned;
    for (const i of noted)
      if (!owned.includes(i)) {
        owned.push(i);
        changed = true;
      }
    const all = owned.filter(past);
    if (all.some((i) => !noted.has(i))) changed = true;
    if (all.length) note[k] = all;
  }
  if (changed) save.lab.owned = note;
  return changed;
}
