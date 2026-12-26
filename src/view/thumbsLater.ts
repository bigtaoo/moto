// §3.3.218: the pictures of a page that has some dozens of them (the mod bay, the trophy room). The page is drawn with a
// place for each, `<span data-art="r3">`; `fill` puts in at once what has been taken this session already, and takes
// the rest over the next frames, a few milliseconds' worth in each: all of them together held a phone for a second.
// ./patch.ts leaves what is in such a place alone as long as the place asks for the same picture.

import type { Hat } from '../shop';
import type { WeaponKind } from '../sim/config';
import { drawn } from './drawn';
import { icon } from './icons';
import { after } from './inTurn';
import { rivals } from './rivalsLoad';
import {
  aheadDone,
  backThumb,
  drawAhead,
  hatThumb,
  holdThumbs,
  rideThumb,
  thumbReady,
  warmThumbs,
  weaponThumb,
} from './thumbs';

/** A frame's worth of taking pictures, ms: at least one is taken however long that is. */
const BUDGET = 8;

/** The place for the picture of `art`: `r` and a ride's number, or `w` and a weapon's kind, `h` a hat's, `b` a back item's. */
export const place = (art: string, cls = 'pic'): string => `<span class="${cls}" data-art="${art}"></span>`;

/** Whether the model of `art` is here: the four newest weapons are the rivals' chunk's, and until that is in their place
 *  keeps the mark it has while it waits. */
const here = (art: string): boolean => art[0] !== 'w' || ['wpan', 'wbat', 'woil'].includes(art) || !!rivals()?.gear;

/** What stands in a place until its picture is taken, and stays where there is none to be had. */
const WAITS: Record<string, string> = { r: 'wrench', w: 'bang' };

/** Which places have their picture, and which picture that is. */
const got = new WeakMap<Element, string>();

function picture(art: string, colour: number): string {
  const k = art.slice(1);
  if (art[0] === 'r') return rideThumb(Number(k), colour);
  if (art[0] === 'h') return hatThumb(k as Hat);
  return art[0] === 'b' ? backThumb(k) : weaponThumb(k as WeaponKind);
}

function put(e: HTMLElement, colour: number): void {
  const art = e.dataset.art ?? '';
  const pic = picture(art, colour);
  if (pic) e.innerHTML = pic;
  got.set(e, art);
  drawn();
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
      e.innerHTML = icon((WAITS[art[0]] ?? 'star') as 'star');
      if (here(art)) left.push(e);
    }
  }
  const run = (under.get(root) ?? 0) + 1;
  under.set(root, run); // the page was drawn again: what is left is counted anew
  if (!left.length) return;
  const release = holdThumbs();
  const wanted = (): boolean => root.isConnected && under.get(root) === run;
  const some = (): void => {
    drawn(); // the scene leaves the next one alone too
    const until = performance.now() + BUDGET;
    while (wanted()) {
      const e = left[0];
      if (!e) break;
      const art = e.dataset.art ?? '';
      if (!thumbReady(art, colour) && !drawAhead(() => picture(art, colour))) return void setTimeout(some);
      // where drawing it took a frame's worth, taking it off the canvas is a task of its own, and never before it is there
      if (performance.now() >= until || !aheadDone()) return void setTimeout(rest);
      put(e, colour);
      left.shift();
      if (performance.now() >= until && left.length) return after(some);
    }
    release();
  };
  const rest = (): void => {
    if (wanted() && !aheadDone()) return void setTimeout(rest, 4);
    const e = wanted() && left.shift();
    if (e) put(e, colour);
    if (e && left.length) after(some);
    else release();
  };
  // never in a frame: what is taken there, the scene and the page have to wait for
  after(() => {
    if (!root.isConnected) return release();
    void warmThumbs().then(() => after(some));
  });
}
