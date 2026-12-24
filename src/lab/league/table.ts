// G20: the dummy league's numbers (docs/养成系统方案.md §6.4), all of them. The growth simulator reads the same
// ones (scripts/grow/league.ts), and scripts/grow/leagueRace.ts has a bot ride them.

import { CLASSES } from '../../sim/classes';
import type { BoxKind } from '../core/state';

/** The groups from the bottom up; the save and the words know them by number. */
export const GROUPS = ['carton', 'tape', 'foam', 'rubber', 'plastic', 'steel', 'titanium', 'diamond'] as const;
export const TOP_GROUP = GROUPS.length - 1;
/** Dummies in a group with the player, and the player's rivals in one race. */
export const FIELD = 20;
export const RIVALS = 7;
/** The best races of a week that count. */
export const KEEP = 10;
/** How many go up, how many go down, and the lowest group anyone goes down from: rubber. */
export const UP = 5;
export const DOWN = 5;
export const DOWN_FROM = 3;
/** A race's prize next to the cup's: a side mode pays six tenths (§3.1). */
export const PAY = 0.6;

/** What a race is worth to a dummy level with its group, group by group, on the daily run's scale: what the bot makes
 *  there with the same power (scripts/grow/leagueRace.ts); and how much faster than its power that grows. */
export const PAR: readonly number[] = [2020, 1800, 2700, 2110, 1900, 1850, 2260, 1780];
export const SLOPE = 2.8;

/** The licence class and the season group `g` rides at: a class each, and the last one the Legend's last season. */
export function cellOf(g: number): { cls: number; tier: number } {
  const last = CLASSES.length - 1;
  return { cls: Math.min(last, g), tier: g > last ? 2 : 1 };
}

/** The power group `g` is about: what its middle dummy has. */
export const askedFor = (g: number): number => {
  const { cls, tier } = cellOf(g);
  return CLASSES[cls].foe[tier];
};

export interface Prize {
  /** The last place that gets it. */
  to: number;
  boxes: Partial<Record<BoxKind, number>>;
  gear: number;
}
/** What the week gives a place. The number of pieces is set here and nowhere else. */
export const PRIZES: readonly Prize[] = [
  { to: 1, boxes: { iron: 2 }, gear: 3 },
  { to: 5, boxes: { iron: 1 }, gear: 2 },
  { to: 15, boxes: { iron: 1 }, gear: 1 },
  { to: FIELD, boxes: { paper: 1 }, gear: 0 },
];
export const prizeOf = (place: number): Prize =>
  PRIZES.find((p) => place <= p.to) ?? (PRIZES[PRIZES.length - 1] as Prize);

/** Where place `place` of group `g` rides next week: a group up, a group down, or here. */
export const moveOf = (g: number, place: number): -1 | 0 | 1 =>
  place <= UP && g < TOP_GROUP ? 1 : place > FIELD - DOWN && g >= DOWN_FROM ? -1 : 0;
