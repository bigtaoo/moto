// The lives grow-sim.ts plays: three players over 1,800 races, one on to 300 hours, and the averaged ones (G00).

import type { Lives } from './checks';
import { PER_HOUR, type Player, type State } from './model';
import { Outcomes } from './outcome';
import { play } from './play';

const HOURS = [0.25, 1, 3];
/** The averaged lives: how many (the plan's own tables take 32, since eight were seen to move a class's ratio by
 *  0.05), and 150 hours each, so that every one of them ends its Legend class. */
const SEEDS = 8;
export const SEEDS_FULL = 32;
const MANY = 150 * PER_HOUR;
export const player = (hours: number, races: number): Player => ({
  name: hours < 1 ? '每天 15 分钟' : `每天 ${hours} 小时`,
  perDay: hours * PER_HOUR,
  races,
});

/** The one-hour lives the tables are averaged over, a seed each. */
export function averaged(has: ReadonlySet<string>, seed = 1, count = SEEDS, outcomes = new Outcomes()): State[] {
  return Array.from({ length: count }, (_, i) => play(player(1, MANY), has, seed + i, outcomes));
}

export function lives(has: ReadonlySet<string>, seed = 1, count = SEEDS): Lives {
  const outcomes = new Outcomes();
  const [short, hour, long] = HOURS.map((x) => play(player(x, 1800), has, seed, outcomes));
  return {
    short,
    hour,
    long,
    endless: play(player(1, 300 * PER_HOUR), has, seed, outcomes),
    many: averaged(has, seed, count, outcomes),
  };
}
