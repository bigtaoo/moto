// G20: a league race as the race is given it: everything the lab has built, whole, and seven of the group with
// their own numbers. All of it goes in through WorldOpts; the sim knows nothing of leagues.

import type { Save } from '../../meta';
import { careerGear, DIVISIONS } from '../../sim/ladder';
import type { Upgrades, WorldOpts } from '../../sim/types';
import { toBuild, total } from '../core/build';
import type { Add } from '../core/dept';
import { buildOf, fieldOf, meetOf } from './field';
import { askedFor, cellOf } from './table';

/** The garage's levels, or those a career has at the group's season if they are better: the garage of a class
 *  just begun is empty, and a group is not. */
export function fittedFor(up: Upgrades, g: number): Upgrades {
  const lent = careerGear(DIVISIONS.length - 1, cellOf(g).tier).up;
  const one = (k: keyof Upgrades) => Math.max(up[k], lent[k]);
  return { top: one('top'), steer: one('steer'), hp: one('hp') };
}

/** Race `n` of week `w` in group `g`. `length`: the page's own (`?len=`), for the tests. */
export function leagueOpts(
  save: Pick<Save, 'up' | 'garage'>,
  at: { w: number; g: number; n: number },
  adds: readonly Add[],
  length?: number,
): WorldOpts {
  const { cls, tier } = cellOf(at.g);
  const meet = meetOf(at.w, at.g, at.n);
  const all = fieldOf(at.w, at.g);
  return {
    seed: meet.seed,
    upgrades: fittedFor(save.up, at.g),
    grudges: [],
    length,
    div: meet.div,
    tier,
    endless: 0,
    rookie: -1,
    vehicle: save.garage.cur,
    build: toBuild(total(adds), cls, askedFor(at.g)),
    rivalBuild: meet.foes.map((i) => buildOf(all[i], at.g)),
    cls,
  };
}
