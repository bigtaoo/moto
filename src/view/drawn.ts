// X06: a page over the scene has been drawn. The browser styles, lays out and paints it in the frame that follows, and
// two things are kept out of that frame's way. The scene gives two frames up (src/frameGuard.ts asks `yields` before its
// step): that one, and the next, where what stood under a page that went is drawn. And the focus moves there, not in
// the tap: to focus is to style and lay the page out on the spot, and then again for whatever is put in after it. Both
// are done in a task between the two (`settle`), so that the frame has only the painting left; if the frame comes first
// it does them itself.

import { turns } from '../frameGuard';

/** So many frames are the page's. */
const FRAMES = 2;
let news = 0;
let to: HTMLElement | null = null;
let soon = false;

/** Do `f` in a task that comes before the next frame where the browser lets one say so: a timer and a frame that are both
 *  due come in either order, and then the frame had all of it to do. */
const ahead = (f: () => void): void => {
  const s = (globalThis as { scheduler?: { postTask?(f: () => void, o: object): unknown } }).scheduler;
  if (s?.postTask) s.postTask(f, { priority: 'user-blocking' });
  else setTimeout(f);
};

/** The page was drawn; `focus`: the button to leave a keyboard on. */
export function drawn(focus = to): void {
  news = FRAMES;
  to = focus;
  if (soon) return;
  soon = true;
  ahead(settle);
}

/** The focus goes where it was sent, and the page is laid out. */
function settle(): void {
  soon = false;
  const b = to;
  to = null;
  if (b?.isConnected) b.focus({ preventScroll: true });
  if (news && typeof document !== 'undefined') void document.body?.offsetHeight;
}

/** Where the keyboard is, or is about to be. */
export const held = (): Element | null => to ?? document.activeElement;

/** At the head of a frame: true if the scene leaves this one to the page. */
export function yields(): boolean {
  if (!news) return false;
  news--;
  if (to) settle();
  return true;
}

turns.skip = yields;
turns.drawn = () => drawn();
// the frame a tap on a page falls into is the page's too: the two together are what a tap waits for
if (typeof document !== 'undefined')
  document.addEventListener?.('click', (e) => (e.target as Element).closest?.('.subpage') && drawn(), true);
