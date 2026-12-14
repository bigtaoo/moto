// T07 (§3.3.127): what each rebuild gives, from a rule instead of a table, so the fifth and the fiftieth
// give something too. The first four give a paint each (src/shop.ts' `reborn` paints); from the fifth the
// seal and a nameplate frame on the standings go up in metal -- bronze, silver, gold, then diamond, which
// takes a star for every rebuild after the tenth -- and every one raises the pay (career.ts `rebornPay`,
// by less each time but never by nothing). The paints stay src/rebirth.ts' `rebirthPaint`: this file is
// on the first screen (the standings read `frameOf`) and that one is not. No i18n here: the views look up
// the metal's name.

import { rebornPay } from './career';

export type Metal = 'plain' | 'bronze' | 'silver' | 'gold' | 'diamond';
export const METALS: readonly Metal[] = ['plain', 'bronze', 'silver', 'gold', 'diamond'];

/** The rebuild from which each metal is the seal's and the frame's; diamond starts at 11. */
const FROM: Record<Metal, number> = { plain: 1, bronze: 5, silver: 7, gold: 9, diamond: 11 };

/** The seal's metal after `n` rebuilds (none before the first). */
export function metalOf(n: number): Metal {
  for (let i = METALS.length - 1; i > 0; i--) if (n >= FROM[METALS[i]]) return METALS[i];
  return 'plain';
}

/** A diamond seal's stars: one for each rebuild past the tenth. */
export const starsOf = (n: number): number => Math.max(0, n - FROM.diamond + 1);

/** The nameplate frame the player's row wears in the standings, null until the fifth rebuild. */
export const frameOf = (n: number): Metal | null => (n >= FROM.bronze ? metalOf(n) : null);

export interface Gifts {
  n: number;
  metal: Metal;
  stars: number;
  pay: number;
  /** This rebuild is the one a frame first goes on or changes metal (a star is not a new frame). */
  newFrame: boolean;
}

/** What the `n`th rebuild gives. */
export function giftsAt(n: number): Gifts {
  const frame = frameOf(n);
  return {
    n,
    metal: metalOf(n),
    stars: starsOf(n),
    pay: rebornPay(n),
    newFrame: frame !== null && frame !== frameOf(n - 1),
  };
}

/** The seal, drawn in its metal with the number on it and a diamond's stars under it as "+k". */
export function sealHtml(n: number): string {
  const st = starsOf(n);
  return `<div class="rbseal m-${metalOf(n)}"><b>${n}</b>${st > 0 ? `<i>+${st}</i>` : ''}</div>`;
}
