// G07: the research department in the game -- what a race pays, what has been bought (`save.lab.research`, a list
// of levels a line), and buying. The numbers are in ./tree.ts. Chunk `lab.research`.

import { event } from '../../funnel';
import { wordsOf } from '../../i18n/lab';
import type { ResearchKey } from '../../i18n/lab/research/en.research';
import type { Save } from '../../meta';
import type { LabSave, Rules, Step } from '../core/dept';
import { ahead, type Bulk } from '../core/bulk';
import { classOf } from '../core/price';
import { lab } from '../core/run';
import { count, isRec, part } from '../core/state';
import { can, give, spend } from '../core/wallet';
import {
  allAdd,
  type Basics,
  basicCost,
  basicStep,
  costOf,
  counted,
  dataFor,
  deepEnough,
  LAYERS,
  LEVELS,
  levelsIn,
  type Deeds,
  type Line,
  LINES,
  MOST_BASIC,
  openLayers,
  PAST_PAY,
  shut,
  stepAdd,
  type Tree,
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

/** Levels of each line's last node (G22), in `basic` beside the lines. A number that came in broken is none. */
export function basicsOf(save: LabSave): Basics {
  const r = save.lab.research;
  const p = isRec(r) && isRec(r.basic) ? r.basic : {};
  const level = (v: unknown): number => {
    const n = count(v) ?? 0;
    return n > MOST_BASIC ? 0 : n;
  };
  return Object.fromEntries(LINES.map((k) => [k, level(p[k])])) as Record<Line, number>;
}

/** The licence class research goes by: D until there is a licence hall to be promoted in (G10). */
export const classNow = (save: LabSave): number => (lab.shell('licence') ? classOf(save as Save) : 0);

/** What the results card has to say. */
export interface Note {
  data: number;
  deeds: Deeds;
}

/** The next levels of layer `t` there is cash and data for, `most` at most (P12); none if it is locked. */
export function levelsAhead(save: LabSave, line: Line, t: number, most = LEVELS): Bulk {
  const l = treeOf(save)[line];
  const has = levelsIn(l, t);
  const open = t >= 1 && t <= LAYERS && !shut(l, t, classNow(save));
  return ahead(save as Save, open ? Math.min(most, LEVELS - has) : 0, (k) => costOf(t, has + k));
}

/** Buy the next `n` levels of layer `t`: false, and nothing taken, if it is locked, finished or too dear. */
export function buy(save: LabSave, line: Line, t: number, n = 1): boolean {
  const { n: got, cost } = levelsAhead(save, line, t, n);
  if (!got || got < n || !spend(save as Save, cost, 'research.buy')) return false;
  let l: readonly number[] = treeOf(save)[line];
  for (let k = 0; k < n; k++) l = withLevel(l, t);
  part(save as Save, 'research')[line] = l;
  event('res_buy', {
    line,
    layer: t,
    level: levelsIn(l, t),
    cash: cost.cash ?? 0,
    data: cost.data ?? 0,
    ...(n > 1 && { n }),
  });
  return true;
}

/** Whether a line's last node can be bought but for its price. */
export const basicOpen = (save: LabSave, line: Line): boolean =>
  deepEnough(treeOf(save)[line]) && basicsOf(save)[line] < MOST_BASIC;

/** The next levels of a line's last node there is cash and data for, `most` at most (P12). */
export function basicsAhead(save: LabSave, line: Line, most = MOST_BASIC): Bulk {
  const has = basicsOf(save)[line];
  return ahead(save as Save, basicOpen(save, line) ? Math.min(most, MOST_BASIC - has) : 0, (k) => basicCost(has + k));
}

/** Buy the next `n` levels of a line's last node, or nothing and false. */
export function buyBasic(save: LabSave, line: Line, n = 1): boolean {
  const { n: got, cost } = basicsAhead(save, line, n);
  if (!got || got < n || !spend(save as Save, cost, 'research.basic')) return false;
  const all = basicsOf(save);
  const level = all[line] + n;
  part(save as Save, 'research').basic = { ...all, [line]: level };
  event('res_buy', { line, layer: LAYERS + 1, level, cash: cost.cash ?? 0, data: cost.data ?? 0, ...(n > 1 && { n }) });
  return true;
}

/** Everything that can be bought but for its price, cheapest first. */
function next(save: LabSave): Step[] {
  const tree = treeOf(save);
  const cls = classNow(save);
  const basic = LINES.filter((line) => basicOpen(save, line)).map((line): Step => {
    const n = basicsOf(save)[line] + 1;
    return {
      key: `${line}.basic`,
      name: () => w('basicStep', { line: w(line), n }),
      cost: basicCost(n),
      add: basicStep(line, n),
      open: true,
    };
  });
  const layers = LINES.flatMap((line) =>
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
  );
  return [...layers, ...basic].sort((a, b) => (a.cost.data ?? 0) - (b.cost.data ?? 0));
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
  add: (save) => allAdd(treeOf(save), basicsOf(save)),
  next,
  dot: (save) => next(save).filter((s) => can(save as Save, s.cost)).length,
};
