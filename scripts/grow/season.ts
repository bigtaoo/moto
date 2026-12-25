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
    [[1.03, 0.65, 67.5, 40.5, 51.5, 24], [1.03, 0.75, 73.5, 48.3, 55, 23.5], [1.05, 0.91, 80.5, 52, 64.8, 32]],
    [[1.03, 0.71, 83.3, 57.3, 60.3, 32.8], [1.03, 0.76, 83, 52.5, 55.3, 29], [1.07, 0.8, 90, 60.3, 69.8, 38]],
    [[1.13, 0.68, 87.5, 61.3, 46.5, 20.5], [1.1, 0.76, 79, 50.3, 53.5, 20], [1.05, 0.82, 81.3, 52.3, 60.3, 28.5]],
    [[1.12, 0.7, 84.8, 59.8, 45.5, 15], [1.16, 0.76, 84.8, 60.8, 51.2, 25], [1.06, 0.89, 85.3, 59, 55.3, 24.8]],
    [[1.11, 0.81, 84.3, 57.3, 54, 23.5], [1.15, 0.83, 78.8, 51.5, 55.5, 23.5], [1.12, 0.97, 73.8, 48.3, 60.5, 26.8]],
    [[1.15, 0.88, 79.3, 51.5, 62.3, 25], [1.2, 0.92, 77.5, 51.5, 59.8, 27.5], [1.14, 0.99, 77.3, 53, 66.8, 31.5]],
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
