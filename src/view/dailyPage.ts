// The day's page (3.3.66, 3.3.76): today's challenges, the first win's pay, and today's challenge race with
// its board under it. A chunk of its own since S16 (§3.3.113), loaded on the tile's tap, so the first screen
// carries only the tile's count (src/view/title.ts).

import { icon } from './icons';
import { dailyHtml } from './resultBits';
import { openPage } from './subpage';
import { openBoard, dailyBoardButton } from './board';
import { stage } from '../sim/ladder';
import { rows, FIRST_WIN_PAY } from '../daily';
import { t, money } from '../i18n';
import { tl } from '../i18n/late';
import { dayMult } from '../rewards';
import { dailyRaceOpen } from '../dailyRace';
import { rewardedReady } from '../platform';
import type { Save } from '../meta';
import { load } from '../lazy';

/**
 * Today's challenge race, at the foot of the day's page: the same race, on the same bike, for everyone who
 * rides it today. `race`: today's best is still 0, so the tile on the card can say there is one to ride.
 * 3.3.76 put it here rather than on a tile of its own -- everything that turns over at midnight is on one
 * page, and the card's grid of six stays six.
 */
function dailyRaceBox(save: Save): { race: boolean; html: string } {
  if (!dailyRaceOpen(save)) return { race: false, html: '' };
  const d = save.drace;
  const best = d.runs ? `<small>${tl('dRaceBest', { n: d.best })}</small>` : `<small>${tl('dRaceTip')}</small>`;
  // the board goes under the race that feeds it, not on the lobby beside the takedowns one: two tiles
  // called "board" a thumb apart would have been two of the same thing (3.3.77)
  const html =
    `<button class="shift dracego"><span>${icon('flag')} ${t('dRace')}</span>${best}</button>` + dailyBoardButton();
  return { race: d.runs === 0, html };
}

/** Today's challenges: how many are done and the list. */
export function dailyPage(save: Save): { done: number; of: number; race: boolean; body: string } {
  const rs = rows(save.daily);
  const mult = dayMult(stage(save.div, save.tier, save.endless).prize);
  const win = save.daily.won
    ? ''
    : `<div class="dc"><span>${tl('firstWin')}</span><b>+${money(Math.round(FIRST_WIN_PAY * mult))}</b></div>`;
  const dr = dailyRaceBox(save);
  return {
    done: rs.filter((r) => r.done).length,
    of: rs.length,
    race: dr.race,
    body: dailyHtml(rs, [], 0, win) + dr.html,
  };
}

/** Open the day's page over `app`. `race`: today's race was tapped; `again`: open the page anew (a swap changed it). */
export function openDaily(app: HTMLElement, save: Save, race: () => void, again: () => void): void {
  const page = openPage(app, t('daily'), dailyPage(save).body);
  const dr = page.el.querySelector<HTMLButtonElement>('.dracego');
  if (dr)
    dr.onclick = () => {
      page.close();
      race();
    };
  const db = page.el.querySelector<HTMLButtonElement>('.dboardgo');
  if (db) db.onclick = () => openBoard(app, 'daily_points');
  // S16: swap a challenge for an ad (src/adSlots.ts), in a chunk of its own, only where ads are
  if (rewardedReady())
    void load('adButtons', () => import('./adButtons'), { loud: false }).then((m) =>
      m?.addSwaps(page.el, save, () => {
        if (page.el.isConnected) page.close(), again();
      }),
    );
}
