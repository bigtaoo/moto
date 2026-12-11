// The bends in the sim (3.3.114, S17): how hard the course's curve carries a rider or a car toward the
// outside, from World.bend (src/sim/bend.ts, the same road the view draws). See C.BEND.

import * as C from './config';
import { clamp } from './types';
import type { World } from './world';

/**
 * The sideways drift, m/s, a bend gives at distance z to something going `speed` with steering `steer`
 * (0: a car, which has no steering stat): toward the outside, so negative where the road curves toward +x.
 */
export function bendDrift(w: World, z: number, speed: number, steer: number): number {
  const k = w.bend.k(z);
  if (k === 0) return 0;
  const B = C.BEND;
  const hold = steer > 0 ? C.PLAYER_BASE.steer / steer : 1;
  return clamp(-B.push * speed * speed * k * hold, -B.max, B.max);
}

/** Where an AI rider looks for the bend it leans into: C.BEND.look seconds of road ahead. */
export const lookAhead = (z: number, speed: number): number => z + speed * C.BEND.look;
