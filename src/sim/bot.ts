// The headless test bot: an input source for a human seat's bike, not part of the race.

import * as C from './config';
import type { World } from './world';
import type { Rider } from './types';
import { Prng } from './rng';
import { clampEdge, cutLine, dodge, laneClearance, nearestLane, type CutPlan } from './lanes';
import { puddleAt } from './hazards';
import { gone, seatRider } from './seats';

/** Seconds of road the bot wants ahead of it to hold its line through a puddle. */
const WADE = 1.5;

/** The bot is an input source, not part of the race: its dice must not come from the world's streams. */
const botRngs = new WeakMap<World, Map<number, Prng>>();
/** ...nor may its plans live on the player's Rider (a replay runs without the bot). Both by seat. */
const botCuts = new WeakMap<World, Map<number, CutPlan>>();

function mine<T>(m: WeakMap<World, Map<number, T>>, w: World, k: number, make: () => T): T {
  let byWorld = m.get(w);
  if (!byWorld) m.set(w, (byWorld = new Map()));
  let v = byWorld.get(k);
  if (v === undefined) byWorld.set(k, (v = make()));
  return v;
}

/**
 * Headless player: sit beside the nearest rival ahead, swing whenever someone is in reach, dodge cars.
 * With `fight` off it just races (holds its lane, dodges, swings only at whoever comes into reach).
 * With `comply` it does what a security buggy wants and pulls over (brakes to a stop) while one presses it.
 */
export function botInput(w: World, skill = 1, fight = true, comply = false, seat = 0): void {
  const p = seatRider(w, seat);
  const inp = w.seat(seat).input;
  inp.steer = 0;
  inp.brake = false;
  if (p.state !== 'ride' || gone(p)) return;
  const pt = w.patrol;
  if (
    comply &&
    pt.active &&
    pt.target < 0 &&
    (pt.mode === 'squeeze' || pt.mode === 'block' || pt.mode === 'halt') &&
    Math.abs(pt.z - p.z) < 15
  ) {
    inp.brake = true;
    return;
  }
  let prey: Rider | null = null;
  for (const r of w.riders) {
    if (!fight || r === p || r.state !== 'ride') continue;
    const gap = r.z - p.z;
    // on a hunt its eyes are on the boss, and on the crew only while the boss is out of sight
    if (w.hunt && prey?.boss) break;
    if (w.hunt && r.boss && gap > -3 && gap < 40) prey = r;
    else if (gap > -3 && gap < 18 && (!prey || gap < prey.z - p.z)) prey = r;
  }
  let want: number = prey ? clampEdge(prey.x + (p.x >= prey.x ? 1.7 : -1.7)) : C.LANE_X[nearestLane(p.x)];
  const plan = mine(botCuts, w, seat, () => ({ cutId: -1, cutTake: false }));
  want = cutLine(w, p, want, plan, true);
  if (Math.abs(want) <= C.EDGE) want = dodge(w, p, want, 0.8 + 1.6 * skill);
  want = w.road.clampWant(want, p.z, p.speed * 0.5);
  // Ease toward the pick like a finger would, instead of jumping each tick when the choice flips.
  const prev = inp.targetX ?? p.x;
  inp.targetX = prev + (want - prev) * 0.25;
  // in standing water it rides straight, unless something is coming up fast (rain, G18a)
  if (w.rain && puddleAt(w, p.x, p.z) && laneClearance(w, p, p.x) > WADE) inp.targetX = p.x;
  const rng = mine(botRngs, w, seat, () => new Prng(w.seed * 31 + 11 + seat * 101));
  if (w.targetFor(p) && rng.float() < 0.25 * skill) inp.attack = true;
}
