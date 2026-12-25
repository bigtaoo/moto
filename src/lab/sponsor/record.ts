// G08: the sponsors' record in the save (`save.lab.sponsor`), read field by field: one that came in broken costs
// that field and nothing else. What the idle purse holds is not in here, only when it was last emptied.

import { rebornPay } from '../../career';
import { PRIZE } from '../../sim/config';
import { DIVISIONS, stage, TIERS } from '../../sim/ladder';
import type { LabSave } from '../core/dept';
import { count, hasPart, isRec, part } from '../core/state';
import { DEAL_KINDS, type Deal, type DealKind, goalOf, repAt, SPONSORS } from './terms';

export const rec = (save: LabSave): Record<string, unknown> => part(save, 'sponsor');

/** The last division of the last season, where a licence class ends. */
const TITLE = stage(DIVISIONS.length - 1, TIERS.length - 1).prize;

/**
 * What the furthest division reached this season pays the winner of a cup race: every sum here is a share of it. Not
 * the one picked for the next cup, which changes at will (X04). A promotion
 * starts the seasons over, which would leave a sixth of it on the very day everything gets dearer, so it stays
 * where it was on that day (`keepPrize`) until the new class pays more (§3.3.208, §3.3.215); a save promoted before
 * that was kept, where the class before ended.
 */
export const firstPrize = (save: LabSave): number => {
  const div = Math.max(save.div, save.reach ?? 0);
  const now = Math.round(PRIZE[0] * stage(div, save.tier, save.endless).prize * rebornPay(save.reborn));
  if (save.reborn <= 0) return now;
  // the growth simulator (scripts/grow/sponsor.ts) asks with the four numbers above and no record
  const kept = save.lab && hasPart(save, 'sponsor') ? count(rec(save).keep) : 0;
  return Math.max(now, kept ?? 0, Math.round(PRIZE[0] * TITLE * rebornPay(save.reborn - 1)));
};

/** A promotion is about to start the seasons over: what `firstPrize` is now is the least it will be. The titles past
 *  the last season are in it, and there is always one: no exam without (§3.3.215). */
export function keepPrize(save: LabSave): void {
  if (hasPart(save, 'sponsor')) rec(save).keep = firstPrize(save);
}

/** Contracts done so far, one number a sponsor. */
export function doneBy(save: LabSave): number[] {
  const got = rec(save).done;
  return Array.from({ length: SPONSORS }, (_, i) => (Array.isArray(got) ? (count(got[i]) ?? 0) : 0));
}
/** Levels of reputation with everybody together. */
export const reps = (save: LabSave): number => doneBy(save).reduce((a, n) => a + repAt(n).lv, 0);

const small = (v: unknown, below: number): v is number => count(v) === v && (v as number) < below;

/** A contract as the save has it, or null: not one, or for a ride that has been sold since. */
function dealOf(v: unknown, rides: readonly number[]): Deal | null {
  if (!isRec(v) || !DEAL_KINDS.includes(v.k as DealKind) || !small(v.s, SPONSORS) || !small(v.z, 3)) return null;
  const x = v.x === 'iron' || v.x === 'cards' ? v.x : 'data';
  const d: Deal = { k: v.k as DealKind, s: v.s, z: v.z, p: 0, x };
  if (d.k === 'ride') {
    if (!rides.includes(v.v as number)) return null;
    d.v = v.v as number;
  }
  d.p = Math.min(goalOf(d), count(v.p) ?? 0);
  return d;
}
/** The contracts on the board, copies: at most `most`, each kind once. */
export function dealsOf(save: LabSave, most: number): Deal[] {
  const got = rec(save).deals;
  const out: Deal[] = [];
  for (const v of Array.isArray(got) ? got : []) {
    const d = dealOf(v, save.garage.owned);
    if (d && out.length < most && !out.some((o) => o.k === d.k)) out.push(d);
  }
  return out;
}
