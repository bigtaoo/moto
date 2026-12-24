// G19: the tower itself: the same for everybody, never the same condition twice running, harder all the way up, each
// condition really possible on its floor; and what a race's events come to.
import { describe, expect, it } from 'vitest';
import { parseSave } from '../../meta';
import { CLASSES } from '../../sim/classes';
import { RACE_LEN } from '../../sim/config';
import { TIERS } from '../../sim/ladder';
import type { SimEvent } from '../../sim/types';
import { World } from '../../sim/world';
import { foeOf } from '../core/build';
import { type Floor, floorOf, KINDS, RULES } from './floors';
import { judge, newTally, note, sofar, under } from './judge';
import { blockAt, floorOpts } from './ride';
import { bits, cleared, OLD, starsIn, starsOf, towerOf, turn, weekly } from './run';
import { askedFor, BOSS_EVERY, cellOf, crateAt, FLOORS, PER_CLASS, STAR_STEP, WEEKLY } from './table';

const all = Array.from({ length: FLOORS }, (_, i) => floorOf(i + 1));
const ten = (week: number): Floor[] => Array.from({ length: WEEKLY }, (_, i) => floorOf(FLOORS + 1 + i, week));
const save = parseSave(JSON.stringify({ v: 7, races: 40 }));

describe('the floors', () => {
  it('never have one condition twice running, and nine different ones between two bosses', () => {
    all.forEach((f, i) => {
      expect(f.kind === 'boss', `floor ${f.no}`).toBe(f.no % BOSS_EVERY === 0);
      if (i) expect(f.kind, `floor ${f.no}`).not.toBe(all[i - 1].kind);
    });
    for (let b = 0; b < FLOORS; b += BOSS_EVERY)
      expect(new Set(all.slice(b, b + BOSS_EVERY).map((f) => f.kind)).size).toBe(BOSS_EVERY);
    expect(new Set(all.map((f) => f.kind)).size).toBe(KINDS.length + 1);
    expect(KINDS).toHaveLength(12);
  });

  it('are the same whoever asks', () => {
    expect(all.map((f) => floorOf(f.no, 3000))).toEqual(all);
    expect(ten(3000)).toEqual(ten(3000));
  });

  it('ask for more power, or as much, all the way up and over the top', () => {
    for (let n = 2; n <= FLOORS + WEEKLY; n++)
      expect(askedFor(n), `floor ${n}`).toBeGreaterThanOrEqual(askedFor(n - 1));
    expect(askedFor(1)).toBe(CLASSES[0].foe[0]);
    expect(askedFor(FLOORS + 1)).toBeGreaterThan(askedFor(FLOORS));
  });

  it('are a class every twenty-eight, and go through its three seasons', () => {
    for (let c = 0; c < CLASSES.length; c++) {
      expect(cellOf(c * PER_CLASS + 1)).toEqual({ cls: c, tier: 0 });
      const last = c === CLASSES.length - 1 ? FLOORS : (c + 1) * PER_CLASS;
      expect(cellOf(last)).toEqual({ cls: c, tier: 2 });
    }
  });

  it('change by the week over the top, all ten different, a boss at the end', () => {
    for (let week = 3000; week < 3030; week++) {
      const now = ten(week);
      expect(new Set(now.map((f) => f.kind)).size).toBe(WEEKLY);
      expect(now[WEEKLY - 1].kind).toBe('boss');
      expect(now.map((f) => f.seed)).not.toEqual(ten(week + 1).map((f) => f.seed));
      expect(now.every((f) => f.cls === CLASSES.length - 1)).toBe(true);
    }
  });

  it('ask for a third star no condition has already given', () => {
    for (const f of all) if (f.kind === 'down' || f.kind === 'bats') expect(f.downs).toBeGreaterThan(f.want);
  });
});

