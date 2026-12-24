// G13: the crew's numbers (docs/养成系统方案.md §5.7). A mate goes by one number everywhere: 0 is Mate, the
// teammate the pit has always hired out, and 1 to 7 are the rivals, by their rider id (C.ROSTER's order). His
// cards and his stars go by `m0` to `m7`.

import type { Add } from '../core/dept';
import type { CardId } from '../core/state';

export const MATE = 0;
export const RIVALS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];
export const CREW: readonly number[] = [MATE, ...RIVALS];
export const cardOf = (id: number): CardId => `m${id}`;

/** Scores settled with a rival before he puts a contract on the table. */
export const SETTLED = 3;
/** The dummy's level Mate signs on at by himself. */
export const MATE_AT = 8;
/** What the first signature costs in class D, the second, and so on: each one has heard what the last one got. */
export const SIGN_CASH: readonly number[] = [8_000, 10_000, 12_000, 14_000, 17_000, 20_000, 24_000];

/** Cards a new one brings along: what his second star asks for. */
export const WELCOME = 4;
/** Cards a cup pays at most for knocking the signed ones off, one each. */
export const CUP_CARDS = 2;
/** Cards the wingman gets for a cup he rode in. */
export const RODE_CARDS = 1;

/** What a supporter adds for every star he has, 1 to 6: six are a tenth, of whatever it is. */
export const SUPPORT: Readonly<Record<number, Add>> = {
  1: { attack: 17 }, // Bumper
  2: { data: 40 }, // Wobbles: he falls so much that somebody might as well write it down
  3: { defence: 17 }, // Dent
  // Sticker: the pan is the start grid's (`knack.two`, see ./rules.ts); a little push, so that a star of his is
  // a number too
  4: { push: 10 },
  5: { cash: 20 }, // Nugget
  6: { top: 40 }, // Torque
  7: { chain: 50 }, // Crumple
};

/** What a wingman's star is worth, of what the rivals of the season hit with: at one star he is their equal. */
export const WING_STAR = 0.04;
/** How each one splits it, [blow, toughness]: the bruisers hit, the soft ones last. */
export const STYLE: readonly (readonly [number, number])[] = [
  [1, 1], // Mate
  [1.05, 0.98], // Bumper
  [0.96, 1.06], // Wobbles
  [1.02, 1.02], // Dent
  [1.03, 0.99], // Sticker
  [0.95, 1.08], // Nugget
  [1.06, 0.96], // Torque
  [1.04, 0.98], // Crumple
];
