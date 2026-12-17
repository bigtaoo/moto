// §3.3.145: the first race's opening scuffle (src/sim/opener.ts).

import { describe, expect, it } from 'vitest';
import * as C from './config';
import { World } from './world';
import type { SimEvent, WorldOpts } from './types';

const GO = Math.round(C.COUNTDOWN_S * C.TICK_HZ);

/** Rivals knocked off by another rival in the first `s` seconds after GO, and whether the player fell. */
function opening(opts: WorldOpts, s = 3): { kos: SimEvent[]; playerDown: boolean } {
  const w = new World(opts);
  const kos: SimEvent[] = [];
  let playerDown = false;
  while (w.tick < GO + s * C.TICK_HZ) {
    w.step();
    for (const e of w.events) {
      if (e.type === 'hit' && e.ko && e.from !== 0 && e.to !== 0) kos.push(e);
      if (e.type === 'crash' && e.rider === 0) playerDown = true;
    }
    w.events.length = 0;
  }
  return { kos, playerDown };
}

describe('the opening scuffle', () => {
  it('knocks a rival off by another rival within 3 s of GO in the first race, never the player', () => {
    let hit = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { kos, playerDown } = opening({ seed, rookie: 0 });
      if (kos.length > 0) hit++;
      expect(playerDown).toBe(false);
    }
    expect(hit).toBeGreaterThanOrEqual(190);
  });

  it('lands about a second after GO, in front of the player', () => {
    const w = new World({ seed: 3, rookie: 0 });
    let at = -1;
    while (at < 0 && w.tick < GO + 3 * C.TICK_HZ) {
      w.step();
      for (const e of w.events) if (e.type === 'hit' && e.ko) at = w.tick - GO;
      w.events.length = 0;
    }
    expect(at).toBeGreaterThan(0.5 * C.TICK_HZ);
    expect(at).toBeLessThan(1.5 * C.TICK_HZ);
    const v = w.riders[w.scuffle?.v ?? 0];
    expect(v.state).toBe('down');
    expect(v.z - w.player.z).toBeGreaterThan(0);
  });

  it('happens in no other race', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const opts of [
        { seed, rookie: 1 },
        { seed, rookie: -1 },
        { seed, rookie: 0, chase: true },
      ] as WorldOpts[])
        expect(opening(opts).kos).toEqual([]);
      const multi: WorldOpts = { seed, rookie: 0, seats: [{ vehicle: 0, upgrades: { top: 0, steer: 0, hp: 0 } }] };
      expect(new World(multi).rookie).toBe(-1);
      expect(opening(multi).kos).toEqual([]);
    }
  });
});
