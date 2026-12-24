// The rules of the licence classes from C up, together, for the slot every race looks in (./classSlot.ts). Not on
// the first screen: whoever makes a world of a class (src/lab/core/build.ts) imports this file.

import { classSlot } from './classSlot';
import * as C from './config';
import { BOSS_MOVE } from './fun';
import { placePuddles, PUDDLE, wade } from './puddles';
import { Prng } from './rng';
import { crown, type Twin } from './stunts';
import type { World } from './world';
import { openWrongWay, sendWrongWay, wrongLane } from './wrongWay';

/**
 * The second of two bosses, from dice of its own, so the race is otherwise the one with a single boss. It has another move
 * (fun.ts BOSS_MOVE.twin) and starts half a cooldown behind, so the two don't wind up together.
 */
function crownTwin(w: World): Twin | undefined {
  const free = w.riders.filter((r) => !r.isPlayer && !r.thug && !r.ally && !r.boss && r.id !== w.nemesis);
  if (w.boss < 0 || !free.length) return undefined;
  const b = free[new Prng(w.seed * 41 + 23).int(free.length)];
  crown(b);
  return { id: b.id, bossT: 0, bossCd: Math.round((BOSS_MOVE.cd * C.TICK_HZ) / 2), paid: [] };
}

export const PARTS = { PUDDLE, placePuddles, wade, openWrongWay, sendWrongWay, wrongLane, crownTwin };

classSlot.parts = PARTS;
