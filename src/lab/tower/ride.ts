// G19: a floor as the race is given it. The lab's own numbers against the floor's class, all of it through WorldOpts;
// the sim knows nothing of towers.

import type { Save } from '../../meta';
import type { Build } from '../../sim/build';
import { careerGear, DIVISIONS } from '../../sim/ladder';
import type { Upgrades, WorldOpts } from '../../sim/types';
import { foeOf, toBuild, total } from '../core/build';
import type { Add } from '../core/dept';
import type { Floor } from './floors';
import { askedFor, lengthOf, rivalsAt } from './table';

/** The lab's sum as the sim's block on floor `f`. */
export function blockAt(adds: readonly Add[], f: Pick<Floor, 'no' | 'cls' | 'tier' | 'kind'>): Build {
  const t = total([...adds]);
  // a rider knocked out by the blow is not shoved into anything: a player who has outgrown such a floor could never
  // clear it, so there the blows are worth what the floor asks and no more
  if (f.kind === 'push')
    for (const k of ['attack', 'wingAttack'] as const) t[k] = Math.min(t[k], askedFor(f.no) - 1000);
  const foe = foeOf(f.cls, f.tier);
  // the sim has its rivals from the class and the season; the floor's are worth more or less, so the player is
  const less = foe / rivalsAt(f.no);
  for (const k of ['attack', 'defence', 'wingAttack', 'wingDefence'] as const) t[k] = (1000 + t[k]) * less - 1000;
  return toBuild(t, f.cls, foe);
}

/** The garage's levels, or those a career has at the floor's season if they are better: the garage of a class just
 *  begun is empty, and the floor's rivals are not the first cup's (as in src/lab/rally/ride.ts). */
export function fittedFor(save: Pick<Save, 'up'>, tier: number): Upgrades {
  const lent = careerGear(DIVISIONS.length - 1, tier).up;
  const one = (k: keyof Upgrades) => Math.max(save.up[k], lent[k]);
  return { top: one('top'), steer: one('steer'), hp: one('hp') };
}

/** Floor `f`. `length`: the page's own (`?len=`), for the tests. */
export const floorOpts = (save: Save, f: Floor, adds: readonly Add[], length?: number): WorldOpts => ({
  seed: f.seed,
  upgrades: fittedFor(save, f.tier),
  grudges: [],
  length: length ?? lengthOf(f.tier),
  div: f.div,
  tier: f.tier,
  endless: 0,
  rookie: -1,
  vehicle: save.garage.cur,
  weapon: f.weapon,
  mutator: f.mutator,
  boss: f.kind === 'boss',
  wanted: f.kind === 'shake', // nobody shakes off a buggy that is after somebody else
  build: blockAt(adds, f),
  cls: f.cls,
});
