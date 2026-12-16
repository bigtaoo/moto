// A human's hands on the bars: what the input does to the spot the bike steers for, on the grid and in
// the race. Part of World until §3.3.98. One call per human seat (§3.3.138); seat 0's state (`steerWas`,
// `gridX`) stays on the World, in the order it always had: hashState walks the World's fields in order, so
// moving them would shift the golden hash without changing the race (src/sim/seats.ts).

import * as C from './config';
import { playerAttack } from './combat';
import { taunt } from './stunts';
import { gone, seatRider } from './seats';
import { clamp, type Rider } from './types';
import type { World } from './world';

/**
 * The one thing the player may do before GO: slide across the start line. Nothing else runs during the
 * countdown -- no speed, no rivals, no traffic -- so a press answers at once and on its own, which is
 * what makes it teachable. Before 3.3.82 the countdown returned early and the controls were dead until
 * GO, so a new player's first two seconds had nothing in them to try.
 */
export function gridSteer(w: World, k: number): void {
  const s = w.seat(k);
  const p = seatRider(w, k);
  const inp = s.input;
  // Within C.GRID_SLIDE of the slot: enough to see the bike answer, not enough to park on the rider
  // sharing the back row (grid i=6 sits 4.4 m to the left) and be shoved off the moment GO lands.
  const [rLo, rHi] = w.road.bounds(p.x, p.z);
  const lo = Math.max(rLo, s.gridX - C.GRID_SLIDE);
  const hi = Math.min(rHi, s.gridX + C.GRID_SLIDE);
  if (inp.targetX !== null) p.wantX = clamp(inp.targetX, lo, hi);
  else if (inp.steer === 0) p.wantX = clamp(p.x, lo, hi);
  else {
    if (inp.steer !== s.steerWas) p.wantX = p.x;
    const to = p.wantX + inp.steer * p.steer * C.KEY_RATE * C.DT;
    p.wantX = clamp(to, Math.max(lo, p.x - C.KEY_LEASH), Math.min(hi, p.x + C.KEY_LEASH));
  }
  s.steerWas = inp.steer;
  const step = p.steer * C.DT;
  p.x += clamp(p.wantX - p.x, -step, step);
}

/** A human's input once the race is on: steering, the brake, a swing and a taunt; or leaving for good. */
export function controlSeat(w: World, k: number): void {
  const s = w.seat(k);
  const p = seatRider(w, k);
  const inp = s.input;
  if (inp.leave && !gone(p)) leave(p);
  if (gone(p)) return;
  // the barrier and a trail's sides hold the player in; the cones don't (ride into them and you're off)
  const [lo, hiB] = w.road.bounds(p.x, p.z);
  const hi = hiB === w.road.worksHi(p.z) ? C.EDGE : hiB;
  if (inp.targetX !== null) p.wantX = clamp(inp.targetX, lo, hi);
  else if (inp.steer === 0) p.wantX = clamp(p.x, lo, hi);
  else {
    // a held key walks the spot the bike steers for at C.KEY_RATE of the bike's own steering speed, and
    // keeps walking it for as long as the key is down: how long the key is held reads as how far the bike
    // goes, all the way across the road. Letting go leaves it where it is. The spot stays within
    // C.KEY_LEASH of the bike, so a press made while shoved off line or pinned to the barrier does not
    // store up metres that spend themselves the moment the bike comes free.
    if (inp.steer !== s.steerWas) p.wantX = p.x;
    const to = p.wantX + inp.steer * p.steer * C.KEY_RATE * C.DT;
    p.wantX = clamp(to, Math.max(lo, p.x - C.KEY_LEASH), Math.min(hi, p.x + C.KEY_LEASH));
  }
  s.steerWas = inp.steer;
  p.braking = inp.brake || (w.chase && w.time < C.CHASE.hold);
  playerAttack(w, s, p);
  taunt(w, s, p);
}

/**
 * A human leaves a multiplayer race for good (Input.leave: quit, or gone quiet for too long, as the relay
 * decides): the rider is taken off the road, where the thugs wait (src/sim/field.ts), and placed last. The
 * race ends once every human has finished or left (World.checkFinish).
 */
function leave(p: Rider): void {
  if (p.finished) return;
  p.state = 'away';
  p.z = p.pz = -1000;
  p.speed = 0;
  p.braking = false;
  p.charge = 0;
}
