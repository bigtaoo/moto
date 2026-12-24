// §3.3.218: a page that is drawn as one string, put on the screen by changing only what is not already there. A tap on
// a department's page used to throw away some hundreds of nodes and make them again, pictures and all, and to hang a
// handler on every button; the browser then styled and laid out the whole page before the tap was over. Now the string
// is read aside and walked next to what stands: a node that is the same stays, with its picture, its focus and its
// place. One listener on the page's body does for all its buttons (`taps`).

/** What `el` was last given: the same string again is nothing to do. */
const last = new WeakMap<Element, string>();

/** A node that plays something as it comes (`fresh`, `just`) is always put in new: a class taken off and put on again in
 *  one go would not start the animation again. */
const plays = (e: Element): boolean => /(^|\s)(fresh|just)(\s|$)/.test(e.getAttribute('class') ?? '');

function attributes(live: Element, next: Element): void {
  for (const { name, value } of [...next.attributes])
    if (live.getAttribute(name) !== value) live.setAttribute(name, value);
  for (const { name } of [...live.attributes]) if (!next.hasAttribute(name)) live.removeAttribute(name);
}

/** Make the children of `live` those of `next`, which is used up. */
export function match(live: Node, next: Node): void {
  const [have, want] = [[...live.childNodes], [...next.childNodes]];
  want.forEach((to, i) => {
    const is = have[i];
    if (!is) live.appendChild(to);
    else if (is.nodeType !== to.nodeType || is.nodeName !== to.nodeName) live.replaceChild(to, is);
    else if (to.nodeType !== 1) {
      if (is.nodeValue !== to.nodeValue) is.nodeValue = to.nodeValue;
    } else if (plays(to as Element)) live.replaceChild(to, is);
    // most of a page after a tap: the browser finds that out by itself quicker than the walk below
    else if (is.isEqualNode(to) && !(to as Element).querySelector('.fresh, .just')) return;
    else {
      // a place for a picture (./thumbsLater.ts) that asks for the same one keeps it
      const art = (to as Element).getAttribute('data-art');
      const same = art !== null && art === (is as Element).getAttribute('data-art');
      attributes(is as Element, to as Element);
      if (!same) match(is, to);
    }
  });
  for (const extra of have.slice(want.length)) live.removeChild(extra);
}

/** Draw `html` in `el`. */
export function patch(el: HTMLElement, html: string): void {
  if (last.get(el) === html && !/class="[^"]*\b(fresh|just)\b/.test(html)) return;
  // the first time there is nothing to compare with
  if (last.has(el)) {
    const aside = document.createElement('template');
    aside.innerHTML = html;
    match(el, aside.content);
  } else el.innerHTML = html;
  last.set(el, html);
}

/** One listener on `el` for all the buttons ever drawn in it: `on` is tried in order, the first that fits is called. */
export function taps(el: HTMLElement, on: Record<string, (b: HTMLButtonElement) => void>): void {
  const all = Object.entries(on);
  el.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b || b.disabled) return;
    all.find(([sel]) => b.matches(sel))?.[1](b);
  });
}

/** Leave a keyboard on the first of `sels` that is there and can be pressed. Nothing to do if it is on it already: to
 *  focus is to lay the page out. */
export function focusOn(el: ParentNode, ...sels: string[]): void {
  for (const s of sels) {
    const b = el.querySelector<HTMLElement>(`${s}:not(:disabled)`);
    if (!b) continue;
    if (b !== document.activeElement) b.focus({ preventScroll: true });
    return;
  }
}

/** The same, but only if the button it was on is gone or dead. */
export function keepFocus(el: HTMLElement, ...sels: string[]): void {
  const at = document.activeElement as HTMLButtonElement | null;
  if (at && !at.disabled && el.contains(at)) return;
  focusOn(el, ...sels);
}
