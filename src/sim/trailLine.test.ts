// Split out of rival.test.ts (G02, §3.3.176), one file for each half: vitest runs files side by side, and the two
// together were most of the time `npm run check` took.
import { describe, it, expect } from 'vitest';
import { World } from './world';
import { botInput } from './bot';
import * as C from './config';
import * as L from './ladder';

describe('a chaser on the shortcut trail (3.3.51)', () => {
  // Each division's 60 seeds play out in six tests of 10 and are kept, so no one test runs past the 30 s
  // budget even under coverage (S03); the floors below are still taken over every division together.
  // The floor tests do not lean on the part tests having run: a part not yet played out is played out
  // there, so each one run on its own (-t, a shard, a shuffle) still passes, and its timeout is every
  // part's budget together, not the few seconds summing kept results takes.
  const PARTS = [0, 1, 2, 3, 4, 5];
  const PART_MS = 120_000;
  const seedsOf = (part: number) => Array.from({ length: 10 }, (_, i) => part * 10 + i + 1);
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
      it(`plays out the trail in division ${div}, seeds part ${part + 1}`, () => {
        const t = onLine(div, part);
        expect(t.stacked).toBeLessThanOrEqual(t.level);
      });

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
