import { describe, it, expect } from 'vitest';
import { World } from './world';
import { botInput } from './bot';
import * as C from './config';
import * as L from './ladder';
import * as LAW from './law';

/** A world past the countdown with the road to itself: no traffic, the rivals far behind. */
function emptyRoad(): World {
  const w = new World({ seed: 1 });
  while (w.countdown > 0) w.step();
  return w;
}
function clearRoad(w: World): void {
  w.cars.length = 0;
  for (const r of w.riders)
    if (!r.isPlayer) {
      r.z = w.player.z - 300;
      r.speed = 0;
    }
}
/** Put a buggy in front of the player, blocking in the player's lane. */
function blockAhead(w: World, react: number): void {
  const p = w.player;
  Object.assign(w.patrol, {
    active: true,
    mode: 'block',
    from: 'ahead',
    move: 'block',
    t: 0,
    hold: 0,
    press: 9999,
    x: C.LANE_X[2],
    z: p.z + 9,
    speed: p.speed,
    vx: 0,
    laneX: C.LANE_X[2],
    laneT: 99,
    react,
    top: 40,
    blockAhead: 9,
    pace: 0.8,
    slowT: 0,
    haltT: 0,
    resume: 'block',
  });
  w.patrol.px = w.patrol.x;
  w.patrol.pz = w.patrol.z;
}

describe('riders and buggies react like drivers, not mirrors', () => {
  it('sees others a reaction time late, carried forward a little', () => {
    const w = emptyRoad();
    const p = w.player;
    const xs: number[] = [];
    w.input.targetX = C.LANE_X[2];
    for (let i = 0; i < 40; i++) {
      clearRoad(w);
      w.step();
      xs.push(p.x);
    }
    w.input.targetX = C.LANE_X[3];
    for (let i = 0; i < 12; i++) {
      clearRoad(w);
      w.step();
      xs.push(p.x);
    }
    const s = w.seen(p, 10);
    const then = xs[xs.length - 11];
    // somewhere between where they were 10 ticks ago and where they are now, short of now
    expect(s.x).toBeGreaterThan(then);
    expect(s.x).toBeLessThan(p.x - 0.5);
  });

  it('a blocking buggy follows a lane change only after its reaction time, and a feint fools it', () => {
    const react = 10;
    // a real lane change
    let w = emptyRoad();
    let p = w.player;
    w.input.targetX = C.LANE_X[2];
    for (let i = 0; i < 40; i++) {
      clearRoad(w);
      w.step();
    }
    blockAhead(w, react);
    w.input.targetX = C.LANE_X[3];
    let crossed = -1;
    let switched = -1;
    for (let i = 0; i < 60 && switched < 0; i++) {
      clearRoad(w);
      w.step();
      if (crossed < 0 && p.x > C.LANE_X[2] + 1.75 + LAW.PATROL.laneCommit) crossed = w.tick;
      if (w.patrol.laneX === C.LANE_X[3]) switched = w.tick;
    }
    expect(crossed).toBeGreaterThan(0);
    expect(switched).toBeGreaterThanOrEqual(crossed + react - 1);

    // a feint: duck out and straight back
    w = emptyRoad();
    p = w.player;
    w.input.targetX = C.LANE_X[2];
    for (let i = 0; i < 40; i++) {
      clearRoad(w);
      w.step();
    }
    blockAhead(w, react);
    w.input.targetX = C.LANE_X[3];
    let fooled = 0;
    for (let i = 0; i < 70; i++) {
      clearRoad(w);
      if (p.x > C.LANE_X[2] + 2.3) w.input.targetX = C.LANE_X[2];
      w.step();
      if (w.patrol.laneX === C.LANE_X[3] && Math.abs(p.x - C.LANE_X[2]) < 0.6) fooled++;
    }
    // it went for the lane the player only looked at, and was stuck there a moment once they were back
    expect(fooled).toBeGreaterThan(3);
  });

  it('lets a player who pulls over go with a warning', () => {
    let halts = 0;
    let letGo = 0;
    let slow = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const w = new World({ seed, upgrades: { top: 3, steer: 3, hp: 0 } });
      let haltAt = -1;
      let stoppedUnderIt = 0;
      while (!w.over && w.tick < 300 * C.TICK_HZ) {
        botInput(w, 1, false, true);
        const was = w.patrol.mode;
        w.step();
        for (const e of w.events)
          if (e.type === 'patrolLetGo') {
            letGo++;
            if (haltAt >= 0) slow = Math.max(slow, w.tick - haltAt);
          }
        w.events.length = 0;
        const pt = w.patrol;
        if (pt.active && pt.mode === 'halt' && was !== 'halt') {
          halts++;
          haltAt = w.tick;
        }
        // a stopped player is never still being pressed a couple of seconds on
        const pressing = pt.active && (pt.mode === 'squeeze' || pt.mode === 'block');
        stoppedUnderIt = pressing && w.player.speed < 3 && Math.abs(w.player.z - pt.z) < 15 ? stoppedUnderIt + 1 : 0;
        expect(stoppedUnderIt).toBeLessThan(2 * C.TICK_HZ);
      }
    }
    expect(halts).toBeGreaterThan(8);
    expect(letGo).toBeGreaterThan(halts * 0.7);
    expect(slow).toBeLessThan(3 * C.TICK_HZ);
  });

  it('a rival harassing someone keeps to the side it picked', () => {
    let stints = 0;
    let flips = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = new World({ seed, upgrades: { top: 3, steer: 3, hp: 0 } });
      const on = new Map<number, string>();
      while (!w.over && w.tick < 300 * C.TICK_HZ) {
        botInput(w, 1, false);
        w.step();
        w.events.length = 0;
        for (const r of w.riders) {
          if (r.isPlayer || r.thug) continue;
          const key = r.intent === 'harass' && r.foe !== null ? `${r.foe}:${r.foeSide}` : '';
          const before = on.get(r.id) ?? '';
          if (key && !before) stints++;
          if (key && before && key.split(':')[0] === before.split(':')[0] && key !== before) flips++;
          on.set(r.id, key);
        }
      }
    }
    expect(stints).toBeGreaterThan(20);
    expect(flips).toBe(0);
  });
});

