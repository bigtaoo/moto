// S14: the collection book -- every rival, ride, weapon, hazard and theme met, every look owned, every
// achievement won -- and what finishing a page gives. Pure over the save, so it is tested; drawn by
// src/view/bookPage.ts (lazy). "Met" is counted at a race's end (src/raceTally.ts): the riders in that race,
// the weapons on its road and in hands, its hazards, its theme.

import { storeSave, type Save } from './meta';
import * as funnel from './funnel';
import { colOf, type Col, type SeenKind } from './col';
import { isOpen } from './opens';
import { ACH_IDS } from './rewards';
import { ACH2_IDS } from './ach2';
import { NEW_KINDS, ROSTER, WEAPON } from './sim/config';
import type { NewArm } from './sim/arms';
import { SEASON_RIDES, VEHICLES } from './sim/ladder';
import { MUTATORS } from './sim/fun';
import { BACKS, HATS, PAINTS } from './shop';
import { BOOK_PAINT, HALO, WINGS, LEVEL_HATS, TRACK_PAINTS, give, type Look } from './wardrobe';

export type Page = 'ach' | 'r' | 'ride' | 'w' | 'h' | 't' | 'hat' | 'paint' | 'back';
export const PAGES: readonly Page[] = ['ach', 'r', 'ride', 'w', 'h', 't', 'hat', 'paint', 'back'];

export const RIVALS: readonly string[] = [...ROSTER.map((r) => r.name), 'boss', 'thug'];
/** Every weapon of the career (S12 added four; §3.3.120 put them in the book). G17: a licence class' weapon is in the
 *  book once met, as LATER is. */
export const WEAPONS: readonly string[] = Object.keys(WEAPON).filter((k) => !NEW_KINDS.includes(k as NewArm));
/** `cones`: the road works' cones or a boss' (§3.3.120; a boss' cones used to count as oil). */
export const HAZARDS: readonly string[] = [
  'cow',
  'weed',
  'leaves',
  'ice',
  'hydrant',
  'oil',
  'cones',
  'traffic',
  'patrol',
];

/** G18a: the hazards that come with a licence class. In the book once met, and not asked for before: nobody in class
 *  D can meet them, and the page's prize is within everyone's reach. */
const LATER: readonly string[] = ['lift', 'cart', 'puddle', 'tug', 'cup', 'sled'];

/** What finishing a page gives: a legendary look, or show money. */
export const PAGE_PRIZE: Record<Page, Look | number> = {
  ach: 20000,
  r: HALO,
  ride: 5000,
  w: 3500,
  h: BOOK_PAINT,
  t: WINGS,
  hat: 5000,
  paint: 5000,
  back: 5000,
};

export interface Entry {
  /** A seen id, an achievement id or an index, as a string. */
  id: string;
  got: boolean;
}

const seenPage = (c: Col, k: SeenKind, ids: readonly string[]): Entry[] =>
  ids.map((id) => ({ id, got: c.seen[k].includes(id) }));
const ownPage = (n: number, owned: number[]): Entry[] =>
  Array.from({ length: n }, (_, i) => ({ id: String(i), got: owned.includes(i) }));

export function entries(save: Save, c: Col, p: Page): Entry[] {
  switch (p) {
    case 'ach':
      return [
        ...ACH_IDS.map((id) => ({ id, got: save.ach.includes(id) })),
        ...ACH2_IDS.map((id) => ({ id, got: c.ach.includes(id) })),
      ];
    case 'r':
      return seenPage(c, 'r', RIVALS);
    case 'ride':
      // G17: the classes' rides are in the book once bought, and not asked for before, as LATER is
      return ownPage(VEHICLES.length, save.garage.owned).filter((e, v) => v < SEASON_RIDES || e.got);
    case 'w':
      return seenPage(c, 'w', [...WEAPONS, ...NEW_KINDS.filter((k) => c.seen.w.includes(k))]);
    case 'h':
      return seenPage(c, 'h', [...HAZARDS, ...LATER.filter((h) => c.seen.h.includes(h))]);
    case 't':
      return seenPage(c, 't', MUTATORS);
    case 'hat':
      // G04: the hats a level gives take fifty levels, and the sponsors' come after them (G08): the page stops before both
      return ownPage(Math.min(HATS.length, LEVEL_HATS[0]), save.hat.owned);
    case 'paint':
      // T11: the progress track's paints come one a period and never come back on demand, so the page that
      // has to be completed stops before them
      return ownPage(Math.min(PAINTS.length, TRACK_PAINTS[0]), save.paint.owned);
    case 'back':
      return ownPage(BACKS.length, save.back.owned);
  }
}

/** Entries found and in all, the achievements' page left out (its own track counts the book). */
export function bookCount(save: Save, c: Col): { n: number; all: number } {
  let n = 0;
  let all = 0;
  for (const p of PAGES) {
    if (p === 'ach') continue;
    const e = entries(save, c, p);
    all += e.length;
    n += e.filter((x) => x.got).length;
  }
  return { n, all };
}

export const pageDone = (save: Save, c: Col, p: Page): boolean => entries(save, c, p).every((e) => e.got);

/** A finished page of the book whose prize has not been taken: the dot on its door, and on the title's way to it
 *  (src/view/lab/lobbyPage.ts `bookDot`; §3.3.262: not in titleRules.ts, for the book knows every look there is). */
export function bookHas(save: Save): boolean {
  if (!isOpen(save, 'book')) return false;
  const c = colOf(save);
  return PAGES.some((p) => !c.book.includes(p) && pageDone(save, c, p));
}

/** Take a finished page's prize, once: false if the page is not finished or was already paid. */
export function claimPage(save: Save, c: Col, p: Page): boolean {
  if (c.book.includes(p) || !pageDone(save, c, p)) return false;
  c.book.push(p);
  const prize = PAGE_PRIZE[p];
  if (typeof prize === 'number') save.show += prize;
  else give(save, prize);
  return true;
}

/** T03: the book's take button. The prize taken, the save kept and the take reported; false if there was nothing to take. */
export function takePage(save: Save, c: Col, p: Page): boolean {
  if (!claimPage(save, c, p)) return false;
  storeSave(save);
  funnel.event('book_page', { page: p });
  return true;
}
