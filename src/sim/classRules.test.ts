// G18b: what the last four licence classes ride under: two bosses, a mutator in every race, cars coming the wrong
// way, and in Legend the lot; the three new roads' hazards; whose weapon put whom down; and the crew's own ways of
// riding as a teammate. A race in each class has a golden hash of its own.
import './classParts'; // the class rules, which come with the lab (classSlot.ts)
import { describe, expect, it } from 'vitest';
import { PLAIN, through } from './build';
import { botInput } from './bot';
import { CLASSES } from './classes';
import { knockOff } from './combat';
import * as C from './config';
import { BOSS, BOSS_MOVE, MUTATORS, standing, weeklyMutator } from './fun';
import { hashState } from './hash';
import { sledAt, updateHazards } from './hazards';
import { DIVISIONS, stage } from './ladder';
import { playReplay, Recorder } from './replay';
import { CLASS_RULES, LEGEND, LEGEND_ROUND, NEW_ROADS, ROAD_HAZARD as RH, roadId } from './roads';
import type { Hazard, Rider, SimEvent, WorldOpts } from './types';
import { HABITS } from './wingman';
import { World } from './world';
import { WRONG, wrongLane } from './wrongWay';

const at = (cls: number, over: Partial<WorldOpts> = {}): WorldOpts => {
  const foe = CLASSES[cls].foe[1];
  const build = { ...PLAIN, dealt: foe, taken: through(foe) };
  return { seed: 5, div: 0, tier: 1, cls, build, arms: cls, upgrades: { top: 10, steer: 4, hp: 4 }, ...over };
};
/** A bot's race for `ticks`, or to its end. */
function ride(w: World, ticks = Infinity, each?: (w: World, ev: SimEvent[]) => void): World {
  for (let i = 0; i < ticks && !w.over; i++) {
    botInput(w);
    w.step();
    each?.(w, w.events);
    w.events.length = 0;
  }
  return w;
}
const twist = (cls: number): Partial<WorldOpts> => ({
  ...(CLASS_RULES[cls].two ? { boss: true, twin: true } : null),
  ...(CLASS_RULES[cls].twist ? { mutator: 'traffic' as const } : null),
});

// If one of these changes, either the change was meant (bump SIM_VERSION and update them) or something broke.
const GOLDEN: Record<number, string> = { 3: '89240c9c', 4: 'a89f178f', 5: '84c7a9f9', 6: '4d91416e' };

describe('a race in the last classes', () => {
  it.each([3, 4, 5, 6])('of class %i has its golden hash', (cls) => {
    expect(hashState(ride(new World(at(cls, twist(cls))), 3600))).toBe(GOLDEN[cls]);
  });

  it.each([3, 5, 6])('of class %i replays to the same state', (cls) => {
    const o = at(cls, { ...twist(cls), length: 900 });
    const w = new World(o);
    const rec = new Recorder(o);
    while (!w.over) {
      botInput(w);
      rec.capture(w);
      w.step();
      w.events.length = 0;
    }
    expect(playReplay(rec.finish(w))).toMatchObject({ ok: true, hash: hashState(w) });
  });
});

describe('Legend’s ten roads', () => {
  it('are all ridden in two seasons, and one further round with every +N', () => {
    const of = (tier: number, plus = 0) => [0, 1, 2, 3, 4].map((d) => roadId(d, LEGEND, undefined, tier, plus));
    expect(new Set([...of(0), ...of(1)]).size).toBe(DIVISIONS.length + NEW_ROADS.length);
    expect(of(0)).toEqual(LEGEND_ROUND.slice(0, 5));
    expect(of(2, 1).slice(0, 4)).toEqual(of(2).slice(1));
    expect(stage(0, 0, 0, LEGEND).env).toBe('track');
  });
});