describe('a chaser on the shortcut trail (3.3.51)', () => {
  // Each division's 60 seeds play out in three tests of 20 and are kept, so no one test runs past the 30 s
  // budget even under coverage (S03); the floors below are still taken over every division together.
  // The floor tests do not lean on the part tests having run: a part not yet played out is played out
  // there, so each one run on its own (-t, a shard, a shuffle) still passes, and its timeout is every
  // part's budget together, not the few seconds summing kept results takes.
  const PARTS = [0, 1, 2];
  const PART_MS = 30_000;
  const seedsOf = (part: number) => Array.from({ length: 20 }, (_, i) => part * 20 + i + 1);
  const tally = new Map<string, { opps: number; followed: number }>();
  /** Duck-ins where a rival was on the player, and how many of those rivals came across the barrier. */
  function follows(div: number, part: number): { opps: number; followed: number } {
    const kept = tally.get(`${div}:${part}`);
    if (kept) return kept;
    let opps = 0,
      followed = 0;
    for (const seed of seedsOf(part)) {
      const w = new World({ seed, div, upgrades: { top: 4, steer: 4, hp: 2 } });
      let was = false;
      let live: { ids: number[]; left: number; cross: boolean } | null = null;
      while (!w.over && w.tick < 400 * C.TICK_HZ) {
        botInput(w);
        w.step();
        w.events.length = 0;
        const p = w.player;
        if (p.state !== 'ride') {
          live = null;
          was = false;
          continue;
        }
        const side = w.road.trailAt(p.x, p.z);
        const on = side !== 0;
        const foes = w.riders.filter(
          (r) =>
            !r.isPlayer &&
            r.state === 'ride' &&
            !r.thug &&
            Math.abs(r.z - p.z) < 30 &&
            (r.huntT > 0 || ((r.intent === 'harass' || r.intent === 'back') && r.foe === 0)),
        );
        if (on && !was && foes.length) {
          opps++;
          live = { ids: foes.map((r) => r.id), left: 2 * C.TICK_HZ, cross: false };
        }
        if (live) {
          if (on && live.ids.some((id) => w.road.trailAt(w.riders[id].x, w.riders[id].z) === side)) live.cross = true;
          if (--live.left <= 0) {
            if (live.cross) followed++;
            live = null;
          }
        }
        was = on;
      }
    }
    const out = { opps, followed };
    tally.set(`${div}:${part}`, out);
    return out;
  }

  const DUCK_DIVS = [1, 2, 3, 4];
  for (const div of DUCK_DIVS)
    for (const part of PARTS)
      it(
        `plays out the duck-ins in division ${div}, seeds part ${part + 1}`,
        () => {
          const t = follows(div, part);
          expect(t.followed).toBeLessThanOrEqual(t.opps);
        },
        PART_MS,
      );

  it(
    'comes across the barrier after the player often enough to matter',
    () => {
      // 60 seeds a division: the duck-ins are counted in the tens, so 40 left the floor below on the
      // edge of the noise any change to the riders makes (3.3.54)
      let opps = 0,
        followed = 0;
      for (const div of DUCK_DIVS)
        for (const part of PARTS) {
          const t = follows(div, part);
          opps += t.opps;
          followed += t.followed;
        }
      // the barrier used to end the fight outright: 1 crossing in 98 duck-ins before 3.3.51
      expect(opps).toBeGreaterThan(20);
      expect(followed / opps).toBeGreaterThan(0.1);
    },
    DUCK_DIVS.length * PARTS.length * PART_MS,
  );

  const lines = new Map<string, { level: number; stacked: number }>();
  /** Ticks a rival kept pace on the player's side of the trail, and how many of them it sat on the player's line. */
  function onLine(div: number, part: number): { level: number; stacked: number } {
    const kept = lines.get(`${div}:${part}`);
    if (kept) return kept;
    let level = 0,
      stacked = 0;
    for (const seed of seedsOf(part)) {
      const gear = L.careerGear(div, 0);
      const w = new World({ seed, div, upgrades: gear.up, vehicle: gear.vehicle });
      while (!w.over && w.tick < 400 * C.TICK_HZ) {
        botInput(w);
        w.step();
        w.events.length = 0;
        const p = w.player;
        const side = w.road.trailAt(p.x, p.z);
        if (p.state !== 'ride' || side === 0) continue;
        for (const r of w.riders) {
          if (r.isPlayer || r.state !== 'ride' || w.road.trailAt(r.x, r.z) !== side) continue;
          if (Math.abs(r.z - p.z) > C.ATTACK.reachZ) continue;
          level++;
          if (Math.abs(r.x - p.x) < C.ATTACK.minX) stacked++;
        }
      }
    }
    lines.set(`${div}:${part}`, { level, stacked });
    return { level, stacked };
  }

  const TRAIL_DIVS = [1, 2, 3];
  for (const div of TRAIL_DIVS)
    for (const part of PARTS)
      it(
        `plays out the trail in division ${div}, seeds part ${part + 1}`,
        () => {
          const t = onLine(div, part);
          expect(t.stacked).toBeLessThanOrEqual(t.level);
        },
        PART_MS,
      );

  it(
    'does not ride the player own line out on the dirt',
    () => {
      // Three divisions, 60 seeds each, not 120 seeds of one: a rival keeping pace on the trail is one long
      // episode, so a handful of races counts it in the tens and swings by 5x on any change to the riders
      // (3.3.53). One division's worth of them is thin on its own -- the same 120 seeds count 145 of these
      // in division 1 and 41 in division 3 -- and the gear is the career's own at each rung (3.3.55), so
      // retuning the ladder cannot quietly drop the player out of the pack and take the episodes with it.
      let level = 0,
        stacked = 0;
      for (const div of TRAIL_DIVS)
        for (const part of PARTS) {
          const t = onLine(div, part);
          level += t.level;
          stacked += t.stacked;
        }
      expect(level).toBeGreaterThan(60);
      expect(stacked / level).toBeLessThan(0.25);
    },
    TRAIL_DIVS.length * PARTS.length * PART_MS,
  );
});

