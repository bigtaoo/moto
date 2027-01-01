// Rival riders: race, rubber-band round the player, pick fights and follow the player onto a trail. No AI
// rider reads anyone's position this very tick: they go by World.seen (where the other was a reaction time
// ago), steer with sideways inertia (src/sim/move.ts) and stick with a plan for a while, so they never
// mirror the player's moves.

import * as C from './config';
import * as RC from './roadConfig';
import type { World } from './world';
import type { Rider } from './types';
import { avoid, clampEdge, cutLine, laneClearance, nearestLane } from './lanes';
import { hunting } from './hunting';
import { pulledOver } from './patrolMark';
import { fairTop, harass, maybeSwing, rest, roll, shadow } from './pursuit';
import { thugThink } from './thug';
import { wingThink } from './wingman';
import { picksFights, traitKeen, traitPace, traitReact, traitWant } from './traits';

/** No fighting in the first seconds after the start signal, so the grid can spread out. */
function calm(w: World): boolean {
  return w.time < C.AI.calmStart;
}

/** Rivals rubber-band around the player (the nearest human) so fights keep happening (C.AI.band). */
function rubber(w: World, r: Rider): number {
  const gap = w.nearHuman(r).z - r.z;
  const B = C.AI.band;
  const F = C.AI.firstCupBand; // a new player's first cup: harder on the way down (3.3.71, 3.3.92)
  const cup = !w.chase && w.rookie >= 0 && w.rookie < F.races;
  const dropBack = cup ? F.dropBack : B.dropBack;
  const per = cup ? F.per : gap > 0 ? B.upPer : B.per;
  // just off the tarmac: no catch-up, so the fall actually costs them the road they lost
  const up = r.bandT > 0 ? 0 : B.catchUp;
  return r.top * (1 + Math.max(-dropBack, Math.min(up, gap / per)));
}

/** Someone close by worth going after, if it fancies it this time (the player, or whoever hit it last, first). */
function pickFoe(w: World, r: Rider): Rider | null {
  let best: Rider | null = null;
  let bestD = Infinity;
  for (const o of w.riders) {
    if (o === r || o.state !== 'ride' || o.finished || (w.hunt && !o.isPlayer)) continue;
    const d = Math.abs(o.z - r.z) + Math.abs(o.x - r.x) * 0.5;
    if (Math.abs(o.z - r.z) > (o.isPlayer ? 14 : 10) || d >= bestD) continue;
    best = o;
    bestD = d;
  }
  if (!best || !picksFights(r, best)) return null;
  let chance = r.aggr * (best.isPlayer ? C.AI.harassPlayer : C.AI.harassRival);
  if (r.hitBy === best.id || (best.isPlayer && w.hates(r.id))) chance *= C.AI.grudge;
  return w.aiRng.float() < chance ? best : null;
}

/**
 * Has the player shown their hand for the trail coming up -- out past the barrier line on its side, or
 * already on it? Whoever is on them goes with them (3.3.51). Waiting until they are actually on the trail
 * is too late: the opening is only RC.CUT.gap long, and a chaser on their shoulder is past it by then.
 */
function playerCutting(w: World, p: Rider): boolean {
  if (w.road.trailAt(p.x, p.z) !== 0) return true;
  const i = w.road.nextCut(p.z);
  if (i < 0) return false;
  const c = w.road.cuts[i];
  return p.z > c.z0 - RC.CUT.lineUp && p.z < c.z0 + RC.CUT.gap && p.x * c.side > C.EDGE - 0.6;
}

