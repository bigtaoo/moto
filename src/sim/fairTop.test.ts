// §3.3.282: nobody chases the player faster than the faster of the two rides goes. The rubber band, a hunt and the
// thugs all used to push a rival past its own top speed, and a player with every upgrade was still passed.
import { describe, expect, it } from 'vitest';
import { botInput } from './bot';
import { TICK_HZ } from './config';
import { careerGear } from './ladder';
import { fairTop } from './pursuit';
import { World } from './world';

const race = (seed: number, div: number, tier: number, see: (w: World) => void, more: object = {}) => {
  const g = careerGear(div, tier);
  const w = new World({ seed, div, tier, vehicle: g.vehicle, upgrades: g.up, ...more });
  while (!w.over && w.tick < 240 * TICK_HZ) {
    botInput(w, 0.8, true);
    w.step();
    see(w);
    w.events.length = 0;
  }
};

describe('the cap on a chase', () => {
  it('holds every rival and thug to its own top speed or the player’s, whichever is higher', () => {
    let seen = 0;
    let chased = 0;
    for (const [div, tier] of [
      [0, 0],
      [2, 1],
      [4, 2],
    ])
      for (let s = 1; s <= 4; s++)
        race(s * 7 + div, div, tier, (w) => {
          for (const r of w.riders) {
            if (r.isPlayer || r.ally || r.boss || r.state !== 'ride') continue;
            seen++;
            if (r.pace > r.top) chased++;
            expect(r.pace).toBeLessThanOrEqual(fairTop(r, w.player) + 1e-9);
          }
        });
    expect(seen).toBeGreaterThan(10_000);
    // it still closes a gap: a slower ride may go as fast as the player's
    expect(chased).toBeGreaterThan(100);
  });
});
