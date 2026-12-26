// S19 (§3.3.146): the results cards' two blocks about the day (src/tomorrow.ts): tomorrow's gift, on the card
// of the race that put it up, and the day's three races, up to the card that paid them. Every results card
// (cup, free, shift, daily challenge, event) draws them just over its cash line. In the results chunk.

import { icon } from './icons';
import { money } from '../i18n';
import { tl } from '../i18n/late';
import { gameNow } from '../clock';
import { event } from '../funnel';
import { DAY_RACES, type DayOut, hoursToTomorrow } from '../tomorrow';
import '../style.day.css';

/** The gift block's html for `d` ('' when this race put none up). */
function giftHtml(d: DayOut, now: number): string {
  return d.gift
    ? `<div class="tmrgift">${icon('star')}<span><b>${tl('tmrGift')}</b><small>${tl('tmrWhen', { n: hoursToTomorrow(now) })}</small></span><em>+${money(d.gift.cash)}</em></div>`
    : '';
}

/** The day's goal block's html for `d` ('' once past the goal's races). */
function goalHtml(d: DayOut): string {
  return d.n <= DAY_RACES
    ? `<div class="day3${d.paid ? ' done' : ''}"><span>${tl('day3')}</span><i>${Array.from({ length: DAY_RACES }, (_, i) => `<u class="${i < d.n ? 'on' : ''}"></u>`).join('')}</i><b>${d.n}/${DAY_RACES}</b><em>${d.paid ? `${tl('day3Paid')} ` : ''}+${money(d.cash)}</em></div>`
    : '';
}

/** The blocks' html for `d` (nothing when there is nothing to say). */
export function dayHtml(d: DayOut | undefined, now = gameNow()): string {
  return d ? giftHtml(d, now) + goalHtml(d) : '';
}

/** Put the blocks into a drawn card, over its cash line, and a second copy in the right-hand column: a short
 *  landscape phone shows that one instead (style.day.css), where the left column runs off the first screen.
 *  There the gift goes between the main button and the garage, cut to one line (title and cash) so it is on
 *  the first screen of a 241 px high page (A16 Chrome, §3.3.146); the goal goes under the buttons. The cup
 *  card (U03) has a row of plates for them instead, once. */
export function addDay(card: HTMLElement, d: DayOut | undefined): void {
  if (!d) return;
  const gift = giftHtml(d, gameNow());
  const goal = goalHtml(d);
  if (!gift && !goal) return;
  // U03: the cup card has one row of plates on its first screen, and they go at its end
  const row = card.querySelector('.dayrow');
  if (row) return row.insertAdjacentHTML('beforeend', gift + goal);
  card.querySelector('.cashline')?.insertAdjacentHTML('beforebegin', gift + goal);
  const tiles = card.querySelector('.acts > .tiles');
  if (gift) tiles?.insertAdjacentHTML('beforebegin', `<div class="dayside">${gift}</div>`);
  if (goal) tiles?.insertAdjacentHTML('afterend', `<div class="dayside">${goal}</div>`);
}

/** P05: the races of any kind this page load has shown a card for (a card drawn again is the same race), and whether the
 *  line has been reported. */
const ridden = new WeakSet<DayOut>();
let here = 0;
let told = false;
/** The line is on the cards from this race of the session on. */
export const LOOK_FROM = 3;

/** P05: "what's waiting tomorrow", a line that opens the look ahead (src/view/backPage.ts `ahead`). The cup card has it
 *  twice and shows one (style.day.css): under the lab's rows, or on a short landscape phone in the row of plates. */
export function addTomorrow(card: HTMLElement, d: DayOut | undefined, open: () => void): void {
  if (d && !ridden.has(d)) {
    ridden.add(d);
    here++;
  }
  if (here < LOOK_FROM) return;
  const html = `<button class="tmrgo">${icon('star')}<span>${tl('tmrLook')}</span>${icon('right')}</button>`;
  for (const at of ['.dayrow', '.side', '.acts']) card.querySelector(at)?.insertAdjacentHTML('beforeend', html);
  for (const b of card.querySelectorAll<HTMLButtonElement>('.tmrgo')) b.onclick = open;
  if (told) return;
  told = true;
  event('tmr_see', { n: here });
}
