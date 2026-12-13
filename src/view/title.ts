// The title screen for a returning player: where they stand, a grid of places to go (the garage, the side
// games, the board, the settings) and, folded away under it, today's challenges and the achievements.
// Before 3.3.40 it was one long column of everything, 783 px of it on a 719 px phone.

import { icon } from './icons';
import { shiftButton } from './resultBits';
import { garageButton, rideName } from './garage';
import { VEHICLES, DIVISIONS } from '../sim/ladder';
import type { Save } from '../meta';
import { BREAK_AT } from '../feud';
import { reached, rideState } from '../garageRules';
import { riderName } from '../cup';
import { rows } from '../daily';
import { t, money, type Key } from '../i18n';
import { ACH_ALL, type Unlocked } from '../rewards';
import { weeklyMutator } from '../sim/fun';
import { shiftOpen } from '../shift';
import { freeOpen } from '../free';
import { dailyRaceOpen } from '../dailyRace';
import { boardButton } from './board';
import { LAUNCH } from '../sim/launch';
import { stageName } from '../names';
import { payOn } from '../platform';
import { gameNow } from '../clock';

/** The button into the dummy launch, once it's open: its best score under it. */
const launchButton = (save: Save): string =>
  save.races < LAUNCH.unlock
    ? ''
    : `<button class="shift launchgo"><span>${icon('burst')} ${t('launchGo')}</span><small>${save.launchBest ? t('launchBest', { n: save.launchBest }) : t('launchTip')}</small></button>`;

/** Sound, graphics and how to play, off the road: the pause menu used to be the only way in.
 *  3.3.67: a corner icon rather than a tile -- settings is not a place the player is meant to go next,
 *  and as a tile it was the same size and weight as the garage. */
const optsButton = (): string =>
  `<button class="iconbtn optsgo" title="${t('settings')}" aria-label="${t('settings')}">${icon('soundOn')}</button>`;

/** S11: the player's profile, in the other corner. */
const profButton = (): string =>
  `<button class="iconbtn profgo" title="${t('profile')}" aria-label="${t('profile')}">${icon('user')}</button>`;

/** S16: the store, beside the profile; only on a host that sells anything (src/platformPay.ts). */
const storeButton = (): string =>
  payOn()
    ? `<button class="iconbtn storego" title="${t('store')}" aria-label="${t('store')}">${icon('bag')}</button>`
    : '';

/** The next ride the player doesn't own, and how far off it is. */
function nextRide(save: Save): string {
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
  !freeOpen(save)
    ? ''
    : `<button class="shift freego"><span>${icon('flag')} ${t('freeRace')}</span><small>${t('freeTip')}</small></button>`;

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
  // S14: the row opens the streak's 7-day calendar (src/view/weekPage.ts)
  return `<div class="tl streak calgo" role="button" tabindex="0"><span>${icon('flame')} ${t('streakDay', { n: s.n })}</span><span><em>+${money(paid)}</em>${x2}</span></div>`;
}

/** Today's challenges for the tile: how many are done, and whether today's race is still to ride (the page
 *  itself is src/view/dailyPage.ts, a chunk of its own since S16). */
function dailyTile(save: Save): { done: number; of: number; race: boolean } {
  const rs = rows(save.daily);
  return { done: rs.filter((r) => r.done).length, of: rs.length, race: dailyRaceOpen(save) && save.drace.runs === 0 };
}

/** S14: the week's theme, a banner that opens the week page (its tasks, and a free race on the theme). */
const weekBanner = (save: Save): string =>
  freeOpen(save)
    ? `<button class="wkgo">${icon('flag')} ${t('weekGo', { name: `<b>${t(`mut_${weeklyMutator(gameNow())}` as Key)}</b>` })}</button>`
    : '';

/** The returning player's goals, as HTML for the title card; `ad`: the streak's doubling ad is on offer. */
export function titleInfo(save: Save, fresh: Unlocked[] = [], ad = false): string {
  if (save.races === 0) return '';
  const d = dailyTile(save);
  const got = save.ach.length + ((save.col.ach as unknown[] | undefined)?.length ?? 0);
  // where they stand, then where they can go: one tap each, instead of a column to scroll through.
  // 3.3.67: in two ranks. The garage and the shift are what a race sends you to, so they are wide and
  // come first; the four side screens are small tiles under them. One flat grid of six made every
  // destination look as important as the next, and four of them could turn the same yellow as Race.
  const dests = garageButton(save) + (shiftOpen(save) ? shiftButton(save, 'shift shiftgo') : '');
  const side =
    `<button class="shift dailygo${d.done < d.of ? '' : ' has'}"><span>${icon('bang')} ${t('daily')}</span><small>${d.done}/${d.of}${d.race ? ` · ${t('dRace')}` : ''}</small></button>` +
    `<button class="shift achsgo${fresh.length ? ' has' : ''}"><span>${icon('star')} ${t('achievements', { n: got, m: ACH_ALL })}</span><small>${fresh.length ? t('achNew', { n: fresh.length }) : t('achTip')}</small></button>` +
    boardButton() +
    launchButton(save) +
    freeTile(save);
  return (
    optsButton() +
    profButton() +
    storeButton() +
    streak(save, ad) +
    weekBanner(save) +
    nextStop(save) +
    nextRide(save) +
    nemesis(save) +
    `<div class="tiles dests">${dests}</div><div class="tiles mini">${side}</div>`
  );
}
