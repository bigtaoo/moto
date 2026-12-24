// G21: a hunt as the race is given it. The player's numbers count whole against the boss's; all of it goes in
// through WorldOpts.

import type { Save } from '../../meta';
import type { Build } from '../../sim/build';
import { careerGear, DIVISIONS } from '../../sim/ladder';
import type { Upgrades, WorldOpts } from '../../sim/types';
import { foeOf, toBuild, total } from '../core/build';
import type { Add } from '../core/dept';
import type { Hunt } from './state';
import { askedFor, BAR, BOSSES, bossIn, cellOf, lengthOf } from './table';

/** The lab's sum as the sim's block at level `lv`. */
export function blockAt(adds: readonly Add[], lv: number): Build {
  const { cls, tier } = cellOf(lv);
  const t = total([...adds]);
  const foe = foeOf(cls, tier);
  // the sim has its rivals from the class and the season; the level's may be worth more, so the player is worth less
  const less = foe / askedFor(lv);
  for (const k of ['attack', 'defence', 'wingAttack', 'wingDefence'] as const) t[k] = (1000 + t[k]) * less - 1000;
  return toBuild(t, cls, foe);
}

/** The garage's levels, or those a career has at the level's season if they are better: the garage of a class just
 *  begun is empty, and the boss's crew is not (as in src/lab/league/ride.ts). */
export function fittedFor(up: Upgrades, lv: number): Upgrades {
  const lent = careerGear(DIVISIONS.length - 1, cellOf(lv).tier).up;
  const one = (k: keyof Upgrades) => Math.max(up[k], lent[k]);
  return { top: one('top'), steer: one('steer'), hp: one('hp') };
}

/** Run `n` of a week: a number of its own for each, and the same one when it is started over. */
const seedOf = (w: number, n: number): number => ((w * 1009 + n * 7919 + 21) % 1_000_003) + 1;

/** The week's next run. */
export function huntOpts(
  save: Pick<Save, 'up' | 'garage'>,
  p: Pick<Hunt, 'w' | 'lv' | 'n'>,
  adds: readonly Add[],
): WorldOpts {
  const { cls, tier } = cellOf(p.lv);
  const { who, div, road } = BOSSES[bossIn(p.w)];
  return {
    seed: seedOf(p.w, p.n),
    upgrades: fittedFor(save.up, p.lv),
    grudges: [],
    // never the page's own (`?len=`): the ninety seconds end the run
    length: lengthOf(cls),
    div,
    tier,
    ...(road === undefined ? null : { road }),
    endless: 0,
    rookie: -1,
    vehicle: save.garage.cur,
    hunt: { who, hp: BAR },
    build: blockAt(adds, p.lv),
    cls,
  };
}
