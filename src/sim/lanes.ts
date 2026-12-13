// Reading the road ahead: how much room each lane has before a car, a cow or the cones, how to get round
// traffic without riding through a lane a car is already in, and how to take a trail through the barrier.
// Rivals, thugs and the headless bot all steer with these (src/sim/rival.ts, thug.ts, bot.ts).

import * as C from './config';
import * as RC from './roadConfig';
import type { World } from './world';
import type { Rider } from './types';
import { cowAhead } from './hazards';

/** Whether to take the trail coming up, rolled once per opening. The bot keeps its own (src/sim/bot.ts). */
export interface CutPlan {
  cutId: number;
  cutTake: boolean;
}

/** Seconds until `r` would run into a car or the cones if it rode along lateral position x (Infinity when clear). */
export function laneClearance(w: World, r: Rider, x: number): number {
  let best = Infinity;
  for (const c of w.cars) {
    if (Math.abs(c.x - x) > C.CAR.halfW + 0.9) continue;
    const dist = c.z - r.z - C.CAR.halfL - 0.6;
    if (dist < -2 * C.CAR.halfL) continue;
    const closing = r.speed - c.speed;
    const t = dist <= 0 ? 0 : closing <= 0.1 ? Infinity : dist / closing;
    if (t < best) best = t;
  }
  const cow = cowAhead(w, x, r.z);
  if (cow < Infinity && r.speed > 0.1) best = Math.min(best, cow / r.speed);
  const cones = w.road.conesAhead(x, 0.4, r.z);
  if (cones < Infinity && r.speed > 0.1) best = Math.min(best, cones / r.speed);
  return best;
}

/**
 * A trail coming up: make up its mind once whether to take it (the more aware, the likelier; `always` for
 * the bot, which rolls no dice), line up by the barrier, cut through the opening if it can still make it
 * past the end post, and ride the trail to the merge. Returns the line it wants.
 */
export function cutLine(w: World, r: Rider, want: number, plan: CutPlan = r, always = false): number {
  const R = w.road;
  const i = R.nextCut(r.z);
  if (i < 0) return want;
  const c = R.cuts[i];
  const K = RC.CUT;
  const s = c.side;
  if (R.trailAt(r.x, r.z) === s) {
    if (r.z > c.z1 - K.merge) return s > 0 ? C.LANE_X[3] : C.LANE_X[1];
    return s * K.mid;
  }
  if (r.z < c.z0 - K.look || r.z > c.z0 + K.gap) return want;
  if (plan.cutId !== i) {
    plan.cutId = i;
    plan.cutTake = always || w.aiRng.float() < K.take[0] + K.take[1] * r.aware;
  }
  const out = r.x * s;
  if (!plan.cutTake) return out > C.EDGE ? s * C.EDGE : want;
  if (r.z < c.z0 - K.lineUp) return want;
  if (r.z < c.z0) return s * C.EDGE;
  // in the opening: across before the end post, or back to the road
  const t = (c.z0 + K.gap - r.z) / Math.max(r.speed, 1);
  const reach = r.isPlayer ? r.steer * t : Math.min(r.latV * s * t + 0.5 * r.latAcc * t * t, r.steer * t);
  if (K.inner + 0.3 - out <= reach) return s * K.mid;
  plan.cutTake = false;
  return s * C.EDGE;
}

/**
 * Seconds of room on the way to `x`, as against at it (3.3.53). Most of what a rider hits is traffic in a
 * lane it was only passing through: at the moment of the bang it is 2.5-4 m from the line it asked for, and
 * the car had been on its line for a quarter of a second. `lanes[i]` is each lane's own clearance, worked
 * out once a tick; a lane counts here only if the rider would still be alongside it when the car arrives.
 */
