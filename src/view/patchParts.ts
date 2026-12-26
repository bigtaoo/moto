// X06: a page drawn a part to a frame. ./patch.ts changes only what is not there already, but all that changed is
// styled, laid out and painted in the frame of the tap. Here the part that was tapped comes in that frame and the rest
// in the next ones, so that none of them has it all to do. A part is an element of the page, or one of a long list.

import { drawn } from './drawn';
import { frames } from './inTurn';
import { aside, match } from './patch';

export interface How {
  /** The lists on the page that come one of their elements at a time. */
  lists?: string;
  /** The part with this in it comes first, if the page is all there. */
  first?: string;
  /** How many parts that changed a frame takes, where they are small: one. */
  few?: number;
  /** Called after every part that changed something. */
  each?: () => void;
}

/** The number of the latest draw of a page, and whether it is all there. */
const latest = new WeakMap<Node, { turn: number; whole: boolean }>();

/** How long a frame may go on looking at parts that turn out to be there already, ms. */
const LOOKING = 3;

/** Child `i` of `live` as `to` has it, and with `end` none after it. False if it was so already. */
function put(live: Node, i: number, to: Node, end: boolean): boolean {
  const is = live.childNodes[i];
  const more = end && live.childNodes.length > i + 1;
  const next = document.createDocumentFragment();
  next.appendChild(to);
  return match(live, next, i, more ? live.childNodes.length - i : is ? 1 : 0);
}

/** Draw `html` in `el`, one of its parts that changed (or `few`) to a frame and the first at once. The next draw takes
 *  over what is left of this one; the promise is for when all are there. */
export function patchParts(el: HTMLElement, html: string, how: How = {}): Promise<void> {
  const { lists = '', first = '', few = 1, each } = how;
  const was = latest.get(el);
  const it = { turn: (was?.turn ?? 0) + 1, whole: false };
  latest.set(el, it);
  const tops = [...aside(html).childNodes];
  if (!tops.length) el.textContent = '';
  const isList = (n: Node): boolean => !!lists && n.nodeType === 1 && (n as Element).matches(lists);
  const has = (n: Node): boolean =>
    !!first && n.nodeType === 1 && ((n as Element).matches(first) || !!(n as Element).querySelector(first));
  const steps = tops.flatMap((to, i) => {
    const end = i === tops.length - 1;
    if (!isList(to)) return [{ has: has(to), go: () => put(el, i, to, end) }];
    const kids = [...to.childNodes];
    // the list by itself, as long as it is: what is in it stays until its turn comes
    const open = (): boolean => {
      const is = el.childNodes[i] as Element | undefined;
      const bare = to.cloneNode(false);
      if (is?.cloneNode(false).isEqualNode(bare)) {
        if (end) while (el.childNodes.length > i + 1) el.lastChild?.remove();
        return false;
      }
      return put(el, i, bare, end);
    };
    return [
      { has: false, go: open },
      ...kids.map((kid, k) => ({
        has: has(kid),
        go: () => put(el.childNodes[i], k, kid, k === kids.length - 1),
      })),
    ];
  });
  const at = was?.whole ? steps.findIndex((s) => s.has) : 0;
  if (at > 0) steps.unshift(...steps.splice(at, 1));
  return frames(
    () => el.isConnected && latest.get(el) === it,
    () => {
      const until = performance.now() + LOOKING;
      let did = 0;
      while (steps.length && did < few && performance.now() < until) if (steps.shift()?.go()) did++;
      if (did) {
        drawn();
        each?.();
      }
      it.whole = !steps.length;
      return !it.whole;
    },
  );
}
