// G14: where the trophy room's points come from and what its levels give (docs/养成系统方案.md §5.8). The rides,
// the weapons and the roads are the game's own lists, so a new one of any is in here by itself; a new count is
// one line of FEATS. The growth simulator reads this file (scripts/grow/trophy.ts).

import { TRACKS } from '../../ach2';
import type { Col } from '../../col';
import type { Save } from '../../meta';
import { WEAPON, type WeaponKind } from '../../sim/config';
import { DIVISIONS, VEHICLES } from '../../sim/ladder';
import { TOP_CLASS } from '../core/price';

/** Races on a ride, and knockdowns with a weapon, for each level of mastery. */
export const RIDE_AT: readonly number[] = [3, 8, 15, 25, 40, 60, 90, 130, 180, 250];
export const WEAPON_AT: readonly number[] = [5, 12, 25, 45, 75, 120, 180, 270, 380, 500];

export const RIDES = VEHICLES.length;
export const ROADS = DIVISIONS.length;
export const CLASSES = TOP_CLASS + 1;
export const WEAPONS = Object.keys(WEAPON) as WeaponKind[];

/** A road's medals in one class, one on top of the other: a cup's top three, the cup, and the cup with no more
 *  than `CLEAN` falls in the race that settled it. */
export const MEDALS = 3;
export const CLEAN = 2;

/** Points of a level of mastery, a medal, a tier of a feat. */
export const POINTS = { master: 1, medal: 2, feat: 1 };

/** What a level of mastery pays, before the class. */
export const MASTER_CASH = 300;
/** Levels an old career had reached before there was a room pay half, as its races do (Rules.first). */
export const BACK_PAY = 0.5;
/** An old save knows its knockdowns but not what they were made with. This share of them was made in races that
 *  ended weapon in hand, the ones the rule counts: 14-46% over 480 bot races (§3.3.193). */
export const ARMED = 0.3;

export interface Feat {
  id: string;
  /** What each tier asks for; 0 is "all" (the book's total). */
  steps: readonly number[];
  of: (s: Save, c: Col, book: number) => number;
}

/** An achievement of S14's (src/ach2.ts) with tiers before its first and after its last. */
function longer(id: string, before: number[], after: number[]): Feat {
  const t = TRACKS.find((x) => x.id === id);
  if (!t) throw new Error(`no achievement ${id}`);
  return { id, steps: [...before, ...t.steps, ...after], of: t.of };
}

/** What each says is `featText` (src/view/lab/trophyArt.ts): S14's words, the profile's, two of its own. */
export const FEATS: readonly Feat[] = [
  longer('races', [10, 25], [500, 800, 1200, 1700]),
  longer('wins', [5], [150, 250, 400, 600]),
  longer('kos', [100, 300], [4000, 6500, 10000, 15000, 20000]),
  { id: 'titles', steps: [1, 3, 6, 10, 15, 21], of: (s) => s.titles },
  { id: 'broken', steps: [1, 5, 15, 30, 60, 100], of: (s) => s.feud.broken },
  { id: 'chain', steps: [3, 5, 7, 9, 12], of: (s) => s.prof.chain },
  longer('near', [25], [1500, 2400, 3500]),
  longer('shoves', [25], [1000, 2000, 3500]),
  longer('falls', [25], [1000, 2000, 3500, 5000]),
  longer('tasks', [3], [60, 100]),
  { id: 'days', steps: [3, 7, 14, 30, 60, 100], of: (s) => s.streak.n },
  longer('book', [10], []),
];

/** How many of `at` have been reached with `n`. */
export const reached = (at: readonly number[], n: number): number => at.filter((x) => n >= x).length;

export const LEVELS = 50;
/** A trophy on the shelf at each of these. */
export const TROPHY_AT: readonly number[] = [10, 20, 30, 40, 50];

/** Points level `n` asks for on top of the one before it. */
export const costOf = (n: number): number => 5 + Math.floor(n / 6);

export interface Level {
  lv: number;
  /** Points into the next level, and what it takes; both 0 at the last. */
  have: number;
  cost: number;
}

export function levelOf(points: number): Level {
  let have = points;
  let lv = 0;
  while (lv < LEVELS && have >= costOf(lv + 1)) have -= costOf(++lv);
  return lv < LEVELS ? { lv, have, cost: costOf(lv + 1) } : { lv, have: 0, cost: 0 };
}

/** What the room adds at a level, permille: an odd level to race cash, an even one to crash data. */
export const bonusAt = (lv: number): { cash: number; data: number } => ({
  cash: Math.ceil(lv / 2) * 10,
  data: Math.floor(lv / 2) * 10,
});
