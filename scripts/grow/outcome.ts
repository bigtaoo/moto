// A race without running it (G00): the probe table read at a power ratio, and one finish drawn from it.

import { readTable, type Row } from './table';

export interface At {
  /** Player's strength over the field's. */
  ratio: number;
  cls: number;
  tier: number;
  div: number;
  /** Share of the class's lab top speed the player has. */
  lab: number;
  /** 0 a first-timer, 1 the rider the ladder was tuned with. */
  skill: number;
}

const MEANS = ['wins', 'top3', 'kos', 'downs', 'crashes', 'near', 'shoves', 'show', 'time'] as const;
export type Means = Record<(typeof MEANS)[number], number>;

const between = (xs: readonly number[], x: number): [number, number, number] => {
  let i = 0;
  while (i < xs.length - 2 && x > xs[i + 1]) i++;
  if (xs.length === 1) return [0, 0, 0];
  return [i, i + 1, Math.min(1, Math.max(0, (x - xs[i]) / (xs[i + 1] - xs[i])))];
};

const AXES = ['step', 'div', 'skill', 'ratio'] as const;

/** One season's rows: the values along each axis, and the means of every cell in one flat list. */
interface Grid {
  axes: number[][];
  cells: Float64Array;
}

function grid(rows: Row[]): Grid {
  const axes = AXES.map((k) => [...new Set(rows.map((r) => r[k]))].sort((a, b) => a - b));
  const size = axes.reduce((n, x) => n * x.length, 1);
  const cells = new Float64Array(size * MEANS.length).fill(Number.NaN);
  for (const r of rows) {
    const at = AXES.reduce((n, k, i) => n * axes[i].length + axes[i].indexOf(r[k]), 0);
    MEANS.forEach((k, i) => {
      cells[at * MEANS.length + i] = r[k];
    });
  }
  if (cells.includes(Number.NaN)) throw new Error('the probe table has a hole: run scripts/grow/measure.ts');
  return { axes, cells };
}

export class Outcomes {
  private readonly grids = new Map<string, Grid>();

  constructor(rows = readTable()) {
    const race = rows.filter((r) => r.kind === 'race');
    for (const name of new Set(race.map((r) => r.name)))
      this.grids.set(name, grid(race.filter((r) => r.name === name)));
  }

  /** The means at a point of the table, straight lines between the cells and flat past its edges. */
  means(a: At): Means {
    const g = this.grids.get(a.cls ? 'up' : `D${a.tier + 1}`);
    if (!g) throw new Error('the probe table has no rows for this class: run scripts/grow/measure.ts');
    const at = [a.lab, a.div, a.skill, a.ratio].map((x, i) => between(g.axes[i], x));
    const sum = MEANS.map(() => 0);
    for (let corner = 0; corner < 16; corner++) {
      let w = 1;
      let cell = 0;
      for (let i = 0; i < 4; i++) {
        const up = (corner >> i) & 1;
        w *= up ? at[i][2] : 1 - at[i][2];
        cell = cell * g.axes[i].length + at[i][up];
      }
      if (w) for (let k = 0; k < sum.length; k++) sum[k] += w * g.cells[cell * MEANS.length + k];
    }
    return Object.fromEntries(MEANS.map((k, i) => [k, sum[i]])) as Means;
  }

  /** A place drawn from the means: the win and podium shares are the table's, the rest is spread over 4 to 8. */
  static place(m: Means, u: number): number {
    if (u < m.wins) return 1;
    if (u < m.top3) return u < (m.wins + m.top3) / 2 ? 2 : 3;
    const v = (u - m.top3) / Math.max(1e-9, 1 - m.top3);
    return 4 + Math.min(4, Math.floor(5 * v * v)); // nearer fourth than last
  }
}
