// The security buggy's body: how it meets riders (pushes, pins, holds them on its bumper) and how it keeps
// out of traffic. Moved unchanged out of patrol.ts by T02 (§3.3.118), which keeps when and how it is sent.

import * as C from './config';
import * as LAW from './law';
import { clamp, type Side, type Car } from './types';
import type { World } from './world';

/**
 * The buggy is solid but never rams: a rider beside it is pushed aside (pinned on the barrier if
 * there's no room) and grinds speed off; one behind it is held on its bumper; one in front makes it
 * brake. Which face they meet on comes from last tick's positions, so it can't flip mid-contact.
 */
export function patrolContacts(w: World): void {
  const pt = w.patrol;
  if (!pt.active) return;
  const P = LAW.PATROL;
  const wide = P.halfW + P.riderHalfW;
  const long = P.halfL + 0.6;
  const carW = C.CAR.halfW + P.halfW;
  const carL = C.CAR.halfL + P.halfL;
  const hitsCar = (x: number) => w.cars.some((c) => Math.abs(c.x - x) < carW && Math.abs(c.z - pt.z) < carL);
  // two passes, so a push from one rider can't leave the buggy inside another
  for (let pass = 0; pass < 2; pass++) {
    for (const r of w.riders) {
      if (r.state !== 'ride' || r.airT > 0) continue;
      if (Math.abs(r.x - pt.x) >= wide - 1e-6 || Math.abs(r.z - pt.z) >= long - 1e-6) continue;
      const odx = r.px - pt.px;
      const odz = r.pz - pt.pz;
      if (Math.abs(odx) / wide >= Math.abs(odz) / long) {
        const s: Side = odx >= 0 ? 1 : -1;
        let nx = pt.x + s * wide;
        const lim = s > 0 ? r.hi : r.lo;
        if (nx * s > lim * s) {
          nx = lim;
          const bx = nx - s * wide;
          if (hitsCar(bx)) {
            // nowhere for either to go: the rider drops in behind the buggy
            r.z = pt.z - long;
            r.speed = Math.min(r.speed, pt.speed);
            continue;
          }
          pt.x = bx;
          r.speed *= P.pinned;
        }
        r.x = nx;
        if (pass === 0) {
          r.speed *= P.rub;
          r.rubT = C.CONTACT.rubTicks;
          r.rubSide = -s as Side;
          if ((w.tick + r.id) % C.CONTACT.rubEvery === 0) {
            w.events.push({
              type: 'rub',
              x: r.x - s * P.riderHalfW,
              z: r.z,
              side: -s as Side,
              player: r.isPlayer,
              a: r.id,
              b: -1,
            });
          }
        }
      } else if (odz >= 0) {
        pt.z = r.z - long;
        pt.speed = Math.min(pt.speed, r.speed);
      } else {
        r.z = pt.z - long;
        r.speed = Math.min(r.speed, pt.speed);
      }
    }
  }
}

/**
 * Keeps the buggy out of traffic: it steers toward `want` but changes lane when a car is in the
 * way, never slides sideways into a car beside it, and slows behind a car it cannot get round.
 */
export function patrolTraffic(w: World, want: number, steerRate: number): void {
  const pt = w.patrol;
  const P = LAW.PATROL;
  const wide = C.CAR.halfW + P.halfW + 0.15;
  const long = C.CAR.halfL + P.halfL + 0.8; // margin covers the buggy's own move after traffic has moved this tick
  // seconds until the buggy reaches a car along lateral position x (0: one is already beside it)
  const clear = (x: number): number => {
    let best = Infinity;
    for (const c of w.cars) {
      if (Math.abs(c.x - x) > wide) continue;
      const dist = c.z - pt.z - long;
      if (dist < -2 * long) continue;
      const closing = pt.speed - c.speed;
      const t = dist <= 0 ? 0 : closing <= 0.1 ? Infinity : dist / closing;
      if (t < best) best = t;
    }
    const cones = w.road.conesAhead(x, P.halfW, pt.z + P.halfL);
    if (cones < Infinity) best = Math.min(best, pt.speed > 0.1 ? cones / pt.speed : cones > 0 ? Infinity : 0);
    return best;
  };
  let target = want;
  if (clear(want) < P.dodgeT) {
    let score = -Infinity;
    for (let i = 0; i < C.LANE_X.length; i++) {
      const x = C.LANE_X[i];
      const s = Math.min(clear(x), 4) - Math.abs(x - want) * 0.1 - (i === C.ONCOMING_LANE ? 1 : 0);
      if (s > score) {
        score = s;
        target = x;
      }
    }
  }
  // a buggy has weight: it builds up its sideways speed and has to kill it again
  const dodging = target !== want;
  const rate = dodging ? P.steer * 1.6 : steerRate;
  const v = clamp((target - pt.x) * 2.5, -rate, rate);
  // swerving out of a car's way it yanks the wheel harder than it steers to hunt the player
  const dv = P.latAcc * (dodging ? 1.8 : 1) * C.DT;
  pt.vx += clamp(v - pt.vx, -dv, dv);
  const nx = clamp(pt.x + pt.vx * C.DT, -C.EDGE, w.road.worksHi(pt.z) - (P.halfW - P.riderHalfW));
  // judged where the buggy will be after this tick's move, so it can't slip in beside a slower car's tail
  // (moving away from a car it is already alongside is always allowed)
  const blocked = (c: Car) =>
    Math.abs(c.x - nx) < wide &&
    Math.abs(c.x - nx) <= Math.abs(c.x - pt.x) &&
    (Math.abs(c.z - pt.z) < long || Math.abs(c.z - pt.z - Math.max(0, pt.speed - c.speed) * C.DT) < long);
  if (!w.cars.some(blocked)) pt.x = nx;
  else pt.vx = 0;
  // still boxed in: hang back behind the car ahead (an oncoming one is dodged above)
  let cap = Infinity;
  for (const c of w.cars) {
    if (Math.abs(c.x - pt.x) >= wide || c.speed <= 0) continue;
    const dist = c.z - pt.z - long;
    if (dist < -long) continue;
    cap = Math.min(cap, Math.max(0, c.speed + dist * 1.5)); // too close already: drop back
  }
  pt.speed = Math.min(pt.speed, cap);
  // and keep ahead of a car coming up right behind it, unless that would run it into the one in front
  // (the car behind brakes for the buggy then)
  for (const c of w.cars) {
    if (Math.abs(c.x - pt.x) >= wide || c.speed <= 0) continue;
    const dist = pt.z - c.z - long;
    if (dist < 0.5 && dist > -long) pt.speed = Math.max(pt.speed, Math.min(cap, c.speed + 0.5));
  }
}