describe('a floor in the race', () => {
  const start = (f: Floor): World => new World(floorOpts(save, f, []));

  it('has the weapon its condition wants in the hand, the rule on the road and the boss in the field', () => {
    for (const kind of [...KINDS, 'boss'] as const) {
      const f = all.find((g) => g.kind === kind) as Floor;
      const w = start(f);
      if (RULES[kind].weapon) expect(w.player.weapon, kind).toBe(RULES[kind].weapon);
      expect(w.mutator ?? undefined, kind).toBe(RULES[kind].mutator);
      expect(
        w.riders.some((r) => r.boss),
        kind,
      ).toBe(kind === 'boss');
    }
  });

  it('is two fifths of a cup race', () => {
    const f = floorOpts(save, all[0], []);
    expect(f.length).toBe(Math.round(RACE_LEN * TIERS[0].len * 0.4));
    expect(f.length).toBe(floorOpts(save, all[3], []).length);
    expect(floorOpts(save, all[0], [], 300).length).toBe(300);
  });

  it('puts the player against the floor’s own rivals', () => {
    const f = all[20];
    const bare = blockAt([], f);
    const strong = blockAt([{ attack: 500, defence: 500 }], f);
    expect(strong.dealt).toBeGreaterThan(bare.dealt);
    // a floor asking for the season's own power leaves the numbers as they are
    expect(askedFor(1)).toBe(foeOf(0, 0));
  });

  it('keeps the blows to what the floor asks where riders are to be shoved, not knocked out', () => {
    const on = (kind: Floor['kind'], own: number) => {
      const f = all.find((g) => g.kind === kind) as Floor;
      return blockAt([{ attack: own, defence: own }], f);
    };
    expect(on('push', 900).dealt).toBe(on('push', 500).dealt);
    expect(on('push', 900).taken).toBeLessThan(on('push', 500).taken);
    expect(on('down', 900).dealt).toBeGreaterThan(on('down', 500).dealt);
  });
});

const ev = (e: object): SimEvent => e as SimEvent;
const me = { player: { id: 0, weapon: 'bat', place: 1 } } as unknown as World;

describe('the judge', () => {
  const hit = (ko: boolean, from = 0): SimEvent => ev({ type: 'hit', from, to: 2, ko });
  const of = (kind: Floor['kind']): Floor => all.find((f) => f.kind === kind) as Floor;
  const after = (events: SimEvent[], w = me) => {
    const t = newTally();
    for (const e of events) note(t, e, w);
    return t;
  };

  it('counts the player’s blows and nobody else’s', () => {
    const t = after([
      hit(true),
      hit(false),
      hit(true, 3),
      ev({ type: 'shove', from: 0 }),
      ev({ type: 'shove', from: 4 }),
    ]);
    expect([t.kos, t.bats, t.shoves]).toEqual([1, 1, 1]);
    expect([sofar(of('down'), t, 1), sofar(of('bat'), t, 1), sofar(of('push'), t, 1)]).toEqual([2, 1, 1]);
  });

  it('takes the blow after a throw at somebody for the cone', () => {
    const cone = [ev({ type: 'throw', rider: 0, to: 3 }), hit(true), hit(true)];
    expect(after(cone)).toMatchObject({ cones: 1, kos: 2, bats: 1 });
    expect(after([ev({ type: 'throw', rider: 0, to: -1 }), hit(false)]).cones).toBe(0);
    expect(after([ev({ type: 'throw', rider: 2, to: 0 }), hit(false)]).cones).toBe(0);
    expect(judge(of('cone'), after(cone), 1).stars & 1).toBe(1);
  });

  it('counts near misses, jumps, the longest chain and the boss', () => {
    const t = after([
      ev({ type: 'nearMiss' }),
      ev({ type: 'jump', rider: 0 }),
      ev({ type: 'jump', rider: 1 }),
      ev({ type: 'combo', n: 3 }),
      ev({ type: 'combo', n: 2 }),
      ev({ type: 'boss' }),
      ev({ type: 'crash', rider: 1 }),
      ev({ type: 'start' }),
    ]);
    expect(t).toMatchObject({ near: 1, jumps: 1, chain: 3, boss: 1, falls: 0 });
    expect(['near', 'jump', 'chain', 'boss'].map((k) => sofar(of(k as 'near'), t, 8))).toEqual([1, 1, 3, 1]);
  });

  it('wants the buggy to have come, and to have gone without its ticket', () => {
    const came = ev({ type: 'patrolWarn' });
    const f = of('shake');
    expect(judge(f, after([]), 1).met).toBe(false);
    expect(judge(f, after([came]), 1).met).toBe(true);
    for (const type of ['patrolTicket', 'patrolLetGo'])
      expect(judge(f, after([came, ev({ type })]), 1).met, type).toBe(false);
  });

  it('wants the place besides, and gives no star without the first', () => {
    const f = of('down');
    const t = after(Array.from({ length: f.downs }, () => hit(true)));
    expect(judge(f, t, f.place)).toMatchObject({ met: true, placed: true, stars: 7 });
    expect(judge(f, t, f.place + 1)).toMatchObject({ met: true, placed: false, stars: 0 });
    const fell = after([hit(true), ev({ type: 'crash', rider: 0 }), ev({ type: 'crash', rider: 0 })]);
    expect(judge(of('boss'), { ...fell, boss: 1 }, 8).stars).toBe(1);
  });

  it('takes falls and places as at most', () => {
    const f = of('steady');
    const fall = ev({ type: 'crash', rider: 0 });
    expect(under(f)).toBe(true);
    expect(judge(f, after([fall, fall]), 3).stars & 1).toBe(1);
    expect(judge(f, after([fall, fall, fall]), 3).stars).toBe(0);
    expect(judge(of('first'), newTally(), 2).stars).toBe(0);
    expect(judge(of('heads'), newTally(), 3).stars).toBe(3);
  });
});

