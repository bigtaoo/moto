// G08: the sponsors' record in the save (`save.lab.sponsor`), read field by field: one that came in broken costs
// that field and nothing else. What the idle purse holds is not in here, only when it was last emptied.

import { rebornPay } from '../../career';
import { PRIZE } from '../../sim/config';
import { stage } from '../../sim/ladder';
import type { LabSave } from '../core/dept';
import { count, isRec, part } from '../core/state';
import { DEAL_KINDS, type Deal, type DealKind, goalOf, repAt, SPONSORS } from './terms';

export const rec = (save: LabSave): Record<string, unknown> => part(save, 'sponsor');

/** What the division the player is in pays the winner of a cup race: every sum here is a share of it. */
export const firstPrize = (save: LabSave): number =>
  Math.round(PRIZE[0] * stage(save.div, save.tier, save.endless).prize * rebornPay(save.reborn));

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
