// What was measured once with the bot and copied into this folder by hand, each with the SIM_VERSION it was measured
// at (§3.3.220). grow-sim.ts is red while one of them is another version's.

import { SIM_VERSION } from '../../src/sim/config';

const all: { at: number; by: string }[] = [];

/** `table`, as it was measured at `at` by the command `by`. */
export function measured<T>(at: number, by: string, table: T): T {
  all.push({ at, by });
  return table;
}

/** The numbers of another sim, a line each. */
export const stale = (now = SIM_VERSION): string[] =>
  all.filter((m) => m.at !== now).map((m) => `${m.by} 的数是 SIM_VERSION ${m.at} 量的，游戏现在是 ${now}：重跑再抄`);
