// G14: what the trophy room draws flat: the five trophies of the shelf (the page without WebGL, the lobby's line),
// the medals, and the names of the things it counts.

import '../../style.trophy.css';
import { num } from '../../i18n';
import { wordsOf } from '../../i18n/lab';
import type { TrophyKey } from '../../i18n/lab/trophy/en.trophy';
import { type LateKey, tl } from '../../i18n/late';
import { MEDALS, reached, TROPHY_AT } from '../../lab/trophy/table';
import type { WeaponKind } from '../../sim/config';
import { gearText } from '../talk';

export const w = wordsOf<TrophyKey>('trophy');

const NAMED: Partial<Record<WeaponKind, LateKey>> = { pan: 'carryPan', bat: 'carryBat', oil: 'carryOil' };
/** A weapon's name; the later ones have theirs in the rivals' words, empty until those are in. */
export function weaponName(k: WeaponKind): string {
  const known = NAMED[k];
  return known ? tl(known) : (gearText()?.weapon[k as 'cone']?.[0] ?? '');
}

/** What a feat counts, with the number its next tier asks for. */
export function featText(id: string, n: number): string {
  switch (id) {
    case 'titles':
    case 'days':
      return w(id);
    case 'broken':
      return tl('pBroken');
    case 'chain':
      return tl('pChain');
    default:
      return tl(`ad2_${id}` as LateKey, { n });
  }
}

/** The trophies, bottom of the shelf at y 56: a cone, a pan, a winged wheel, the dummy's head, the dummy itself
 *  on its head. The same five are models in ./trophyShelf.ts. */
const SHAPES: readonly string[] = [
  '<path d="M17 45L22 14h4l5 31z" fill="var(--orange)"/><path d="M19.600 30h8.800l1.300 7H18.300z" fill="var(--paper)"/><path d="M12 43h24v4H12z" fill="var(--orange)"/>',
  '<path d="M22 30h4v17h-4z" fill="var(--ink)"/><circle cx="24" cy="21" r="12" fill="var(--bolt)"/><circle cx="24" cy="21" r="7.500" fill="var(--panel)"/>',
  '<path d="M14 24C8 24 4 20 2 14c5 2 9 2 13 4zM34 24c6 0 10-4 12-10-5 2-9 2-13 4z" fill="var(--paper)"/><circle cx="24" cy="27" r="12" fill="var(--ink)"/><circle cx="24" cy="27" r="7" fill="var(--yellow)"/><circle cx="24" cy="27" r="2.500" fill="var(--ink)"/><path d="M20 39h8v8h-8z" fill="var(--bolt)"/>',
  '<path d="M20 36h8v11h-8z" fill="var(--ink)"/><rect x="11" y="10" width="26" height="28" rx="12" fill="var(--yellow)"/><circle cx="24" cy="21" r="6.500" fill="var(--paper)"/><path d="M24 14.500v13M17.500 21h13" stroke-width="2"/>',
  '<path d="M18 26L13 9M30 26l6-15" stroke="var(--ink)" stroke-width="9"/><path d="M18 26L13 9M30 26l6-15" stroke="var(--yellow)" stroke-width="5"/><rect x="16" y="21" width="16" height="15" rx="5" fill="var(--yellow)"/><circle cx="24" cy="41" r="7" fill="var(--yellow)"/><path d="M11 6l5 1-1 5-5-1zM33 9l5 1-1 4-5-1z" fill="var(--red)"/>',
];

const FOOT =
  '<path d="M13 47h22l3 9H10z" fill="var(--blue)"/><path d="M18 50h12v3H18z" fill="var(--paper)" stroke="none"/>';

/** Trophy `i`, or the plaster of one still to come. */
export const cup = (i: number, got: boolean): string =>
  `<svg class="trcup${got ? '' : ' no'}" aria-hidden="true" viewBox="0 0 48 58"><g stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round" stroke-linecap="round">${SHAPES[i]}${FOOT}</g></svg>`;

/** The shelf drawn flat, for a phone set to low and for a browser without WebGL. */
export const flatShelf = (lv: number): string =>
  `<div class="trflat">${TROPHY_AT.map((_, i) => cup(i, i < reached(TROPHY_AT, lv))).join('')}</div>`;

/** The levels on the shelf's edge, one under each trophy. */
export const plaques = (lv: number): string =>
  `<ol class="trplq">${TROPHY_AT.map((n) => `<li${n <= lv ? ' class="got"' : ''}>${num(n)}</li>`).join('')}</ol>`;

/** Medal `n` (1 to 3) of a road: bronze, silver, and gold with the dummy's target on it. */
export const medal = (n: number, got: boolean): string =>
  `<svg class="trmed m${n}${got ? '' : ' no'}" aria-hidden="true" viewBox="0 0 28 34"><g stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"><path class="rib" d="M7 2h14l-4 12h-6z"/><circle class="disc" cx="14" cy="22" r="10"/>${
    n === MEDALS
      ? '<path class="mark" d="M14 16v6H8a6 6 0 0 1 6-6zM14 28v-6h6a6 6 0 0 1-6 6z"/>'
      : n === 2
        ? '<path class="mark" d="M14 17l1.500 3.200 3.500.400-2.600 2.300.800 3.500-3.200-1.800-3.200 1.800.800-3.500L9 20.600l3.500-.400z"/>'
        : '<circle class="mark" cx="14" cy="22" r="3.500"/>'
  }</g></svg>`;

/** A bar, how much of it is full. */
export const trbar = (have: number, of: number): string =>
  `<i class="trbar"><i style="width:${of ? Math.min(100, Math.round((have / of) * 100)) : 100}%"></i></i>`;
