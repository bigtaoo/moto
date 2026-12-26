// G11: the gear store's numbers (docs/养成系统方案.md §5.6), and nothing but numbers: the growth simulator
// (scripts/grow/gear.ts) and the balance table read them too. Permille, except top speed: thousandths of a m/s.

import type { Add } from '../core/dept';

/** The six places, in the order a piece's number has them: append only. */
export const SLOTS = ['helmet', 'pads', 'gloves', 'bumper', 'motor', 'tyres'] as const;
export type Slot = (typeof SLOTS)[number];

/** Common, fine, rare, epic, legendary, mythic, prototype. */
export const QUALITIES = 7;
export const BEST = QUALITIES - 1;
/** Pieces of one slot and quality that make one of the next. */
export const MERGE = 3;

/** What the first four slots have by quality: attack or defence. */
export const MAIN = [32, 40, 90, 185, 400, 740, 1580];
/** The motor's top speed. Past the class's own limit it counts for nothing. */
export const MOTOR = [200, 400, 700, 1100, 1600, 2200, 3000];
/** The tyres'. Capped with everybody else's (src/sim/build.ts), so these stay small. */
export const TYRES: readonly { accel: number; steer: number }[] = [
  { accel: 10, steer: 5 },
  { accel: 20, steer: 10 },
  { accel: 35, steer: 16 },
  { accel: 50, steer: 24 },
  { accel: 70, steer: 32 },
  { accel: 90, steer: 42 },
  { accel: 120, steer: 55 },
];

// ---- levels, a slot's and not a piece's

/** Four times as many as there were until §3.3.212, each worth a quarter: there is nearly always one to be had. */
export const TOP_LEVEL = 400;
/** ... and how many there were. Saves from then are read four levels for one (./store.ts). */
export const TOP_LEVEL_WAS = 100;
/** How far each licence class lets a slot go. */
export const LEVELS = [30, 90, 190, 255, 310, 340, TOP_LEVEL];
/** ... and how far it let one go until X05. What a career had bought by then it keeps (./store.ts); it buys no more
 *  until its class lets it go past that. */
export const LEVELS_WAS = [40, 100, 175, 240, 310, 380, TOP_LEVEL];
/** Level n costs a sixteenth of this times n, up to 1.4 times that at the top, at the price of the class the level is
 *  in; and a tenth of it at the first of a class's levels, 1.9 times at its last (./piece.ts `levelPrice`). */
export const ENHANCE = 26;
/** What a level adds to the main number of the first four slots, permille of it. */
export const PER_LEVEL = 3.2;
/** The motor's and the tyres' main numbers are capped: their levels go to attack and defence, this much in all. */
export const SIDE = 100;

// ---- sets

/** The five sets, in the order a piece's number has them: append only. */
export const SETS = ['guard', 'kitchen', 'office', 'site', 'lab'] as const;
export type SetId = (typeof SETS)[number];
/** Pieces of one set worn, and what they add to attack and defence both; the highest reached counts. */
export const SET_TIERS: readonly { n: number; both: number }[] = [
  { n: 6, both: 200 },
  { n: 4, both: 100 },
  { n: 2, both: 40 },
];
/** From this many on the ride wears the set's charm, and the set does something of its own. */
export const CHARM_AT = 4;
/** That something, at four pieces; twice it at six. All of it capped or beside the fighting numbers. */
export const SET_OWN: Record<SetId, Add> = {
  guard: { chain: 100 },
  kitchen: { bowl: 100 },
  office: { steer: 15 },
  site: { push: 30 },
  lab: { accel: 25 },
};

// ---- lines

/** Lines a piece has, by quality. */
export const LINES_AT = [0, 0, 1, 1, 2, 2, 3];
/** What a line is worth on a piece of quality q: this many times its number. */
export const LINE_TIMES = [0, 0, 1, 2, 3, 4, 5];

/** The sixteen lines, in the order a piece's number has them: append only. None changes a rule. */
export const LINES = [
  { id: 'attack', add: { attack: 10 } },
  { id: 'defence', add: { defence: 10 } },
  { id: 'both', add: { attack: 6, defence: 6 } },
  { id: 'top', add: { top: 20 } },
  { id: 'accel', add: { accel: 4 } },
  { id: 'steer', add: { steer: 3 } },
  { id: 'swift', add: { accel: 3, steer: 2 } },
  { id: 'push', add: { push: 4 } },
  { id: 'chain', add: { chain: 10 } },
  { id: 'bowl', add: { bowl: 10 } },
  { id: 'wingAttack', add: { wingAttack: 20 } },
  { id: 'wingDefence', add: { wingDefence: 20 } },
  { id: 'cash', add: { cash: 4 } },
  { id: 'data', add: { data: 8 } },
  { id: 'wings', add: { wingAttack: 12, wingDefence: 12 } },
  { id: 'idle', add: { idle: 0.1 } },
] as const satisfies readonly { id: string; add: Add }[];
export type LineId = (typeof LINES)[number]['id'];

/** Rolling one line again, at the player's class price; each time on the same piece it costs this much more. */
export const REROLL = 900;
export const REROLL_GROWS = 1.25;

// ---- where it comes from and where it goes

/** What falls, by the class of the content: 1.1 is a quality 1, or a 2 one time in ten. */
export const DROPS = [0, 0, 0.1, 0.2, 0.2, 0.2, 1.55];
/** Pieces the backpack holds, before the dummy's level adds to it (src/lab/archive/levels.ts). */
export const BAG = 40;
/** Pieces that may wait outside it; past that they are merged where they lie, and nothing is lost by it. */
export const WAITING = 60;
