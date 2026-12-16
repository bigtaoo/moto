// Each rival's habit (§3.3.108): one way of riding that tells it apart with the name tags hidden. A habit
// only changes how a rival rides -- where it steers and how fast it wants to go -- never how it hits.
// Every one shows on the rookie meadow (no trails needed). A habit's big moment pushes a 'trait' event,
// at most once per CD seconds per rider; the view hangs a line of speech on it (src/view/talk.ts).

import * as C from './config';
import type { World } from './world';
import type { Rider, Trait } from './types';
import { clampEdge, laneClearance, nearestLane } from './lanes';
import { harass } from './pursuit';

/** The habit of each rival, in C.ROSTER order. */
export const TRAIT_OF: readonly Trait[] = [
  'cutter', // Bumper: gets in front of the player and takes their lane
  'weaver', // Wobbles: never rides a straight line
  'grudge', // Dent: hit it once and it comes at you, fast
  'drafter', // Sticker: tucks in behind someone, then slingshots past
  'flincher', // Nugget: shies away from anyone alongside, never starts a fight
  'launcher', // Torque: flies off the line, runs out of puff late on
  'scavenger', // Crumple: goes for every weapon on the road, swings harder holding one
];

/** Seconds between two big moments of one rider (and between two cuts, slingshots or grudges). */
export const CD = 12;
/** Cutter: metres ahead of the player it cuts in from, and seconds it holds their lane. */
const CUT_NEAR = 3;
const CUT_FAR = 10;
const CUT_HOLD = 2.2;
/** Weaver: metres either side of its line, seconds for one weave there and back, how close someone counts as watching. */
const WEAVE_AMP = 0.75;
export const WEAVE_PERIOD = 2.4;
const WEAVE_NEAR = 8;
/** Grudge: seconds it is out for revenge after the player hits it. */
const GRUDGE_SECS = 6;
/** Drafter: metres behind someone it tucks in, how far off their line still counts, seconds tucked before it goes, seconds of the slingshot. */
const DRAFT_NEAR = 3;
const DRAFT_FAR = 9;
const DRAFT_DX = 1.4;
const DRAFT_TUCK = 1.2;
const DRAFT_SLING = 2.2;
/** Flincher: how close alongside (m behind/ahead, m to the side) makes it shy away, and how far. */
const FLINCH_DZ = 3.2;
const FLINCH_DX = 2.4;
const FLINCH_PUSH = 1.6;
/** Launcher: seconds of flying start, m/s over pace then, its accel then, the share of the race after which it tires, m/s under pace then. */
export const LAUNCH_SECS = 9;
const LAUNCH_BOOST = 3;
export const LAUNCH_ACCEL = 1.3;
const LAUNCH_FADE = 0.7;
const LAUNCH_TIRED = 1.2;
/** Scavenger: metres ahead it spots a weapon, metres to the side it will go for one, swing keenness holding one. */
const SCAV_LOOK = 35;
const SCAV_DX = 4.5;
export const SCAV_SWING = 1.5;
/**
 * m/s on its pace while a habit's timer runs: the grudge's burst, the drafter's slingshot, the cutter easing
 * off in front of the player. A new player's first cup keeps the habits but drops every burst of speed (the
 * rookie races slow the rivals down, and a burst over that slowdown brought them back into a beginner's
 * reach), the launcher's flying start with them; only the cutter's easing off stays. The scavenger is no
 * keener armed there, and the two habits that put more knock-outs on the player in the rookie-cup runs stay
 * off: the drafter's tuck and the scavenger's weapon hunt.
 */
const BURST: Partial<Record<Trait, number>> = { grudge: 2.5, drafter: 4, cutter: -0.8 };

/** A new player's first cup (the rubber band's test in rival.ts). */
export const firstCup = (w: World): boolean => !w.chase && w.rookie >= 0 && w.rookie < C.AI.firstCupBand.races;

const secs = (s: number) => Math.round(s * C.TICK_HZ);

/** A big moment: say so, unless it had one in the last CD seconds. True when it counted. */
function moment(w: World, r: Rider): boolean {
  if (r.traitCd > 0) return false;
  r.traitCd = secs(CD);
  w.events.push({ type: 'trait', rider: r.id, trait: r.trait });
  return true;
}

/** One weave there and back as a triangle wave, -1..1, offset per rider so two weavers don't march in step. */
export function weave(tick: number, id: number): number {
  const p = secs(WEAVE_PERIOD);
  const f = ((tick + id * 17) % p) / p;
  return Math.abs(f * 4 - 2) - 1;
}

/**
 * Every tick it rides, first thing: count the timers down, and set the pace its habit wants on top of the
 * rubber band (the launcher's start and late fade, the grudge's burst, the cutter easing off in front).
 */
export function traitPace(w: World, r: Rider): void {
  if (r.traitCd > 0) r.traitCd--;
  if (r.traitT > 0) r.traitT--;
  const cup = firstCup(w);
  const burst = BURST[r.trait];
  if (burst && r.traitT > 0 && (burst < 0 || !cup)) r.pace += burst;
  if (r.trait !== 'launcher') return;
  if (w.time < LAUNCH_SECS) {
    if (!cup) r.pace += LAUNCH_BOOST;
    if (r.traitN === 0 && w.time > 0.3) {
      r.traitN = 1;
      moment(w, r);
    }
  } else if (r.z > w.length * LAUNCH_FADE && !cup) r.pace -= LAUNCH_TIRED;
}

