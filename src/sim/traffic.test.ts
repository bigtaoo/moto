import { describe, it, expect } from 'vitest';
import { World } from './world';
import * as C from './config';
import type { Car } from './types';

/** A world past the countdown with nobody fighting. */
function quiet(): World {
  const w = new World({ seed: 5 });
  while (w.countdown > 0) w.step();
  for (const r of w.riders)
    if (!r.isPlayer) {
      r.z = w.player.z - 300;
      r.speed = 0;
      r.aggr = 0;
    }
  return w;
}

/** A road of its own round the player: no works, no ramps, no cars, and the player parked. */
function bare(): World {
  const w = quiet();
  w.cars.length = 0;
  w.player.speed = 0;
  w.input.brake = true;
  return w;
}
const putCar = (w: World, lane: number, z: number, speed: number, cruise = speed) => {
  const c: Car = { id: w.nextId++, x: C.LANE_X[lane], z, pz: z, speed, cruise, lane, color: 0, brushed: false };
  w.cars.push(c);
  return c;
};

describe('a car says what it is about to do (3.3.284)', () => {
  it('indicates for three seconds before every lane change, on the side it goes to, until it is there', () => {
    let changes = 0;
    for (const [seed, div] of [
      [3, 1],
      [8, 2],
      [21, 3],
      [34, 4],
    ]) {
      const w = new World({ seed, div, tier: 1 });
      const was = new Map<number, { x: number; lane: number; turn: number; lit: number }>();
      while (!w.over && w.time < 90) {
        w.input.targetX = C.LANE_X[1 + (Math.floor(w.time / 4) % 3)];
        w.step();
        w.events.length = 0;
        for (const c of w.cars) {
          if (c.speed < 0) continue;
          const b = was.get(c.id);
          const turn = c.turn ?? 0;
          if (b && c.lane !== b.lane) {
            changes++;
            expect(b.lit).toBeGreaterThanOrEqual(C.TRAFFIC.signal * C.TICK_HZ);
            expect(turn).toBe(Math.sign(c.lane - b.lane));
          }
          // across the line only with it on, and off again only in the lane it was for
          if (Math.abs(c.x - C.LANE_X[c.lane]) > C.TRAFFIC.sway + 0.35) expect(turn).not.toBe(0);
          was.set(c.id, { x: c.x, lane: c.lane, turn, lit: turn && turn === b?.turn ? b.lit + 1 : turn ? 1 : 0 });
        }
      }
    }
    expect(changes).toBeGreaterThan(4);
  });

  it('brakes with its lights on, over a while, behind a slower car, and drives with them off', () => {
    const w = bare();
    const z = w.player.z + 60;
    const [slow, c] = [putCar(w, 2, z + 60, 9), putCar(w, 2, z, 15)];
    let [lit, worst, wrong] = [0, 0, 0];
    for (let i = 0; i < 20 * C.TICK_HZ; i++) {
      w.cars.splice(0, w.cars.length, slow, c);
      const v = c.speed;
      w.step();
      const dv = (v - c.speed) * C.TICK_HZ;
      worst = Math.max(worst, dv);
      if (c.brake) lit++;
      if (!!c.brake !== dv > 1) wrong++;
    }
    expect(w.road.blockAhead(2, z, 300)).toBe(Infinity);
    expect(lit).toBeGreaterThan(C.TICK_HZ / 2);
    expect(wrong).toBe(0);
    expect(worst).toBeLessThan(8); // m/s², where it used to lose it all in one tick
    expect(c.speed).toBeCloseTo(9, 0);
    expect(slow.z - c.z).toBeGreaterThan(2 * C.CAR.halfL + 2);
    expect(slow.brake).toBe(false);
  });
});

describe('traffic sway', () => {
  it('reaches across the lane boundary, so the painted line is no safe lane', () => {
    const w = quiet();
    w.cars.length = 0;
    const id = w.nextId;
    const lane = 2;
    w.cars.push({
      id,
      x: C.LANE_X[lane],
      z: w.player.z + 200,
      pz: w.player.z + 200,
      speed: 12,
      cruise: 12,
      lane,
      color: 0,
      brushed: false,
    });
    const boundary = (C.LANE_X[1] + C.LANE_X[2]) / 2; // the line the player would ride
    const hit = C.CAR.halfW + C.CAR.riderHalfW;
    let nearest = Infinity;
    let widest = 0;
    for (let i = 0; i < C.TRAFFIC.swayS * C.TICK_HZ * 2; i++) {
      w.step();
      const c = w.cars.find((o) => o.id === id);
      if (!c) break;
      nearest = Math.min(nearest, Math.abs(c.x - boundary));
      widest = Math.max(widest, Math.abs(c.x - C.LANE_X[lane]));
    }
    expect(nearest).toBeLessThan(hit); // a rider on the line gets clipped at some point
    expect(widest).toBeLessThanOrEqual(C.TRAFFIC.sway + 0.01); // ...but the car never leaves its lane
  });
});
