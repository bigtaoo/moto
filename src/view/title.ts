// The title screen for a returning player. T06 (§3.3.123) split it in two: the card itself keeps the Race
// button, the garage, the one thing worth doing today and a More button (and, once the career qualifies,
// the way into the rebuild); everything else -- the streak, the week, where the next cup runs, the next ride,
// the nemesis, the shift, the side games, the book and the board -- is on the More page, a screen of its own.
// Before that it was a dozen rows and tiles on one card, and a new player's second and third races each
// added four or five of them at once. Before 3.3.40 it was one long column of everything.

import { icon } from './icons';
import { shiftButton } from './resultBits';
import { garageButton, rideName } from './garage';
import { VEHICLES, DIVISIONS } from '../sim/ladder';
import type { Save } from '../meta';
import { BREAK_AT } from '../feud';
import { reached, rideState } from '../garageRules';
import { riderName } from '../cup';
import { t, money } from '../i18n';
import { tl, type LateKey } from '../i18n/late';
import { ACH_ALL } from '../rewards';
import { shiftOpen } from '../shift';
import { freeOpen } from '../free';
import { boardButton } from './board';
import { stageName } from '../names';
import { payOn } from '../platform';
import { selling } from '../storeShelf';
import { isOpen } from '../opens';
import { canRebuild } from '../rebirthRule';
import { sysName } from './sysNames';
import { mendable } from '../streakMend';
import { bookHas, dailyTile, freshSys, todayPick, weekLeft } from './titleRules';

/** The button into the dummy launch, once it's open. U07a (§3.3.158): its name only, like every More plate. */
const launchButton = (save: Save): string =>
  !isOpen(save, 'launch')
    ? ''
    : `<button class="shift launchgo"><span>${icon('burst')} ${t('launchGo')}</span></button>`;

/** Sound, graphics and how to play, off the road: the pause menu used to be the only way in.
 *  3.3.67: a corner icon rather than a tile -- settings is not a place the player is meant to go next,
 *  and as a tile it was the same size and weight as the garage. */
const optsButton = (): string =>
  `<button class="iconbtn optsgo" title="${t('settings')}" aria-label="${t('settings')}">${icon('soundOn')}</button>`;

/** S11: the player's profile; U05 (§3.3.153): a plate on the More page, not a nameless corner icon. */
const profButton = (): string => `<button class="shift profgo"><span>${icon('user')} ${t('profile')}</span></button>`;

/** S16: the store, on a host that sells anything (src/platformPay.ts); T13: and only once the catalog has priced
 *  something (src/storeShelf.ts). U05: a plate with its name in the row under Race, not a bag in the corner. */
const storeButton = (): string =>
  payOn() && selling() ? `<button class="shift storego"><span>${icon('bag')} ${t('store')}</span></button>` : '';

/** The next ride the player doesn't own, and how far off it is. */
function nextRide(save: Save): string {
  // T06: not before the garage sells rides (src/opens.ts)
  if (!isOpen(save, 'rides')) return '';
  const i = VEHICLES.findIndex((_, v) => {
    const st = rideState(save, v);
    return st === 'buy' || st === 'locked';
  });
  if (i < 0) return '';
  const v = VEHICLES[i];
  const st = rideState(save, i);
  const how =
    st === 'locked'
      ? `${icon('lock')} ${t('rideAt', { d: stageName(v.rung % DIVISIONS.length, Math.floor(v.rung / DIVISIONS.length)) })}`
      : save.cash >= v.price
        ? `<em>${t('readyToBuy')}</em>`
        : t('toGo', { n: v.price - save.cash });
  return `<div class="tl"><span>${t('nextRide', { name: `<b>${rideName(i)}</b>` })}</span><span>${how}</span></div>`;
}

/** The free race, once it is open: a stage of the player's choosing, for a stake (3.3.69). */
const freeTile = (save: Save): string =>
  !freeOpen(save) ? '' : `<button class="shift freego"><span>${icon('flag')} ${t('freeRace')}</span></button>`;

/** Where the next cup starts, and the way to move it (3.3.69). Mid-cup the stage is settled, so it hides. */
function nextStop(save: Save): string {
  if (save.cup.race > 0 || reached(save) === 0) return '';
  const here = stageName(save.div, save.tier, save.endless);
  return `<div class="tl"><span>${icon('flag')} ${t('nextStop')}</span><span><b>${here}</b><button class="x2 stopgo">${t('swap')}</button></span></div>`;
}

/** The nemesis and how close they are to broken. */
function nemesis(save: Save): string {
  const n = save.feud.nemesis;
  if (!n) return '';
  return `<div class="tl nem"><span>${icon('skull')} ${t('nem')} <b>${riderName(n.id)}</b></span><span>${t('nemBeaten', { p: n.paid, n: BREAK_AT })}</span></div>`;
}