describe('traffic', () => {
  it('does not ride through a lane a car is already in (3.3.53)', () => {
    const N = 16;
    let crashes = 0;
    for (let seed = 1; seed <= N; seed++) {
      const w = new World({ seed, div: 2, upgrades: { top: 3, steer: 3, hp: 2 } });
      while (!w.over && w.tick < 400 * C.TICK_HZ) {
        botInput(w);
        w.step();
        for (const e of w.events) {
          if (e.type === 'crash' && e.rider === w.player.id && e.cause === 'car') crashes++;
        }
        w.events.length = 0;
      }
    }
    // 3.3 a race before the lanes on the way were counted, and dodging better did not help
    expect(crashes / N).toBeLessThan(2);
    expect(crashes).toBeGreaterThan(0); // but traffic still bites
  });
});

describe('the first cup eases off the rivals ahead of a new player (3.3.71, 3.3.92)', () => {
  /** pace / top of the first rival after one tick with it `ahead` metres in front of the player. */
  function paceRatio(rookie: number, ahead: number): number {
    const w = new World({ seed: 1, rookie });
    while (w.countdown > 0) w.step();
    const r = w.riders.find((x) => !x.isPlayer)!;
    r.z = w.player.z + ahead;
    w.step();
    return r.pace / r.top;
  }
  it('slows a rival 40 m ahead more in races 1-3 than in race 4, and the same one 40 m behind', () => {
    const last = C.AI.firstCupBand.races - 1;
    for (const rk of [0, last]) {
      expect(paceRatio(rk, 40)).toBeCloseTo(1 - C.AI.firstCupBand.dropBack, 1);
      expect(paceRatio(last + 1, 40)).toBeGreaterThan(paceRatio(rk, 40) + 0.2);
      expect(paceRatio(rk, -40)).toBeCloseTo(paceRatio(last + 1, -40), 1);
    }
  });
});
