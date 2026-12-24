// G18a: the roads and the rules the licence classes add (docs/养成系统方案.md §6.1). A class keeps five divisions,
// and how hard each is belongs to the slot (DIVISIONS); the road ridden there is the class's own: the new one goes
// in first, the rest move down one, and the oldest drops out, to be ridden in free races only.

import type { Division } from './ladder';

/** A road without its slot: the zone, and what is built on it. Its name is an id, as the divisions' are. */
export type RoadKind = Pick<Division, 'name' | 'env' | 'ramps' | 'works' | 'cuts'>;

/** The roads past DIVISIONS. Road ids go on from there: 5 is the first of these. */
export const NEW_ROADS: readonly RoadKind[] = [
  { name: 'Crane Harbour', env: 'harbour', ramps: 2, works: 1, cuts: 1 },
  { name: 'Trolley Park', env: 'lot', ramps: 2, works: 2, cuts: 1 },
];
/** Roads in DIVISIONS, so the first id of a new one. */
export const OLD_ROADS = 5;

/** The road each class rides in each division, by id. Class A's and up wait for their own (G18b). */
export const CLASS_ROADS: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4],
  [5, 1, 2, 3, 4],
  [6, 5, 2, 3, 4],
  [6, 5, 2, 3, 4],
  [6, 5, 2, 3, 4],
  [6, 5, 2, 3, 4],
  [6, 5, 2, 3, 4],
];

/** Which rule a class rides under: its own, and in Legend all of them. */
export interface ClassRules {
  /** Rain: standing water on the road (puddles.ts). */
  rain?: boolean;
  /** Night: the thugs are out from the start, in pairs, all with bats (threats.ts). */
  night?: boolean;
}
export const CLASS_RULES: readonly ClassRules[] = [
  {},
  { rain: true },
  { night: true },
  {},
  {},
  {},
  { rain: true, night: true },
];

/** The id of the road a division is ridden on: the one asked for (WorldOpts.road), or the class's. */
export const roadId = (div: number, cls: number, road?: number): number =>
  road === undefined ? CLASS_ROADS[cls][div] : road;

/**
 * What crosses the new roads (hazards.ts), shaped as HAZARD's are:
 * - lift (harbour): a forklift running a pallet from quay to stack and back; riding into it is a crash.
 * - cart (lot): a train of runaway trolleys rolling across. Heavier than a tumbleweed: it costs more pace.
 */
export const ROAD_HAZARD = {
  lift: { count: 3, halfW: 1.1, halfL: 1.0, roam: 5.6, speed: 2.4 },
  cart: { count: 4, n: 3, r: 0.75, speed: 4.5, push: 8, regrow: 90, slow: 0.86, stag: 10 },
} as const;

/**
 * Night (threats.ts): seconds into the race before the first pair may be out, and from getting up to the next;
 * their pace over the rider they wait for, m/s, their eye for the traffic, what they can take, how much
 * harder they hit, and the ticks they wait unseen before they pull out.
 * And every `armed`th rival of the field has a bat from the grid (field.ts).
 */
export const NIGHT = { openAt: 5, settle: 2, top: 1.5, aware: 1, hp: 5, hit: 1.6, hid: 90, armed: 2 };
