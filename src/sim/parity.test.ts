import { describe, expect, it } from 'vitest';
import { PLAIN, through } from './build';
import { CLASSES } from './classes';
import { race } from './testRace';
import type { WorldOpts } from './types';
import { World } from './world';

const SEEDS = [1, 2, 3];
const opts = (tier: number, seed: number): WorldOpts => ({
  seed,
  div: seed,
  tier,
  upgrades: { top: 2, steer: 2, hp: 2 },
  vehicle: 2,
});

/** The season's races without a class: what every class's cell is held to, ridden once. */
const before = [0, 1, 2].map((tier) =>
  SEEDS.map((seed) => ({ plain: new World(opts(tier, seed)), result: race(opts(tier, seed)) })),
);

// 21 cells (G02). Level with the field, the two factors cancel out on every blow: as many blows to a knock-off
// as in the same season's race without them, so the same race. The field's extra speed, and the steering that
// goes with it, is taken off here; the ladder's own test holds that half. So are the class's own roads and rules
// (G18a): asked for by id, the road is class D's and nothing else is added.
describe('level with the rivals is the race class D always was', () => {
  it.each(CLASSES.flatMap((c, cls) => c.foe.map((foe, tier) => ({ cls, tier, foe }))))(
    'class $cls, season $tier',
    ({ cls, tier, foe }) => {
      for (const [i, seed] of SEEDS.entries()) {
        const { plain, result } = before[tier][i];
        const build = { ...PLAIN, dealt: foe, taken: through(foe) };
        const level = race({ ...opts(tier, seed), cls, build, road: seed }, (w) => {
          for (const [k, r] of w.riders.entries())
            Object.assign(r, { top: plain.riders[k].top, steer: plain.riders[k].steer });
          w.div.top = plain.div.top;
        });
        expect(level, `seed ${seed}`).toEqual(result);
      }
    },
  );
});
