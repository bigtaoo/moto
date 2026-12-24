// One rider's tick of riding: timers, speed, steering, the barrier, the cones and the ramps. Part of World
// until §3.3.98.

import * as C from './config';
import * as RC from './roadConfig';
import { crash } from './combat';
import { moveDown } from './down';
import { land } from './stunts';
import { grip } from './hazards';
import { MUTATOR } from './fun';
import { launch } from './rideKnacks';
import { bendDrift, lookAhead } from './corner';
import { clamp, type Rider } from './types';
import type { World } from './world';

/**
 * The share of its `accel` the player's bike still has at its current speed: all of it below C.PULL.knee of
 * the bike's own top, then sliding to C.PULL.tail at the top, so the last fifth of the dial has to be earned
 * on a clean stretch of road (doc 3.3.31). Measured against `r.top`, the engine's limit, not against the
 * target it is chasing this tick.
 *
 * Rivals keep the flat pull on purpose. Their `pace` is a fiction the AI writes and rewrites -- it is a plan,
 * not a throttle -- so a taper read off it throttles a rival that merely *chose* to ease up. Applied to
 * everyone it cost the brawl: a rival that dropped back could no longer close, the pack dispersed, and
 * division 0 lost 13% of its fights and division 4 24% of them.
 */
function pull(r: Rider): number {
  if (!r.isPlayer) return 1;
  const K = C.PULL;
  const f = r.top > 0 ? r.speed / r.top : 1;
  if (f <= K.knee) return 1;
  return Math.max(K.tail, 1 - ((f - K.knee) / (1 - K.knee)) * (1 - K.tail));
}

/** The player rides flat out; an AI rider goes at the pace its AI picked this tick (src/sim/rival.ts). */
function topNow(r: Rider): number {
  return r.isPlayer ? r.top : r.pace;
}

/** How hard an AI rider closes on its line: sideways m/s per metre off it. */
const AI_GAIN = 2.6;

export function moveRider(w: World, r: Rider): void {
  if (r.invT > 0) r.invT--;
  if (r.hitT > 0) r.hitT--;
  if (r.atkCd > 0) r.atkCd--;
  if (r.rubT > 0) r.rubT--;
  if (r.bandT > 0) r.bandT--;
  if (r.stagT > 0) r.stagT--;
  if (r.shoveT > 0) r.shoveT--;
  if (r.openT > 0) r.openT--;
  if (r.state === 'away') return;
  if (r.state === 'down') return moveDown(w, r);
  const R = w.road;
  if (r.airT > 0 && --r.airT === 0) land(w, r);
  const air = r.airT > 0;
  // out on a trail: a bumpier ride, but it cuts the corner
  const trail = R.trailAt(r.x, r.z) !== 0;
  // leaves and ice: less grip to steer with, and a shove carries further
  const slip = air ? null : grip(w, r);
  const g = slip ? slip.grip : 1;
  if (!air) {
    const target = r.braking || (r.finished && r.isPlayer) ? 0 : topNow(r) * (trail ? RC.CUT.top : 1);
    if (r.speed < target) r.speed = Math.min(target, r.speed + r.accel * pull(r) * launch(w, r) * C.DT);
    else r.speed = Math.max(target, r.speed - (r.braking ? C.BRAKE : C.COAST) * C.DT);
  }
  // Steering. On the road it is the grip that scales it; in the air there is none to carve with, so a
  // lean is worth RC.RAMP.airSteer of it -- enough to choose the lane to come down in (3.3.80).
  // A blow carries the rider sideways for a moment before they can steer against it either way.
  const sg = air ? RC.RAMP.airSteer : g;
  if (r.isPlayer) {
    const step = r.steer * sg * C.DT;
    if (r.stagT === 0) r.x += clamp(r.wantX - r.x, -step, step);
  } else {
    // an AI rider has to build up and kill its sideways speed instead of snapping onto its line. It aims
    // inside its line by what the bend coming up will carry it out (3.3.114): ahead of a bend that moves it
    // toward the inside, in the bend it cancels the drift. Never past where the road ended last tick, less a
    // margin, so the lean takes no one into the barrier or the cones.
    const lean = air ? 0 : (-C.BEND.lead * bendDrift(w, lookAhead(r.z, r.speed), r.speed, r.steer)) / AI_GAIN;
    const aim = clamp(r.wantX + lean, Math.min(r.wantX, r.lo + 0.3), Math.max(r.wantX, r.hi - 0.3));
    const v = clamp((aim - r.x) * AI_GAIN, -r.steer, r.steer);
    const dv = r.latAcc * sg * C.DT;
    if (r.stagT === 0) r.latV += clamp(v - r.latV, -dv, dv);
    r.x += r.latV * C.DT;
  }
  r.x += r.vx * C.DT;
  const [lo, hi] = R.bounds(r.px, r.z);
  r.lo = lo;
  r.hi = hi;
  // the bend carries the rider toward its outside (3.3.114): on its own only as far as the barrier or the
  // cones, never into them, so it costs a line but never a scrape or a fall
  const drift = air ? 0 : bendDrift(w, r.z, r.speed, r.steer);
  if (drift !== 0) r.x = clamp(r.x + drift * C.DT, Math.min(r.x, lo), Math.max(r.x, hi));
  // riding into the cones of a construction zone at speed throws them off (not just after getting back on)
  const cones =
    !air &&
    r.invT === 0 &&
    r.speed > RC.WORKS.crashSpeed &&
    r.x > hi + 0.05 &&
    hi < C.EDGE - 1e-6 &&
    R.worksHi(r.z) <= hi + 1e-6;
  let slam = false;
  if (r.x > hi || r.x < lo) {
    // knocked into the barrier hard enough, it throws them off; otherwise they scrape along it
    const out = r.x > hi ? 1 : -1;
    slam = r.shoveT > 0 && r.vx * out > C.SHOVE.wallVx;
    r.x = out > 0 ? hi : lo;
    r.vx = r.latV = 0;
    if (!air) r.speed *= 0.985;
  }
  r.vx *= slip ? slip.carry : r.stagT > 0 ? C.SHOVE.carry : 0.82;
  r.z += r.speed * C.DT * (trail ? RC.CUT.gain : 1);
  if (cones) return crash(w, r, 'cones', -3);
  if (slam) return crash(w, r, 'wall', r.x > 0 ? -3 : 3);
  if (air) return;
  // the end post of a trail's opening, for one caught halfway across
  if (r.speed > RC.WORKS.crashSpeed && R.postHit(r.x, r.pz, r.z)) return crash(w, r, 'wall', r.x > 0 ? -3 : 3);
  const ramp = R.rampHit(r.x, r.pz, r.z);
  if (ramp && r.speed > RC.RAMP.minSpeed) {
    r.airT = r.airMax = Math.max(
      2,
      Math.round(r.speed * RC.RAMP.air * C.TICK_HZ * (w.mutator === 'lowgrav' ? MUTATOR.air : 1)),
    );
    r.atkT = 0;
    w.events.push({ type: 'jump', rider: r.id });
  }
}
