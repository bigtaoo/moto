// §3.3.217: the pill that says a page runs on under the screen's edge, as the results card has it (src/style.ui.css
// `.scrollhint`), for a page of src/view/subpage.ts.

import { tl } from '../i18n/late';
import { icon } from './icons';
import { after } from './inTurn';

/** Hang it on `page`: on a phone held upright its body scrolls, on its side the page as a whole. It looks again by
 *  itself when what is on the page changes. */
export function scrollHint(page: HTMLElement): void {
  const pill = document.createElement('div');
  pill.className = 'scrollhint';
  pill.innerHTML = `${icon('up')} ${tl('moreBelow')}`;
  page.append(pill);
  const body = page.querySelector('.pbody') as HTMLElement;
  const look = (): void => {
    const more = [page, body].some((e) => e.scrollHeight - e.clientHeight - e.scrollTop > 8);
    page.classList.toggle('more-below', more);
  };
  // What was put in is measured with the next frame, once for all of it (X06): to measure is to lay the page out, and on
  // the spot that was a page's worth of it at every change. Under another page there is nothing to say.
  let soon = false;
  const later = (): void => {
    if (soon) return;
    soon = true;
    after(() => {
      soon = false;
      if (page.isConnected && !page.nextElementSibling?.matches('.subpage')) look();
    });
  };
  // a scroll does not bubble, but it can be caught on its way down
  page.addEventListener('scroll', look, { passive: true, capture: true });
  new ResizeObserver(later).observe(page.firstElementChild as Element);
  new MutationObserver(later).observe(body, { childList: true, subtree: true });
}
