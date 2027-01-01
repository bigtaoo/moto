// Going after someone: pick a side and stick with it, ride level with where they were seen, swing when
// they are in reach, and rest between fights. Shared by the rivals (src/sim/rival.ts) and the shoulder
// thugs (src/sim/thug.ts).

import * as C from './config';
import type { World } from './world';
import type { Rider, Side } from './types';
import { clampEdge } from './lanes';

export function roll(w: World, r: readonly [number, number]): number {
  return r[0] + (r[1] - r[0]) * w.aiRng.float();
}

/**
 * Go after `f`: pick a side once (the one it is on, unless that's against the barrier) and how far out to
 * ride, and stick with both: it never swaps sides to mirror them.
 */
export function harass(w: World, r: Rider, f: Rider, ticks: number): void {
  r.intent = 'harass';
  r.intentT = ticks;
  r.foe = f.id;
  let side: Side = r.x >= f.x ? 1 : -1;
  if (Math.abs(f.x + side * 1.6) > C.EDGE) side = -side as Side;
  r.foeSide = side;
  r.foeOff = roll(w, C.AI.sideOff) + (r.weapon ? C.WEAPON[r.weapon].reach * 0.6 : 0);
  r.wob = 0;
  r.wobTo = (w.aiRng.float() * 2 - 1) * C.AI.wander;
}

export function rest(w: World, r: Rider): void {
  r.intent = 'race';
  r.intentT = Math.round(roll(w, C.AI.harassRest) * C.TICK_HZ);
}

/**
 * The fastest an AI rider goes round the human `h` (3.3.282): its own top speed, or theirs if that is higher.
 * Whatever it is up to -- catching up, hunting, fighting, a habit's burst -- it can come level with a bike that
 * outruns its own, never ride away past it: a player who has bought every speed upgrade is passed only while they
 * are below the speed they paid for.
 */
export function fairTop(r: Rider, h: Rider): number {
  return Math.max(r.top, h.top);
}

/**
 * Riding alongside someone it's after: on its chosen side at its chosen distance (drifting a little so it
 * never sits dead still), level with where it last saw them. Returns the line it wants.
 */
export function shadow(w: World, r: Rider, f: Rider, lead = 0, cap = r.top * 1.15): number {
  const s = w.seen(f, r.react);
  r.wob += Math.max(-0.6 * C.DT, Math.min(0.6 * C.DT, r.wobTo - r.wob));
  if (w.aiRng.float() < 0.03) r.wobTo = (w.aiRng.float() * 2 - 1) * C.AI.wander;
  const dz = s.z + lead - r.z;
  r.pace = Math.max(0, Math.min(cap, s.speed + Math.max(-6, Math.min(6, dz * 0.8))));
  return clampEdge(s.x + r.foeSide * (r.foeOff + r.wob));
}

/** Swing at whoever is in reach: keener at the one it's after when they're level and just swung (open). */
export function maybeSwing(w: World, r: Rider, keen: number): void {
  const t = w.targetFor(r);
  if (!t || r.atkCd > 0 || r.atkT > 0 || r.openT > 0) return;
  let chance = r.aggr * (t.isPlayer ? C.AI.swingAtPlayer : C.AI.swingAtRival) * keen;
  if (t.id === r.foe && r.intent !== 'back') {
    const level = Math.abs(t.z - r.z) < 1.2;
    chance *= level && t.atkCd > 0 ? C.AI.swingOpen : level ? 1 : 0.5;
  }
  if (r.intent === 'back') chance *= 0.3;
  if (w.aiRng.float() < chance) w.tryAttack(r);
}
