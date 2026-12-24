// What the player's progression brings into a race (G02, docs/养成系统方案.md §4.2): one block of whole
// numbers, worked out outside the sim and handed in through WorldOpts. The sim only multiplies by them. A
// race without a block is the race it always was, bit for bit.
//
// Nothing here shortens the get-up, and nothing ever will: there is no such number.

import { LAB_TOP } from './classes';
import type { ArmBuild } from './arms';
import type { WeaponKind } from './config';
import type { OldPerk, Perk } from './ladder';
import type { RidePerk } from './rides';
import type { Rider } from './types';

/** How hard someone hits and how much of a blow gets through to them. */
export interface Fighter {
  /** Thousandths a blow of theirs is multiplied by (their attack). */
  dealt: number;
  /** Millionths a blow on them is multiplied by: one over their defence, from `through`. */
  taken: number;
}

/** A league rival's own numbers instead of its class's (WorldOpts.rivalBuild). */
export interface RivalBuild extends Fighter {
  /** Top speed on top of the race's own, thousandths of a m/s. */
  top: number;
}

/** How strong each knack is, thousandths. The licence classes' rides' (G17) are there only when they aren't 1000:
 * the state hash walks every field, and a race without them has to hash as it always did. */
export type Knacks = Record<OldPerk, number> & Partial<Record<RidePerk, number>>;

/** The player's block. Thousandths, 1000 being a race without one, except where it says otherwise. */
export interface Build extends Fighter {
  /** Top speed from the lab, thousandths of a m/s: 0 for none. Capped by the class (LAB_TOP). */
  top: number;
  /** Getting up to speed: off the line and back on the bike after a fall. */
  accel: number;
  steer: number;
  /** How far a blow shoves: a sideways jolt, so past the cap it would throw riders over the barrier. */
  push: number;
  /** How long a KO chain waits for its next link (C.FLAIR.chainS). */
  chain: number;
  /** How far around the tumbling body riders are bowled over (BOWL). */
  bowl: number;
  /** The hired teammate's. */
  wing: Fighter;
  /**
   * How strong each knack is, for a ride that has it. magnet, rocket and heavy: times PERK's own number;
   * swivel: times the swing's reach; grip: times the steering; two: over 1000, a pan is on board at the start.
   */
  knack: Knacks;
  /** A second knack on top of the ride's own. */
  perk2: Perk | null;
  /** The weapons with stars, by kind (G17): whichever is in hand counts, bought or picked up. Absent for none. */
  arms?: Partial<Record<WeaponKind, ArmBuild>>;
}

/** A defence (thousandths) as `taken`. Rounded up, so a rider level with the field never needs a blow more. */
export const through = (def: number): number => Math.ceil(1e9 / def);

/** The block that changes nothing. */
export const PLAIN: Build = {
  dealt: 1000,
  taken: 1e6,
  top: 0,
  accel: 1000,
  steer: 1000,
  push: 1000,
  chain: 1000,
  bowl: 1000,
  wing: { dealt: 1000, taken: 1e6 },
  knack: { magnet: 1000, two: 1000, swivel: 1000, grip: 1000, rocket: 1000, heavy: 1000 },
  perk2: null,
};

/** The most each can be. Attack and defence have no cap: the rivals' climb with them. */
export const CAPS = { accel: 1300, steer: 1200, push: 1300, chain: 2000, bowl: 2000, knack: 1500 };

/**
 * `b` held to the caps, its top speed to class `cls`'s. Every block goes through this on its way into
 * WorldOpts: the race takes what it is given, as it does the upgrades (and the first download is spared a check
 * only races with a block need). Written out field by field: the state hash walks fields
 * in the order they were made, so the same block hashes the same whoever put it together.
 */
export function capped(b: Build, cls: number): Build {
  const c = (k: 'accel' | 'steer' | 'push' | 'chain' | 'bowl') => Math.min(b[k], CAPS[k]);
  const n = (k: OldPerk) => Math.min(b.knack[k], CAPS.knack);
  const more: Partial<Record<RidePerk, number>> = {};
  for (const k of RIDE_PERKS) {
    const v = b.knack[k];
    if (v !== undefined && v !== 1000) more[k] = Math.min(v, CAPS.knack);
  }
  return {
    dealt: b.dealt,
    taken: b.taken,
    top: Math.min(b.top, LAB_TOP[cls]),
    accel: c('accel'),
    steer: c('steer'),
    push: c('push'),
    chain: c('chain'),
    bowl: c('bowl'),
    wing: { dealt: b.wing.dealt, taken: b.wing.taken },
    knack: {
      magnet: n('magnet'),
      two: n('two'),
      swivel: n('swivel'),
      grip: n('grip'),
      rocket: n('rocket'),
      heavy: n('heavy'),
      ...more,
    },
    perk2: b.perk2,
    ...(b.arms ? { arms: b.arms } : null),
  };
}

export const RIDE_PERKS: readonly RidePerk[] = ['mow', 'bags', 'drip', 'bumper', 'bounce', 'launch'];

const ours = (r: Rider): boolean => r.isPlayer || r.ally;

/** What `r`'s blow on `v` is multiplied by. Between two rivals, always 1. */
export const blow = (r: Rider, v: Rider, dealt = r.dealt): number =>
  ours(r) === ours(v) ? 1 : (dealt ?? 1000) * (v.taken ?? 1e6) * 1e-9;

/**
 * The damage a blow of `dmg` does. Hit points are whole and few, so what is left of a multiplied blow waits in
 * `w.due` (the player's side's, then the field's) for that side's next one. Without it a rider of four took
 * four blows at any attack from 1.0 to 1.3 times its defence, and most of what the lab sells bought nothing.
 */
export function land(w: { due?: [number, number]; build?: Build }, r: Rider, v: Rider, dmg: number): number {
  if (!w.due || ours(r) === ours(v)) return dmg;
  const side = ours(r) ? 0 : 1;
  // the player's: with that weapon's own stars
  const arm = r.isPlayer && r.weapon ? w.build?.arms?.[r.weapon] : undefined;
  const all = w.due[side] + dmg * blow(r, v, arm?.dealt ?? r.dealt);
  const n = Math.floor(all);
  w.due[side] = all - n;
  return n;
}
