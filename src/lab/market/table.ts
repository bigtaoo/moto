// G15: the flea market's numbers (docs/养成系统方案.md §5.9). Prices are class D's; src/lab/core/price.ts takes them
// up with the licence. The growth model reads this very table (scripts/grow/market.ts).

/** What each of the six stalls is for, in the order they stand. The first one is free. */
export const STALLS = ['free', 'cards', 'cards', 'gear', 'iron', 'look'] as const;
export type Stall = (typeof STALLS)[number];
export const FREE_AT = STALLS.indexOf('free');

/** Cards on the free stall, and what one is worth there while the mod bay is shut and nothing takes cards. */
export const FREE = 3;
export const FREE_CASH = 150;
/** Cards on a stall that sells them. */
export const LOT = 6;

/** A lot of cards, a piece of gear, an iron crate, a look. */
export const PRICE = { cards: 1500, gear: 3000, iron: 4000, look: 2500 } as const;

/** New goods for money: the day's first time, and how much dearer every time after it is. */
export const REDRAW = 1500;
export const REDRAW_GROWS = 1.5;
/** Past this many times the price stays: far beyond any purse, and still a number. */
export const REDRAW_TOP = 40;

/** Days of new goods a save may have beyond the races run since the market opened: a clock pushed on day after
 *  day runs out of them, a player who looks in without racing for a week does not. The clock's own number. */
export { SPARE_DAYS } from '../../clock';