export function rivalThink(w: World, r: Rider): void {
  if (r.state !== 'ride') return;
  if (r.thug) return thugThink(w, r);
  if (r.ally) return wingThink(w, r);
  if (w.hunt && r.id === w.boss) return hunting.rules?.huntThink(w, r, w.hunt);
  // the hunt is for the leading human (src/sim/seats.ts); single player: the player
  const p = w.lead;
  const gap = p.z - r.z;
  if (r.intentT > 0) r.intentT--;
  let keen = 1;
  if (r.huntT > 0) {
    // Hunting the leader: up to HUNT.chase s to close in, then HUNT.attack s on their shoulder.
    r.huntT--;
    keen = C.HUNT.swing;
    if (p.state !== 'ride' || p.finished) r.huntT = 0;
    else if (Math.abs(gap) < 14) {
      r.huntT = Math.min(r.huntT, Math.round(C.HUNT.attack * C.TICK_HZ));
      if (r.intent !== 'harass' || r.foe !== p.id) harass(w, r, p, r.huntT);
    }
  }
  r.pace = rubber(w, r);
  traitPace(w, r);
  traitReact(w, r);
  let want: number = C.LANE_X[r.lane];
  if (r.finished || calm(w)) {
    r.intent = 'race';
  } else if (r.huntT > 0 && gap >= 14) {
    // closing in at full tilt, toward the lane they were in
    const s = w.seen(p, r.react);
    r.pace = s.speed + Math.max(C.HUNT.boostMin, Math.min(C.HUNT.boostMax, C.HUNT.boostMin + gap * C.HUNT.boostPerM));
    want = C.LANE_X[nearestLane(s.x)];
  } else if (r.intent === 'harass') {
    const f = w.riders[r.foe];
    if (f.state !== 'ride' || f.finished || r.intentT === 0 || Math.abs(f.z - r.z) > 25) rest(w, r);
    else if (r.hp <= 1 && r.hitT > 0 && r.huntT === 0) {
      // one more blow and it's off: drop back and out of their reach for a moment
      r.intent = 'back';
      r.intentT = Math.round(C.AI.backTime * C.TICK_HZ);
    } else want = shadow(w, r, f, 0, r.huntT > 0 ? Infinity : undefined); // a hunter keeps up as best it can (`fairTop`)
  }
  if (r.intent === 'back') {
    const f = w.riders[r.foe];
    const s = w.seen(f, r.react);
    want = clampEdge(s.x + r.foeSide * 3.5);
    r.pace = Math.max(0, s.speed - 3);
    if (r.intentT === 0 || f.state !== 'ride') rest(w, r);
  } else if (r.intent === 'race' && r.intentT === 0 && !r.finished && !calm(w) && r.huntT === 0) {
    // time to rethink: go after someone near, get round a slower rider, or now and then change lane
    r.intentT = Math.round(roll(w, C.AI.think) * C.TICK_HZ);
    const f = pickFoe(w, r);
    if (f) {
      harass(w, r, f, Math.round(roll(w, C.AI.harassTime) * (0.6 + r.aggr) * C.TICK_HZ));
      want = shadow(w, r, f);
    } else {
      const slow = w.riders.some(
        (o) =>
          o !== r &&
          o.state === 'ride' &&
          o.z > r.z &&
          o.z - r.z < 12 &&
          Math.abs(o.x - C.LANE_X[r.lane]) < 1.2 &&
          o.speed < r.speed - 0.5,
      );
      if (slow || w.aiRng.float() < 0.08) {
        const l = r.lane === 1 ? 2 : r.lane === 3 ? 2 : w.aiRng.float() < 0.5 ? 1 : 3;
        if (laneClearance(w, r, C.LANE_X[l]) > 2) r.lane = l;
      }
    }
  }
  // 3.3.51: the player ducked out onto the trail -- whoever is on them goes after them there. The barrier
  // used to end the fight, so the trail was a free hiding place as well as a shortcut.
  // The human it is on: the one it hunts, the one it is fighting, or else the nearest (single player: the player).
  const side = w.road.trailAt(r.x, r.z);
  const onFoe = (r.intent === 'harass' || r.intent === 'back') && w.riders[r.foe]?.isPlayer === true;
  const onPlayer = r.huntT > 0 || onFoe;
  const h = r.huntT > 0 ? p : onFoe ? w.riders[r.foe] : w.nearHuman(r);
  const cut = w.road.cutAt(r.z);
  if (
    side !== 0 &&
    w.road.trailAt(h.x, h.z) === side &&
    Math.abs(h.z - r.z) < 14 &&
    cut &&
    r.z < cut.z1 - RC.CUT.merge
  ) {
    // Both out on the dirt. The trail used to be ridden single file down its middle, which put every rider
    // on the player's own line -- too close together for a blow to land, so nobody could be touched out here.
    const K = RC.CUT;
    const x = w.seen(h, r.react).x + r.foeSide * (onPlayer ? r.foeOff : 1.4);
    want = side * Math.max(K.inner + 0.4, Math.min(K.outer - 0.4, x * side));
  } else if (onPlayer && side === 0 && playerCutting(w, h)) {
    // A chaser goes where the player goes. What used to stop it: whether to take this opening at all was
    // rolled once, back when the opening first came into view -- long before the player showed their hand,
    // and never looked at again. Re-roll it now that they have.
    r.cutId = -1;
    want = cutLine(w, r, want, r, true);
  } else {
    if (r.intent === 'race' && r.huntT === 0 && side === 0 && !r.finished && !calm(w)) want = traitWant(w, r, want);
    if ((r.intent === 'race' && r.huntT === 0) || side !== 0) want = cutLine(w, r, want);
  }
  r.pace = Math.min(r.pace, fairTop(r, r.huntT > 0 ? p : w.nearHuman(r)));
  r.wantX = w.road.clampWant(Math.abs(want) > C.EDGE ? want : avoid(w, r, want), r.z, r.speed * 0.5);
  // a buggy has it: it brakes on its own line and waits to be waved on (§3.3.283)
  r.braking = pulledOver(w, r);
  if (!calm(w) && !r.braking) maybeSwing(w, r, keen * traitKeen(w, r));
}
