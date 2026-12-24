// G18a: rain leaves standing water on the road, the rule of licence class C (roads.ts CLASS_RULES). Ridden straight
// through, a puddle is a splash and a little pace. Going sideways in one the tyres let go: keep it up for
// `hold` ticks -- a hard swerve, or a rival's shove -- and the rider is down. So water is read like a car ahead:
// pick the line before it, not in it, and push the other one in.
//
// Laid from dice of their own, so the rain moves nothing else in a race.

import * as C from './config';
import { crash } from './combat';
import { Prng } from './rng';
import type { Rider } from './types';
import type { World } from './world';

export const PUDDLE = {
  /** One every so many metres, from the first to the last share of the road. */
  every: 95,
  from: 0.06,
  to: 0.96,
  /** Metres wide and long, least and most. */
  w: [3.2, 5.6],
  len: [10, 18],
  /** Steering left in the water, and how much of a shove is kept each tick. */
  grip: 0.6,
  carry: 0.92,
  /** Pace kept per tick in it. */
  slow: 0.997,
  /** Sideways speed that breaks the tyres loose, m/s, and the ticks of it that put a rider down. */
  side: 3.7,
  hold: 6,
  /** Slower than this the tyres hold, m/s. */
  minSpeed: 14,
  kick: 4,
};

/** The puddles on the road, front to back, among the race's hazards. */
export function placePuddles(w: World): void {
  const rng = new Prng(w.seed * 37 + 19);
  const span = (r: readonly number[]) => r[0] + (r[1] - r[0]) * rng.float();
  const last = w.length * PUDDLE.to;
  for (let at = w.length * PUDDLE.from; at < last; at += PUDDLE.every) {
    const z = at + rng.float() * PUDDLE.every * 0.6;
    const wide = span(PUDDLE.w);
    const len = span(PUDDLE.len);
    const cx = (rng.float() * 2 - 1) * (C.ROAD_HALF - wide / 2 - 0.4);
    const side = rng.float() < 0.5 ? -1 : 1;
    const phase = rng.int(1000);
    // not under a ramp: nobody lands or takes off in water
    if (w.road.ramps.some((r) => r.z > z - 18 && r.z < z + len + 8)) continue;
    w.hazards.push({ id: w.nextId++, kind: 'puddle', x: cx, px: cx, z, cx, w: wide, side, phase, t: 0, len });
  }
}

/** A tick of `r` in the water: it slows, and throws whoever slides in it. `sure`: tyres that don't mind (the scooter's). */
export function wade(w: World, r: Rider, sure: boolean): void {
  r.speed *= PUDDLE.slow;
  const slide = (r.x - r.px) * C.TICK_HZ;
  const loose = !sure && r.speed > PUDDLE.minSpeed && (slide > PUDDLE.side || slide < -PUDDLE.side);
  r.wet = loose ? (r.wet ?? 0) + 1 : 0;
  if (r.wet >= PUDDLE.hold && r.invT === 0) {
    r.wet = 0;
    crash(w, r, 'puddle', slide > 0 ? PUDDLE.kick : -PUDDLE.kick);
  }
}
