// G04: the dummy's level as the save has it, for the other departments: what it is, and the three things it
// opens elsewhere. Only reads, and makes no record where there is none.

import type { Save } from '../../meta';
import { count, isRec } from '../core/state';
import { GEAR_AT, POINTS_FROM, SLOT_AT, type Stand, standAt, totalTo } from './road';

/** Past ten thousand levels a save is broken, not played. */
const MOST = 12e6;

/** The archive's record: xp in all; the level is worked out from it. Broken, it is read back off the highest
 *  level paid, so that nobody climbs the same road, and is paid for it, twice. */
export function xpIn(save: Save): number {
  const a = save.lab.archive;
  if (!isRec(a)) return 0;
  return Math.min(MOST, count(a.xp) ?? totalTo(Math.min(9999, count(a.got) ?? 1)));
}
export const standOf = (save: Save): Stand => standAt(xpIn(save));
/** The dummy's level: 1 before the archive has a record. */
export const levelOf = (save: Save): number => standOf(save).lv;

/** Contracts that may run at a time (the sponsors, G08). */
export const contractSlots = (save: Save): number => (levelOf(save) >= SLOT_AT ? 4 : 3);
/** Room in the backpack over its own size (the armoury, G11). */
export const gearSlots = (save: Save): number => (levelOf(save) >= GEAR_AT ? 10 : 0);
/** Training points earned so far, spent or not (the training ground, G16). */
export const trainPoints = (save: Save): number => Math.max(0, levelOf(save) - POINTS_FROM + 1);
