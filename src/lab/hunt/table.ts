// G21: the bounty hunt's numbers (docs/养成系统方案.md §6.5): who is hunted which week, how strong it is at the
// player's level, the three lines and what they pay. The probe behind them is scripts/grow/huntProbe.ts.

import { CLASSES } from '../../sim/classes';
import { HUNT } from '../../sim/hunt';

/** The weeks' bosses in turn: each division's own, by roster number, on its road; then the examiner, on the
 *  proving ground. */
export interface Boss {
  who: number;
  div: number;
  /** The road, when it is not the class's (src/sim/roads.ts). */
  road?: number;
}
export const BOSSES: readonly Boss[] = [
  { who: 1, div: 0 },
  { who: 3, div: 1 },
  { who: 4, div: 2 },
  { who: 7, div: 3 },
  { who: 6, div: 4 },
  { who: 5, div: 0, road: 9 },
];
export const EXAMINER = BOSSES.length - 1;
export const bossIn = (w: number): number => ((w % BOSSES.length) + BOSSES.length) % BOSSES.length;

/** The class and season a level's roads, rivals and pay are. Past the last season they stay that season's. */
export interface Cell {
  cls: number;
  tier: number;
}
const CELLS: readonly Cell[] = CLASSES.flatMap((_, cls) => [0, 1, 2].map((tier) => ({ cls, tier })));
export const cellOf = (lv: number): Cell => CELLS[Math.min(Math.max(lv, 1), CELLS.length) - 1];

/** Past the last season, how much stronger each level is than the one before. The seasons' own steps are 8-15%. */
export const STEP = 1.12;
/** What the boss of level `lv` is worth, on the scale of the rivals (src/sim/classes.ts). No level is the last. */
export function askedFor(lv: number): number {
  const { cls, tier } = cellOf(lv);
  return Math.round(CLASSES[cls].foe[tier] * STEP ** Math.max(0, lv - CELLS.length));
}
/** The level a career starts at: its own season. */
export const startAt = (cls: number, tier: number): number => cls * 3 + Math.min(tier, 2) + 1;
/** The least level in a class: its first season's. */
export const floorAt = (cls: number): number => cls * 3 + 1;

/** Points in one bar. */
export const BAR = 4000;
/** The week's best runs that count. */
export const KEEP = 3;
/** The lines, in points over those runs. */
export const LINES: readonly number[] = [3 * BAR, 6 * BAR, 9 * BAR];
/** How many of them `sum` is over. */
export const over = (sum: number): number => LINES.filter((l) => sum >= l).length;

export interface Prize {
  data: number;
  cards: number;
  gear: number;
}
/** What each line gives. */
export const PRIZES: readonly Prize[] = [
  { data: 60, cards: 3, gear: 0 },
  { data: 60, cards: 3, gear: 0 },
  { data: 60, cards: 3, gear: 1 },
];

/** A side mode's share of a race's money (§3.2), for a run of FULL points or more. */
export const PAY = 0.6;
export const FULL = LINES[0];

/** The course: longer than anybody gets in the ninety seconds, so the whistle ends the run and never the line. */
export const lengthOf = (cls: number): number => (HUNT.secs + 4) * (46 + 2 * cls);
