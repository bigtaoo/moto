// G08: what the sponsors ask and pay (docs/养成系统方案.md §5.5): the six of them, their contracts, reputation and
// the money that comes in while the game is shut. Tables and arithmetic only, no save and nothing heavy
// imported, so the simulator (scripts/grow/sponsor.ts) signs the very same papers.

import { CHAIN_LINKS } from '../../daily';
import { climb } from '../core/climb';

/** The sponsors in order, by what they sell: tape, helmets, insurance, noodles, bolts, foam. The class (D is
 *  0) each one signs in. */
export const SIGNS_AT: readonly number[] = [0, 0, 1, 2, 3, 4];
export const SPONSORS = SIGNS_AT.length;
export const signedAt = (cls: number): number[] => SIGNS_AT.flatMap((c, i) => (c <= cls ? [i] : []));

/** Reputation: level n takes n contracts, 55 for all ten. */
export const TOP_REP = 10;
export function repAt(done: number): { lv: number; have: number; cost: number } {
  let lv = 0;
  let have = done;
  while (lv < TOP_REP && have > lv) have -= ++lv;
  return lv === TOP_REP ? { lv, have: 0, cost: 0 } : { lv, have, cost: lv + 1 };
}
/** The levels with something of their own; every one adds to the idle pay. */
export const REP_GIFT = { paint: 3, hat: 6, title: TOP_REP } as const;

/** Idle pay: this share of the division's first prize an hour, up to so many hours, and more for each level of
 *  reputation with anybody. */
export const IDLE = { share: 0.02, hours: 8, perRep: 0.02 } as const;
export const idlePay = (first: number, hours: number, reps: number): number =>
  Math.floor(first * IDLE.share * hours * (1 + IDLE.perRep * reps));

/** What a contract may ask for, and the three sizes it comes in. Each is some two to six races long. */
export const GOALS = {
  kos: [20, 30, 40],
  podium: [2, 3, 4],
  wins: [1, 2, 3],
  crash: [1, 2, 3],
  falls: [12, 18, 25],
  shoves: [4, 6, 8],
  near: [6, 10, 14],
  grudge: [2, 4, 6],
  chain: [2, 3, 4],
  pan: [1, 1, 2],
  races: [4, 5, 6],
  ride: [2, 3, 4],
} as const satisfies Record<string, readonly [number, number, number]>;
export type DealKind = keyof typeof GOALS;
export const DEAL_KINDS = Object.keys(GOALS) as DealKind[];
/** Falls in one race that `crash` asks for. */
export const CRASHES = 5;

/** What comes with the cash. */
export type Extra = 'iron' | 'cards' | 'data';
const EXTRAS: readonly Extra[] = ['iron', 'cards', 'data'];
export const EXTRA = { cards: 3, data: 20 } as const;
/** Cash of a contract by its size, in first prizes. */
export const PAYS = [0.45, 0.6, 0.75] as const;

export interface Deal {
  k: DealKind;
  /** Whose it is. */
  s: number;
  /** Size, 0 to 2. */
  z: number;
  /** Progress. */
  p: number;
  x: Extra;
  /** `ride` only: the one to ride. */
  v?: number;
}
export const goalOf = (d: Deal): number => GOALS[d.k][d.z];

/** Contracts on the board, and new ones a day. A swap starts at this share of a first prize and doubles. */
export const BOARD = { slots: 3, perDay: 5, swap: 0.15 } as const;
export const swapPrice = (first: number, swaps: number): number =>
  Math.max(10, Math.round(climb(first * BOARD.swap, 2, swaps, 20) / 10) * 10);

/** What a race did, as the contracts count it: the week's numbers (src/raceTally.ts) and the falls. */
export interface Counts {
  cup: boolean;
  /** 0: none, or a race that has no places. */
  place: number;
  kos: number;
  shoves: number;
  near: number;
  /** The longest chain of knockdowns. */
  chain: number;
  grudge: number;
  /** Crossed the line holding the frying pan. */
  pan: boolean;
  falls: number;
  ride: number;
}
export function stepOf(d: Deal, c: Counts): number {
  const top = c.place >= 1 && c.place <= 3;
  switch (d.k) {
    case 'podium':
      return top ? 1 : 0;
    case 'wins':
      return c.cup && c.place === 1 ? 1 : 0;
    case 'crash':
      return c.falls >= CRASHES ? 1 : 0;
    case 'chain':
      return c.chain >= CHAIN_LINKS ? 1 : 0;
    case 'pan':
      return c.pan ? 1 : 0;
    case 'races':
      return 1;
    case 'ride':
      return top && c.ride === d.v ? 1 : 0;
    default:
      return c[d.k];
  }
}

/** The board a player opens the department with: three that a race or two will do. */
export const starters = (): Deal[] => [
  { k: 'kos', s: 0, z: 0, p: 0, x: 'cards' },
  { k: 'podium', s: 1, z: 0, p: 0, x: 'iron' },
  { k: 'crash', s: 0, z: 0, p: 0, x: 'data' },
];

/** A whole number from two, the same every time. */
function mix(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/** The `n`-th contract of a career: of a kind not on the board `on`, from a sponsor who has signed and has
 *  reputation left to give (whoever has none on the board first), on one of the player's `rides`. */
export function draw(
  n: number,
  on: readonly Deal[],
  signed: readonly number[],
  done: readonly number[],
  rides: readonly number[],
): Deal {
  const pick = <T>(from: readonly T[], salt: number): T => from[mix(n, salt) % from.length];
  // a ride is only named when there is another one to leave at home
  const kinds = DEAL_KINDS.filter((k) => !on.some((d) => d.k === k) && (k !== 'ride' || rides.length > 1));
  const open = signed.filter((s) => repAt(done[s] ?? 0).lv < TOP_REP);
  const some = open.length ? open : signed;
  const idle = some.filter((s) => !on.some((d) => d.s === s));
  const k = pick(kinds, 0);
  const d: Deal = {
    k,
    s: pick(idle.length ? idle : some, 1),
    z: mix(n, 2) % 3,
    p: 0,
    x: EXTRAS[(n + (mix(Math.floor(n / 3), 3) % 3)) % 3],
  };
  if (k === 'ride') d.v = pick(rides, 4);
  return d;
}

/** Races behind a player when the department opens, for one contract of reputation, and the most of them. */
export const BACK = { races: 12, most: 12 } as const;
