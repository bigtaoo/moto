// P05: the lab's rows on the return page (src/view/backPage.ts): the sponsors' purse with the ad that doubles it, and
// the league's week. A chunk of its own, asked for only where one of the two departments is open (`labMayTell`).

import '../../style.box.css';
import type { PurseRow, WeekRow } from '../../back';
import { money, num, ord, t } from '../../i18n';
import { coreWord, loadWords, wordsOf } from '../../i18n/lab';
import type { LeagueKey } from '../../i18n/lab/league/en.league';
import type { SponsorKey } from '../../i18n/lab/sponsor/en.sponsor';
import { tl } from '../../i18n/late';
import { BOX_KINDS } from '../../lab/core/state';
import { lab } from '../../lab/core/run';
import type { Save } from '../../meta';
import { icon } from '../icons';
import { crate } from './boxArt';
import { deptIcon } from './deptIcons';
import { adOpen, noAd, offer, watch } from './labAd';
import { weekEnds } from './weekEnds';

export { closeWeek, labBack, takeIdle } from '../../lab/lobby/back';
export { watch };

const w = wordsOf<LeagueKey>('league');
const sp = wordsOf<SponsorKey>('sponsor');

/** The words and every department's rules; the rows are drawn after it. */
export const ready = (): Promise<unknown> =>
  Promise.all([lab.preload(), loadWords('league'), loadWords('sponsor'), loadWords('core')]);
/** Whether the rules came: without them the lab's rows are left out. */
export const isIn = (): boolean => lab.has('sponsor') && lab.has('league');

/** The purse. `twice`: with its ad, on the page that pays. In the preview it says how long it still fills. */
export function purseRow(save: Save, p: PurseRow, twice: boolean): string {
  const ad = twice && p.twice && adOpen(save, 'idle_double');
  if (ad) offer('idle_double');
  const left = Math.max(1, Math.ceil(p.cap - p.hours));
  return `<div class="dc wk bkidle">${deptIcon('sponsor')}<span>${sp('idle')}<small>${p.full ? sp('full') : sp('fullIn', { n: num(left) })}</small></span>${
    ad
      ? `<button class="x2 bktwice" aria-label="${tl('double', { n: p.cash })} (${tl('watchAd')})">${icon('play')} ×2</button>`
      : ''
  }<b>+${money(p.cash)}</b></div>${twice ? noAd('idle_double') : ''}`;
}

/** The purse the ad has just doubled. */
export const twiceRow = (cash: number): string =>
  `<div class="dc wk bkidle got">${deptIcon('sponsor')}<span>${sp('idle')}<small>${tl('day3Paid')}</small></span><b>+${money(cash)}</b></div>`;

const group = (g: number): string => w('group', { g: w(`g${g}` as LeagueKey) });

/** What a place gives: its boxes and its gear. */
function prize(r: WeekRow): string {
  const boxes = BOX_KINDS.filter((k) => r.boxes[k])
    .map((k) => `${crate(k, 'shut')}${(r.boxes[k] ?? 0) > 1 ? `<b>×${r.boxes[k]}</b>` : ''}`)
    .join('');
  return `<div class="bkprize">${boxes}${r.gear ? `<b>${coreWord('gear')} ×${r.gear}</b>` : ''}</div>`;
}

/** The league's week. `out`: its result is there to be taken, or will be tomorrow; else only how it stands. */
export function weekRow(r: WeekRow, now: number, preview: boolean): string {
  const place = r.place ? t('place', { o: ord(r.place) }) : '';
  const to = group(r.g + r.move);
  const end = r.move > 0 ? w('rose', { g: to }) : r.move < 0 ? w('fell', { g: to }) : w('stay');
  // before the end nobody has gone up or down: the time left is the news
  const [head, small] = r.over && !preview ? [w('last'), end] : [group(r.g), weekEnds(r.w, now)];
  return `<div class="dc wk bkweek">${deptIcon('league')}<span>${head}<small>${small}</small></span><b>${place}</b>${r.over ? prize(r) : ''}</div>`;
}
