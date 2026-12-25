import { describe, expect, it } from 'vitest';
import { OPEN_AT } from './opens';
import { PRIZE } from './sim/config';
import { careerGear, DIVISIONS, stage, TIERS, VEHICLES } from './sim/ladder';
import { parseSave } from './meta';
import { pickDiv, reached } from './garageRules';
import { easeOf, freeEdge, freeOdds, freeOpen, freePay, settleFree, stakes, STAKE_MIN, FREE_BACK } from './free';
import { freeStakes, purseOf, scenes, STAKE_TOP, type Scene } from './freeTracks';
import { raceOpts } from './raceOpts';
import { World } from './sim/world';

/** A save standing at a division and tier, having reached `reach` this season. */
function at(div: number, tier: number, reach = div, cash = 10000) {
  const save = parseSave(null);
  save.div = div;
  save.tier = tier;
  save.reach = reach;
  save.cash = cash;
  save.races = 20;
  return save;
}

/** The same in the gear the career is expected in there. */
function geared(div: number, tier: number, cash = 10000) {
  const save = at(div, tier, div, cash);
  const g = careerGear(div, tier);
  save.garage = { cur: g.vehicle, owned: [0, g.vehicle] };
  save.up = { ...g.up };
  return save;
}

describe('which tracks are open', () => {
  it('opens on its own race (T06: src/opens.ts), not before', () => {
    const save = parseSave(null);
    save.races = OPEN_AT.free - 1;
    expect(freeOpen(save)).toBe(false);
    save.races = OPEN_AT.free;
    expect(freeOpen(save)).toBe(true);
  });

  it('offers this season as far as it has been climbed, and every earlier season whole', () => {
    const list = scenes(at(1, 1, 2));
    expect(list.filter((s) => s.tier === 0)).toHaveLength(DIVISIONS.length);
    expect(list.filter((s) => s.tier === 1).map((s) => s.div)).toEqual([0, 1, 2]);
  });

  it('keeps a division open after the cup has moved on from it', () => {
    const save = at(3, 0, 3);
    save.div = 1; // dropped back
    expect(scenes(save).map((s) => s.div)).toEqual([0, 1, 2, 3]);
    expect(scenes(save).find((s) => s.here)?.div).toBe(1);
  });

  it('names the stages the way the cup does', () => {
    const list = scenes(at(0, 1));
    expect(list[0].name).toBe(stage(0, 0).name);
  });

  it('adds the licence classes’ roads as they come, in every season open, and keeps the old ones (G18a)', () => {
    const save = at(1, 1, 2);
    const roads = () => scenes(save).filter((s) => s.road !== undefined);
    const old = scenes(save);
    expect(roads()).toEqual([]);
    save.reborn = 1;
    expect(roads().map((s) => [s.tier, s.road])).toEqual([
      [0, 5],
      [1, 5],
    ]);
    save.reborn = 2;
    expect(roads().map((s) => s.road)).toEqual([5, 6, 5, 6]);
    expect(roads().map((s) => s.name)).toEqual(expect.arrayContaining(['Crane Harbour', 'Trolley Park']));
    save.reborn = 7; // no more roads than there are
    expect(roads().map((s) => s.road)).toEqual([5, 6, 7, 8, 9, 5, 6, 7, 8, 9]);
    expect(scenes(save).filter((s) => s.road === undefined)).toEqual(old);
    expect(scenes(save).filter((s) => s.here)).toHaveLength(1);
  });

  it('races a picked road at its division’s pace, without a class’s rules (G18a)', () => {
    const save = at(1, 1, 2);
    save.reborn = 2;
    const s = scenes(save).find((x) => x.road === 6 && x.tier === 1) as Scene;
    const free = { div: s.div, tier: s.tier, road: s.road, stake: 0 };
    const w = new World(raceOpts(save, { chase: false, free, n: 1 }));
    expect(w.div.env).toBe('lot');
    expect(w.div.prize).toBe(s.prize);
    expect(w.div.top).toBe(stage(0, 1).top);
    expect(w.night).toBeFalsy();
    expect(w.rain).toBeFalsy();
    const old = raceOpts(save, { chase: false, free: { div: 0, tier: 0, stake: 0 }, n: 1 });
    expect('road' in old).toBe(false);
  });
});

