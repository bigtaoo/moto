// biome-ignore-all lint/suspicious/noApproximativeNumericConstant: 0.693 and 1.443 below are measured ratios
// The seasons above class D, each held against races really run there (§3.3.220). The probe table (probe.tsv) knows
// one season of the classes above D, the second of A, without the class's own rivals (`HARD`), weapons, bosses and
// mutators; these are in the races of scripts/grow/podium.ts. What a player there gets is the table's share of
// podiums and wins, times what the season's own races gave over what the table said at the same power.

import { steep } from '../../src/lab/core/build';
import { measured } from './stamp';
import type { At, Means } from './outcome';

/** The bot of podium.ts. */
const SKILL = 0.8;
/** One measurement: the player's power over that of the rivals on the road (`HARD` in it), their share of the lab's
 *  top speed, and the podiums and wins of a hundred. */
type Point = readonly [over: number, top: number, top3: number, wins: number];
/** C to Legend, a season a line: at four fifths of the recommended power, at the whole of it, as a career gets there,
 *  and at half as much again. 400 races a point, ±4 to 5. Held against the road's rivals, a row says the same whatever `HARD` is. */
const RUN = measured<readonly (readonly Point[])[]>(
  59,
  'scripts/grow/podium.ts --at rec --times 0.8、--at rec、--at real、--at real --times 1.5',
  // biome-ignore format: a season a line
  [
    /* C1 */ [[0.608, 0, 58.3, 33.5], [0.76, 0, 74.8, 48.8], [0.829, 0.64, 84.5, 61.5], [1.243, 0.64, 93.3, 83.3]],
    /* C2 */ [[0.535, 0, 60.3, 37], [0.669, 0, 60.3, 37], [0.73, 0.78, 64.8, 38.5], [1.095, 0.78, 93.3, 77]],
    /* C3 */ [[0.679, 0, 56.8, 33], [0.848, 0, 75.5, 48.5], [0.933, 0.95, 79.8, 60], [1.399, 0.95, 91.3, 74]],
    /* B1 */ [[0.613, 0, 32, 15], [0.766, 0, 51, 28], [0.858, 0.7, 70.8, 49.3], [1.286, 0.7, 96, 88.8]],
    /* B2 */ [[0.673, 0, 33.8, 15.5], [0.841, 0, 52.8, 27.5], [1, 0.74, 82, 62.3], [1.501, 0.74, 95.5, 82.5]],
    /* B3 */ [[0.691, 0, 26.8, 11.8], [0.864, 0, 49.5, 26.8], [0.994, 0.94, 81.5, 55.5], [1.49, 0.94, 92.3, 79]],
    /* A1 */ [[0.585, 0, 44.8, 23.8], [0.731, 0, 58.5, 32.5], [0.841, 0.74, 80.5, 61.8], [1.261, 0.74, 94.8, 84]],
    /* A2 */ [[0.628, 0, 44.8, 19], [0.785, 0, 61.3, 37], [0.983, 0.78, 85.3, 69], [1.474, 0.78, 96.8, 85]],
    /* A3 */ [[0.603, 0, 43, 22.3], [0.754, 0, 44, 22.3], [0.918, 0.99, 73.3, 49.3], [1.377, 0.99, 91.8, 76.5]],
    /* S1 */ [[0.58, 0, 38.8, 17.8], [0.725, 0, 51.7, 25.3], [0.873, 0.85, 86.3, 67.8], [1.31, 0.85, 95.5, 82.8]],
    /* S2 */ [[0.623, 0, 43.8, 18.5], [0.779, 0, 57.3, 30.8], [1.04, 0.91, 91.3, 74], [1.56, 0.91, 94, 80.8]],
    /* S3 */ [[0.65, 0, 39.3, 16.3], [0.812, 0, 47, 20.8], [1.008, 0.99, 83.5, 61.5], [1.512, 0.99, 94, 76.3]],
    /* SS1 */ [[0.594, 0, 40.8, 19], [0.742, 0, 52, 29.8], [0.918, 0.92, 86, 64], [1.377, 0.92, 90.8, 76]],
    /* SS2 */ [[0.555, 0, 46.5, 19], [0.693, 0, 44.8, 19.8], [0.909, 0.97, 85.3, 65], [1.363, 0.97, 86, 67.5]],
    /* SS3 */ [[0.555, 0, 43.8, 18.3], [0.693, 0, 42.8, 18.3], [0.844, 0.99, 78.3, 57.3], [1.266, 0.99, 85.8, 59.8]],
    /* Legend1 */ [[0.585, 0, 41, 13.3], [0.731, 0, 47.3, 18.8], [0.944, 0.89, 82.8, 57], [1.416, 0.89, 90, 72]],
    /* Legend2 */ [[0.585, 0, 36.8, 11.5], [0.731, 0, 38, 11.8], [0.959, 0.95, 81.3, 61], [1.439, 0.95, 87, 66.3]],
    /* Legend3 */ [[0.598, 0, 36.5, 13.5], [0.748, 0, 41.8, 13.8], [0.88, 1, 74, 46], [1.32, 1, 86, 62.3]],
  ],
);

type Shares = Pick<Means, 'top3' | 'wins'>;
const cache = new Map<number, { over: number; by: Shares }[]>();

/** What to multiply the table's podiums and wins by, `over` being the player's power over the road's rivals. */
export function season(at: Pick<At, 'cls' | 'tier'>, over: number, table: (a: At) => Means): Shares {
  const n = 3 * (at.cls - 1) + at.tier;
  const cell = at.cls ? RUN[n] : undefined;
  if (!cell) return { top3: 1, wins: 1 };
  let points = cache.get(n);
  if (!points) {
    points = cell.map(([x, lab, top3, wins]) => {
      const all = [0, 1, 2, 3, 4].map((div) => table({ ...at, ratio: steep(x), lab, div, skill: SKILL }));
      const mean = (k: 'top3' | 'wins') => all.reduce((sum, m) => sum + m[k], 0) / all.length;
      return { over: x, by: { top3: top3 / 100 / mean('top3'), wins: wins / 100 / mean('wins') } };
    });
    cache.set(n, points);
  }
  let i = 0;
  while (i < points.length - 2 && over > points[i + 1].over) i++;
  const [a, b] = [points[i], points[i + 1]];
  const u = Math.min(1, Math.max(0, (over - a.over) / (b.over - a.over)));
  const mix = (k: 'top3' | 'wins') => a.by[k] + (b.by[k] - a.by[k]) * u;
  return { top3: mix('top3'), wins: mix('wins') };
}