describe('two bosses (class A)', () => {
  it('are two riders with two moves, and the race is otherwise the one with one', () => {
    const one = new World(at(3, { boss: true }));
    const two = new World(at(3, { boss: true, twin: true }));
    expect(one.twin).toBeUndefined();
    expect(two.boss).toBe(one.boss);
    const b = two.riders.filter((r) => r.boss).map((r) => r.id);
    expect(b).toHaveLength(2);
    expect(b).toEqual(expect.arrayContaining([two.boss, two.twin?.id]));
    for (const r of two.riders) if (r.id !== two.twin?.id) expect(r).toEqual(one.riders[r.id]);
    for (const [first, second] of Object.entries(BOSS_MOVE.twin)) expect(second).not.toBe(first);
  });

  it('need a first one, and stay out of a shift', () => {
    expect(new World(at(3, { twin: true })).twin).toBeUndefined();
    expect(new World(at(3, { boss: true, twin: true, chase: true })).twin).toBeUndefined();
  });

  it('pay a bounty each, once', () => {
    const w = new World(at(3, { boss: true, twin: true }));
    ride(w, 5 * C.TICK_HZ);
    const pay = Math.round(BOSS.pay * w.div.prize);
    const down = (id: number) => {
      const v = w.riders[id];
      v.state = 'ride';
      v.invT = 0;
      w.events.length = 0;
      knockOff(w, v, w.player);
      return w.events.filter((e) => e.type === 'boss').length;
    };
    const twin = w.twin?.id as number;
    expect([down(w.boss), down(twin), down(w.boss), down(twin)]).toEqual([1, 1, 0, 0]);
    expect(w.flair.bossPay).toBe(2 * pay);
  });
});

describe('a mutator in every race (class S)', () => {
  const week = 7 * 86_400_000;
  it('is four different ones over a cup, with the week’s own in its own race', () => {
    for (let k = 0; k < 6; k++) {
      const now = 1_700_000_000_000 + k * week;
      const cup = [0, 1, 2, 3].map((n) => standing(n, now, false));
      expect(new Set(cup).size).toBe(4);
      expect(cup[1]).toBe(weeklyMutator(now));
      const shifts = Array.from({ length: 8 }, (_, n) => standing(n, now, true));
      expect(shifts).not.toContain('police');
      for (const m of shifts) expect(MUTATORS).toContain(m);
    }
  });
});

describe('cars coming the wrong way (class SS)', () => {
  it('change nothing before the first is sent', () => {
    // the same road, once under the class's rule and once picked for a free race, which has none
    const [on, off] = [new World(at(5)), new World(at(5, { road: 9 }))];
    expect([!!on.wrong, !!off.wrong]).toEqual([true, false]);
    let n = 0;
    while (!on.cars.some((c) => c.wrong) && n < 3000) {
      for (const w of [on, off]) ride(w, 1);
      n++;
    }
    expect(n).toBeGreaterThanOrEqual(WRONG.first * C.TICK_HZ);
    expect(on.riders.map((r) => [r.x, r.z, r.hp])).toEqual(off.riders.map((r) => [r.x, r.z, r.hp]));
  });

  it('come in the riders’ lanes, two at most and well apart, and are a cause of their own', () => {
    let seen = 0;
    let hit = 0;
    for (const seed of [1, 2, 3, 4]) {
      const ids = new Set<number>();
      ride(new World(at(5, { seed })), Infinity, (w, ev) => {
        const out = w.cars.filter((c) => c.wrong && c.z > w.lead.z);
        expect(out.length).toBeLessThanOrEqual(WRONG.most);
        if (out.length === 2) expect(Math.abs(out[0].z - out[1].z)).toBeGreaterThan(WRONG.apart / 3);
        for (const c of w.cars)
          if (c.wrong && !ids.has(c.id)) {
            ids.add(c.id);
            expect(c.lane).toBeGreaterThan(C.ONCOMING_LANE);
          }
        for (const e of ev) if (e.type === 'crash' && e.cause === 'wrong') hit++;
      });
      seen += ids.size;
    }
    expect(seen).toBeGreaterThan(16);
    expect(hit).toBeGreaterThan(0);
  });

  it('go round a car they would meet', () => {
    const w = new World(at(5));
    w.cars.length = 0;
    const car = (lane: number, z: number, speed: number) => {
      const c = { id: w.nextId++, x: C.LANE_X[lane], z, pz: z, speed, cruise: speed, lane, color: 0, brushed: false };
      w.cars.push(c);
      return c;
    };
    const c = { ...car(2, 400, C.CAR.oncoming), wrong: true as const };
    w.cars.length = 0;
    w.cars.push(c);
    expect(wrongLane(w, c)).toBe(2);
    car(2, 360, 10);
    expect(wrongLane(w, c)).not.toBe(2);
  });
});