describe('the odds of a track', () => {
  it('pays full at the stage the career is on', () => {
    expect(freeEdge(2.1, 2.1)).toBe(1);
  });

  it('cuts a stage the career has outgrown down to its share of the purse', () => {
    expect(freeEdge(1, 2)).toBe(0.5);
    expect(freeEdge(1, 3.6)).toBeCloseTo(0.3, 5);
  });

  it('never pays more than full, however rich the stage', () => {
    expect(freeEdge(3.6, 1)).toBe(1);
  });

  it('is on every tile, and is 1 only where the cup stands', () => {
    // §3.3.215: and only in gear short of what the stage asks, as a new save's is there
    const list = scenes(at(2, 0));
    expect(list.find((s) => s.here)?.edge).toBe(1);
    expect(list[0].edge).toBeLessThan(1);
  });

  it('goes by the furthest division reached, not the one picked in the garage (§3.3.215)', () => {
    const far = geared(4, 1);
    const back = geared(4, 1);
    expect(pickDiv(back, 0)).toBe(true);
    expect(scenes(back).map((s) => s.edge)).toEqual(scenes(far).map((s) => s.edge));
    const w = { div: stage(0, 0), divIndex: 0, player: { place: 1 }, kos: 0, time: 60 } as unknown as World;
    const free = { div: 0, tier: 0, stake: 1000 };
    expect(settleFree(back, w, free).paid).toBe(settleFree(far, w, free).paid);
    expect(settleFree(back, w, free).paid).toBeLessThan(1000);
  });

  it('falls as the ride outgrows the track, to the stake alone from three tenths over (§3.3.215)', () => {
    expect(easeOf(0.5)).toBe(1);
    expect(easeOf(1)).toBeLessThan(0.8);
    expect(easeOf(1)).toBeGreaterThan(0.7);
    for (const r of [1.3, 1.5, 4]) expect(FREE_BACK[0] * easeOf(r)).toBeCloseTo(1, 9);
    for (let r = 0.5; r < 1.5; r += 0.05) expect(easeOf(r + 0.05)).toBeLessThanOrEqual(easeOf(r));
    // the garage of the last season on this season's track: a win is the stake again
    const over = at(0, 0);
    over.garage.cur = VEHICLES.length - 1;
    over.up.top = 10;
    expect(freePay(1000, 1, freeOdds(over, { div: 0, tier: 0 }))).toBe(1000);
    // and just the gear a stage asks pays the same everywhere
    for (let tier = 0; tier < TIERS.length; tier++)
      for (let div = 0; div < DIVISIONS.length; div++)
        expect(freeOdds(geared(div, tier), { div, tier })).toBeCloseTo(easeOf(1), 9);
  });
});

describe('the garage the odds are read off (X04)', () => {
  const S = { div: 2, tier: 1 };
  const odds = (change: (s: ReturnType<typeof at>) => void): number => {
    const save = geared(S.div, S.tier);
    change(save);
    return freeOdds(save, S);
  };
  const just = odds(() => {});

  it('is everything the race takes: a point less of any upgrade pays more, a point more pays less', () => {
    for (const k of ['top', 'steer', 'hp'] as const) {
      expect(odds((s) => s.up[k]--)).toBeGreaterThan(just);
      expect(odds((s) => s.up[k]++)).toBeLessThan(just);
    }
  });

  it('counts the dents, which the race does too', () => {
    const worn = odds((s) => (s.wear = 1));
    expect(worn).toBeGreaterThan(just);
    expect(odds((s) => (s.wear = 0.5))).toBeLessThan(worn);
  });

  it('counts nothing the race leaves out: the tuner and the lab', () => {
    expect(odds((s) => (s.tune = { top: 3, steer: 3, hp: 3 }))).toBe(just);
  });

  it('pays a first ride with everything on it better in the last season than the ride the season asks for', () => {
    // it wins 5 to 13 races in 200 there (scripts/free-odds.ts), and was paid 0.83 to 0.94
    for (let div = 0; div < DIVISIONS.length; div++) {
      const save = geared(div, 2);
      const asked = freeOdds(save, { div, tier: 2 });
      save.garage = { cur: 0, owned: [0] };
      save.up = { top: 10, steer: 8, hp: 3 };
      expect(freeOdds(save, { div, tier: 2 })).toBeGreaterThan(asked + 0.05);
    }
  });

  it('never pays a better garage more than a worse one', () => {
    for (let div = 0; div < DIVISIONS.length; div++) {
      const save = geared(div, 1);
      let last = Infinity;
      for (let top = 0; top <= 10; top++) {
        save.up.top = top;
        const o = freeOdds(save, { div, tier: 1 });
        expect(o).toBeLessThanOrEqual(last);
        last = o;
      }
    }
  });
});

