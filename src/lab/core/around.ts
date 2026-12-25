// §3.3.217: what stands round a department's page: the cash in its head, the same on every one of them, and the card or
// the lobby under it. That is drawn again once, when the page goes (§3.3.218): it cannot be seen before, and drawing it
// at every tap was a third of the tap.

import { money } from '../../i18n';
import type { Save } from '../../meta';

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

  /** Open the page with `f`, and put the cash in its head. */
  open(f: () => void): void {
    const under = this.top();
    f();
    const page = this.top();
    if (page !== under && page?.parentNode && typeof MutationObserver !== 'undefined') {
      this.page = page;
      purse(page, this.save);
      const gone = new MutationObserver(() => {
        if (page.isConnected) return;
        gone.disconnect();
        this.page = null;
        this.settle();
      });
      gone.observe(page.parentNode, { childList: true });
    }
    this.settle();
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
    this.stale = false;
    this.redraw();
  }
}
