// G09: what the title's More page held, now the lower part of the lobby (src/view/lab/lobbyPage.ts): the streak,
// the week, where the next cup runs, the next ride, the nemesis, the shift, the side games, the book and the
// board. As it was in src/view/title.ts (T06, U07a), moved off the first screen.

import { icon } from '../icons';
import { shiftButton } from '../resultBits';
import { rideName, rideOpens } from '../../rideText';
import { VEHICLES } from '../../sim/ladder';
import type { Save } from '../../meta';
import { BREAK_AT } from '../../feud';
import { reached, rideShown, rideState } from '../../garageRules';
import { riderName } from '../../cup';
import { t, money } from '../../i18n';
import { tl, type LateKey } from '../../i18n/late';
import { ACH_ALL } from '../../rewards';
import { shiftOpen } from '../../shift';
import { freeOpen } from '../../free';
import { boardButton } from '../board';
import { stageName } from '../../names';
import { isOpen } from '../../opens';
import { mendable } from '../../streakMend';
import { freshSys } from '../titleRules';
import { bookHas } from '../../book';
import { dailyButton } from '../title';

/** The button into the dummy launch, once it's open. U07a (§3.3.158): its name only, like every More plate. */
const launchButton = (save: Save): string =>
  !isOpen(save, 'launch')
    ? ''
    : `<button class="shift launchgo"><span>${icon('burst')} ${t('launchGo')}</span></button>`;

/** S11: the player's profile; U05 (§3.3.153): a plate on the More page, not a nameless corner icon. */
const profButton = (): string => `<button class="shift profgo"><span>${icon('user')} ${t('profile')}</span></button>`;

/** The next ride the player doesn't own, and how far off it is. */
function nextRide(save: Save): string {
  // T06: not before the garage sells rides (src/opens.ts)
  if (!isOpen(save, 'rides')) return '';
  const i = VEHICLES.findIndex((_, v) => {
    const st = rideState(save, v);
    return (st === 'buy' || st === 'locked') && rideShown(save, v);
  });
  if (i < 0) return '';
  const v = VEHICLES[i];
  const st = rideState(save, i);
  const how =
    st === 'locked'
      ? `${icon('lock')} ${t('rideAt', { d: rideOpens(v, save.reborn) })}`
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
  const here = stageName(save.div, save.tier, save.endless, save.reborn);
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

/** The book (its first page is the achievements); a dot only when a finished page's prize is there to take. */
function bookButton(save: Save): string {
  const got = save.ach.length + ((save.col.ach as unknown[] | undefined)?.length ?? 0);
  return `<button class="shift achsgo${bookHas(save) ? ' has' : ''}"><span>${icon('star')} ${t('achievements', { n: got, m: ACH_ALL })}</span></button>`;
}

/** U07a (§3.3.158): one group of the More page -- its name, its rows, its plates. A group with nothing in it
 *  is hidden by its stylesheet (style.pages.css), the T11 slot fills in late. */
const group = (k: LateKey, rows: string, tiles: string): string =>
  `<section class="grp"><div class="cuphead">${tl(k)}</div>${rows}<div class="tiles mini">${tiles}</div></section>`;

/** The three groups; `ad`: the streak's doubling ad is on offer. What turns over today, the races beside the cup, and the player's own things. A plate is its
 *  icon and its name; the one mark on it is the unread dot (and the ring round what the last race opened). */
export function moreParts(save: Save, ad: boolean): string {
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