/** A race on new road `road` with everyone but the player parked behind. */
function onRoad(road: number, kind: Hazard['kind']) {
  const w = new World({ seed: 7, div: 0, road });
  const hs = w.hazards.filter((h) => h.kind === kind);
  expect(hs.length).toBeGreaterThan(0);
  for (const r of w.riders) if (!r.isPlayer) r.z = -500;
  w.cars.length = 0;
  return { w, hs };
}
function put(r: Rider, x: number, z: number): void {
  Object.assign(r, { x, z, vx: 0, latV: 0, stagT: 0, airT: 0, invT: 0, speed: 20, state: 'ride' });
}
/** Turn the clock on until the hazard is on the road. */
function until(w: World, ok: () => boolean): void {
  for (let i = 0; i < 1200 && !ok(); i++) {
    w.tick++;
    updateHazards(w);
  }
  expect(ok()).toBe(true);
}

describe('what crosses the new roads', () => {
  it('a baggage train is a tug and its carts, side by side across the road, and each is a crash', () => {
    const { w, hs } = onRoad(7, 'tug');
    expect(hs).toHaveLength(RH.tug.count * RH.tug.n);
    const [tug, cart] = hs;
    until(w, () => Math.abs(tug.x) < 3 && Math.abs(cart.x) < 5);
    expect([tug.w, cart.w]).toEqual([0, 1]);
    expect(Math.abs(tug.x - cart.x)).toBeCloseTo(RH.tug.apart, 0);
    w.events.length = 0;
    put(w.player, cart.x, cart.z);
    updateHazards(w);
    expect(w.events).toContainEqual(expect.objectContaining({ type: 'crash', cause: 'tug' }));
  });

  it('a teacup throws the rider back the way they came from, and nobody off', () => {
    const { w, hs } = onRoad(8, 'cup');
    for (const from of [-1, 1]) {
      const h = hs[from < 0 ? 0 : 1];
      put(w.player, h.x + from * 0.5, h.z);
      updateHazards(w);
      expect(w.player.vx).toBe(from * RH.cup.push);
      expect(w.player.speed).toBeCloseTo(20 * RH.cup.slow, 6);
      expect(w.player.state).toBe('ride');
      expect(h.t).toBe(RH.cup.regrow);
    }
  });

  it('the test sled waits clear of the road with time to see its lamp, then crosses, and comes back', () => {
    const run = Array.from({ length: 2000 }, (_, t) => sledAt(t, 0));
    expect(Math.max(...run.map((s) => s.wait))).toBe(Math.round(RH.sled.wait * C.TICK_HZ));
    expect(RH.sled.warn).toBeLessThan(RH.sled.wait);
    for (const s of run) if (s.wait) expect(Math.abs(s.at)).toBe(1);
    expect(new Set(run.map((s) => s.side)).size).toBe(2);
    const { w, hs } = onRoad(9, 'sled');
    until(w, () => Math.abs(hs[0].x) < 3);
    w.events.length = 0;
    put(w.player, hs[0].x, hs[0].z);
    updateHazards(w);
    expect(w.events).toContainEqual(expect.objectContaining({ type: 'crash', cause: 'sled' }));
  });

  it('each new road has its hazard and no old one does', () => {
    const kinds = (road: number) => new Set(new World({ seed: 3, div: 0, road }).hazards.map((h) => h.kind));
    expect([7, 8, 9].map((r) => [...kinds(r)])).toEqual([['tug'], ['cup'], ['sled']]);
  });
});

describe('whose weapon it was', () => {
  it('counts a knockdown to the weapon in hand, bare fists to none, and leaves the race alone', () => {
    let armed = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const by: Record<string, number> = {};
      const w = ride(new World({ seed, div: 0, weapon: 'bat', build: { ...PLAIN, dealt: 3000 } }));
      Object.assign(by, w.kosBy);
      const n = Object.values(by).reduce((a, b) => a + b, 0);
      armed += n;
      expect(n).toBeLessThanOrEqual(w.kos + w.shoves);
      const h = hashState(w);
      w.countArm('pan');
      expect(hashState(w)).toBe(h);
    }
    expect(armed).toBeGreaterThan(0);
  });
});

