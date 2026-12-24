// G20: the league's part of the save. Every field is checked each time it is read, and one that came in broken
// costs itself only. The dummies are not in here: the week and the group make them (./field.ts).

import type { Save } from '../../meta';
import { count, isRec, part } from '../core/state';
import { FIELD, KEEP, moveOf, TOP_GROUP } from './table';

/** A week that is over, for its card. */
export interface Last {
  w: number;
  g: number;
  place: number;
  pts: number;
  /** A group up, a group down, or neither. */
  move: -1 | 0 | 1;
  /** The gear it gave, packed (src/lab/gear/piece.ts). */
  gear: number[];
  /** The group's own paint came with it. */
  paint: boolean;
  seen: boolean;
}

export interface League {
  /** The week it stands in (src/weekly.ts `weekOf`), and the group. */
  w: number;
  g: number;
  /** The week's best races, the best first, and how many there were in all. */
  top: number[];
  n: number;
  last: Last | null;
  /** The weeks that have been paid: none of them pays again, wherever the clock goes. */
  paid: number[];
}

/** Two years of weeks. */
const PAID = 104;

const within = (v: unknown, max: number): number | null => {
  const n = count(v);
  return n !== null && n <= max ? n : null;
};
const counts = (v: unknown): number[] => (Array.isArray(v) ? v : []).map(count).filter((n): n is number => n !== null);

function lastOf(v: unknown): Last | null {
  if (!isRec(v)) return null;
  const [w, g, place, pts] = [count(v.w), within(v.g, TOP_GROUP), within(v.place, FIELD), count(v.pts)];
  if (w === null || g === null || !place || pts === null) return null;
  const gear = (Array.isArray(v.gear) ? v.gear : []).filter((p): p is number => Number.isSafeInteger(p) && p >= 0);
  return { w, g, place, pts, move: moveOf(g, place), gear, paint: v.paint === true, seen: v.seen === true };
}

/** The save's league, checked, and the same object every time. */
export function leagueOf(save: Pick<Save, 'lab'>): League {
  const r = part(save as Save, 'league');
  const top = counts(r.top)
    .sort((a, b) => b - a)
    .slice(0, KEEP);
  return Object.assign(r, {
    w: count(r.w) ?? 0,
    g: within(r.g, TOP_GROUP) ?? 0,
    top,
    n: Math.max(count(r.n) ?? 0, top.length),
    last: lastOf(r.last),
    paid: counts(r.paid).slice(-PAID),
  });
}
