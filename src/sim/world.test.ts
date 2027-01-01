import { describe, expect, it } from 'vitest';
import * as C from './config';
import * as L from './ladder';
import { SIM_VERSION, TICK_HZ } from './config';
import { Bend } from './bend';
import { botInput } from './bot';
import { hashState } from './hash';
import { Recorder, playReplay, type InputRow, type Replay } from './replay';
import { World } from './world';
import type { WorldOpts } from './types';

// 3.3.82: the hashes and endTick both moved -- the countdown is steerable now (gridSteer, src/sim/control.ts), so a bot
// race that steers from tick 0 reaches GO a little across from where it used to sit.
// 3.3.67/3.3.68/3.3.73: the hashes moved but endTick did not. A bot race steers by targetX and never touches
// the keys, so what a press is worth changes nothing it does; what the hash picked up is the fields the key
// handling keeps on the World, since hashState walks every field there -- 3.3.73 is two of them going away.
// The golden hashes pin what a seed plus inputs produce. If one changes, either the change was meant
// to alter the race (bump SIM_VERSION in config.ts and paste the new hashes here) or the sim lost
// its determinism (find out why before touching anything).
// 3.3.85: a rival's sideways speed is tied to its top speed now (ladder.ts RIVAL_STEER), so every rival in
// this race steers a little differently and the race ends sooner.
// 3.3.86: this season's traffic rolls faster (ladder.ts TIERS flow), so the race's cars sit differently.
// 3.3.110 (the pit's bribe and teammate): the hashes moved but endTick did not -- a race without them runs as
// before, and the old hashes come back if hashState skips the two new fields (Rider.ally, World.heatCap).
// 3.3.114 (S17): the bends push everyone toward their outside and the AI leans in ahead of them, so every
// line moves and the race ends sooner. hashState skips World.bend itself (fixed by the zone and seed).
// 3.3.145: the version moved, the hashes did not -- only the rookie ramp (ROOKIE.len, rivalTop) and the first
// race's opening scuffle changed, and this race is neither; the scuffle's World field is set only in race 1.
// 3.3.198 (G17): the version moved for the licence classes' rides and weapons; a race with none of them is the same.
// 3.3.200 (G18b): and for the roads and rules of classes A, S and SS, and a hired teammate with habits; same again.
// 3.3.202 (G21): and for the bounty hunt, a ride of its own; a race without one is the same.
// 3.3.282-284: nobody catches up faster than the player's top speed, a buggy may go for a rival, and a car
// signals three seconds before it changes lane.
const GOLDEN = { version: 59, mid: '7454c398', end: '12d0af2e', endTick: 4010 };

const OPTS: WorldOpts = { seed: 1, upgrades: { top: 2, steer: 2, hp: 2 }, div: 2, nemesis: 3, tier: 1, vehicle: 2 };
const MID = 60 * TICK_HZ;
const CAP = 400 * TICK_HZ;

/** A bot race; returns the hash at MID and at the end, and the replay. */
function race(opts: WorldOpts): { mid: string; end: string; tick: number; replay: Replay; world: World } {
  const w = new World(opts);
  const rec = new Recorder(opts);
  let mid = '';
  while (!w.over && w.tick < CAP) {
    botInput(w);
    rec.capture(w);
    w.step();
    w.events.length = 0;
    if (w.tick === MID) mid = hashState(w);
  }
  return { mid, end: hashState(w), tick: w.tick, replay: rec.finish(w), world: w };
}

