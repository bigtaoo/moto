// S14: a look's name and picture, for every screen that shows one -- the garage's Looks tab, the week page's
// prize and the book. The first screen's tables hold the first six paints and seven hats; the rebuild's
// paints (S13) and everything S14 added are in the late table (src/i18n/late/), with the screens that show
// them. Importing this brings in src/view/wardrobeModels.ts, so the shop's lists are complete before a
// name or a thumbnail is asked for.

import { PAINTS, HATS, BACKS, type Wardrobe } from '../shop';
import { hatThumb, backThumb } from './thumbs';
import { t, type Key } from '../i18n';
import { tl, type LateKey } from '../i18n/late';
import type { Look } from '../wardrobe';
import './wardrobeModels';

const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');

/** A paint's, hat's or back item's name. */
export function lookName(k: Wardrobe, i: number): string {
  if (k === 'paint') return i < 6 ? t(`paint${i}` as Key) : tl(`paint${i}` as LateKey);
  if (k === 'hat') return i < 7 ? t(`hat${i}` as Key) : tl(`hat${i}` as LateKey);
  return tl(`back${i}` as LateKey);
}

/** A paint's swatch: body and ride colours split on the diagonal, the mark as a dot. */
export function swatch(i: number): string {
  const p = PAINTS[i] ?? PAINTS[0];
  return `<span class="sw" style="background:linear-gradient(135deg, ${hex(p.body)} 0 55%, ${hex(p.ride)} 55%)"><i style="background:${hex(p.mark)}"></i></span>`;
}

/** A look's picture: the swatch, or a thumbnail of the hat or back item ('' for none, or no WebGL). */
export function lookArt(l: Look): string {
  if (l.k === 'paint') return swatch(l.i);
  if (l.k === 'hat') return hatThumb(HATS[l.i] ?? 'none');
  return backThumb(BACKS[l.i] ?? 'none');
}
