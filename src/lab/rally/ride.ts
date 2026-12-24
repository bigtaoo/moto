// G12: a stage as the race is given it. The lab's own numbers, what the run has picked up on top, against the
// level's class. All of it goes in through WorldOpts; the sim knows nothing of rallies.

import type { Save } from '../../meta';
import type { Build } from '../../sim/build';
import { careerGear, DIVISIONS, VEHICLES } from '../../sim/ladder';
import type { Upgrades, WorldOpts } from '../../sim/types';
import { foeOf, toBuild, total } from '../core/build';
import type { Adds } from '../core/dept';
import { type Fit, fitOf, modAt } from './mods';
import { routeOf } from './route';
import type { Run } from './run';
import { BITE, cellOf, lengthOf, rivalsAt } from './table';

/** The lab's sum (`adds`) and the run's mods as the sim's block at level `lv`. */
export function blockAt(adds: readonly Adds[], f: Fit, lv: number): Build {
  const { cls, tier } = cellOf(lv);
  const t = total([...adds, ...f.add]);
  const foe = foeOf(cls, tier);
  // the sim has its rivals from the class and the season; the level's are worth more, so the player is worth less
  const less = foe / rivalsAt(lv);
  for (const k of ['attack', 'defence', 'wingAttack', 'wingDefence'] as const)
    t[k] = (((1000 + t[k]) * f.of[k]) / 1000) * less - 1000;
  return toBuild(t, cls, foe);
}

/** The garage's levels, or those a career has at the level's season if they are better (the garage of a class just
 *  begun is empty, and the rally's rivals are not the first cup's), less this run's damage. */
export function fittedFor(save: Pick<Save, 'up'>, r: Pick<Run, 'lv' | 'wear'>): Upgrades {
  const lent = careerGear(DIVISIONS.length - 1, cellOf(r.lv).tier).up;
  const one = (k: keyof Upgrades) => Math.max(0, Math.max(save.up[k], lent[k]) - r.wear * BITE);
  return { top: one('top'), steer: one('steer'), hp: one('hp') };
}

/** The rule the next stage is ridden under: the last pick's, if that was a curse. */
export const curseOf = (r: Pick<Run, 'at' | 'picks'>) => (r.at > 0 ? modAt(r.picks[r.at - 1])?.curse : undefined);

/** The run's next stage. `length`: the page's own (`?len=`), for the tests. */
export function stageOpts(save: Save, r: Run, adds: readonly Adds[], length?: number): WorldOpts {
  const { cls, tier } = cellOf(r.lv);
  const s = routeOf(r.w, r.lv)[r.at];
  const f = fitOf(r.picks);
  const { mate } = total(adds);
  return {
    seed: s.seed,
    upgrades: fittedFor(save, r),
    grudges: [],
    length: length ?? lengthOf(tier),
    div: s.div,
    tier,
    endless: 0,
    rookie: -1,
    vehicle: save.garage.cur,
    weapon: f.weapon,
    mutator: curseOf(r),
    wingman: f.mate,
    ...(f.mate && mate ? { mate } : {}),
    build: blockAt(adds, f, r.lv),
    cls,
  };
}

/** Whether mod `i` would do anything for this run: a cap already reached, a weapon already in hand and a knack the
 *  ride has make an offer of nothing. */
export function useful(save: Pick<Save, 'garage'>, r: Run, adds: readonly Adds[], i: number): boolean {
  const m = modAt(i);
  if (!m) return false;
  const was = fitOf(r.picks);
  if (m.weapon) return !was.weapon;
  if (m.mate) return !was.mate;
  if (m.deed === 'tape') return r.wear >= 0.2;
  if (m.deed === 'slip') return !r.picks.includes(i) && r.slips === 1;
  if (m.purse || m.deed) return !r.picks.includes(i);
  if (m.curse) return true;
  if (m.add?.wingAttack) return was.mate && !r.picks.includes(i);
  if (m.add?.perk2) return m.add.perk2 !== VEHICLES[save.garage.cur]?.perk && !was.add.some((a) => a.perk2);
  const with1 = blockAt(adds, fitOf([...r.picks, i]), r.lv);
  const now = blockAt(adds, was, r.lv);
  const more = (a: object, b: object): boolean =>
    Object.entries(a).some(([k, v]) => {
      const u = (b as Record<string, unknown>)[k];
      if (typeof v === 'object' && v && u) return more(v, u as object);
      // `taken` is one over the defence: less of it is more
      return typeof v === 'number' && (k === 'taken' ? v < (u as number) : v > (u as number));
    });
  return more(with1, now);
}
