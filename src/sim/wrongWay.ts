// G18b: cars coming the wrong way, the rule of licence class SS (roads.ts CLASS_RULES). The far lane always runs
// against the riders; under this rule now and then somebody comes down one of the other three as well, lights
// flashing. Never more than `most` of them on the road ahead, `apart` metres from each other, and each one looks
// where it is going: round the cars it meets and the lanes that are closed, into its own lane if need be, so the
// road is never walled off by one.
//
// Drawn from dice of their own. They take the place of cars that would have come the right way (traffic.ts
// fills up to a number), so the road is no fuller than it was.

import * as C from './config';
import { Prng } from './rng';
import type { Car } from './types';
import type { World } from './world';

export const WRONG = {
  /** At most this many between the riders and the far end of the traffic. */
  most: 2,
  apart: 90,
  /** Seconds between two, least and most, and before the first. */
  gap: [4, 10],
  first: 8,
  /** Metres ahead it looks for something in its lane, and how much room it wants in the one it moves to. */
  look: 75,
  /** ...and to change lane: room for the indicator first (§3.3.284), at the two cars' closing speed. */
  see: 130,
  room: 14,
  color: 0xc0392b,
};

/** What the rule keeps count of: its dice, and the ticks to the next car. */
export interface WrongWay {
  rng: Prng;
  next: number;
}

export const openWrongWay = (w: World): WrongWay => ({
  rng: new Prng(w.seed * 43 + 29),
  next: Math.round((C.COUNTDOWN_S + WRONG.first) * C.TICK_HZ),
});

/** Whether lane `l` is shut for something at `z` driving back down the road, within `d` metres. */
const shut = (w: World, l: number, z: number, d: number): boolean =>
  l !== C.ONCOMING_LANE && w.road.blockAhead(l, z - d, d + C.CAR.halfL) < Infinity;

/** The nearest car in lane `l` that something at `z` coming back down it would meet, m (Infinity: none). */
function meets(w: World, me: Car | null, l: number, z: number): number {
  let best = Infinity;
  // one going the same way as it, in the far lane or behind another wrong one, is never caught up
  for (const o of w.cars)
    if (o !== me && o.lane === l && o.speed >= 0 && o.z < z + WRONG.room && z - o.z < best) best = z - o.z;
  return best;
}

/** Each tick, before the cars move: one more, when it is time. */
export function sendWrongWay(w: World, s: WrongWay): void {
  if (s.next > 0) {
    s.next--;
    return;
  }
  const front = w.lead.z;
  if (w.tick % 4 !== 0 || front >= w.length - 200) return;
  const z = front + C.TRAFFIC.spawnFrom + 60;
  const out = w.cars.filter((c) => c.wrong && c.z > front);
  if (out.length >= WRONG.most || out.some((c) => Math.abs(c.z - z) < WRONG.apart)) return;
  const from = 1 + s.rng.int(3);
  for (let i = 0; i < 3; i++) {
    const lane = 1 + ((from + i) % 3);
    if (shut(w, lane, z, WRONG.look) || meets(w, null, lane, z) < WRONG.look) continue;
    w.cars.push({
      id: w.nextId++,
      x: C.LANE_X[lane],
      z,
      pz: z,
      speed: C.CAR.oncoming,
      cruise: C.CAR.oncoming,
      lane,
      color: WRONG.color,
      brushed: false,
      wrong: true,
    });
    s.next = Math.round((WRONG.gap[0] + (WRONG.gap[1] - WRONG.gap[0]) * s.rng.float()) * C.TICK_HZ);
    return;
  }
}

/** The lane car `c` drives in from here: its own while it is clear, else the nearest that is, else the far one. */
export function wrongLane(w: World, c: Car): number {
  const bad = (l: number) => shut(w, l, c.z, WRONG.see) || meets(w, c, l, c.z) < WRONG.see;
  if (!bad(c.lane)) return c.lane;
  for (const l of c.lane === 2 ? [1, 3] : [2, c.lane === 1 ? 3 : 1])
    if (Math.abs(l - c.lane) === 1 && !bad(l)) return l;
  // stay put rather than cross a lane with something in it
  return c.lane === 1 || meets(w, c, c.lane - 1, c.z) > WRONG.look / 2 ? c.lane - 1 : c.lane;
}