describe('what a place brings back', () => {
  it('gives the stake back with a win and keeps most of it on a podium', () => {
    expect(freePay(1000, 1, 1)).toBe(1800);
    expect(freePay(1000, 2, 1)).toBe(1100);
    expect(freePay(1000, 3, 1)).toBe(700);
  });

  it('keeps the whole stake below third', () => {
    for (const place of [4, 5, 6, 7, 8]) expect(freePay(1000, place, 1)).toBe(0);
  });

  it('is worse than even money on average, so it can never be the income', () => {
    const paid = FREE_BACK.reduce((a, b) => a + b, 0);
    expect(paid).toBeLessThan(8 * 0.5); // 3 of 8 places pay; 3.6 back on 8 stakes
  });

  it('scales the whole return by the stage, not just the win', () => {
    expect(freePay(1000, 1, 0.5)).toBe(900);
    expect(freePay(1000, 2, 0.5)).toBe(550);
  });
});

describe('the stakes on offer', () => {
  it('are shares of what the player has, rounded to hundreds', () => {
    expect(stakes(10000)).toEqual([200, 1000, 2500]);
  });

  it('never offers one the player cannot cover', () => {
    for (const cash of [0, 50, 99, 100, 250, 1000, 42429]) {
      for (const s of stakes(cash)) expect(s).toBeLessThanOrEqual(cash);
    }
  });

  it('offers nothing to a player with less than the floor', () => {
    expect(stakes(99)).toEqual([]);
    expect(stakes(100)).toEqual([STAKE_MIN]);
  });

  it('never offers the same stake twice', () => {
    for (const cash of [120, 300, 450, 800]) {
      expect(new Set(stakes(cash)).size).toBe(stakes(cash).length);
    }
  });
});

describe('the most a free race takes (§3.3.215)', () => {
  const top = (save: ReturnType<typeof at>): number => Math.max(...freeStakes(save));

  it('is so many first prizes of the furthest division, however much is in the bank', () => {
    const save = at(1, 0, 3, 1e9);
    expect(purseOf(save)).toBe(Math.round(PRIZE[0] * stage(3, 0).prize));
    expect(top(save)).toBeLessThanOrEqual(STAKE_TOP * purseOf(save) + 50); // a stake is in whole hundreds
    expect(top(save)).toBeGreaterThan(STAKE_TOP * purseOf(save) * 0.9);
    save.reborn = 6;
    expect(top(save)).toBeGreaterThan(STAKE_TOP * PRIZE[0] * stage(3, 0).prize * 10);
  });

  it('changes nothing for a purse it does not reach', () => {
    expect(freeStakes(at(1, 0, 1, 3000))).toEqual(stakes(3000));
    expect(freeStakes(at(0, 0, 0, 99))).toEqual([]);
  });
});

describe('moving the cup to another division', () => {
  it('goes anywhere already reached this season', () => {
    const save = at(3, 1, 3);
    expect(pickDiv(save, 1)).toBe(true);
    expect(save.div).toBe(1);
    expect(reached(save)).toBe(3);
  });

  it('refuses a division the season has not got to', () => {
    const save = at(1, 0, 1);
    expect(pickDiv(save, 2)).toBe(false);
    expect(save.div).toBe(1);
  });

  it('refuses once the cup has started', () => {
    const save = at(2, 0, 2);
    save.cup.race = 1;
    expect(pickDiv(save, 0)).toBe(false);
    expect(save.div).toBe(2);
  });

  it('refuses the division already being run, and anything off the ladder', () => {
    const save = at(2, 0, 2);
    expect(pickDiv(save, 2)).toBe(false);
    expect(pickDiv(save, -1)).toBe(false);
  });

  it('remembers the high-water mark through a drop and back', () => {
    const save = at(3, 0, 3);
    pickDiv(save, 0);
    expect(reached(save)).toBe(3);
    pickDiv(save, 3);
    expect(reached(save)).toBe(3);
  });
});

describe('an older save', () => {
  it('has been everywhere up to where it stands', () => {
    const save = parseSave(JSON.stringify({ div: 2, tier: 1, races: 30 }));
    expect(save.reach).toBe(2);
  });
});
