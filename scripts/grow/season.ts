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
    /* C1 */ [[0.634, 0, 51.4, 25.5], [0.679, 0, 51.5, 24], [0.736, 0.65, 67.5, 40.5], [1.116, 0.64, 93.8, 79.5]],
    /* C2 */ [[0.655, 0, 53.8, 26.3], [0.76, 0, 55, 23.5], [0.824, 0.75, 73.5, 48.3], [1.246, 0.74, 94, 76.8]],
    /* C3 */ [[0.731, 0, 48.5, 22.5], [0.864, 0, 64.8, 32], [0.955, 0.91, 80.5, 52], [1.424, 0.9, 91.8, 71.8]],
    /* B1 */ [[0.679, 0, 22.8, 8.1], [0.864, 0, 60.3, 32.8], [0.936, 0.71, 83.3, 57.3], [1.412, 0.7, 93, 81.8]],
    /* B2 */ [[0.704, 0, 21.3, 5.4], [0.922, 0, 55.3, 29], [1, 0.76, 83, 52.5], [1.504, 0.75, 93.5, 75.8]],
    /* B3 */ [[0.76, 0, 22.9, 6.1], [1.056, 0, 69.8, 38], [1.189, 0.8, 90, 60.3], [1.743, 0.78, 93, 71.5]],
    /* A1 */ [[0.679, 0, 27, 9.5], [0.792, 0, 46.5, 20.5], [0.942, 0.68, 87.5, 61.3], [1.387, 0.63, 93.5, 77.8]],
    /* A2 */ [[0.679, 0, 31.3, 9.9], [0.826, 0, 53.5, 20], [0.957, 0.76, 79, 50.3], [1.433, 0.74, 94.3, 78]],
    /* A3 */ [[0.679, 0, 33.9, 10.3], [0.95, 0, 60.3, 28.5], [1.05, 0.82, 81.3, 52.3], [1.558, 0.81, 90.8, 67.3]],
    /* S1 */ [[0.679, 0, 29.3, 7.8], [0.792, 0, 45.5, 15], [0.933, 0.7, 84.8, 59.8], [1.386, 0.7, 94.5, 74.5]],
    /* S2 */ [[0.679, 0, 31.6, 10.4], [0.826, 0, 51.2, 25], [1.009, 0.76, 84.8, 60.8], [1.508, 0.75, 92.3, 74.5]],
    /* S3 */ [[0.679, 0, 30.8, 8.8], [0.95, 0, 55.3, 24.8], [1.06, 0.89, 85.3, 59], [1.591, 0.88, 89, 63.3]],
    /* SS1 */ [[0.679, 0, 33.5, 11.9], [0.792, 0, 54, 23.5], [0.925, 0.81, 84.3, 57.3], [1.376, 0.8, 85.3, 65]],
    /* SS2 */ [[0.679, 0, 39.5, 13.6], [0.826, 0, 55.5, 23.5], [1, 0.83, 78.8, 51.5], [1.497, 0.82, 85.3, 63]],
    /* SS3 */ [[0.679, 0, 40.1, 13.3], [0.95, 0, 60.5, 26.8], [1.12, 0.97, 73.8, 48.3], [1.688, 0.96, 82.8, 53.5]],
    /* Legend1 */ [[0.669, 0, 33.6, 9.8], [0.864, 0, 62.3, 25], [1.045, 0.88, 79.3, 51.5], [1.537, 0.87, 89.3, 67]],
    /* Legend2 */ [[0.669, 0, 36.8, 11.8], [0.913, 0, 59.8, 27.5], [1.154, 0.92, 77.5, 51.5], [1.72, 0.91, 83.5, 55.3]],
    /* Legend3 */ [[0.669, 0, 35.4, 11.4], [1.033, 0, 66.8, 31.5], [1.239, 0.99, 77.3, 53], [1.853, 1, 83.8, 57.8]],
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
