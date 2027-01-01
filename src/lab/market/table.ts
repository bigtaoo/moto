// G15: the flea market's numbers (docs/养成系统方案.md §5.9). Prices are class D's; src/lab/core/price.ts takes them
// up with the licence. The growth model reads this very table (scripts/grow/market.ts).

export type Stall = 'free' | 'cards' | 'gear' | 'iron' | 'look';
/** What each of the six stalls is for, in the order they stand. The first one is free. Neither gear nor the
 *  crate has a stall of its own since X05: they stand in where there is nothing else to sell. Who empties the
 *  stalls before paying for new goods saved up for the one dear stall with nothing else to buy there, and that was
 *  the wait before a cup. Small lots of cards leave something to buy in every purse. */
export const STALLS: readonly Stall[] = ['free', 'cards', 'cards', 'cards', 'cards', 'look'];
export const FREE_AT = STALLS.indexOf('free');

/** Cards on the free stall, and what one is worth there while the mod bay is shut and nothing takes cards. */
export const FREE = 3;
export const FREE_CASH = 150;
/** Cards on a stall that sells them. */
export const LOT = 6;

/** A lot of cards, a piece of gear, an iron crate, a look. */
export const PRICE = { cards: 175, gear: 1100, iron: 1325, look: 350 } as const;

/** New goods for money: the day's first time, and how much dearer every time after it is, by licence class. Legend's
 *  climbs a little faster: half of what that class pays went here, and nothing was left to grow by (§3.3.259). */
export const REDRAW = 100;
export const REDRAW_GROWS: readonly number[] = [1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.16];
/** Past this many times the price stays: far beyond any purse, and still a number. */
export const REDRAW_TOP = 90;
