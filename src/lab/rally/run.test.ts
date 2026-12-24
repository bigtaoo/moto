// G12: the rally's tables, its route, its offers and what is left of a save that came in broken.
import { describe, expect, it } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { DIVISIONS, VEHICLES } from '../../sim/ladder';
import { deal } from './deal';
import { fitOf, MODS, modAt } from './mods';
import { blockAt, curseOf, fittedFor, stageOpts, useful } from './ride';
import { routeOf } from './route';
import { dry, picking, rallyOf, type Run } from './run';
import { askedFor, cellOf, LEVELS, lengthOf, PER_CLASS, rivalsAt, STAGES } from './table';

const id = (name: string): number => MODS.findIndex((m) => m.id === name);
const run = (over: Partial<Run> = {}): Run => ({
  lv: 1,
  w: 2973,
  seed: 77,
  at: 0,
  slips: 2,
  wear: 0,
  picks: [],
  offer: [],
  on: false,
  left: 0,
  ad: false,
  stake: 0,
  cash: 0,
  pts: 0,
  ...over,
});
const withRally = (rally: unknown): Save => parseSave(JSON.stringify({ v: 7, races: 40, lab: { rally } }));

describe('the levels', () => {
  it('are four to a class, the last six the Legend’s, and never ask for less than the one before', () => {
    const cls = Array.from({ length: LEVELS }, (_, i) => cellOf(i + 1).cls);
    expect(cls.filter((c) => c === 6)).toHaveLength(6);
    for (let c = 0; c < 6; c++) expect(cls.filter((x) => x === c)).toHaveLength(PER_CLASS);
    for (let lv = 2; lv <= LEVELS; lv++) expect(askedFor(lv), `level ${lv}`).toBeGreaterThan(askedFor(lv - 1));
  });

  it('go through the three seasons of each class', () => {
    for (let lv = 1; lv <= LEVELS; lv++) {
      const { cls, tier } = cellOf(lv);
      expect(tier).toBeGreaterThanOrEqual(0);
      expect(tier).toBeLessThanOrEqual(2);
      if (lv > 1 && cellOf(lv - 1).cls === cls) expect(tier).toBeGreaterThanOrEqual(cellOf(lv - 1).tier);
    }
  });
});

describe('the route', () => {
  it('is the same for everybody in one week, and another the week after', () => {
    for (let lv = 1; lv <= LEVELS; lv++) {
      const a = routeOf(2973, lv);
      expect(a).toEqual(routeOf(2973, lv));
      expect(a).toHaveLength(STAGES);
      expect(a).not.toEqual(routeOf(2974, lv));
      if (lv > 1) expect(a).not.toEqual(routeOf(2973, lv - 1));
    }
  });

  it('never has the same place twice running, and gets to all of them', () => {
    const seen = new Set<number>();
    for (let w = 0; w < 100; w++) {
      const r = routeOf(w, 5);
      r.forEach((s, i) => {
        seen.add(s.div);
        expect(s.seed).toBeGreaterThan(0);
        if (i) expect(s.div).not.toBe(r[i - 1].div);
      });
    }
    expect(seen.size).toBe(DIVISIONS.length);
  });
});