/** Today's streak pay, with a rewarded ad to double it when `ad`. */
function streak(save: Save, ad: boolean): string {
  const s = save.streak;
  if (!s.pay) return '';
  const paid = s.doubled ? s.pay * 2 : s.pay;
  const x2 = ad ? `<button class="x2">${icon('play')} ${t('streakX2')}</button>` : '';
  // S14: the row opens the streak's 7-day calendar (src/view/weekPage.ts); T07: marked when a missed day's
  // run can be mended there, the row it always was and no new line
  return `<div class="tl streak calgo${mendable(s) ? ' mend' : ''}" role="button" tabindex="0"><span>${icon('flame')} ${t('streakDay', { n: s.n })}</span><span><em>+${money(paid)}</em>${x2}</span></div>`;
}

/** S14: the week's page (its tasks, and a free race on the theme). U07a: a plate like the rest, not a banner;
 *  the theme's name is on the week page. */
const weekTile = (save: Save): string =>
  isOpen(save, 'week') ? `<button class="shift wkgo"><span>${icon('flag')} ${t('nmWeek')}</span></button>` : '';

/** The day's challenges as a tile: how many are done, and whether today's race is still to ride. */
function dailyButton(save: Save, cls = ''): string {
  const d = dailyTile(save);
  return `<button class="shift dailygo${cls}"><span>${icon('bang')} ${t('daily')}</span><small>${d.done}/${d.of}${d.race ? ` · ${t('dRace')}` : ''}</small></button>`;
}

/** The book (its first page is the achievements); a dot only when a finished page's prize is there to take. */
function bookButton(save: Save): string {
  const got = save.ach.length + ((save.col.ach as unknown[] | undefined)?.length ?? 0);
  return `<button class="shift achsgo${bookHas(save) ? ' has' : ''}"><span>${icon('star')} ${t('achievements', { n: got, m: ACH_ALL })}</span></button>`;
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

/** T06: the rebuild, on the card from the moment the career qualifies (src/rebirthRule.ts). */
const rebuildButton = (save: Save): string =>
  canRebuild(save)
    ? `<button class="shift rebuildgo has"><span>${icon('up')} ${t('rbTitle')}</span><small>${t('rbTitleTip')}</small></button>`
    : '';

/** T06: the way to the More page; it names the system this race opened if that is in there, and carries a dot
 *  when something in there does. */
function moreButton(save: Save): string {
  const s = freshSys(save);
  const tip = s ? t('moreNew', { name: sysName(s) }) : t('moreTip');
  return `<button class="shift morego${bookHas(save) ? ' has' : ''}${s ? ' fresh' : ''}"><span>${icon('dots')} ${t('more')}</span><small>${tip}</small></button>`;
}

/** The returning player's card, as HTML for #titleinfo. U05 (§3.3.153): one row of plates under Race, and in
 *  the top-right corner the money, the streak (a yellow plate: state, not a button) and the settings. */
export function titleInfo(save: Save): string {
  if (save.races === 0) return '';
  const n = save.streak.n;
  return (
    `<div class="corner">${optsButton()}${n > 1 ? `<div class="streakday">${t('streakDay', { n })}</div>` : ''}<div class="cash">${money(save.cash)}</div></div>` +
    `<div class="tiles plates">${garageButton(save)}${rebuildButton(save)}${today(save)}${storeButton()}${moreButton(save)}</div>`
  );
}

/** U07a (§3.3.158): one group of the More page -- its name, its rows, its plates. A group with nothing in it
 *  is hidden by its stylesheet (style.pages.css), the T11 slot fills in late. */
const group = (k: LateKey, rows: string, tiles: string): string =>
  `<section class="grp"><div class="cuphead">${tl(k)}</div>${rows}<div class="tiles mini">${tiles}</div></section>`;

/** The More page: what turns over today, the races beside the cup, and the player's own things. A plate is its
 *  icon and its name; the one mark on it is the unread dot (and the ring round what the last race opened). */
function moreParts(save: Save, ad = false): string {
  const s = freshSys(save);
  const mark = (html: string, sys: string) => (s === sys ? html.replace('class="shift ', 'class="shift fresh ') : html);
  // T11: the events, their calendar and the welcome back's goal, and the track's plate in the last group,
  // drawn into these by src/view/liveSlot.ts; T17: the online door, put in by src/view/mpSlot.ts
  const trk = isOpen(save, 'track');
  const live = trk || isOpen(save, 'events') ? '<div class="liveslot"></div>' : '';
  return (
    group(
      'grpToday',
      streak(save, ad),
      (isOpen(save, 'daily') ? dailyButton(save) : '') + mark(weekTile(save), 'week') + live,
    ) +
    group(
      'grpRace',
      nextStop(save),
      mark(shiftOpen(save) ? shiftButton(save, 'shift shiftgo') : '', 'shift') +
        mark(freeTile(save), 'free') +
        mark(launchButton(save), 'launch') +
        '<span class="mpslot"></span>' +
        boardButton(),
    ) +
    group(
      'grpMine',
      nextRide(save) + nemesis(save),
      mark(isOpen(save, 'book') ? bookButton(save) : '', 'book') +
        profButton() +
        (trk ? '<i class="trkslot"></i>' : ''),
    )
  );
}

/** The More page's body; `ad`: the streak's doubling ad is on offer. */
export const moreInfo = (save: Save, ad = false): string => `<div class="morebody">${moreParts(save, ad)}</div>`;
