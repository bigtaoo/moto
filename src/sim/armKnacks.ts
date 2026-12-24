// What the licence classes' weapons do in a race, and what a weapon's stars add (G17; the tables are in
// src/sim/arms.ts). Everything here asks the weapon in the rider's hand, so stars go with the weapon: swap it and
// they are gone, pick the same kind off the road and they are back.

import type { ArmFx } from './arms';
import * as C from './config';
import type { Rider } from './types';
import type { World } from './world';

export const ARM = {
  /** The share of its pace the victim keeps, and what the striker gets of the rest. */
  plunger: { keep: 0.72, take: 0.5 },
  /** How many times as far off to the side a body goes. */
  hammer: { fling: 1.8 },
  /** The wet patch: metres behind the mop, and its ticks on the road. */
  mop: { back: 2.5, life: 10 * C.TICK_HZ },
  /** The share of the weapons on the road that are of the new kinds. */
  share: 0.35,
};

/** What the stars of the weapon in `r`'s hand give, or 0. Only the player's weapons have any. */
export const armFx = (w: World, r: Rider, k: ArmFx): number =>
  (r.isPlayer && r.weapon && w.build?.arms?.[r.weapon]?.fx[k]) || 0;

/** How much further than a fist the weapon in `r`'s hand gets. */
export const armReach = (w: World, r: Rider): number =>
  r.weapon ? C.WEAPON[r.weapon].reach + armFx(w, r, 'reach') * 1e-3 : 0;

/** A weapon has come to `r`'s hand: how many goes there are in it. */
export function loaded(w: World, r: Rider): void {
  const more = armFx(w, r, 'uses');
  const use = r.weapon && C.WEAPON[r.weapon].use;
  const own = (r.weapon && C.WEAPON[r.weapon].uses) || C.GEAR.shots;
  r.ammo = (more && (use === 'pour' || use === 'throw') ? 1 : own) + more;
}

/** One go of the weapon in `r`'s hand is used up (`once`: it has only the one); true when that was the last. */
export function spend(w: World, r: Rider, once: boolean): boolean {
  if (!once || armFx(w, r, 'uses')) if (--r.ammo > 0) return false;
  r.weapon = null;
  r.strap = false;
  return true;
}

/** What lies on the road, by a roll of 0..1, in a race of licence class `cls`: one of its weapons, or the usual. */
export function onRoad(roll: number, cls: number): C.WeaponKind {
  const n = C.NEW_KINDS.filter((k) => (C.WEAPON[k].cls ?? 9) <= cls).length;
  const share = n ? ARM.share : 0;
  if (roll < share) return C.NEW_KINDS[Math.floor((roll / share) * n)];
  let left = (roll - share) / (1 - share);
  return C.PICK.find(([, p]) => (left -= p) < 0)?.[0] ?? 'pan';
}

/** What a blow with `kind` does to `v` besides the damage and the shove, `r` still holding it. */
export function strikeExtra(w: World, r: Rider, v: Rider): void {
  if (r.weapon === 'plunger') {
    const P = ARM.plunger;
    const had = v.speed;
    v.speed *= P.keep;
    if (r.speed < r.top) r.speed = Math.min(r.top, r.speed + (had - v.speed) * P.take);
  }
  v.stagT += armFx(w, r, 'stun');
  v.speed *= 1 - armFx(w, r, 'slow') * 1e-3;
  v.blindT = Math.max(v.blindT, armFx(w, r, 'blind'));
}

/** A blow with `held` has landed: the mop drips, the baguette has one blow less in it. */
export function swung(w: World, r: Rider, held: C.WeaponKind | null): void {
  if (!held || r.weapon !== held) return;
  if (held === 'mop') {
    const z = r.z - ARM.mop.back;
    const big = armFx(w, r, 'big');
    w.slicks.push({
      id: w.nextId++,
      x: w.road.clampX(r.x, z),
      z,
      by: r.id,
      t: ARM.mop.life,
      wet: true,
      ...(big ? { big } : null),
    });
  }
  if (C.WEAPON[held].uses && spend(w, r, false)) w.events.push({ type: 'broke', rider: r.id, kind: held });
}