/** The grudge: a human just hit it -- it goes straight after them (even mid-fight with someone else). */
export function traitReact(w: World, r: Rider): void {
  if (r.trait === 'scavenger') {
    // picking a weapon up is its big moment
    if (r.weapon && r.traitN === 0) moment(w, r);
    r.traitN = r.weapon ? 1 : 0;
    return;
  }
  if (r.trait !== 'grudge' || r.traitT > 0 || r.hitBy < 0 || r.hitT === 0) return;
  const p = w.riders[r.hitBy];
  if (!p.isPlayer) return;
  if (p.state !== 'ride' || p.finished || r.finished || Math.abs(p.z - r.z) > 25 || !moment(w, r)) return;
  r.traitT = secs(GRUDGE_SECS);
  // already after them: keep the side it picked (a harasser never swaps sides), just stay longer
  if (r.intent === 'harass' && r.foe === p.id) r.intentT = Math.max(r.intentT, r.traitT);
  else harass(w, r, p, r.traitT);
}

/**
 * Another rider riding `lo`..`hi` metres ahead of `r` (negative: behind) and under `dx` to its side.
 * `racing`: the first such rider still racing (no thugs, none who have finished), the one to tuck in
 * behind; otherwise the one closest to its line, thugs too, the one to shy away from.
 */
function near(w: World, r: Rider, lo: number, hi: number, dx: number, racing: boolean): Rider | null {
  let best: Rider | null = null;
  for (const o of w.riders) {
    const dz = o.z - r.z;
    const d = Math.abs(o.x - r.x);
    if (o === r || o.state !== 'ride' || (racing && (o.thug || o.ally || o.finished)) || dz < lo || dz > hi || d >= dx)
      continue;
    if (racing) return o;
    if (!best || d < Math.abs(best.x - r.x)) best = o;
  }
  return best;
}

/**
 * Just racing (no fight, no hunt, not on a trail, past the calm start): the line its habit wants instead
 * of `want`. The usual traffic dodging still runs on whatever it returns.
 */
export function traitWant(w: World, r: Rider, want: number): number {
  const p = w.nearHuman(r);
  switch (r.trait) {
    case 'cutter': {
      if (r.traitT > 0) return C.LANE_X[r.lane];
      const lead = r.z - p.z;
      if (p.state !== 'ride' || lead < CUT_NEAR || lead > CUT_FAR) return want;
      const lane = nearestLane(w.seen(p, r.react).x);
      if (lane === r.lane || laneClearance(w, r, C.LANE_X[lane]) < 2 || !moment(w, r)) return want;
      r.lane = lane;
      r.traitT = secs(CUT_HOLD);
      return C.LANE_X[lane];
    }
    case 'weaver':
      if (Math.abs(p.z - r.z) < WEAVE_NEAR) moment(w, r);
      return clampEdge(want + weave(w.tick, r.id) * WEAVE_AMP);
    case 'drafter': {
      if (firstCup(w)) return want;
      if (r.traitT > 0) return clampEdge(r.x + r.traitN * 2);
      const o = near(w, r, DRAFT_NEAR, DRAFT_FAR, DRAFT_DX, true);
      if (!o) {
        r.traitN = 0;
        return want;
      }
      r.pace = Math.min(r.pace, w.seen(o, r.react).speed + 0.3);
      if (++r.traitN < secs(DRAFT_TUCK) || !moment(w, r)) return o.x;
      // out from behind on the roomier side, and away
      r.traitN = o.x > 0 ? -1 : 1;
      r.traitT = secs(DRAFT_SLING);
      return clampEdge(r.x + r.traitN * 2);
    }
    case 'flincher': {
      const o = near(w, r, -FLINCH_DZ, FLINCH_DZ, FLINCH_DX, false);
      if (!o) return want;
      moment(w, r);
      const away = r.x >= o.x ? 1 : -1;
      return clampEdge(r.x + away * FLINCH_PUSH);
    }
    case 'scavenger': {
      if (r.weapon || firstCup(w)) return want;
      for (const k of w.pickups) {
        const dz = k.z - r.z;
        if (dz > 2 && dz < SCAV_LOOK && Math.abs(k.x - r.x) < SCAV_DX && laneClearance(w, r, k.x) > 1.5) return k.x;
      }
      return want;
    }
  }
  return want;
}

/** The flincher never picks a fight -- it only hits back at whoever hit it. */
export function picksFights(r: Rider, foe: Rider): boolean {
  return r.trait !== 'flincher' || r.hitBy === foe.id;
}

/** How much keener than usual it is to swing right now (the scavenger, holding a weapon). */
export function traitKeen(w: World, r: Rider): number {
  if (r.trait !== 'scavenger' || !r.weapon) return 1;
  return firstCup(w) ? 1 : SCAV_SWING;
}

/** The launcher's quicker pick-up, for the line-up (not in a new player's first cup). */
export function traitAccel(w: World, t: Trait): number {
  if (t !== 'launcher') return 1;
  return firstCup(w) ? 1 : LAUNCH_ACCEL;
}
