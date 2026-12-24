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
  // G18b: classes A, S and SS
  { name: 'Runway Nine', env: 'airport', ramps: 2, works: 1, cuts: 1 },
  { name: 'Dizzy Funfair', env: 'park', ramps: 2, works: 2, cuts: 1 },
  { name: 'Proving Ground', env: 'track', ramps: 2, works: 1, cuts: 1 },
];
/** Roads in DIVISIONS, so the first id of a new one. */
export const OLD_ROADS = 5;

/** All ten roads in the order Legend goes round them (G18b): a new one, then an old one. */
export const LEGEND_ROUND: readonly number[] = [9, 0, 5, 1, 6, 2, 7, 3, 8, 4];
/** Where in the round each of Legend's seasons starts: the first two are all ten, the last starts between them. */
const LEGEND_FROM = [0, 5, 3];

/** The road each class rides in each division, by id. Legend's row is its first season's: see `roadId`. */
export const CLASS_ROADS: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4],
  [5, 1, 2, 3, 4],
  [6, 5, 2, 3, 4],
  [7, 6, 5, 3, 4],
  [8, 7, 6, 5, 4],
  [9, 8, 7, 6, 5],
  LEGEND_ROUND.slice(0, 5),
];
export const LEGEND = CLASS_ROADS.length - 1;

/** Which rule a class rides under: its own, and in Legend all of them. */
export interface ClassRules {
  /** Rain: standing water on the road (puddles.ts). */
  rain?: boolean;
  /** Night: the thugs are out from the start, in pairs, all with bats (threats.ts). */
  night?: boolean;
  /** Two bosses in a cup's last race (classParts.ts `crownTwin`). The race's options ask for it: src/raceOpts.ts. */
  two?: boolean;
  /** A mutator in every race, not the week's one in four (fun.ts `standing`): src/raceOpts.ts again. */
  twist?: boolean;
  /** Cars coming the wrong way up the lanes that go the riders' way (wrongWay.ts). */
  wrong?: boolean;
}
export const CLASS_RULES: readonly ClassRules[] = [
  {},
  { rain: true },
  { night: true },
  { two: true },
  { twist: true },
  { wrong: true },
  { rain: true, night: true, two: true, twist: true, wrong: true },
];

/**
 * The id of the road a division is ridden on: the one asked for (WorldOpts.road), or the class's. Legend has more
 * roads than divisions, so there it goes by the season too, and past the career every "+N" moves one further round.
 */
export function roadId(div: number, cls: number, road?: number, tier = 0, plus = 0): number {
  if (road !== undefined) return road;
  if (cls !== LEGEND) return CLASS_ROADS[cls][div];
  return LEGEND_ROUND[(LEGEND_FROM[tier] + div + plus) % LEGEND_ROUND.length];
}

/**
 * What crosses the new roads (hazards.ts), shaped as HAZARD's are:
 * - lift (harbour): a forklift running a pallet from quay to stack and back; riding into it is a crash.
 * - cart (lot): a train of runaway trolleys rolling across. Heavier than a tumbleweed: it costs more pace.
 * - tug (airport): a baggage tug hauling `n` - 1 carts across, slowly, a long solid thing to go round the end of;
 *   riding into it is a crash.
 * - cup (park): a teacup off its ride, spinning to and fro. It throws a rider back the way they came from, hard.
 * - sled (track): the crash test's sled, on rails across the road. It stands clear for `wait` s, lamp going for the
 *   last `warn` of them, then shoots across at `speed` and waits on the other side; in its way is a crash.
 */
export const ROAD_HAZARD = {
  lift: { count: 3, halfW: 1.1, halfL: 1.0, roam: 5.6, speed: 2.4 },
  cart: { count: 4, n: 3, r: 0.75, speed: 4.5, push: 8, regrow: 90, slow: 0.86, stag: 10 },
  tug: { count: 3, n: 3, halfW: 1.0, halfL: 0.8, speed: 3.2, apart: 2.3 },
  cup: { count: 5, r: 1.15, roam: 5, speed: 3.6, push: 11, regrow: 60, slow: 0.9, stag: 12 },
  sled: { count: 4, halfW: 1.3, halfL: 0.9, speed: 11, wait: 1.9, warn: 0.9, clear: 3 },
} as const;

/**
 * Night (threats.ts): seconds into the race before the first pair may be out, and from getting up to the next;
 * their pace over the rider they wait for, m/s, their eye for the traffic, what they can take, how much
 * harder they hit, and the ticks they wait unseen before they pull out.
 * And every `armed`th rival of the field has a bat from the grid (field.ts).
 */
export const NIGHT = { openAt: 5, settle: 2, top: 1.5, aware: 1, hp: 5, hit: 1.6, hid: 90, armed: 2 };