describe('the save', () => {
  const read = (tower: unknown) => towerOf(parseSave(JSON.stringify({ v: 7, races: 40, lab: { tower } })));

  it('starts empty, and from what it can read of a broken one', () => {
    expect(read(undefined)).toEqual({ s: '', got: 0, wk: { w: 0, n: 0 }, old: [] });
    expect(read({ s: 12, got: -1, wk: 'x' })).toEqual({ s: '', got: 0, wk: { w: 0, n: 0 }, old: [] });
    // from the first digit that is none of ours up, the floors are not cleared
    expect(read({ s: '1370011', got: 1, wk: { w: 3000, n: 99 } })).toEqual({
      s: '137',
      got: 1,
      wk: { w: 3000, n: WEEKLY },
      old: [],
    });
    expect(cleared(read({ s: '7'.repeat(300) }))).toBe(FLOORS);
    expect(read({ got: 999 }).got).toBe((FLOORS * 3) / STAR_STEP);
  });

  it('counts its stars', () => {
    const t = read({ s: '1357', wk: { w: 3000, n: 4 } });
    expect([1, 2, 3, 4, 5].map((n) => bits(t, n))).toEqual([1, 3, 5, 7, 0]);
    expect([starsOf(t), starsIn(5)]).toEqual([8, 2]);
    expect([weekly(t, 3000), weekly(t, 3001)]).toEqual([4, 0]);
  });

  it('knows two years of weeks gone by, the oldest forgotten first, and drops what it cannot read', () => {
    const old = Array.from({ length: 110 }, (_, i) => [2900 + i, 10]);
    const t = read({ wk: { w: 3010, n: 4 }, old: [...old, 'x', [null, 3], [3009, 1e9]] });
    expect(t.old).toHaveLength(OLD);
    expect([weekly(t, 2900), weekly(t, 2950), weekly(t, 3009), weekly(t, 3010)]).toEqual([0, 10, WEEKLY, 4]);
    expect(read({ old: { a: 1 } }).old).toEqual([]);
    turn(t, 3011, 1);
    expect([t.old.length, t.wk, weekly(t, 3010)]).toEqual([OLD, { w: 3011, n: 1 }, 4]);
  });

  it('weighs what it was given to: under 400 bytes with everything, and ten a week for two years', () => {
    const full = { s: '7'.repeat(FLOORS), got: 24, wk: { w: 3000, n: 10 }, old: [] };
    expect(JSON.stringify(full).length).toBeLessThan(400);
    const old = Array.from({ length: OLD }, (_, i) => [3000 + i, 10]);
    expect(JSON.stringify(old).length).toBeLessThan(1100);
    expect([crateAt(25), crateAt(100), crateAt(600)]).toEqual(['paper', 'iron', 'safe']);
  });
});
