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
  58,
  'scripts/grow/podium.ts --at rec --times 0.8、--at rec、--at real、--at real --times 1.5',
  // biome-ignore format: a season a line
  [
    /* C1 */ [[0.608, 0, 51.5, 24], [0.76, 0, 65, 39], [0.854, 0.7, 85.8, 60.5], [1.281, 0.7, 94.8, 79]],
    /* C2 */ [[0.535, 0, 55.3, 24.8], [0.669, 0, 55.3, 24.8], [0.755, 0.81, 61, 36.8], [1.133, 0.81, 91.5, 71.3]],
    /* C3 */ [[0.679, 0, 44.8, 19.5], [0.848, 0, 65.8, 32.3], [0.948, 0.98, 77.3, 51.5], [1.422, 0.98, 92.5, 71.3]],
    /* B1 */ [[0.613, 0, 23.8, 9], [0.766, 0, 42.5, 17.8], [0.886, 0.74, 75, 44.8], [1.329, 0.74, 93.8, 81.8]],
    /* B2 */ [[0.673, 0, 22, 7.3], [0.841, 0, 40.3, 16.3], [1.008, 0.78, 82, 53.3], [1.513, 0.78, 95.5, 76.5]],
    /* B3 */ [[0.691, 0, 23, 7.8], [0.864, 0, 43, 16.8], [1.001, 0.97, 78, 47.8], [1.501, 0.97, 92, 66]],
    /* A1 */ [[0.585, 0, 28.5, 10.3], [0.731, 0, 45.3, 21], [0.843, 0.77, 71.3, 46.3], [1.265, 0.77, 96, 81.5]],
    /* A2 */ [[0.628, 0, 32.5, 11.5], [0.785, 0, 50.7, 22.5], [1.001, 0.82, 83.8, 61.3], [1.502, 0.82, 92.8, 76.3]],
    /* A3 */ [[0.603, 0, 33.3, 9], [0.754, 0, 34.3, 10.3], [0.927, 1, 71.5, 42.5], [1.391, 1, 93, 73.5]],
    /* S1 */ [[0.58, 0, 29.5, 7], [0.725, 0, 38.5, 15.3], [0.882, 0.87, 81, 54.3], [1.324, 0.87, 94.3, 80.3]],
    /* S2 */ [[0.623, 0, 34.3, 11.5], [0.779, 0, 43.5, 15.8], [1.051, 0.94, 86, 61.3], [1.576, 0.94, 93, 75]],
    /* S3 */ [[0.65, 0, 29.8, 8], [0.812, 0, 38.8, 15.8], [1.012, 1, 83, 56.5], [1.518, 1, 91.3, 70.8]],
    /* SS1 */ [[0.594, 0, 36.5, 12.8], [0.742, 0, 49.8, 22], [0.919, 0.95, 84.8, 57.5], [1.379, 0.95, 85.8, 65.8]],
    /* SS2 */ [[0.555, 0, 40.5, 15], [0.693, 0, 42.5, 13.8], [0.876, 1, 79.5, 53], [1.314, 1, 85, 58]],
    /* SS3 */ [[0.555, 0, 41.3, 13.3], [0.693, 0, 41.8, 13.3], [0.823, 1, 70.5, 38.3], [1.235, 1, 77, 51.5]],
    /* Legend1 */ [[0.585, 0, 33.3, 6.8], [0.731, 0, 43.8, 16], [0.953, 0.9, 80.3, 52.5], [1.43, 0.9, 85.3, 65.8]],
    /* Legend2 */ [[0.585, 0, 36.3, 11.8], [0.731, 0, 38.8, 11.5], [0.962, 1, 79.5, 49.5], [1.443, 1, 82.8, 57.3]],
    /* Legend3 */ [[0.598, 0, 36.5, 13], [0.748, 0, 40.3, 16], [0.884, 1, 68.8, 41.5], [1.326, 1, 80.3, 52.5]],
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