describe('sim determinism', () => {
  const a = race(OPTS);

  it('matches the golden hash for this SIM_VERSION', () => {
    expect(SIM_VERSION).toBe(GOLDEN.version);
    expect({ mid: a.mid, end: a.end, endTick: a.tick }).toEqual({
      mid: GOLDEN.mid,
      end: GOLDEN.end,
      endTick: GOLDEN.endTick,
    });
  });

  it('runs the same seed to the same state', () => {
    const b = race(OPTS);
    expect([b.mid, b.end, b.tick]).toEqual([a.mid, a.end, a.tick]);
  });

  it('runs a different seed to a different state', () => {
    expect(race({ ...OPTS, seed: 2 }).mid).not.toBe(a.mid);
  });

  it('sees a last-bit change anywhere in the state', () => {
    const w = new World(OPTS);
    for (let i = 0; i < 300; i++) w.step();
    const h = hashState(w);
    w.riders[3].x += 1e-12;
    expect(hashState(w)).not.toBe(h);
  });

  it('replays a recorded race to the identical state, also through JSON', () => {
    const r = JSON.parse(JSON.stringify(a.replay)) as Replay;
    expect(r.end).toBe(a.tick);
    const out = playReplay(r);
    expect(out.ok).toBe(true);
    expect(out.hash).toBe(a.end);
  });

  it('notices a replay that was tampered with', () => {
    // Every slap taken out, not one: a single one can leave no trace at all (it whiffs, or it falls in the
    // countdown, where 3.3.82 lets the bot press while only the steering is listened to), and a replay that
    // still ends on the recorded hash is a replay that was not changed in any way the race could feel.
    const r = structuredClone(a.replay);
    r.rows = r.rows.map((row) => [row[0], row[1], row[2], row[3], row[4] & ~1] as InputRow);
    expect(playReplay(r).ok).toBe(false);
  });

  it('refuses a replay from another sim version', () => {
    expect(() => playReplay({ ...a.replay, v: SIM_VERSION + 1 })).toThrow(/sim v/);
  });
});

describe('steering keys (3.3.67, 3.3.73)', () => {
  /** Roll out of the countdown on an empty road, then hold left for `ms` and let go. */
  function press(ms: number, again = 0, opts: WorldOpts = { seed: 7 }): number {
    const w = new World(opts);
    (w as { bend: Bend }).bend = Bend.STRAIGHT; // and no bend to carry the bike (3.3.114): the keys alone
    for (let i = 0; i < TICK_HZ * 3; i++) w.step();
    for (const r of w.riders) if (!r.isPlayer) r.z = w.player.z - 500; // nobody to rub along the way
    const x0 = w.player.x;
    const run = (steer: number, secs: number) => {
      for (let i = 0; i < Math.round(secs * TICK_HZ); i++) {
        w.cars.length = 0; // and no traffic to be shoved by: this is about the keys alone
        w.input.steer = steer;
        w.step();
        w.events.length = 0;
      }
    };
    run(-1, ms / 1000);
    run(0, 0.2);
    if (again) {
      run(-1, again / 1000);
      run(0, 0.2);
    }
    return x0 - w.player.x;
  }
  /** Metres a second of holding the key is worth on the bike `press` rides. */
  const RATE = new World({ seed: 7 }).player.steer * C.KEY_RATE;
  const LANE = C.LANE_X[1] - C.LANE_X[0];

  it('keeps going for as long as the key is held: a lane, then two, then the road (3.3.73)', () => {
    // 3.3.67 capped a press at one lane, and holding on past it did nothing at all -- the player kept
    // pressing and the bike kept sitting there. How long the key is down is now how far the bike goes.
    expect(press(700)).toBeCloseTo(LANE, 0);
    expect(press(1400)).toBeCloseTo(2 * LANE, 0);
    // and on past two, until the road's own edge is what stops it rather than the budget
    expect(press(2500)).toBeGreaterThan(2.3 * LANE);
  });

  it('reads press length as distance, so less than a lane is something a hand can aim (3.3.68)', () => {
    // the whole point: a third of a second is about half a lane -- from the left of a lane to the middle --
    // and the step from one press length to the next is small enough to be worth aiming at
    for (const ms of [100, 200, 300, 500]) expect(press(ms)).toBeCloseTo((RATE * ms) / 1000, 1);
    expect(press(350)).toBeGreaterThan(LANE * 0.4);
    expect(press(350)).toBeLessThan(LANE * 0.6);
  });

  it('stops at the road, however long the key is held', () => {
    const far = press(6000);
    expect(far).toBeLessThan(2 * C.EDGE + 0.5);
    expect(press(9000)).toBeCloseTo(far, 1);
  });

  it('lets a nimbler bike spend the same press on more road (3.3.73)', () => {
    // the old flat rate meant a keyboard player got nothing from the steer upgrades; only the drag felt them
    const up = press(600, 0, { seed: 7, upgrades: { top: 0, steer: 8, hp: 0 } });
    expect(up).toBeGreaterThan(press(600) * 1.4);
  });
});