/** Mate `id` beside a player rolling at 24 m/s on an empty road; `foes` are held where they are put (metres from them). */
function beside(id: number, foes: number[] = [], more?: (w: World) => void) {
  const w = new World({ seed: 4, div: 0, wingman: true, mate: id });
  ride(w, 5 * C.TICK_HZ);
  const m = w.riders.find((r) => r.ally) as Rider;
  const rest = w.riders.filter((r) => !r.isPlayer && r !== m);
  const p = w.player;
  p.hitBy = -1;
  // on the side it has settled on: put on the other, it leans on the player to get across (3.3.284)
  Object.assign(m, { x: p.x + m.foeSide * 2.5, z: p.z + 2, state: 'ride' });
  more?.(w);
  const seen = { lead: 0, side: 0, xs: [] as number[], after: -1 };
  for (let i = 0; i < 150; i++) {
    w.cars.length = w.hazards.length = 0;
    Object.assign(p, { x: 0, vx: 0, speed: 24, state: 'ride', hp: p.maxHp });
    rest.forEach((r, k) => {
      const z = foes[k] === undefined ? p.z - 400 : p.z + foes[k];
      Object.assign(r, { x: -4, z, speed: 24, state: foes[k] === undefined ? 'away' : 'ride', swing: null });
    });
    w.step();
    if (i >= 90) {
      seen.lead += (m.z - p.z) / 60;
      seen.xs.push(m.x - p.x);
    }
    if (i === 10) seen.after = m.intent === 'harass' ? rest.findIndex((r) => r.id === m.foe) : -1;
  }
  seen.side = seen.xs.reduce((a, b) => a + Math.abs(b), 0) / 60;
  return { ...seen, sway: Math.max(...seen.xs) - Math.min(...seen.xs), w, m };
}

describe('the crew as teammates', () => {
  const ALL = [0, 1, 2, 3, 4, 5, 6, 7];

  it('plain Mate rides as every teammate used to', () => {
    expect(new World({ seed: 1, wingman: true }).mate).toBeUndefined();
    expect(new World({ seed: 1, mate: 3 }).mate).toBeUndefined();
    expect(HABITS[0]).toEqual({ near: C.WING.near, lead: C.WING.lead, side: C.WING.side, keen: 1 });
    expect(HABITS).toHaveLength(C.ROSTER.length + 1);
  });

  it('keep to places of their own beside the player', () => {
    const rode = ALL.map((id) => beside(id));
    const spot = rode.map((r) => `${r.lead.toFixed(1)} ${r.side.toFixed(1)}`);
    expect(new Set(spot).size).toBe(ALL.length);
    const by = (f: (r: (typeof rode)[number]) => number) => [...ALL].sort((a, b) => f(rode[b]) - f(rode[a]));
    expect(by((r) => r.lead)[0]).toBe(1); // Bumper out in front
    expect(rode.filter((r) => r.lead < 0)).toEqual([rode[4]]); // Sticker on the player's tail
    expect(rode.filter((r) => r.sway > 1)).toEqual([rode[2]]); // Wobbles all over the road
  });

  it('go for different people', () => {
    const foe = (...foes: number[]) => ALL.map((id) => beside(id, foes).after);
    expect(
      foe(20)
        .map((f, id) => (f < 0 ? -1 : id))
        .filter((id) => id >= 0),
    ).toEqual([6]); // Torque from far off
    expect(
      foe(-13)
        .map((f, id) => (f < 0 ? id : -1))
        .filter((id) => id >= 0),
    ).toEqual([1, 3, 5, 7]); // Bumper only looks ahead, the others not that far
    // one behind and one in front, the nearer behind: those who clear the way leave him
    expect([1, 6].map((id) => foe(-10, 15)[id])).toEqual([1, 1]);
    expect(foe(-10, 15)[0]).toBe(0);
    // ...and with the nearer in front, only the one who watches the player's back turns round
    const back = foe(-15, 12);
    expect(ALL.filter((id) => back[id] === 0)).toEqual([4]);
  });

  it('Dent goes a long way for the player, and for nobody else', () => {
    const hit = (w: World) => {
      w.player.hitBy = w.riders.filter((r) => !r.isPlayer && !r.ally)[0].id;
    };
    expect(ALL.filter((id) => beside(id, [28], hit).after === 0)).toEqual([3]);
    expect(beside(3, [28]).after).toBe(-1);
  });

  it('Crumple picks up what lies on the road, and the others leave it to the player', () => {
    const got = ALL.filter((id) => {
      const drop = (w: World) => {
        const p = w.player;
        const m = w.riders.find((r) => r.ally) as Rider;
        w.pickups.length = 0;
        w.pickups.push({ id: w.nextId++, kind: 'bat', x: m.foeSide * 2.5, z: p.z + 28 });
      };
      return beside(id, [], drop).m.weapon === 'bat';
    });
    expect(got).toEqual([7]);
  });
});
