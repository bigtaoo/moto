import { describe, expect, it } from 'vitest';
import * as C from './config';
import * as LAW from './law';
import { sendPatrol } from './patrol';
import { pickMark } from './patrolMark';
import { World } from './world';

/** Under way at 20 m/s on an empty road, rival k `at[k]` m from the player, the rest far behind. */
function together(seed: number, at: number[]): World {
  const w = new World({ seed, div: 1 });
  while (w.tick < 3 * C.TICK_HZ) w.step();
  w.patrol.wait = Infinity; // none but the ones the test sends
  w.player.speed = 20;
  w.riders
    .filter((r) => !r.isPlayer && !r.thug)
    .forEach((r, k) => {
      const z = at[k] === undefined ? w.player.z - 300 : w.player.z + at[k];
      Object.assign(r, { z, x: k % 2 ? 3 : -2, speed: 20, state: 'ride' });
    });
  return w;
}

describe('who a security buggy goes for (3.3.283)', () => {
  it('anyone riding with the player as readily as the player, unless they have made it angry', () => {
    const share = (at: number[], heat: number) => {
      const w = together(5, at);
      w.heat = heat;
      let mine = 0;
      for (let i = 0; i < 3000; i++) if (pickMark(w) < 0) mine++;
      return mine / 3000;
    };
    expect(share([8, -8], 0)).toBeCloseTo(1 / 3, 1);
    expect(share([8, -8], 2)).toBeCloseTo(3 / 5, 1);
    expect(share([], 0)).toBe(1); // nobody else in sight
    expect(share([LAW.PATROL.pack + 5], 0)).toBe(1);
  });

  it('all of them are for the player in a race that asks for one to be shaken off', () => {
    const w = new World({ seed: 5, div: 1, wanted: true });
    while (w.tick < 3 * C.TICK_HZ) w.step(); // the grid is still together
    expect(Array.from({ length: 200 }, () => pickMark(w)).every((k) => k === -1)).toBe(true);
  });

  it('the one a boss calls is for the player', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const w = together(seed, [5, -5, 9, -9]);
      sendPatrol(w, true);
      expect(w.patrol.target).toBe(-1);
    }
  });

  it('a rival it picks loses the road a player would, and the player hears and pays nothing for it', () => {
    /** Metres rival 0 makes in 25 s, with a buggy on it or without. */
    const run = (seed: number, sent: boolean): number => {
      const w = together(seed, [12]);
      const r = w.riders.filter((o) => !o.isPlayer && !o.thug)[0];
      if (sent) {
        for (let i = 0; i < 200 && w.patrol.target !== r.id; i++) {
          w.patrol.active = false;
          sendPatrol(w);
        }
        expect(w.patrol.target).toBe(r.id);
        w.patrol.runs = false;
      }
      const from = r.z;
      for (let i = 0; i < 25 * C.TICK_HZ; i++) {
        w.cars.length = w.hazards.length = 0;
        w.events.length = 0;
        w.player.speed = 20;
        w.step();
        expect(w.events.filter((e) => /^patrol/.test(e.type))).toEqual([]);
      }
      expect(w.fines).toBe(0);
      expect(w.heat).toBe(0);
      return r.z - from;
    };
    let lost = 0;
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    for (const s of seeds) lost += (run(s, false) - run(s, true)) / seeds.length;
    expect(lost).toBeGreaterThan(30);
  });
});
