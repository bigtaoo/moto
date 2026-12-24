// G11: what the gear worn adds to the player's numbers, and how two outfits compare. Pure.

import type { Add } from '../core/dept';
import { lineOf, mainOf, type Piece } from './piece';
import { CHARM_AT, SET_OWN, SET_TIERS, SETS, type SetId, SLOTS } from './table';

type Outfit = readonly (Piece | null)[];

/** The sum of plain numbers; gear has no knacks and no second perk. */
export function sum(adds: readonly Add[]): Add {
  const out: Record<string, number> = {};
  for (const a of adds) for (const [k, n] of Object.entries(a)) if (typeof n === 'number') out[k] = (out[k] ?? 0) + n;
  return out;
}

/** `a` less `b`, without what comes to nothing. */
export const less = (a: Add, b: Add): Add =>
  Object.fromEntries(
    Object.entries(sum([a, Object.fromEntries(Object.entries(b).map(([k, n]) => [k, -(n as number)]))])).filter(
      ([, n]) => Math.abs(n as number) > 1e-9,
    ),
  );

/** Pieces worn of each set. */
export const setCounts = (worn: Outfit): number[] => SETS.map((_, i) => worn.filter((p) => p?.set === i).length);

/** What `n` pieces of `set` add on their own account. */
export function setAdd(set: SetId, n: number): Add {
  const both = SET_TIERS.find((t) => n >= t.n)?.both ?? 0;
  const times = n >= SLOTS.length ? 2 : n >= CHARM_AT ? 1 : 0;
  return sum([both ? { attack: both, defence: both } : {}, ...Array.from({ length: times }, () => SET_OWN[set])]);
}

/** The set whose charm the ride wears: four pieces of it are on. */
export const charmOf = (worn: Outfit): SetId | null => SETS[setCounts(worn).findIndex((n) => n >= CHARM_AT)] ?? null;

/** All of it: the main numbers with their slot's level, the lines, the sets. */
export const outfitAdd = (worn: Outfit, lv: readonly number[]): Add =>
  sum([
    ...worn.flatMap((p, i) => (p ? [mainOf(i, p.q, lv[i]), ...p.lines.map((l) => lineOf(l, p.q))] : [])),
    ...setCounts(worn).map((n, i) => setAdd(SETS[i], n)),
  ]);

/** One number for "is this better": attack and defence count whole, the capped and the money lines for less. */
export function score(a: Add): number {
  const n = (k: Exclude<keyof Add, 'knack' | 'perk2'>): number => a[k] ?? 0;
  return (
    n('attack') +
    n('defence') +
    0.3 * (n('wingAttack') + n('wingDefence') + n('top') / 10 + n('chain') + n('bowl')) +
    n('accel') +
    n('steer') +
    n('push') +
    0.5 * (n('cash') + n('data')) +
    20 * n('idle')
  );
}
