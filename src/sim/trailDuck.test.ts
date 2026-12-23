// Split out of rival.test.ts (G02, §3.3.176), one file for each half: vitest runs files side by side, and the two
// together were most of the time `npm run check` took.
import { describe, it, expect } from 'vitest';
import { World } from './world';
import { botInput } from './bot';
import * as C from './config';

describe('a chaser on the shortcut trail (3.3.51)', () => {
  // Each division's 60 seeds play out in six tests of 10 and are kept, so no one test runs past the 30 s
  // budget even under coverage (S03); the floors below are still taken over every division together.
  // The floor tests do not lean on the part tests having run: a part not yet played out is played out
  // there, so each one run on its own (-t, a shard, a shuffle) still passes, and its timeout is every
  // part's budget together, not the few seconds summing kept results takes.
  const PARTS = [0, 1, 2, 3, 4, 5];
  const PART_MS = 120_000;
  const seedsOf = (part: number) => Array.from({ length: 10 }, (_, i) => part * 10 + i + 1);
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
      it(`plays out the duck-ins in division ${div}, seeds part ${part + 1}`, () => {
        const t = follows(div, part);
        expect(t.followed).toBeLessThanOrEqual(t.opps);
      });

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
});
