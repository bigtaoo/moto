// G09: which departments' doors the player has been told about and been through. The lobby's part of the save.

import type { Save } from '../../meta';
import type { DeptId } from './dept';
import { hasPart, part } from './state';

export interface Doors {
  /** Announced on a results card (or open already when the lobby was built). */
  told: DeptId[];
  /** Opened at least once: no sign in front of it, no ring round its plate. */
  seen: DeptId[];
}

const list = (v: unknown): DeptId[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is DeptId => typeof x === 'string'))] : [];

/** The doors been through, read without making the lobby's part: its first pay hangs on that being missing. */
export const seenOf = (save: Save): readonly DeptId[] => (hasPart(save, 'lobby') ? doorsOf(save).seen : []);

/** Checked every time it is read: a field that came in broken is empty, and costs a sign shown twice. */
export function doorsOf(save: Save): Doors {
  const p = part(save, 'lobby');
  p.told = list(p.told);
  p.seen = list(p.seen);
  return p as unknown as Doors;
}
