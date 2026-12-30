// The title screen for a returning player. T06 (§3.3.123) split it in two: the card itself keeps the Race
// button, the garage, the one thing worth doing today and a More button (and, once the career qualifies,
// the way to the licence exam); everything else -- the streak, the week, where the next cup runs, the next ride,
// the nemesis, the shift, the side games, the book and the board -- is on the More page, a screen of its own
// (G09: the crash lab's lobby, src/view/lab/lobbyPage.ts, in a chunk of its own).
// Before that it was a dozen rows and tiles on one card, and a new player's second and third races each
// added four or five of them at once. Before 3.3.40 it was one long column of everything.

import { icon } from './icons';
import { garageButton } from './garage';
import type { Save } from '../meta';
import { t, money } from '../i18n';
import { payOn } from '../platform';
import { selling } from '../storeShelf';
import { labOpen } from '../opens';
import { examDue } from '../rebirthRule';
import { deptOn } from '../remote';
import { sysName } from './sysNames';
import { dailyTile, freshSys, todayPick, weekLeft } from './titleRules';

/** Sound, graphics and how to play, off the road: the pause menu used to be the only way in.
 *  3.3.67: a corner icon rather than a tile -- settings is not a place the player is meant to go next,
 *  and as a tile it was the same size and weight as the garage. */
const optsButton = (): string =>
  `<button class="iconbtn optsgo" title="${t('settings')}" aria-label="${t('settings')}">${icon('soundOn')}</button>`;

/** S16: the store, on a host that sells anything (src/platformPay.ts); T13: and only once the catalog has priced
 *  something (src/storeShelf.ts). U05: a plate with its name in the row under Race, not a bag in the corner. */
const storeButton = (): string =>
  payOn() && selling() ? `<button class="shift storego"><span>${icon('bag')} ${t('store')}</span></button>` : '';

/** The day's challenges as a tile: how many are done, and whether today's race is still to ride. */
export function dailyButton(save: Save, cls = ''): string {
  const d = dailyTile(save);
  return `<button class="shift dailygo${cls}"><span>${icon('bang')} ${t('daily')}</span><small>${d.done}/${d.of}${d.race ? ` · ${t('dRace')}` : ''}</small></button>`;
}

/** T06: the one thing worth doing today, one tile: today's race, else the day's challenges, else the week. */
function today(save: Save): string {
  const pick = todayPick(save);
  if (pick === 'week') {
    const w = weekLeft(save);
    return `<button class="shift wkgo today"><span>${icon('flag')} ${t('nmWeek')}</span><small>${w.done}/${w.of}</small></button>`;
  }
  return pick ? dailyButton(save, ' today') : '';
}

/** G10: the licence exam, on the card from the moment it is due (src/rebirthRule.ts). */
const examButton = (save: Save): string =>
  examDue(save) && deptOn('licence')
    ? `<button class="shift examgo has"><span>${icon('up')} ${t('rbTitle')}</span><small>${t('rbTitleTip')}</small></button>`
    : '';

/** T06: the way to the More page, from race 2 the crash lab's lobby (G09); it names the system this race opened
 *  if that is in there, and carries a dot when something in there does (put on by src/view/titleCard.ts once the code that
 *  knows is there: the departments' and the book's). */
function moreButton(save: Save): string {
  const s = freshSys(save);
  const tip = s ? t('moreNew', { name: sysName(s) }) : t('moreTip');
  return `<button class="shift morego${s ? ' fresh' : ''}"><span>${icon('dots')} ${t(labOpen(save) ? 'lab' : 'more')}</span><small>${tip}</small></button>`;
}

/** The returning player's card, as HTML for #titleinfo. U05 (§3.3.153): one row of plates under Race, and in
 *  the top-right corner the money, the streak (a yellow plate: state, not a button) and the settings. */
export function titleInfo(save: Save): string {
  if (save.races === 0) return '';
  const n = save.streak.n;
  return (
    `<div class="corner">${optsButton()}${n > 1 ? `<div class="streakday">${t('streakDay', { n })}</div>` : ''}<div class="cash">${money(save.cash)}</div></div>` +
    `<div class="tiles plates">${garageButton(save)}${examButton(save)}${today(save)}${storeButton()}${moreButton(save)}</div>`
  );
}