describe('the sweep', () => {
  it('calls the race a few seconds after the last rival is home, not at the time cap', () => {
    // a player who never touches the controls: they fall behind, everyone else finishes
    const w = new World({ seed: 7, div: 1, tier: 2 });
    let lastRival = 0;
    let swept = 0;
    while (!w.over && w.tick < 400 * TICK_HZ) {
      w.input.steer = 0;
      w.input.brake = false;
      w.input.attack = false;
      w.step();
      for (const e of w.events) {
        if (e.type === 'finish' && e.rider !== 0) lastRival = w.time;
        if (e.type === 'sweep') swept = w.time;
      }
      w.events.length = 0;
    }
    expect(w.player.finished).toBe(false);
    expect(w.time).toBeLessThan(C.TIME_CAP_S - 10);
    expect(swept).toBeCloseTo(lastRival, 1);
    expect(w.time - swept).toBeCloseTo(C.SWEEP_S, 0);
    // and everyone still has a place
    expect(new Set(w.riders.filter((r) => !r.thug).map((r) => r.place)).size).toBe(
      w.riders.filter((r) => !r.thug).length,
    );
  });

  it('leaves a normal race alone: the player finishing still ends it', () => {
    const w = race(OPTS).world;
    expect(w.player.finished).toBe(true);
    expect(w.time).toBeLessThan(C.TIME_CAP_S);
  });
});

describe('nemesis', () => {
  it('makes the nemesis faster and keener, and nobody else', () => {
    const plain = new World({ seed: 5, div: 1 });
    const nem = new World({ seed: 5, div: 1, nemesis: 4 });
    expect(nem.nemesis).toBe(4);
    expect(plain.nemesis).toBe(-1);
    for (const r of nem.riders.slice(1)) {
      const p = plain.riders[r.id];
      if (r.id === 4) {
        expect(r.top).toBeGreaterThan(p.top);
        expect(r.aggr).toBeGreaterThanOrEqual(p.aggr);
      } else {
        expect([r.top, r.aggr]).toEqual([p.top, p.aggr]);
      }
    }
    expect(nem.hates(4)).toBe(true);
    expect(nem.hates(5)).toBe(false);
    expect(new World({ seed: 5, nemesis: 99 }).nemesis).toBe(-1);
  });

  it('counts the player KOs on each rival, and revenge on the nemesis', () => {
    let got = false;
    for (let seed = 1; seed <= 12 && !got; seed++) {
      const w = race({ seed, upgrades: { top: 3, steer: 3, hp: 3 }, nemesis: 2 }).world;
      const total = w.riders.reduce((s, r) => s + r.koByPlayer, 0);
      expect(w.riders[2].koByPlayer).toBe(w.revenge);
      expect(total).toBeLessThanOrEqual(w.kos + w.shoves + 1);
      got = w.revenge > 0;
    }
    expect(got).toBe(true);
  });

  it('lets a player just back on the scooter steer off the cones before they count', () => {
    let seed = 1;
    while (new World({ seed }).road.works.length === 0) seed++;
    /** The player riding right up against the cones mid-zone, steering into them; the cone falls in 20 ticks. */
    const cones = (grace: number): number => {
      const w = new World({ seed });
      w.countdown = 0;
      const p = w.player;
      const z = (w.road.works[0].z0 + w.road.works[0].z1) / 2;
      p.z = p.pz = z;
      p.x = p.px = w.road.worksHi(z);
      p.speed = p.top;
      p.invT = grace;
      w.input.targetX = C.EDGE;
      let n = 0;
      for (let i = 0; i < 20; i++) {
        w.step();
        n += w.events.filter((e) => e.type === 'crash' && e.rider === 0 && e.cause === 'cones').length;
        w.events.length = 0;
      }
      return n;
    };
    expect(cones(C.INVULN_TICKS)).toBe(0);
    expect(cones(0)).toBe(1);
  });
});

