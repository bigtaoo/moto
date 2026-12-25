// P12: where the player's power comes from, for the page behind the number in the lobby (src/view/lab/powerPage.ts).
//
// Power is the root of attack times defence with a little on top (./power.ts), so the sources make each other worth
// more and cannot simply be added: whichever is counted first gets less. Each is given what it adds on average over
// every order they could be counted in (its Shapley value). That goes by no order, gives the same for the same
// numbers, and comes to exactly the power less the 1000 everybody has. There is no second formula here: `powerOf` is
// asked once for every set of sources, 128 times at the most.

import type { Save } from '../../meta';
import { total } from './build';
import type { Adds, DeptId } from './dept';
import { power, powerOf } from './power';
import { classOf } from './price';
import type { Lab } from './run';

/** A department, or one of the mod bay's two: the ride in use and the weapon packed. */
export type Source = DeptId | 'ride' | 'weapon';
export interface Share {
  of: Source;
  n: number;
}

/** What everybody has. */
export const BARE = powerOf(total([]), 0);

/** The mod bay's numbers are the ride's but for `packed`, which is the weapon's (src/lab/mods/rules.ts `addOf`). */
function sources(lab: Lab, save: Save, now: number): { of: Source; add: Adds }[] {
  return lab.adds(save, now).flatMap(({ id, add }): { of: Source; add: Adds }[] => {
    if (id !== 'mods') return [{ of: id, add }];
    const { packed = 0, ...ride } = add;
    return [
      { of: 'ride', add: ride },
      { of: 'weapon', add: { packed } },
    ];
  });
}

/** What each source is worth of the power shown now, the most first and without those worth nothing: whole numbers
 *  that come to `power(lab, save, now) - BARE`. */
export function shares(lab: Lab, save: Save, now: number): Share[] {
  const cls = classOf(save);
  const alone = (add: Adds): number => powerOf(total([add]), cls) - BARE;
  // one that moves nothing by itself moves nothing with the others either: money, data, knacks
  const from = sources(lab, save, now).filter((s) => alone(s.add) > 0 || moves(s.add));
  const n = from.length;
  const worth = Array.from({ length: 1 << n }, (_, set) =>
    powerOf(total(from.filter((_, i) => set & (1 << i)).map((s) => s.add)), cls),
  );
  // how often a set of `k` others stands before a source, over all the orders: k! (n - 1 - k)! / n!
  const often: number[] = [1 / n];
  for (let k = 1; k < n; k++) often[k] = (often[k - 1] * k) / (n - k);
  const size = (set: number): number => from.filter((_, i) => set & (1 << i)).length;
  const exact = from.map((_, i) =>
    worth.reduce((sum, w, set) => (set & (1 << i) ? sum : sum + often[size(set)] * (worth[set | (1 << i)] - w)), 0),
  );
  return whole(exact, power(lab, save, now) - BARE)
    .map((n, i) => ({ of: from[i].of, n }))
    .filter((s) => s.n > 0)
    .sort((a, b) => b.n - a.n);
}

/** Whether power counts any of it, be it too little to show alone. */
const moves = (a: Adds): boolean => !!(a.attack || a.packed || a.defence || a.top || a.accel || a.push || a.steer);

/** `parts` in whole numbers that come to `sum`: each rounded down, and what is missing to those that lost the most. */
function whole(parts: readonly number[], sum: number): number[] {
  const out = parts.map((p) => Math.floor(p + 1e-9));
  const lost = parts.map((p, i) => [p - out[i], i]).sort((a, b) => b[0] - a[0]);
  for (let left = sum - out.reduce((a, b) => a + b, 0), k = 0; left > 0 && k < lost.length; left--, k++)
    out[lost[k][1]]++;
  return out;
}
