// G07: the research department in the game -- what a race pays, what has been bought (`save.lab.research`, a list
// of levels a line), and buying. The numbers are in ./tree.ts. Chunk `lab.research`.

import { event } from '../../funnel';
import { wordsOf } from '../../i18n/lab';
import type { ResearchKey } from '../../i18n/lab/research/en.research';
import type { Save } from '../../meta';
import type { LabSave, Rules, Step } from '../core/dept';
import { classOf } from '../core/price';
import { lab } from '../core/run';
import { count, isRec, part } from '../core/state';
import { can, give, spend } from '../core/wallet';
import {
  costOf,
  counted,
  dataFor,
  LAYERS,
  LEVELS,
  levelsIn,
  type Deeds,
  type Line,
  LINES,
  openLayers,
  PAST_PAY,
  shut,
  stepAdd,
  type Tree,
  treeAdd,
  withLevel,
} from './tree';

const w = wordsOf<ResearchKey>('research');

const levels = (v: unknown): number[] =>
  (Array.isArray(v) ? v.slice(0, LAYERS) : []).map((n) => Math.min(LEVELS, count(n) ?? 0));

/** What has been bought. Checked every time it is read: a line that came in broken is an empty line. */
export function treeOf(save: LabSave): Tree {
  const r = save.lab.research;
  const p = isRec(r) ? r : {};
  return Object.fromEntries(LINES.map((k) => [k, levels(p[k])])) as Record<Line, number[]>;
}

/** The licence class research goes by: D until there is a licence hall to be promoted in (G10). */
export const classNow = (save: LabSave): number => (lab.shell('licence') ? classOf(save as Save) : 0);

/** What the results card has to say. */
export interface Note {
  data: number;
  deeds: Deeds;
}

/** Buy the next level of layer `t`: false, and nothing taken, if it is locked, finished or too dear. */
export function buy(save: LabSave, line: Line, t: number): boolean {
  const l = treeOf(save)[line];
  const r = levelsIn(l, t) + 1;
  if (t < 1 || t > LAYERS || r > LEVELS || shut(l, t, classNow(save))) return false;
  const cost = costOf(t, r);
  if (!spend(save as Save, cost, 'research.buy')) return false;
  part(save as Save, 'research')[line] = withLevel(l, t);
  event('res_buy', { line, layer: t, level: r, ...cost });
  return true;
}

/** Everything that can be bought but for its price, cheapest first. */
function next(save: LabSave): Step[] {
  const tree = treeOf(save);
  const cls = classNow(save);
  return LINES.flatMap((line) =>
    openLayers(tree[line], cls).map((t): Step => {
      const r = levelsIn(tree[line], t) + 1;
      return {
        key: `${line}.${t}`,
        name: () => w('step', { line: w(line), t, r }),
        cost: costOf(t, r),
        add: stepAdd(line, tree[line], t),
        open: true,
      };
    }),
  ).sort((a, b) => (a.cost.data ?? 0) - (b.cost.data ?? 0));
}

export const rules: Rules = {
  first: (save, races) => give(save as Save, { data: PAST_PAY * races }, 'research.past'),
  settle(save, f): Note {
    const deeds = counted({
      falls: f.falls,
      kos: f.w?.kos ?? 0,
      shoves: f.w?.shoves ?? 0,
      near: f.w?.flair.near ?? 0,
    });
    const data = dataFor(deeds, f.share, f.data);
    give(save as Save, { data }, 'research.race');
    return { data, deeds };
  },
  add: (save) => treeAdd(treeOf(save)),
  next,
  dot: (save) => next(save).filter((s) => can(save as Save, s.cost)).length,
};
