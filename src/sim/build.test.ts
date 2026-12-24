import { describe, expect, it } from 'vitest';
import { blow, CAPS, capped, land, PLAIN, through, type Build } from './build';
import { CLASSES, LAB_TOP } from './classes';
import { race } from './testRace';
import { hashState } from './hash';
import { VEHICLES } from './ladder';
import type { WorldOpts } from './types';
import { World } from './world';

const block = (over: Partial<Build>): Build => ({ ...PLAIN, ...over });
const up = { top: 2, steer: 2, hp: 2 };

describe("the player's block (G02)", () => {
  for (const seed of [1, 2, 3, 4, 5, 6])
    it(`changes nothing when it is plain, seed ${seed}`, () => {
      const o: WorldOpts = {
        seed,
        div: seed % 5,
        upgrades: up,
        vehicle: seed % VEHICLES.length,
        wingman: seed % 2 > 0,
      };
      expect(race({ ...o, build: PLAIN })).toEqual(race(o));
    });

  it('is ignored on a level field and in a multiplayer race, with the other two', () => {
    const lab: Partial<WorldOpts> = {
      build: block({ dealt: 9000, top: 1000, perk2: 'magnet' }),
      cls: 4,
      rivalBuild: [{ dealt: 5000, taken: 1000, top: 3000 }],
    };
    const even: WorldOpts = { seed: 5, even: true };
    expect(hashState(new World({ ...even, ...lab }))).toBe(hashState(new World(even)));
    const many: WorldOpts = {
      seed: 5,
      seats: [
        { upgrades: up, vehicle: 0 },
        { upgrades: up, vehicle: 1 },
      ],
    };
    expect(hashState(new World({ ...many, ...lab }))).toBe(hashState(new World(many)));
  });

  it('leaves no trace in a race without one', () => {
    const w = new World({ seed: 1 });
    expect('build' in w).toBe(false);
    expect(w.riders.some((r) => 'dealt' in r || 'taken' in r)).toBe(false);
  });

  it('never needs one blow more for being level', () => {
    for (let a = 1000; a <= 200_000; a += 7) expect(a * through(a) * 1e-9, `${a}`).toBeGreaterThanOrEqual(1);
  });

  it('multiplies blows between the two sides only', () => {
    const w = new World({ seed: 3, cls: 3, tier: 1, wingman: true, build: block({ dealt: 2000, taken: 500_000 }) });
    const foes = w.riders.filter((r) => !r.isPlayer && !r.ally);
    const ally = w.riders.find((r) => r.ally);
    const foe = CLASSES[3].foe[1];
    expect(foes.length).toBeGreaterThan(3);
    for (const r of foes) {
      expect(blow(w.player, r)).toBeCloseTo((2000 / 1000) * (1000 / foe), 5);
      expect(blow(r, w.player)).toBeCloseTo((foe / 1000) * 0.5, 5);
    }
    expect(blow(foes[0], foes[1])).toBe(1);
    expect(ally && blow(w.player, ally)).toBe(1);
    expect(ally && blow(ally, foes[0])).toBeCloseTo(1000 / foe, 5); // the teammate has the block's `wing`
  });

  it('arms league rivals with their own numbers, the rest with the class', () => {
    const w = new World({ seed: 3, cls: 2, tier: 0, rivalBuild: [{ dealt: 3000, taken: 400_000, top: 1500 }] });
    const plain = new World({ seed: 3, cls: 2, tier: 0 });
    expect(w.riders[1]).toMatchObject({ dealt: 3000, taken: 400_000 });
    expect(w.riders[1].top).toBeCloseTo(plain.riders[1].top + 1.5, 9);
    expect(w.riders[2]).toMatchObject({ dealt: CLASSES[2].foe[0], top: plain.riders[2].top });
  });

  it('gets the ride its speed, its steering and its second knack', () => {
    const a = new World({ seed: 1, vehicle: 0 }).player;
    const w = new World({
      seed: 1,
      vehicle: 0,
      build: block({ top: 1000, steer: 1100, accel: 1200, perk2: 'two', knack: { ...PLAIN.knack, two: 1500 } }),
    });
    expect(w.player.top).toBeCloseTo(a.top + 1, 9);
    expect(w.player.steer).toBeCloseTo(a.steer * 1.1, 9);
    expect(w.player.accel).toBeCloseTo(a.accel * 1.2, 9);
    expect(w.player.spare).toBe('pan');
  });

  it('is held to its caps, the speed to the class', () => {
    const wild = block({ top: 9e9, accel: 9e9, steer: 9e9, push: 9e9, chain: 9e9, bowl: 9e9, dealt: 9e9 });
    for (let cls = 0; cls < CLASSES.length; cls++) {
      const c = capped({ ...wild, knack: { ...PLAIN.knack, heavy: 9e9 } }, cls);
      expect(c).toMatchObject({ top: LAB_TOP[cls], accel: CAPS.accel, steer: CAPS.steer, push: CAPS.push });
      expect(c).toMatchObject({ chain: CAPS.chain, bowl: CAPS.bowl, dealt: 9e9 });
      expect(c.knack).toEqual({ ...PLAIN.knack, heavy: CAPS.knack });
    }
    expect(JSON.stringify(capped(PLAIN, 0))).toBe(JSON.stringify(PLAIN));
  });
});

describe('a blow a little harder than level', () => {
  const field = CLASSES[2].foe[1];
  /** Damage done by 1000 blows of one, at attack `a` against that field. */
  const over = (a: number, side: 0 | 1) => {
    const w = new World({
      seed: 9,
      cls: 2,
      tier: 1,
      build: block({ dealt: Math.round(field * a), taken: through(field * a) }),
    });
    let sum = 0;
    for (let i = 0; i < 1000; i++) sum += side ? land(w, w.riders[1], w.player, 1) : land(w, w.player, w.riders[1], 1);
    return sum;
  };

  it('counts, in whole points, every 5% of the way', () => {
    for (const a of [0.8, 0.95, 1, 1.05, 1.1, 1.5, 3]) {
      expect(Math.abs(over(a, 0) - 1000 * a), `attack ${a}`).toBeLessThan(2);
      expect(Math.abs(over(a, 1) - 1000 / a), `defence ${a}`).toBeLessThan(2);
    }
  });
});
