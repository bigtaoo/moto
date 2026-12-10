// The headless test bot: an input source for the player's bike, not part of the race.

import * as C from './config';
import type { World } from './world';
import type { Rider } from './types';
import { Prng } from './rng';
import { clampEdge, cutLine, dodge, nearestLane, type CutPlan } from './lanes';

/** The bot is an input source, not part of the race: its dice must not come from the world's streams. */
const botRngs = new WeakMap<World, Prng>();
/** ...nor may its plans live on the player's Rider (a replay runs without the bot). */
const botCuts = new WeakMap<World, CutPlan>();

/**
 * Headless player: sit beside the nearest rival ahead, swing whenever someone is in reach, dodge cars.
 * With `fight` off it just races (holds its lane, dodges, swings only at whoever comes into reach).
 * With `comply` it does what a security buggy wants and pulls over (brakes to a stop) while one presses it.
 */
export function botInput(w: World, skill = 1, fight = true, comply = false): void {
  const p = w.player;
  w.input.steer = 0;
  w.input.brake = false;
  if (p.state !== 'ride') return;
  const pt = w.patrol;
  if (
    comply &&
    pt.active &&
    (pt.mode === 'squeeze' || pt.mode === 'block' || pt.mode === 'halt') &&
    Math.abs(pt.z - p.z) < 15
  ) {
    w.input.brake = true;
    return;
  }
  let prey: Rider | null = null;
  for (const r of w.riders) {
    if (!fight || r.isPlayer || r.state !== 'ride') continue;
    const gap = r.z - p.z;
    if (gap > -3 && gap < 18 && (!prey || gap < prey.z - p.z)) prey = r;
  }
  let want: number = prey ? clampEdge(prey.x + (p.x >= prey.x ? 1.7 : -1.7)) : C.LANE_X[nearestLane(p.x)];
  let plan = botCuts.get(w);
  if (!plan) botCuts.set(w, (plan = { cutId: -1, cutTake: false }));
  want = cutLine(w, p, want, plan, true);
  if (Math.abs(want) <= C.EDGE) want = dodge(w, p, want, 0.8 + 1.6 * skill);
  want = w.road.clampWant(want, p.z, p.speed * 0.5);
  // Ease toward the pick like a finger would, instead of jumping each tick when the choice flips.
  const prev = w.input.targetX ?? p.x;
  w.input.targetX = prev + (want - prev) * 0.25;
  let rng = botRngs.get(w);
  if (!rng) botRngs.set(w, (rng = new Prng(w.seed * 31 + 11)));
  if (w.targetFor(p) && rng.float() < 0.25 * skill) w.input.attack = true;
}