describe('seasons and rides', () => {
  it('puts the ride on top of the base and the upgrades', () => {
    const up = { top: 2, steer: 1, hp: 3 };
    const base = new World({ seed: 4, upgrades: up });
    const v = 4;
    const rode = new World({ seed: 4, upgrades: up, vehicle: v });
    const V = L.VEHICLES[v];
    expect(rode.vehicle).toBe(v);
    expect(rode.player.top).toBeCloseTo(base.player.top + V.top, 6);
    expect(rode.player.steer).toBeCloseTo(base.player.steer + V.steer, 6);
    expect(rode.player.hp).toBe(base.player.hp + V.hp);
    expect(rode.player.accel).toBeCloseTo(base.player.accel + V.accel, 6);
    expect(new World({ seed: 4, vehicle: 99 }).vehicle).toBe(L.VEHICLES.length - 1);
  });

  it('makes a later season faster, tougher and longer than the same division before it', () => {
    const am = new World({ seed: 6, div: 1 });
    const pro = new World({ seed: 6, div: 1, tier: 1 });
    expect(pro.div.name).toBe(`${L.TIERS[1].name} ${L.DIVISIONS[1].name}`);
    expect(pro.length).toBe(Math.round(C.RACE_LEN * L.TIERS[1].len));
    expect(pro.length).toBeGreaterThan(am.length);
    for (let i = 1; i <= C.ROSTER.length; i++) {
      expect(pro.riders[i].top - am.riders[i].top).toBeCloseTo(L.TIERS[1].top[1] - L.TIERS[0].top[1], 6);
      expect(pro.riders[i].hp).toBe(am.riders[i].hp + L.TIERS[1].hp);
    }
  });
});

describe('the steerable grid (3.3.82)', () => {
  /** Hold a key for `ticks` of the countdown and say how far across the bike went. */
  function slide(ticks: number, steer: number, hold = false): { moved: number; countdown: number; x: number } {
    const w = new World({ seed: 11 });
    const x0 = w.player.x;
    w.holdCount = hold;
    w.input.steer = steer;
    for (let i = 0; i < ticks; i++) w.step();
    return { moved: w.player.x - x0, countdown: w.countdown, x: w.player.x };
  }

  it('answers a press before GO, which nothing else in the race does yet', () => {
    const w = new World({ seed: 11 });
    expect(w.countdown).toBeGreaterThan(0);
    const z0 = w.player.z;
    const { moved } = slide(20, -1);
    expect(Math.abs(moved)).toBeGreaterThan(0.3); // the bike visibly goes
    expect(new World({ seed: 11 }).player.z).toBe(z0); // and nothing else has started
  });

  it('keeps the slide within reach of the slot, so GO is not a shove', () => {
    const far = slide(C.COUNTDOWN_S * C.TICK_HZ - 1, -1);
    expect(Math.abs(far.moved)).toBeLessThanOrEqual(C.GRID_SLIDE + 1e-9);
    for (const r of new World({ seed: 11 }).riders) {
      if (!r.isPlayer && Math.abs(r.z - 2) < 3) expect(Math.abs(r.x - far.x)).toBeGreaterThan(2);
    }
  });

  it('holds the countdown while holdCount is set, and still steers', () => {
    const held = slide(C.COUNTDOWN_S * C.TICK_HZ * 4, -1, true);
    expect(held.countdown).toBe(Math.round(C.COUNTDOWN_S * C.TICK_HZ));
    expect(Math.abs(held.moved)).toBeCloseTo(C.GRID_SLIDE, 6);
  });

  it('lets go of the count the moment the hold does', () => {
    const w = new World({ seed: 11 });
    w.holdCount = true;
    for (let i = 0; i < 100; i++) w.step();
    expect(w.countdown).toBe(Math.round(C.COUNTDOWN_S * C.TICK_HZ));
    w.holdCount = false;
    for (let i = 0; i < Math.round(C.COUNTDOWN_S * C.TICK_HZ); i++) w.step();
    expect(w.countdown).toBe(0);
  });
});
