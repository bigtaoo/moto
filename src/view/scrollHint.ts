// §3.3.217: the pill that says a page runs on under the screen's edge, as the results card has it (src/style.ui.css
// `.scrollhint`), for a page of src/view/subpage.ts.

import { tl } from '../i18n/late';
import { icon } from './icons';

/** Hang it on `page`, which scrolls. It looks again by itself when what is on the page grows. */
export function scrollHint(page: HTMLElement): void {
  const pill = document.createElement('div');
  pill.className = 'scrollhint';
  pill.innerHTML = `${icon('up')} ${tl('moreBelow')}`;
  page.append(pill);
  const look = (): void => {
    page.classList.toggle('more-below', page.scrollHeight - page.clientHeight - page.scrollTop > 8);
  };
  page.addEventListener('scroll', look, { passive: true });
  new ResizeObserver(look).observe(page.firstElementChild as Element);
}
