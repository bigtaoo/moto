// G05: the test crates' numbers (docs/养成系统方案.md §5.2). The growth simulator reads the same table
// (scripts/grow/box.ts). Money is in class D dollars and goes up with the class (src/lab/core/price.ts).
import type { BoxKind } from '../core/state';

/** Cards in one, all of one thing. The cash and the data beside them go up with this. */
export const CARDS: Record<BoxKind, number> = { paper: 4, iron: 10, safe: 25 };
/** ... and before X05 (§3.3.247). A crate opened under these and not emptied yet keeps what it showed (§3.3.266). */
export const CARDS_WAS: Record<BoxKind, number> = { paper: 6, iron: 15, safe: 40 };
/** G12: pieces of gear in one, all alike, in the place of the cash or the data: three make a better one at once. */
export const GEAR: Record<BoxKind, number> = { paper: 0, iron: 1, safe: 3 };
/** ... and what a title won brings by itself: from class C on for the slot that needs it most and of a quality
 *  as high as the class, up to mythic (§3.3.212). A season's end is always a step up. */
export const titleQuality = (cls: number): number => Math.min(5, cls);
/** How many, by class and the season won: more where the next season opens on a rival a third or more stronger
 *  (§3.3.220). They are the income that somebody who rides nothing but cups has as well as somebody who plays
 *  everything, so most of what a class needs comes this way (X05). */
export const TITLE_PIECES: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [1, 2, 5],
  [4, 3, 3],
  [6, 3, 4],
  [4, 3, 2],
  [2, 1, 1],
  [2, 5, 6],
];
export const titlePieces = (cls: number, tier: number): number => TITLE_PIECES[cls][Math.min(2, Math.max(0, tier))];
/** ... and what a new licence brings, `cls` the class it is for: two from class B to S and one after: races are won
 *  more often since the rivals ride fair (§3.3.282), so a class is reached with less money made on the way (§3.3.284). */
export const licencePieces = (cls: number): number => (cls < 2 ? 0 : cls < 5 ? 2 : 1);
/** The cash and the crash data in a cardboard one. */
export const CASH = 900;
export const DATA = 32;
/** Full races a cardboard one takes. The first comes with the second race of a career. */
export const EVERY = 3;
/** What a race counts for that is half a race to everything else (`shareOf`, src/lab/core/run.ts). At a half, a player with an
 *  hour or more a day went longer than six races without a present (§3.3.212). */
export const SIDE_RACE = 0.65;
/** How often the cards are for the ride in use or the weapon carried, half each. */
export const MINE = 0.12;
/** One in every so many cardboard ones has cards for the ride in use. */
export const PITY = 10;
/** What a card with nowhere to go is worth. */
export const SPARE = 150;
/** The best one is opened first. */
export const BEST_FIRST: readonly BoxKind[] = ['safe', 'iron', 'paper'];
