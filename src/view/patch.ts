// §3.3.218: a page that is drawn as one string, put on the screen by changing only what is not already there. A tap on
// a department's page used to throw away some hundreds of nodes and make them again, pictures and all, and to hang a
// handler on every button; the browser then styled and laid out the whole page before the tap was over. Now the string
// is read aside and walked next to what stands: a node that is the same stays, with its picture, its focus and its
// place. One listener on the page's body does for all its buttons (`taps`).

import { drawn, held } from './drawn';

/** What `el` was last given: the same string again is nothing to do. */
const last = new WeakMap<Element, string>();

/** A node that plays something as it comes (`fresh`, `just`) is always put in new: a class taken off and put on again in
 *  one go would not start the animation again. */
const plays = (e: Element): boolean => /(^|\s)(fresh|just)(\s|$)/.test(e.getAttribute('class') ?? '');

function attributes(live: Element, next: Element): boolean {
  let did = false;
  for (const { name, value } of [...next.attributes]) {
    if (live.getAttribute(name) === value) continue;
    live.setAttribute(name, value);
    did = true;
  }
  for (const { name } of [...live.attributes]) {
    if (next.hasAttribute(name)) continue;
    live.removeAttribute(name);
    did = true;
  }
  return did;
}

/** Make the children of `live` those of `next`, which is used up; or only the `n` of them from `at` on. False if they
 *  were so already. */
export function match(live: Node, next: Node, at = 0, n = live.childNodes.length): boolean {
  const all = [...live.childNodes];
  const [have, want] = [all.slice(at, at + n), [...next.childNodes]];
  const after = all[at + n];
  let did = have.length > want.length;
  want.forEach((to, i) => {
    const is = have[i];
    if (is?.nodeType === to.nodeType && is.nodeName === to.nodeName && !(to.nodeType === 1 && plays(to as Element))) {
      if (to.nodeType !== 1) {
        if (is.nodeValue === to.nodeValue) return;
        is.nodeValue = to.nodeValue;
        did = true;
        return;
      }
      // most of a page after a tap: the browser finds that out by itself quicker than the walk below
      if (is.isEqualNode(to) && !(to as Element).querySelector('.fresh, .just')) return;
      // a place for a picture (./thumbsLater.ts) that asks for the same one keeps it
      const art = (to as Element).getAttribute('data-art');
      const same = art !== null && art === (is as Element).getAttribute('data-art');
      if (attributes(is as Element, to as Element)) did = true;
      if (!same && match(is, to)) did = true;
      return;
    }
    did = true;
    if (is) live.replaceChild(to, is);
    else if (after) live.insertBefore(to, after);
    else live.appendChild(to);
  });
  for (const extra of have.slice(want.length)) live.removeChild(extra);
  return did;
}

/** `html` read aside. */
export function aside(html: string): Node {
  const t = document.createElement('template');
  t.innerHTML = html;
  return t.content;
}
/** Whether something in `html` is to play again though it is the same. */
export const moves = (html: string): boolean => /class="[^"]*\b(fresh|just)\b/.test(html);

/** Draw `html` in `el`. */
export function patch(el: HTMLElement, html: string): void {
  if (last.get(el) === html && !moves(html)) return;
  // the first time there is nothing to compare with
  if (last.has(el)) match(el, aside(html));
  else el.innerHTML = html;
  last.set(el, html);
  drawn();
}

/** Answer a tap on `b` in a task of its own (X06): the browser hands a click over at the head of a frame, and that frame
 *  waits for whoever takes it. `b` may be gone by then, or bought dead by the click before. */
const answer = (b: HTMLButtonElement, f: () => void): void =>
  void setTimeout(() => b.isConnected && !b.disabled && f());

/** The one thing `b` does. */
export function tap(b: HTMLButtonElement, f: () => void): void {
  b.onclick = () => answer(b, f);
}

/** One listener on `el` for all the buttons ever drawn in it: `on` is tried in order, the first that fits is called. */
export function taps(el: HTMLElement, on: Record<string, (b: HTMLButtonElement) => void>): void {
  const all = Object.entries(on);
  el.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b || b.disabled) return;
    const f = all.find(([sel]) => b.matches(sel))?.[1];
    if (f) answer(b, () => f(b));
  });
}

/** Leave a keyboard on the first of `sels` that is there and can be pressed, in the next frame (./drawn.ts). */
export function focusOn(el: ParentNode, ...sels: string[]): void {
  for (const s of sels) {
    const b = el.querySelector<HTMLElement>(`${s}:not(:disabled)`);
    if (!b) continue;
    if (b !== held()) drawn(b);
    return;
  }
}

/** The same, but only if the button it was on is gone or dead. */
export function keepFocus(el: HTMLElement, ...sels: string[]): void {
  const at = held() as HTMLButtonElement | null;
  if (at && !at.disabled && el.contains(at)) return;
  focusOn(el, ...sels);
}
