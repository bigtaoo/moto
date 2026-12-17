// S19 (§3.3.146): the results cards' two blocks about the day (src/tomorrow.ts): tomorrow's gift, on the card
// of the race that put it up, and the day's three races, up to the card that paid them. Every results card
// (cup, free, shift, daily challenge, event) draws them just over its cash line. In the results chunk.

import { icon } from './icons';
import { money } from '../i18n';
import { tl } from '../i18n/late';
import { gameNow } from '../clock';
import { DAY_RACES, type DayOut } from '../tomorrow';
import '../style.day.css';

const DAY_MS = 86_400_000;

/** Whole hours (at least 1) until the next UTC day, when the gift opens. */
export const hoursToTomorrow = (now: number): number => Math.max(1, Math.ceil((DAY_MS - (now % DAY_MS)) / 3_600_000));

/** The blocks' html for `d` (nothing when there is nothing to say). */
export function dayHtml(d: DayOut | undefined, now = gameNow()): string {
  if (!d) return '';
  const gift = d.gift
    ? `<div class="tmrgift">${icon('star')}<span><b>${tl('tmrGift')}</b><small>${tl('tmrWhen', { n: hoursToTomorrow(now) })}</small></span><em>+${money(d.gift.cash)}</em></div>`
    : '';
  const goal =
    d.n <= DAY_RACES
      ? `<div class="day3${d.paid ? ' done' : ''}"><span>${tl('day3')}</span><i>${Array.from({ length: DAY_RACES }, (_, i) => `<u class="${i < d.n ? 'on' : ''}"></u>`).join('')}</i><b>${d.n}/${DAY_RACES}</b><em>${d.paid ? `${tl('day3Paid')} ` : ''}+${money(d.cash)}</em></div>`
      : '';
  return gift + goal;
}

/** Put the blocks into a drawn card, over its cash line, and a second copy under the buttons in the right-hand
 *  column: a short landscape phone shows that one instead (style.day.css), where the left column runs off the
 *  first screen and the right one has room under the garage. */
export function addDay(card: HTMLElement, d: DayOut | undefined): void {
  const html = dayHtml(d);
  if (!html) return;
  card.querySelector('.cashline')?.insertAdjacentHTML('beforebegin', html);
  card.querySelector('.acts > .tiles')?.insertAdjacentHTML('afterend', `<div class="dayside">${html}</div>`);
}
