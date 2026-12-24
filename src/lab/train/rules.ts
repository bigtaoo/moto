// G16: the training ground in the game -- which nodes the points went into (`save.lab.train`: a string of figures a
// tree, and the last wash), training a node, taking everything back, and the pay after a race. The points
// themselves are the archive's: they are counted off the dummy's level (src/lab/archive/levels.ts), never stored
// here. The numbers are in ./tree.ts. Chunk `lab.train`.

import { event } from '../../funnel';
import type { Save } from '../../meta';
import { weekOf } from '../../weekly';
import { trainPoints } from '../archive/levels';
import type { LabSave, Rules } from '../core/dept';
import { price } from '../core/price';
import { count, isRec, part } from '../core/state';
import { give, spend } from '../core/wallet';
import {
  addOf,
  canGrow,
  type Done,
  gainOf,
  grown,
  kindOf,
  LEVELS,
  pack,
  payFor,
  POINTS,
  spentAll,
  type Trained,
  type TreeId,
  TREES,
  unpack,
  washBase,
  washStep,
  within,
} from './tree';

/** Points earned that there are nodes for. */
export const earned = (save: LabSave): number => Math.min(POINTS, trainPoints(save as Save));

/** Where the points are. Checked every time it is read: a tree that came in broken is an empty one, and no more
 *  is trained than was earned. */
export function trained(save: LabSave): Trained {
  const p = save.lab.train;
  const of = (id: TreeId) => unpack(isRec(p) ? p[id] : '');
  return within({ ride: of('ride'), fight: of('fight'), stunt: of('stunt') }, earned(save));
}

/** Points not spent yet. */
export const free = (save: LabSave): number => earned(save) - spentAll(trained(save));

/** Put a point into node `i`, or as many as it still takes: false, and nothing changed, when it takes none. */
export function learn(save: LabSave, id: TreeId, i: number, all = false): boolean {
  const t = trained(save);
  const left = free(save);
  if (left < 1 || !canGrow(t[id], i)) return false;
  const n = all ? Math.min(left, LEVELS - (t[id][i] ?? 0)) : 1;
  const now = { ...t, [id]: grown(t[id], i, n) };
  for (const k of TREES) part(save as Save, 'train')[k] = pack(now[k]);
  event('train_up', { tree: id, node: i, kind: kindOf(id, i), level: now[id][i], left: left - n });
  return true;
}

/** Washes so far, less the Mondays since. A week later than this one (a clock that was put ahead) counts as this
 *  one. */
function washes(save: LabSave, now: number): number {
  const p = save.lab.train;
  const w = isRec(p) && Array.isArray(p.wash) ? p.wash : [];
  const wk = weekOf(now);
  return washStep(count(w[0]) ?? 0, Math.min(wk, count(w[1]) ?? wk), wk);
}

/** What taking every point back costs now, in dollars. */
export const washCost = (save: LabSave, now: number): number => price(save as Save, washBase(washes(save, now)));

/** Take every point back: false, and nothing changed, with nothing trained or without the money. */
export function wash(save: LabSave, now: number): boolean {
  const points = spentAll(trained(save));
  const cash = washCost(save, now);
  const step = washes(save, now) + 1;
  if (!points || !spend(save as Save, { cash }, 'train.wash')) return false;
  const p = part(save as Save, 'train');
  for (const id of TREES) p[id] = '';
  p.wash = [step, weekOf(now)];
  event('train_wash', { points, cash, step });
  return true;
}

/** What the results card has to say. */
export interface Note {
  cash: number;
  data: number;
  /** What was paid for, by how many: only what the player has trained. */
  for: Partial<Done>;
}

export const rules: Rules = {
  open: (save) => trainPoints(save as Save) > 0,
  settle(save, f): Note {
    const p = part(save as Save, 'train');
    const wk = weekOf(f.now);
    // the clock was ahead at the last wash and is right again: the price falls from this week on, not from that one
    if (Array.isArray(p.wash) && (count(p.wash[1]) ?? 0) > wk) p.wash = [count(p.wash[0]) ?? 0, wk];
    const g = gainOf(trained(save));
    const flair = f.w?.flair;
    const did: Done = {
      near: flair?.near ?? 0,
      ko: f.w?.kos ?? 0,
      fall: f.falls,
      stunt: (flair?.bowls ?? 0) + (flair?.taunts ?? 0),
    };
    const paid = payFor(g, did, f.share, f.data);
    const got = { cash: price(save as Save, paid.cash), data: paid.data };
    if (got.cash || got.data) give(save as Save, got, 'train.race');
    const pays = (k: keyof Done) => did[k] > 0 && !!(g[k] || (k === 'fall' && g.crash));
    const keys = (['fall', 'stunt', 'ko', 'near'] as const).filter(pays);
    return { ...got, for: Object.fromEntries(keys.map((k) => [k, did[k]])) };
  },
  add: (save) => addOf(gainOf(trained(save))),
  dot: (save) => free(save),
};
