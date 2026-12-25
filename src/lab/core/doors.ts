// G09: which departments' doors the player has been told about and been through. The lobby's part of the save.

import type { Save } from '../../meta';
import type { DeptId } from './dept';
import { count, hasPart, part } from './state';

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

/** P15: the newest version the "what's new" page tells of: `NEWS[0].n` in src/view/lab/newsList.ts (its test holds the
 *  two together). A version added there puts this up by one, and every career that has a lobby gets the dot. */
export const NEWS_N = 1;

/** The version of the news the player has read, 0 for none: a save from before there was a page, or a broken field. */
export const newsRead = (save: Save): number => (hasPart(save, 'lobby') ? (count(part(save, 'lobby').news) ?? 0) : 0);

/** Whether the news door wears its dot. Not before the lobby's part is made: which careers have it all to read is
 *  settled there (`first`, src/lab/lobby/rules.ts), and this may not make it (`seenOf`). */
export const newsWaits = (save: Save): boolean => hasPart(save, 'lobby') && newsRead(save) < NEWS_N;

/** All of it read. True: that is news to the save. */
export function readNews(save: Save): boolean {
  if (!newsWaits(save)) return false;
  part(save, 'lobby').news = NEWS_N;
  return true;
}
