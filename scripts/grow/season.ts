// The seasons above class D, each held against races really run there (§3.3.220). The probe table (probe.tsv) knows
// one season of the classes above D, the second of A, without the class's own rivals (`HARD`), weapons, bosses and
// mutators; these are in the races of scripts/grow/podium.ts. What a player there gets is the table's share of
// podiums and wins, times what the season's own races gave over what the table said at the same power.

import { steep } from '../../src/lab/core/build';
import { measured } from './stamp';
import type { At, Means } from './outcome';

/** The bot of podium.ts, and the power of its `--at rec`. */
const BY = { skill: 0.8, rec: 0.95 };
type Cell = readonly [power: number, top: number, top3: number, wins: number, recTop3: number, recWins: number];
/** C to Legend, season by season: at the simulator's own power there (over the season's, and its share of the lab's
 *  top speed) the podiums and wins of a hundred, then both at the recommended power. 400 races a cell, ±4 to 5. */
const RUN = measured<readonly (readonly Cell[])[]>(
  58,
  'scripts/grow/podium.ts --at real、--at rec',
  // biome-ignore format: a season a cell
  [
    [[1.03, 0.64, 63.7, 39, 51.5, 24], [0.99, 0.68, 71, 45.8, 55, 23.5], [1.02, 0.86, 80.5, 46.3, 64.8, 32]],
    [[0.99, 0.67, 74, 49.8, 60.3, 32.8], [1.02, 0.7, 74.5, 46.8, 55.3, 29], [1.03, 0.8, 87.3, 59.5, 69.8, 38]],
    [[1.1, 0.65, 84.5, 63.8, 46.5, 20.5], [1.09, 0.74, 76.8, 52.8, 53.5, 20], [1.03, 0.78, 78, 46.8, 60.3, 28.5]],
    [[1.11, 0.67, 81, 55.3, 45.5, 15], [1.14, 0.76, 81, 52.5, 51.2, 25], [1.05, 0.86, 85.3, 57.3, 55.3, 24.8]],
    [[1.14, 0.76, 85.8, 60.8, 54, 23.5], [1.15, 0.82, 80.3, 49.8, 55.5, 23.5], [1.09, 0.96, 79.8, 55, 60.5, 26.8]],
    [[1.14, 0.88, 84, 58.3, 62.3, 25], [1.17, 0.89, 78.3, 48.8, 59.8, 27.5], [1.11, 0.98, 77.3, 46, 66.8, 31.5]],
  ],
);

type Shares = Pick<Means, 'top3' | 'wins'>;
const cache = new Map<string, { low: Shares; high: Shares }>();

/** What to multiply the table's podiums and wins by, `power` being the player's over the season's. */
export function season(at: Pick<At, 'cls' | 'tier'>, power: number, table: (a: At) => Means): Shares {
  const cell = RUN[at.cls - 1]?.[at.tier];
  if (!cell) return { top3: 1, wins: 1 };
  const [real, top, top3, wins, recTop3, recWins] = cell;
  const key = `${at.cls},${at.tier}`;
  let by = cache.get(key);
  if (!by) {
    const over = (p: number, lab: number, t: number, w: number): Shares => {
      const all = [0, 1, 2, 3, 4].map((div) => table({ ...at, ratio: steep(p), lab, div, skill: BY.skill }));
      const mean = (k: 'top3' | 'wins') => all.reduce((n, m) => n + m[k], 0) / all.length;
      return { top3: t / 100 / mean('top3'), wins: w / 100 / mean('wins') };
    };
    by = { low: over(BY.rec, 0, recTop3, recWins), high: over(real, top, top3, wins) };
    cache.set(key, by);
  }
  const u = Math.min(1, Math.max(0, (power - BY.rec) / Math.max(0.01, real - BY.rec)));
  const mix = (k: 'top3' | 'wins') => by.low[k] + (by.high[k] - by.low[k]) * u;
  return { top3: mix('top3'), wins: mix('wins') };
}
