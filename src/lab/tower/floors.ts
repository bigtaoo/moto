// G19: what each floor is. The number decides it and nothing else, so everybody climbs the same tower; past the top
// the week does. Twelve conditions, nine different ones between two bosses.

import { CLASSES } from '../../sim/classes';
import type { WeaponKind } from '../../sim/config';
import type { Mutator } from '../../sim/fun';
import { DIVISIONS } from '../../sim/ladder';
import { dice } from '../../dice';
import { BOSS_EVERY, cellOf, FLOORS, WEEKLY } from './table';

export type Kind =
  | 'cone'
  | 'heads'
  | 'steady'
  | 'down'
  | 'shake'
  | 'bat'
  | 'push'
  | 'near'
  | 'jump'
  | 'chain'
  | 'bats'
  | 'first'
  | 'boss';

interface Rule {
  /** How many of it, by class: the later the class, the fewer riders go down in a race this short. */
  n: readonly number[];
  /** The place it takes besides. */
  place: number;
  mutator?: Mutator;
  /** In the player's hand from the start. */
  weapon?: WeaponKind;
}

const ANY = 8;
const same = (n: number): number[] => Array.from({ length: 7 }, () => n);

export const RULES: Record<Kind, Rule> = {
  cone: { n: same(1), place: 3, weapon: 'cone' },
  heads: { n: same(3), place: 3, mutator: 'bigheads' },
  steady: { n: same(2), place: 3 },
  down: { n: [5, 5, 4, 4, 4, 4, 4], place: 5 },
  shake: { n: same(1), place: 5, mutator: 'police' },
  bat: { n: [4, 3, 3, 2, 2, 2, 2], place: 5, weapon: 'bat' },
  push: { n: [1, 1, 2, 2, 2, 2, 2], place: 5 },
  near: { n: same(2), place: 5, mutator: 'traffic' },
  jump: { n: same(2), place: 5, mutator: 'lowgrav' },
  chain: { n: [3, 3, 3, 2, 2, 2, 2], place: 5 },
  bats: { n: [6, 5, 5, 5, 5, 5, 5], place: 5, mutator: 'bats' },
  first: { n: same(1), place: 1 },
  boss: { n: same(1), place: ANY },
};
export const KINDS = (Object.keys(RULES) as Kind[]).filter((k) => k !== 'boss');

/** The third star: riders put down, by class. */
const DOWNS: readonly number[] = [6, 6, 5, 5, 5, 5, 5];

/** The same for everybody, for good: another number here is another tower. */
const SEED = 19;
/** Floors whose first road did not do (scripts/grow/towerClear.ts): how many roads further on. */
const REROLL: Readonly<Record<number, number>> = {
  1: 1,
  2: 2,
  4: 3,
  6: 3,
  7: 3,
  8: 1,
  15: 4,
  19: 5,
  20: 1,
  21: 1,
  22: 4,
  23: 3,
  26: 2,
  27: 1,
  30: 1,
  31: 1,
  33: 1,
  36: 1,
  37: 1,
  38: 2,
  39: 1,
  40: 4,
  41: 1,
  42: 1,
  44: 3,
  45: 2,
  47: 1,
  48: 11,
  49: 2,
  50: 14,
  53: 3,
  54: 3,
  55: 1,
  56: 8,
  58: 4,
  63: 1,
  65: 1,
  66: 1,
  68: 1,
  71: 4,
  78: 2,
  80: 3,
  82: 1,
  85: 5,
  86: 1,
  89: 1,
  93: 4,
  100: 3,
  101: 1,
  105: 1,
  107: 1,
  109: 3,
  110: 4,
  111: 2,
  112: 1,
  116: 1,
  118: 2,
  119: 3,
  121: 1,
  122: 3,
  126: 1,
  130: 2,
  131: 8,
  132: 1,
  138: 1,
  139: 1,
  140: 4,
  141: 1,
  145: 1,
  146: 2,
  148: 1,
  152: 2,
  155: 1,
  157: 2,
  159: 1,
  160: 2,
  161: 6,
  164: 1,
  165: 1,
  167: 2,
  170: 1,
  172: 2,
  174: 2,
  175: 1,
  176: 2,
  177: 1,
  179: 1,
  183: 1,
  185: 4,
  186: 1,
  188: 1,
  193: 1,
  197: 1,
  198: 1,
  199: 1,
};

export interface Floor {
  /** 1 to 200; 201 to 210 the week's. */
  no: number;
  cls: number;
  tier: number;
  kind: Kind;
  div: number;
  seed: number;
  /** How many the condition asks for, and the place on top of it. */
  want: number;
  place: number;
  /** Riders down for the third star: never fewer than the condition has already asked for. */
  downs: number;
  mutator?: Mutator;
  weapon?: WeaponKind;
}

function shuffle<T>(deck: T[], roll: () => number): void {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
}

/** The ten kinds of block `b` (from 0): nine off a shuffled twelve and the boss. */
function block(b: number): Kind[] {
  const deck = [...KINDS];
  shuffle(deck, dice(SEED, b));
  return [...deck.slice(0, BOSS_EVERY - 1), 'boss'];
}

/** Floor `no` of the tower on road `road` of its own. */
export function towerFloor(no: number, road = REROLL[no] ?? 0): Floor {
  const { cls, tier } = cellOf(no);
  const kind = block(Math.floor((no - 1) / BOSS_EVERY))[(no - 1) % BOSS_EVERY];
  const r = RULES[kind];
  const roll = dice(SEED + 7, no + 1000 * road);
  const want = r.n[cls];
  return {
    no,
    cls,
    tier,
    kind,
    div: Math.floor(roll() * DIVISIONS.length),
    seed: 1 + Math.floor(roll() * 99991),
    want,
    place: r.place,
    downs: Math.max(DOWNS[cls], kind === 'down' || kind === 'bats' ? want + 1 : 0),
    mutator: r.mutator,
    weapon: r.weapon,
  };
}

/** Week `week`'s ten: nine of the Legend's floors, no condition twice, and one of its bosses, all known to be
 *  possible; what makes them harder is the rivals (table.ts askedFor). */
function weekFloor(no: number, week: number): Floor {
  const roll = dice(SEED + 1, week);
  const pool: Floor[] = [];
  for (let n = FLOORS; cellOf(n).cls === CLASSES.length - 1; n--) pool.push(towerFloor(n));
  shuffle(pool, roll);
  const nine: Floor[] = [];
  for (const f of pool) if (f.kind !== 'boss' && !nine.some((g) => g.kind === f.kind)) nine.push(f);
  const at = no - FLOORS - 1;
  const f = at < WEEKLY - 1 ? nine[at] : pool.find((g) => g.kind === 'boss');
  return { ...(f as Floor), no };
}

/** Floor `no`: 1-200 of the tower, or 201-210 of week `week`'s ten. */
export const floorOf = (no: number, week = 0): Floor => (no > FLOORS ? weekFloor(no, week) : towerFloor(no));
