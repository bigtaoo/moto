// Test helper: one race ridden to the end by the bot (build.test.ts, parity.test.ts).
import { botInput } from './bot';
import { TICK_HZ } from './config';
import type { WorldOpts } from './types';
import { World } from './world';

/** A race the bot rides to the end: what the player would see of it. */
export function race(opts: WorldOpts, prepare?: (w: World) => void) {
  const w = new World(opts);
  prepare?.(w);
  let kos = 0;
  let downs = 0;
  while (!w.over && w.tick < 400 * TICK_HZ) {
    botInput(w, 1, true);
    w.step();
    for (const e of w.events) {
      if (e.type !== 'hit' || !e.ko) continue;
      if (e.from === 0) kos++;
      if (e.to === 0) downs++;
    }
    w.events.length = 0;
  }
  return { place: w.player.place, end: w.tick, crashes: w.crashes, kos, downs };
}
