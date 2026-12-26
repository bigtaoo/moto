// The players grow-sim.ts lives with (G00), six since §3.3.220: a quarter of an hour, an hour and three hours a day,
// and three more of an hour a day who play another way. Each of them many times over, a seed each.

import { PER_HOUR, type Player, type State } from './model';
import { Outcomes } from './outcome';
import { play } from './play';

/** Every player, and how the checks call them. */
export const CAST: readonly Omit<Player, 'races'>[] = [
  { name: '每天 1 小时', perDay: PER_HOUR },
  { name: '每天 15 分钟', perDay: PER_HOUR / 4 },
  { name: '每天 3 小时', perDay: PER_HOUR * 3 },
  { name: '只打生涯杯', perDay: PER_HOUR, cups: true },
  { name: '看满广告', perDay: PER_HOUR, ads: true },
  { name: '先买最贵的', perDay: PER_HOUR, dear: true },
];
/** The one the checks hold to their limits, unless a check names another (§3.3.222); checks 3 and 8 hold the one who
 *  races the career and nothing else as well (3.3.247, X05). The other players are lived and printed the same way,
 *  and stop nothing: the limits were written for this one. */
export const JUDGED = CAST[0].name;
/** The one the plan's tables are about (§3.2–3.6), an hour a day. */
export const player = (races: number): Player => ({ ...CAST[0], races });

/** How many lives each: eight were seen to move a class's ratio by 0.05, so a commit takes 16 (26 s on 11
 *  cores, timed 2026-12-26 with nothing else heavy running) and the plan's own tables 32. */
export const SEEDS = 16;
export const SEEDS_FULL = 32;
/** 150 hours each, so that every one of them ends its Legend class. */
const MANY = 150 * PER_HOUR;

/** One of the cast, lived `count` times. */
export interface Cast {
  who: string;
  /** Races a day. */
  perDay: number;
  many: State[];
  /** The first of them on to 300 hours: what the save weighs by then. */
  endless: State;
}

export function live(i: number, has: ReadonlySet<string>, count = SEEDS, from = 1, outcomes = new Outcomes()): Cast {
  const who = CAST[i];
  return {
    who: who.name,
    perDay: who.perDay,
    many: Array.from({ length: count }, (_, k) => play({ ...who, races: MANY }, has, from + k, outcomes)),
    endless: play({ ...who, races: 300 * PER_HOUR }, has, from, outcomes),
  };
}