describe('the three on offer', () => {
  const save = parseSave(null);

  it('are about forty mods, each with a name of its own', () => {
    expect(MODS).toHaveLength(40);
    expect(new Set(MODS.map((m) => m.id)).size).toBe(40);
    expect(modAt(99)).toBeUndefined();
  });

  it('are one of each kind while there is one left, all of use, and never the one just picked', () => {
    for (let seed = 0; seed < 1000; seed++) {
      const r = run({ seed, at: 1, picks: [] });
      while (r.at < STAGES) {
        const got = deal(save, r, []);
        expect(new Set(got).size).toBe(3);
        const kits = MODS.some(
          (m, i) => m.kind === 'kit' && i !== r.picks[r.picks.length - 1] && useful(save, r, [], i),
        );
        const kinds = got.map((i) => MODS[i].kind);
        expect([kinds[0], kinds[2]]).toEqual(['stat', 'wild']);
        expect(kinds[1] === 'kit').toBe(kits);
        for (const i of got) expect(useful(save, r, [], i), `${MODS[i].id} after ${r.picks}`).toBe(true);
        expect(got).not.toContain(r.picks[r.picks.length - 1]);
        r.picks.push(got[seed % 3]);
        r.at++;
      }
    }
  });

  it('come from the run’s seed and stage alone', () => {
    const r = run({ at: 3, picks: [id('fists'), id('pan')] });
    expect(deal(save, r, [])).toEqual(deal(save, { ...r, w: 1, cash: 9 }, []));
    const others = Array.from({ length: 50 }, (_, seed) => deal(save, { ...r, seed }, []).join());
    expect(new Set(others).size).toBeGreaterThan(40);
  });

  it('leave out what would do nothing', () => {
    const on = (r: Partial<Run>, name: string): boolean => useful(save, run({ at: 3, ...r }), [], id(name));
    expect(on({ picks: [id('pan')] }, 'arm_bat')).toBe(true);
    expect(on({ picks: [id('arm_pan')] }, 'arm_bat')).toBe(false);
    expect(on({ picks: [id('mate')] }, 'mate')).toBe(false);
    expect(on({}, 'minder')).toBe(false);
    expect(on({ picks: [id('mate')] }, 'minder')).toBe(true);
    expect(on({ wear: 0.1 }, 'tape')).toBe(false);
    expect(on({ wear: 0.4 }, 'tape')).toBe(true);
    expect(on({ slips: 2 }, 'slip')).toBe(false);
    expect(on({ slips: 1 }, 'slip')).toBe(true);
    expect(on({ picks: [id('sidebet')] }, 'sidebet')).toBe(false);
    expect(on({ picks: [id('curse_bats')] }, 'curse_police')).toBe(true);
    const own = VEHICLES[save.garage.cur].perk;
    if (own) expect(on({}, `perk_${own}`)).toBe(false);
    // a push that is at its cap already
    const full = [{ push: 900 }];
    expect(useful(save, run({ at: 1 }), full, id('crate'))).toBe(true);
    expect(useful(save, run(), [], 99)).toBe(false);
  });
});

describe('a stage as the race is given it', () => {
  const save = parseSave(null);

  it('is its level’s class, its week’s road and six tenths of a race', () => {
    const o = stageOpts(save, run({ lv: 6, at: 2, picks: [id('fists'), id('arm_bat')] }), []);
    const s = routeOf(2973, 6)[2];
    expect([o.div, o.seed, o.cls, o.tier]).toEqual([s.div, s.seed, 1, cellOf(6).tier]);
    expect(o.length).toBe(lengthOf(cellOf(6).tier));
    expect([o.weapon, o.wingman, o.mutator]).toEqual(['bat', false, undefined]);
    expect(stageOpts(save, run(), [], 300).length).toBe(300);
  });

  it('says which teammate it is only on a run that hired one', () => {
    const add = [{ mate: 5 }];
    expect(stageOpts(save, run({ picks: [id('mate')] }), add)).toMatchObject({ wingman: true, mate: 5 });
    expect(stageOpts(save, run(), add)).not.toHaveProperty('mate');
    expect(stageOpts(save, run({ picks: [id('mate')] }), [])).not.toHaveProperty('mate');
  });

  it('has the mods in its own block and nowhere else', () => {
    const before = JSON.stringify(save);
    const bare = stageOpts(save, run(), []);
    const more = stageOpts(save, run({ at: 1, picks: [id('fists')] }), []);
    expect(more.build?.dealt).toBeGreaterThan(bare.build?.dealt ?? 0);
    expect(more.build?.taken).toBe(bare.build?.taken);
    expect(JSON.stringify(save)).toBe(before);
    // the next run starts from nothing again
    expect(stageOpts(save, run(), [])).toEqual(bare);
  });

  it('is under a curse for one stage only', () => {
    expect(curseOf(run({ at: 1, picks: [id('curse_bats')] }))).toBe('bats');
    expect(curseOf(run({ at: 2, picks: [id('curse_bats'), id('pads')] }))).toBeUndefined();
    expect(curseOf(run())).toBeUndefined();
  });

  it('wears the ride down with the run’s damage and leaves the career’s alone', () => {
    const s = parseSave(null);
    s.wear = 1;
    const whole = fittedFor(s, run());
    const beaten = fittedFor(s, run({ wear: 1 }));
    expect(whole.hp).toBeGreaterThanOrEqual(beaten.hp);
    expect(Math.min(beaten.top, beaten.steer, beaten.hp)).toBeGreaterThanOrEqual(0);
    s.up = { top: 9, steer: 9, hp: 9 };
    expect(fittedFor(s, run({ wear: 0.5 }))).toEqual({ top: 8, steer: 8, hp: 8 });
  });

  it('adds the mods up: attack and defence of what there is, the rest on top', () => {
    const f = fitOf([id('fists'), id('soda'), id('downhill'), id('mate'), id('sidebet'), 99]);
    expect(f.of).toEqual({ attack: 1095, defence: 1035, wingAttack: 1000, wingDefence: 1000 });
    expect([f.add, f.mate, f.purse, f.weapon]).toEqual([[{ top: 800 }], true, 1500, undefined]);
    const strong = [{ attack: rivalsAt(9) - 1000 }]; // level with the field: a blow runs as the fifth power (src/lab/core/build.ts)
    const a = blockAt(strong, fitOf([]), 9).dealt;
    expect(blockAt(strong, fitOf([id('fists')]), 9).dealt / a).toBeCloseTo(1.06 ** 5, 2);
  });
});

