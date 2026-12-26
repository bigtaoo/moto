// §3.3.217: what stands round a department's page: the cash in its head, the same on every one of them, and the card or
// the lobby under it. That is drawn again once, when the page goes (§3.3.218): it cannot be seen before, and drawing it
// at every tap was a third of the tap.

import { money } from '../../i18n';
import type { Save } from '../../meta';
import { turns } from '../../frameGuard';

/** Do `f` when the next frame is on the screen (`after` of the view's inTurn.ts, which this layer cannot reach). */
const after = (f: () => void): void => void requestAnimationFrame(() => setTimeout(f));

/** The cash in the head of `page`: put there, or put right. A page that comes up later than its `open` (it waits for
 *  words), or over a race that is over, does this for itself (X03). */
export function purse(page: Element, save: Save): void {
  const head = page.querySelector('.ghead');
  if (!head) return;
  let cash = head.querySelector('.labcash');
  if (!cash) {
    cash = document.createElement('span');
    cash.className = 'cashline labcash';
    head.append(cash);
  }
  cash.innerHTML = `<b>${money(save.cash)}</b>`;
}

export class Around {
  /** The page, while it is up. */
  private page: Element | null = null;
  /** The page all this stands on (the lobby), if there is one. */
  private base: Element | null | undefined;
  /** What is under it is out of date. */
  private stale = false;

  constructor(
    private readonly app: HTMLElement,
    private readonly save: Save,
    private readonly redraw: () => void,
  ) {}

  private top(): Element | null {
    const up = this.app.getElementsByClassName('subpage');
    return up[up.length - 1] ?? null;
  }

  /** Open the page with `f`, and put the cash in its head; not in a sign's (`plain`). `old`: what is under it is out of
   *  date by now. */
  open(f: () => void, old = false, plain = false): void {
    this.stale ||= old;
    const under = this.top();
    if (this.base === undefined) this.base = under;
    f();
    const page = this.top();
    if (page && page !== under && this.watch(page) && !plain) purse(page, this.save);
    this.settle();
  }

  /** `page` is up, and what is under it waits until it goes. */
  private watch(page: Element): boolean {
    if (!page.parentNode || typeof MutationObserver === 'undefined') return false;
    this.page = page;
    const gone = new MutationObserver(() => {
      if (page.isConnected) return;
      gone.disconnect();
      if (this.page !== page) return; // a sign, and what it stood in front of is up
      this.page = null;
      after(() => this.settle()); // the page goes in the frame of the tap, and what is under it is drawn in the next (X06)
    });
    gone.observe(page.parentNode, { childList: true });
    return true;
  }

  /** The page has changed the save. */
  changed(): void {
    // the cash on a results card is what is in the pocket now, and so is what every page's head says
    const cash = money(this.save.cash);
    const card = this.app.querySelector('.cashline > b');
    if (card) card.textContent = cash;
    for (const b of this.app.getElementsByClassName('labcash')) b.innerHTML = `<b>${cash}</b>`;
    this.stale = true;
    this.settle();
  }

  private settle(): void {
    if (this.page || !this.stale) return;
    // a page that came up later than its `open` (it waited for words): it is found here (X06)
    const up = this.top();
    if (up && up !== this.base && up.isConnected && this.watch(up)) return;
    this.stale = false;
    this.redraw();
    turns.drawn?.();
  }
}
