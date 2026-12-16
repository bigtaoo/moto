// T16 (§3.3.141): what the local rider's bike will do with the keys held now, drawn before the relay has
// confirmed it. Only the one thing a press shows at once is guessed: the bike's own sideways position. The
// guess runs the sim's steering rules (src/sim/control.ts, src/sim/move.ts) forward from the picture's
// world for as many ticks as an input takes to come back confirmed, and stops at the road's edges and at the
// riders alongside, as far apart as the sim's contacts would hold them (C.CONTACT): a bike never shows
// sliding into or through someone the sim would stop it at. It never touches a world: the picture and the
// live world only ever step on confirmed input. A blow, a fall, a jump's landing all wait for the picture.

import * as C from '../sim/config';
import * as RC from '../sim/roadConfig';
import { gone, seatRider } from '../sim/seats';
import { clamp, type Rider } from '../sim/types';
import type { World } from '../sim/world';

/** The local keys: where a finger drags to (or null), and the keys' steering, -1 .. 1. */
export interface Hands {
  targetX: number | null;
  steer: number;
}

/** No guess beyond this many ticks: a long wait is drawn as it is. */
const MAX_AHEAD = 15;

/**
 * Where seat `seat`'s bike will be `ahead` ticks after `w`'s tick if `hands` stay as they are; null when the
 * picture's own x is the one to draw (down, struck, off the road, gone).
 */
export function predictX(w: World, seat: number, hands: Hands, ahead: number): number | null {
  const p = seatRider(w, seat);
  if (p.state !== 'ride' || p.stagT > 0 || gone(p) || p.finished) return null;
  const s = w.seat(seat);
  const n = Math.min(MAX_AHEAD, Math.max(0, Math.round(ahead)));
  let [lo, hi] = w.road.bounds(p.x, p.z);
  let step = p.steer * C.DT;
  if (w.countdown > 0) {
    lo = Math.max(lo, s.gridX - C.GRID_SLIDE);
    hi = Math.min(hi, s.gridX + C.GRID_SLIDE);
  } else {
    if (hi === w.road.worksHi(p.z)) hi = C.EDGE;
    if (p.airT > 0) step *= RC.RAMP.airSteer;
  }
  // the riders alongside hold the bike off them, as far as they stand now
  const [nLo, nHi] = neighbours(w, p);
  let x = p.x;
  let want = p.wantX;
  let was = s.steerWas;
  for (let k = 0; k < n; k++) {
    if (hands.targetX !== null) want = clamp(hands.targetX, lo, hi);
    else if (hands.steer === 0) want = clamp(x, lo, hi);
    else {
      if (hands.steer !== was) want = x;
      const to = want + hands.steer * p.steer * C.KEY_RATE * C.DT;
      want = clamp(to, Math.max(lo, x - C.KEY_LEASH), Math.min(hi, x + C.KEY_LEASH));
    }
    was = hands.steer;
    x += clamp(want - x, -step, step);
    x = clamp(x, Math.min(nLo, p.x), Math.max(nHi, p.x));
  }
  return x;
}

/** How far either way `p` can go before a rider alongside stops it (C.CONTACT, as src/sim/contacts.ts). */
function neighbours(w: World, p: Rider): [number, number] {
  let lo = -Infinity;
  let hi = Infinity;
  if (p.airT > 0) return [lo, hi];
  const { width, full, clear } = C.CONTACT;
  for (const o of w.riders) {
    if (o === p || o.state !== 'ride' || o.airT > 0) continue;
    const dz = Math.abs(o.z - p.z);
    if (dz >= clear) continue;
    const t = dz <= full ? 0 : (dz - full) / (clear - full);
    const need = width * (1 - t * t * (3 - 2 * t));
    if (o.x >= p.x) hi = Math.min(hi, o.x - need);
    else lo = Math.max(lo, o.x + need);
  }
  return [lo, hi];
}

/**
 * How many ticks an input takes from being sent to being drawn: measured, each time the picture reaches a
 * tick that carries one of ours, from when it went out. Smoothed, so one late pulse does not jerk the guess.
 */
export class Latency {
  ticks = 6;
  private readonly sent: { at: number; key: string }[] = [];

  /** An input went out at `now` (ms). */
  out(key: string, now: number): void {
    this.sent.push({ at: now, key });
    if (this.sent.length > 64) this.sent.shift();
  }

  /** The picture just stepped onto a tick carrying our input `key`. */
  seen(key: string, now: number): void {
    const i = this.sent.findIndex((s) => s.key === key);
    if (i < 0) return;
    const got = ((now - this.sent[i].at) * C.TICK_HZ) / 1000;
    this.sent.splice(0, i + 1);
    this.ticks += (Math.min(MAX_AHEAD, got) - this.ticks) * 0.2;
  }
}
