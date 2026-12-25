// §3.3.218: the pictures of a page that has some dozens of them (the mod bay, the trophy room). The page is drawn with a
// place for each, `<span data-art="r3">`; `fill` puts in at once what has been taken this session already, and takes
// the rest over the next frames, a few milliseconds' worth in each: all of them together held a phone for a second.
// ./patch.ts leaves what is in such a place alone as long as the place asks for the same picture.

import type { WeaponKind } from '../sim/config';
import { icon } from './icons';
import { rivals } from './rivalsLoad';
import { holdThumbs, rideThumb, thumbReady, weaponThumb } from './thumbs';

/** A frame's worth of taking pictures, ms: at least one is taken however long that is. */
const BUDGET = 8;

/** The place for the picture of `art`: `r` and a ride's number, or `w` and a weapon's kind. */
export const place = (art: string, cls = 'pic'): string => `<span class="${cls}" data-art="${art}"></span>`;

/** Whether the model of `art` is here: the four newest weapons are the rivals' chunk's, and until that is in their place
 *  keeps the mark it has while it waits. */
const here = (art: string): boolean => art[0] === 'r' || ['wpan', 'wbat', 'woil'].includes(art) || !!rivals()?.gear;

/** Which places have their picture, and which picture that is. */
const got = new WeakMap<Element, string>();

function put(e: HTMLElement, colour: number): void {
  const art = e.dataset.art ?? '';
  const k = art.slice(1);
  const pic = art[0] === 'r' ? rideThumb(Number(k), colour) : weaponThumb(k as WeaponKind);
  if (pic) e.innerHTML = pic;
  got.set(e, art);
}

/** The runs still under way, by their page. */
const under = new WeakMap<Element, number>();

/** Put a picture in every place on `root` that has none yet; rides in `colour`. */
export function fill(root: HTMLElement, colour: number): void {
  const left: HTMLElement[] = [];
  for (const e of root.querySelectorAll<HTMLElement>('[data-art]')) {
    const art = e.dataset.art ?? '';
    if (got.get(e) === art) continue;
    if (here(art) && thumbReady(art, colour)) put(e, colour);
    else {
      e.innerHTML = icon(art[0] === 'r' ? 'wrench' : 'bang');
      if (here(art)) left.push(e);
    }
  }
  const run = (under.get(root) ?? 0) + 1;
  under.set(root, run); // the page was drawn again: what is left is counted anew
  if (!left.length) return;
  const release = holdThumbs();
  const some = (): void => {
    const until = performance.now() + BUDGET;
    while (root.isConnected && under.get(root) === run) {
      const e = left.shift();
      if (!e) break;
      put(e, colour);
      if (performance.now() < until) continue;
      if (left.length) requestAnimationFrame(some);
      else break;
      return;
    }
    release();
  };
  requestAnimationFrame(some);
}
