// G06: what the stars of a ride and a weapon are worth and cost (docs/养成系统方案.md §5.3). The numbers only; the
// rules are ./rules.ts. The growth simulator reads its own from here (scripts/grow/mods.ts), so the hundred
// hours are measured with what is sold.

import type { Perk } from '../../sim/ladder';
import type { WeaponKind } from '../../sim/config';
import type { CardId } from '../core/state';

/** Cash of the second to the sixth star, for a thing that unlocked in class D. */
export const STAR_CASH: readonly number[] = [400, 1500, 5000, 15000, 40000];

/** G22, a plate past the sixth star: its cards, its cash in class D, what every plate puts on the price of the next,
 *  and what it is worth in permille -- a ride's defence, a weapon's attack. */
export const PLATE = { cards: 40, cash: 4000, grows: 1.15, adds: 10 };

/** What a weapon's star is worth: attack, permille. */
export const WEAPON_STAR = 50;

/** The stars a ride's own knack grows at, and a second one is fitted at. */
export const TRAIT = 3;
export const SECOND = 5;

interface RideStars {
  /** The licence class it unlocked in: its price goes by that (src/lab/core/price.ts). */
  cls: number;
  /** The knack it was sold with, as src/sim/ladder.ts has it (rules.test.ts holds the two together). */
  perk: Perk;
  /** Each star past the first: top in thousandths of a m/s, the rest permille. */
  defence: number;
  top: number;
  steer?: number;
  accel?: number;
  /** The third star: this much on the knack, permille. */
  more: number;
  /** The fifth: a knack of another ride. */
  second: Perk;
}

/**
 * By the ride's number. The six stars' defence is +25% on the average ride, a point more or less by what it is
 * for, and no ride gets more than 1.0 m/s out of its stars -- class D's whole cap (`LAB_TOP`). Steering and
 * acceleration stay at two thirds of their caps or under, so tyres and parts still have something to add.
 */
export const RIDES: readonly RideStars[] = [
  // the scooter: quick off the mark
  { cls: 0, perk: 'magnet', defence: 45, top: 120, steer: 16, accel: 30, more: 250, second: 'two' },
  // the cart: a cage on wheels
  { cls: 0, perk: 'two', defence: 60, top: 100, accel: 10, more: 250, second: 'heavy' },
  // the office chair: turns on the spot
  { cls: 0, perk: 'swivel', defence: 40, top: 120, steer: 24, accel: 30, more: 250, second: 'magnet' },
  // the mobility scooter: the fastest of them flat out. Its knack is grip, which is steering: a tenth is plenty
  { cls: 0, perk: 'grip', defence: 50, top: 200, steer: 8, more: 100, second: 'swivel' },
  // the toilet rocket: goes off like one
  { cls: 0, perk: 'rocket', defence: 45, top: 160, accel: 40, more: 250, second: 'grip' },
  // the bathtub: cast iron
  { cls: 0, perk: 'heavy', defence: 60, top: 140, more: 200, second: 'rocket' },
  // G17: the licence classes' six (src/sim/rides.ts), about as fast as the tub already
  // the lawn mower: a steel deck
  { cls: 1, perk: 'mow', defence: 55, top: 110, steer: 8, accel: 10, more: 250, second: 'heavy' },
  // the luggage trolley: a third on the knack is a fourth suitcase
  { cls: 1, perk: 'bags', defence: 45, top: 130, accel: 20, more: 334, second: 'two' },
  // the hospital bed: mattress on every side
  { cls: 2, perk: 'drip', defence: 60, top: 110, more: 250, second: 'bags' },
  // the bumper car: turns like one
  { cls: 3, perk: 'bumper', defence: 55, top: 120, steer: 16, accel: 20, more: 250, second: 'swivel' },
  // the inflatable duck: light, and thin-skinned
  { cls: 4, perk: 'bounce', defence: 40, top: 140, steer: 20, accel: 10, more: 250, second: 'drip' },
  // the test sled: flat out in no time
  { cls: 6, perk: 'launch', defence: 45, top: 180, accel: 30, more: 200, second: 'rocket' },
];

/** By the weapon's number (`w0`): the order the shop sells them in. A new one goes at the end. */
export const WEAPONS: readonly { kind: WeaponKind; cls: number }[] = [
  { kind: 'pan', cls: 0 },
  { kind: 'bat', cls: 0 },
  { kind: 'oil', cls: 0 },
  { kind: 'noodle', cls: 0 },
  { kind: 'chicken', cls: 0 },
  { kind: 'cone', cls: 0 },
  { kind: 'foam', cls: 0 },
  // G17: one a class, in the order they open
  { kind: 'plunger', cls: 1 },
  { kind: 'baguette', cls: 2 },
  { kind: 'hammer', cls: 3 },
  { kind: 'mop', cls: 4 },
  { kind: 'sign', cls: 5 },
];

/** Everything that has stars here, rides first. */
export const ITEMS: readonly CardId[] = [
  ...RIDES.map((_, i): CardId => `r${i}`),
  ...WEAPONS.map((_, i): CardId => `w${i}`),
];

/** An item's number, and whether it is a ride. */
export const numberOf = (id: CardId): number => Number(id.slice(1));
export const isRide = (id: CardId): boolean => id[0] === 'r';
