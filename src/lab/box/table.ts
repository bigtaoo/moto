// G05: the test crates' numbers (docs/养成系统方案.md §5.2). The growth simulator reads the same table
// (scripts/grow/box.ts). Money is in class D dollars and goes up with the class (src/lab/core/price.ts).
import type { BoxKind } from '../core/state';

/** Cards in one, all of one thing. The cash and the data beside them go up with this. */
export const CARDS: Record<BoxKind, number> = { paper: 6, iron: 15, safe: 40 };
/** G12: pieces of gear in one, all alike, in the place of the cash or the data: three make a better one at once. */
export const GEAR: Record<BoxKind, number> = { paper: 0, iron: 1, safe: 3 };
/** ... and what a title won brings by itself. */
export const TITLE_GEAR = 1;
/** The cash and the crash data in a cardboard one. */
export const CASH = 500;
export const DATA = 30;
/** Full races a cardboard one takes. The first comes with the second race of a career. */
export const EVERY = 3;
/** How often the cards are for the ride in use or the weapon carried, half each. */
export const MINE = 0.12;
/** One in every so many cardboard ones has cards for the ride in use. */
export const PITY = 10;
/** What a card with nowhere to go is worth. */
export const SPARE = 150;
/** The best one is opened first. */
export const BEST_FIRST: readonly BoxKind[] = ['safe', 'iron', 'paper'];
