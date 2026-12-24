// The human seats (§3.3.138). A race has one human seat in single player and 2-8 in a multiplayer race
// (WorldOpts.seats); the AI rivals fill the rest of the eight places on the grid.
//
// Seat 0 is the World itself: its input, its score and its flair have always been the World's own fields,
// and they stay there, in the order they always had. hashState walks the World's fields in order, so moving
// them into a seats array would have shifted the golden hash without changing a single race; and a single
// player race is the one-seat case of the multiplayer rules, so it has to come out exactly as before. The
// seats past the first exist only in a multiplayer race (World.more), so a single player race has none.

import * as C from './config';
import * as L from './ladder';
import { newFlair, type Flair } from './flair';
import type { Input, Rider, WorldOpts } from './types';
import type { World } from './world';

/** What a human seat keeps for itself: the hands on the bars, the score, the flair. */
export interface Seat {
  readonly input: Input;
  /** Steering keys last tick: a change means a fresh press, which starts from where the bike is (3.3.73). */
  steerWas: number;
  /** Where the seat's slot on the grid is: the pre-GO slide stays within reach of it. */
  readonly gridX: number;
  /** The ride's knack (src/sim/ladder.ts PERK). */
  readonly perk: L.Perk;
  kos: number;
  /** Riders this seat knocked into traffic or the barrier. */
  shoves: number;
  crashes: number;
  fines: number;
  readonly flair: Flair;
  /** Ticks left to taunt after a takedown. */
  tauntT: number;
}

/** A seat past the first: its rider's id as well. */
export interface MoreSeat extends Seat {
  readonly rider: number;
}

/** The most humans a race can take: one for each place on the grid. */
export const MAX_SEATS = 8;

/** A multiplayer race: every human rides with the upgrades at this level (§1.2 of the multiplayer plan). */
export const EVEN_LEVEL = 3;

export const newInput = (): Input => ({
  targetX: null,
  steer: 0,
  brake: false,
  attack: false,
  charge: false,
  taunt: false,
});

export function newSeat(rider: number, gridX: number, vehicle: number): MoreSeat {
  return {
    rider,
    input: newInput(),
    steerWas: 0,
    gridX,
    perk: L.VEHICLES[vehicle].perk,
    kos: 0,
    shoves: 0,
    crashes: 0,
    fines: 0,
    flair: newFlair(),
    tauntT: 0,
  };
}

/** How many humans `opts` puts on the grid. */
export const seatsIn = (opts: WorldOpts): number => 1 + Math.min(opts.seats?.length ?? 0, MAX_SEATS - 1);

/** Where an AI rival lines up: rows of three ahead of the humans, the roster's first at the front. */
export const rivalSlot = (i: number): { x: number; z: number } => ({
  x: C.LANE_X[1 + (i % 3)] + (i >= 3 ? -0.9 : 0.9),
  z: 14 - Math.floor(i / 3) * 6,
});

/**
 * Where human seat `k` lines up: at the back of the grid, so the first fight comes within seconds for every
 * one of them. Seat 0 has the slot the player always had; the rest fill that row across, then one behind.
 */
const SEAT_LANE = [2, 1, 3, 0] as const;
export const seatSlot = (k: number): { x: number; z: number } => ({
  x: C.LANE_X[SEAT_LANE[k % 4]],
  z: 2 - Math.floor(k / 4) * 6,
});

/** The rider id of seat `k` (of `n`): seat 0 is 0, the AI rivals come next and the other humans after them. */
export const seatId = (k: number, n: number): number => (k === 0 ? 0 : C.ROSTER.length + 1 - n + k);

/** The rider of seat `k`. */
export function seatRider(w: World, k: number): Rider {
  if (k === 0) return w.riders[0];
  const s = w.more?.[k - 1];
  if (!s) throw new Error(`no seat ${k}`);
  return w.riders[s.rider];
}

/** A human rider's seat. */
export function seatOf(w: World, r: Rider): Seat {
  if (r.id === 0 || !w.more) return w;
  for (const s of w.more) if (s.rider === r.id) return s;
  throw new Error(`rider ${r.id} has no seat`);
}

/** Tags a human's own event with who it is for, in a multiplayer race only (SimEvent `by`). */
export const by = (w: World, r: Rider): { by?: number } => (w.more ? { by: r.id } : {});

/** A human who left the race (WorldOpts.seats; Input.leave) is off the road for good. */
export const gone = (r: Rider): boolean => r.isPlayer && r.state === 'away';

/**
 * The leading human: the threats and the security buggy are theirs (§1.3 of the multiplayer plan). Whoever is
 * furthest up the road and still racing; once they finish, the next one. Single player: the player, always.
 */
export function leadHuman(w: World): Rider {
  if (!w.more) return w.riders[0];
  let best: Rider | null = null;
  let far: Rider = w.riders[0];
  for (let k = 0; k < w.seatCount; k++) {
    const r = seatRider(w, k);
    if (r.z > far.z) far = r;
    if (r.finished || gone(r)) continue;
    if (!best || r.z > best.z) best = r;
  }
  return best ?? far;
}

/** The human nearest `r` along the road: the one an AI rider's pace bands around. Single player: the player. */
export function nearestHuman(w: World, r: Rider): Rider {
  if (!w.more) return w.riders[0];
  let best = w.riders[0];
  let bestD = Infinity;
  for (let k = 0; k < w.seatCount; k++) {
    const h = seatRider(w, k);
    const d = Math.abs(h.z - r.z);
    if (gone(h) || d >= bestD) continue;
    best = h;
    bestD = d;
  }
  return best;
}

/**
 * How strong `r`'s knack `k` is: 1 on a ride that has it, 0 on one that hasn't, and for every AI rider. The
 * player's block (src/sim/build.ts) can make it stronger and add a second one.
 */
export function knack(w: World, r: Rider, k: L.Perk): number {
  if (!r.isPlayer) return 0;
  const b = w.build;
  if (seatOf(w, r).perk !== k && b?.perk2 !== k) return 0;
  return b ? (b.knack[k] ?? 1000) * 1e-3 : 1;
}

/** Every human has finished or left: the race ends a moment later. Single player: the player has finished. */
export function humansDone(w: World): boolean {
  for (let k = 0; k < w.seatCount; k++) {
    const r = seatRider(w, k);
    if (!r.finished && !gone(r)) return false;
  }
  return true;
}