describe('the save', () => {
  it('without a rally has no run and no level', () => {
    expect(rallyOf(parseSave(null))).toEqual({ clear: 0, run: null, best: { w: 0, top: [] } });
  });

  it('keeps a whole run as it is', () => {
    const r = run({ lv: 3, at: 2, picks: [1], offer: [0, 12, 30], wear: 0.3, on: false, stake: 500, cash: 12, pts: 9 });
    const s = withRally({ clear: 2, run: r, best: { w: 2973, top: [{ pts: 5, lv: 1, n: 8 }] } });
    expect(rallyOf(s)).toEqual({ clear: 2, run: r, best: { w: 2973, top: [{ pts: 5, lv: 1, n: 8 }] } });
    expect(rallyOf(parseSave(JSON.stringify(s))).run).toEqual(r);
  });

  it('loses a broken run and nothing else', () => {
    const whole = { ...run({ lv: 3, at: 2, picks: [1, 2] }) };
    const bad: object[] = [
      { lv: 9 },
      { lv: 0 },
      { w: 'x' },
      { seed: -1 },
      { at: 9 },
      { at: 'two' },
      { slips: 40 },
      { picks: 'all' },
      { picks: [1, 999] },
      { picks: [] },
      { picks: [1, 2, 3] },
    ];
    for (const b of bad) {
      const r = rallyOf(
        withRally({ clear: 4, run: { ...whole, ...b }, best: { w: 1, top: [{ pts: 5, lv: 1, n: 8 }] } }),
      );
      expect(r.run, JSON.stringify(b)).toBeNull();
      expect([r.clear, r.best.top.length]).toEqual([4, 1]);
    }
    expect(rallyOf(withRally({ clear: 4, run: 'gone' })).run).toBeNull();
  });

  it('mends the small things in a run', () => {
    const r = rallyOf(
      withRally({
        clear: 4,
        run: { ...run({ at: 1 }), offer: [1, 2], wear: 7, left: 'x', stake: null, cash: -4, pts: 'p' },
      }),
    ).run;
    expect(r).toMatchObject({ offer: [], wear: 0, left: 0, stake: 0, cash: 0, pts: 0 });
  });

  it('reads broken bests as none', () => {
    expect(rallyOf(withRally({ clear: 99, best: { w: 'x', top: [3, { pts: 1 }, { pts: 2, lv: 1, n: 8 }] } }))).toEqual({
      clear: LEVELS,
      run: null,
      best: { w: 0, top: [{ pts: 2, lv: 1, n: 8 }] },
    });
    expect(rallyOf(withRally({ best: 7 })).best).toEqual({ w: 0, top: [] });
  });

  it('knows when a pick is due and when the slips are out', () => {
    expect([picking(run()), picking(run({ at: 1 })), picking(run({ at: 1, picks: [1] }))]).toEqual([
      false,
      true,
      false,
    ]);
    expect([picking(run({ at: 1, slips: 0 })), dry(run({ slips: 0 }))]).toEqual([false, true]);
  });
});