function crossing(r: Rider, x: number, lanes: readonly number[]): number {
  let best = Infinity;
  const steer = Math.max(r.steer, 1);
  const d = x - r.x;
  const wide = C.CAR.halfW + C.CAR.riderHalfW;
  for (let i = 0; i < C.LANE_X.length; i++) {
    const off = C.LANE_X[i] - r.x;
    if (off * d <= 0 || Math.abs(off) >= Math.abs(d)) continue; // not on the way there
    const exit = (Math.abs(off) + wide) / steer; // when the rider is past that lane
    if (lanes[i] < exit && lanes[i] < best) best = lanes[i];
  }
  return best;
}

/** Each lane's clearance for `r` this tick, so a decision can weigh all four without re-walking the cars. */
export function laneTimes(w: World, r: Rider): number[] {
  return C.LANE_X.map((x) => laneClearance(w, r, x));
}

/** The lane (C.LANE_X index) with the most room ahead, starting from where `r` would like to be. */
function bestLane(w: World, r: Rider, want: number, lanes: readonly number[] = laneTimes(w, r)): number {
  let pick = nearestLane(want, false);
  let score = -Infinity;
  for (let i = 0; i < C.LANE_X.length; i++) {
    const x = C.LANE_X[i];
    const t = Math.min(lanes[i], crossing(r, x, lanes), 6);
    const s = t - Math.abs(x - r.x) * 0.12 - (i === C.ONCOMING_LANE ? 1.5 : 0);
    if (s > score) {
      score = s;
      pick = i;
    }
  }
  return pick;
}

/**
 * Where `want` is clear but the way to it is not: wait on this side of the traffic for the gap (3.3.53)
 * instead of giving up on it. Riders that mean to cross -- to fight, to take a line, to chase someone onto
 * the shortcut -- still cross, a beat later; it is only the cars in between they no longer ride into.
 */
function hold(w: World, r: Rider, want: number, lanes: readonly number[], horizon: number): number {
  return laneClearance(w, r, r.x) >= horizon ? r.x : C.LANE_X[bestLane(w, r, want, lanes)];
}

/** Lateral position that keeps the headless bot out of traffic (it decides afresh every tick). */
export function dodge(w: World, r: Rider, want: number, horizon: number): number {
  const lanes = laneTimes(w, r);
  if (laneClearance(w, r, want) < horizon) return C.LANE_X[bestLane(w, r, want, lanes)];
  if (crossing(r, want, lanes) >= horizon) return want;
  return hold(w, r, want, lanes, horizon);
}

/**
 * An AI rider's way round traffic: once it picks a line to get past a car it keeps to it for a moment
 * (unless that line closes up too), instead of weighing every lane afresh each tick. Just racing, it
 * then stays in the lane it moved into.
 */
export function avoid(w: World, r: Rider, want: number): number {
  const look = C.AI.lookBase + C.AI.lookAware * r.aware;
  const lanes = laneTimes(w, r);
  if (r.escT > 0) {
    r.escT--;
    if (laneClearance(w, r, r.escX) > look * 0.5) {
      if (crossing(r, r.escX, lanes) > look * 0.5) return r.escX;
      return hold(w, r, r.escX, lanes, look * 0.5);
    }
  }
  if (laneClearance(w, r, want) >= look) {
    if (crossing(r, want, lanes) >= look) return want;
    return hold(w, r, want, lanes, look);
  }
  const lane = bestLane(w, r, want, lanes);
  r.escX = C.LANE_X[lane];
  r.escT = Math.round(C.AI.escHold * C.TICK_HZ);
  if (r.intent === 'race' && !r.thug && lane !== C.ONCOMING_LANE) r.lane = lane;
  return r.escX;
}

/** Index into C.LANE_X of the lane nearest x (the oncoming lane only if allowed). */
export function nearestLane(x: number, avoidOncoming = true): number {
  let best = 1;
  for (let i = 0; i < C.LANE_X.length; i++) {
    if (avoidOncoming && i === C.ONCOMING_LANE) continue;
    if (Math.abs(C.LANE_X[i] - x) < Math.abs(C.LANE_X[best] - x)) best = i;
  }
  return best;
}

export function clampEdge(x: number): number {
  return Math.max(-C.EDGE, Math.min(C.EDGE, x));
}
