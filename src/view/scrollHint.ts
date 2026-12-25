// §3.3.217: the pill that says a page runs on under the screen's edge, as the results card has it (src/style.ui.css
// `.scrollhint`), for a page of src/view/subpage.ts.

import { tl } from '../i18n/late';
import { icon } from './icons';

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
  // a scroll does not bubble, but it can be caught on its way down
  page.addEventListener('scroll', look, { passive: true, capture: true });
  new ResizeObserver(look).observe(page.firstElementChild as Element);
  new MutationObserver(look).observe(body, { childList: true, subtree: true });
}
