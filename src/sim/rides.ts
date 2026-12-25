// The six rides the licence classes open (G17, docs/养成系统方案.md §5.3), after the career's six: all of them
// about as fast as the fastest of those, and told apart by their knack (src/sim/rideKnacks.ts) rather than by
// more speed. In a table of their own; ladder.ts puts them at the end of VEHICLES, so their numbers are 6 to 11.

import { CLASS_PRICE } from './classes';
import type { Vehicle } from './ladder';

/**
 * The new rides' knacks, the player's alone like the first six (ladder.ts Perk).
 * mow: whoever tails it closely is sprayed with clippings and loses pace; bags: suitcases aboard each take one
 * blow, and drop on the road behind to trip the next rider; drip: gets its hit points back, one at a time;
 * bumper: a rider it touches side to side is thrown off to that side; bounce: runs up the back of a car and
 * hops over it instead of falling; launch: pulls away from low speed `launch` times as hard.
 */
export type RidePerk = 'mow' | 'bags' | 'drip' | 'bumper' | 'bounce' | 'launch';

/** What a new ride costs in class D's money: its class's price level multiplies it (docs/养成系统方案.md §4.3). */
const BASE = 30_000;

/** No season opens these: a rung past the last one, so everything that asks the career's ladder leaves them out. */
const NEVER = 99;

const ride = (name: string, cls: number, n: [number, number, number, number], perk: RidePerk) =>
  ({
    name,
    price: Math.round(BASE * CLASS_PRICE[cls]),
    rung: NEVER,
    cls,
    top: n[0],
    steer: n[1],
    hp: n[2],
    accel: n[3],
    blurb: '',
    perk,
  }) satisfies Vehicle;

/** `cls`: the licence class that opens it (classes.ts), and that class's price level. */
export const NEW_RIDES: readonly Vehicle[] = [
  ride('Lawn Mower', 1, [6.4, 0.4, 2, 2.5], 'mow'),
  ride('Luggage Trolley', 1, [6.5, 0, 1, 2.5], 'bags'),
  ride('Hospital Bed', 2, [6.5, 0, 2, 2.5], 'drip'),
  ride('Bumper Car', 3, [6.6, 0.8, 2, 3], 'bumper'),
  ride('Inflatable Duck', 4, [6.7, 1.2, 1, 2.5], 'bounce'),
  ride('Test Sled', 6, [6.9, 0.6, 2, 3], 'launch'),
];
