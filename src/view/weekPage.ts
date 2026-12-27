// S14: the week's page, off the theme banner on the title card, in its own chunk. The week's theme (the
// weekly mutator, src/sim/fun.ts) with a free race on it, the six weekly tasks (src/weekly.ts) with what
// each pays, the prize for all six and when the week turns over. And the streak's 7-day calendar, off the
// streak row: the same chunk, since both are about coming back.

import { openPage } from './subpage';
import { icon } from './icons';
import { lookArt, lookName } from './lookArt';
import { colOf } from '../col';
import { weekRows, weekEnd, type WKind } from '../weekly';
import { prizeFor, WEEK_PAY, PRIZE_SHOW } from '../weekPay';
import { weeklyMutator } from '../sim/fun';
import { stage } from '../sim/ladder';
import { dayMult, STREAK_PAY } from '../rewards';
import type { Free } from '../free';
import { t, money, type Key } from '../i18n';
import { tl, loadLate, type LateKey } from '../i18n/late';
import type { Save } from '../meta';
import { adStepHtml, adMendHtml, bindAds } from './adButtons';
import { mendable, mendPrice, mendNow } from '../streakMend';
import { cue } from '../cues';
import '../style.collect.css';
import { gameNow, holding } from '../clock';

/** The task's line: the seven the day's challenges share use the day's words. */
const SHARED: Partial<Record<WKind, Key>> = {
  kos: 'dKos',
  shoves: 'dShoves',
  podium: 'dPodium',
  near: 'dNear',
  races: 'dRaces',
  chain: 'dChain',
  grudge: 'dGrudge',
};
const taskName = (k: WKind, n: number): string => {
  const s = SHARED[k];
  return s ? t(s, { n }) : tl(`wk_${k}` as LateKey, { n });
};

/** How long until Monday 00:00 UTC, as days and hours. */
export function untilMonday(now: number, week: number): { d: number; h: number } {
  const left = Math.max(0, weekEnd(week) - now);
  const hours = Math.ceil(left / 3_600_000);
  return { d: Math.floor(hours / 24), h: hours % 24 };
}

/** The page's body. */
export function weekHtml(save: Save, now = gameNow()): string {
  const c = colOf(save, now);
  const m = weeklyMutator(now);
  const pay = Math.round(WEEK_PAY * dayMult(stage(save.div, save.tier, save.endless).prize));
  // G09: whoever sees this page can ride the theme, though the free race of their own choosing opens later
  const ride = `<button class="shift themego"><span>${icon('play')} ${tl('wkRide')}</span><small>${tl('wkRideTip')}</small></button>`;
  const head = `<div class="wkban"><span>${icon('flag')} ${tl('wkTheme')}</span><b>${t(`mut_${m}` as Key)}</b><small>${tl(`wt_${m}` as LateKey)}</small>${ride}</div>`;
  const rows = weekRows(c.wk)
    .map((r, i) => {
      const right = r.done ? icon('star') : `${r.prog}/${r.goal}`;
      const bar = r.done ? '' : `<i class="bar"><i style="width:${Math.round((100 * r.prog) / r.goal)}%"></i></i>`;
      return `<div class="dc wk${r.done ? ' done' : ''}"><span>${taskName(r.kind, r.goal)}${bar}</span><b>${right}</b>${adStepHtml(save, i)}<small>+${money(pay)}</small></div>`;
    })
    .join('');
  const look = prizeFor(c.wk.week, save);
  const prize = c.wk.prize
    ? `<div class="wkprize got">${icon('star')} ${tl('wkPrizeGot')}</div>`
    : look
      ? `<div class="wkprize">${lookArt(look)}<span><small>${tl('wkPrize')}</small><b>${lookName(look.k, look.i)}</b><em>${tl('rare2')}</em></span></div>`
      : `<div class="wkprize"><span><small>${tl('wkPrize')}</small><b>+${money(PRIZE_SHOW)} ${tl('showCash')}</b></span></div>`;
  // X04: with the clock held the Monday it counts to may be gone by; what lets the clock go on is said instead
  const wait = holding();
  const ends = wait ? '' : `<small>${tl('wkEnds', untilMonday(now, c.wk.week))}</small>`;
  return `${head}<div class="cuphead">${tl('wkTasks')}${ends}</div><div class="daily">${rows}</div>${prize}<p class="ptip">${tl(wait ? 'dayHeldWhy' : 'wkTip')}</p>`;
}

/** Open the week page over `app`; `ride` starts a free race on the theme. */
export function openWeek(app: HTMLElement, save: Save, ride: (f: Free) => void): void {
  const draw = (): void => {
    const page = openPage(app, tl('wkHead'), weekHtml(save));
    const go = page.el.querySelector<HTMLButtonElement>('.themego');
    if (go)
      go.onclick = () => {
        page.close();
        ride({ div: save.div, tier: save.tier, stake: 0, mut: weeklyMutator(gameNow()) });
      };
    // S16: a step on a task for an ad; whatever the ad did, the page is drawn again
    bindAds(page.el, save, () => {
      if (!page.el.isConnected) return;
      page.close();
      draw();
    });
    page.el.querySelector<HTMLButtonElement>('.back')?.focus({ preventScroll: true });
  };
  // the words first, so a player reading German doesn't get the English page and then a jump
  void loadLate().then(draw);
}

/** The streak's week: seven days and what each pays, the ones behind ticked, today marked. */
export function calendarHtml(save: Save): string {
  const s = save.streak;
  const mult = dayMult(stage(save.div, save.tier, save.endless).prize);
  // past day 7 the calendar shows the last week of the run: every day there pays day 7's
  const from = Math.max(0, s.n - STREAK_PAY.length);
  const days = STREAK_PAY.map((_, i) => {
    const n = from + i + 1;
    const cls = n < s.n ? 'got' : n === s.n ? 'now' : '';
    const pay = Math.round(STREAK_PAY[Math.min(n, STREAK_PAY.length) - 1] * mult);
    return `<div class="cal ${cls}"><small>${tl('calDay', { n })}</small>${n < s.n ? icon('star') : n === s.n ? icon('flame') : ''}<b>+${money(pay)}</b></div>`;
  }).join('');
  return `<div class="cuphead">${t('streakDay', { n: s.n })}</div>${mendHtml(save)}<div class="cals">${days}</div><p class="ptip">${tl(holding() ? 'dayHeldWhy' : 'calTip')}</p>`;
}

/** T07: the run a missed day broke, and the two ways to put it back (src/streakMend.ts); nothing otherwise. */
function mendHtml(save: Save): string {
  if (!mendable(save.streak)) return '';
  const price = mendPrice(save);
  return `<div class="mend"><span><b>${tl('mendHead', { n: save.streak.lost })}</b><small>${tl('mendTip')}</small></span>
    <span class="mendgo"><button class="mendcash"${save.cash < price ? ' disabled' : ''}>${money(price)}</button>${adMendHtml(save)}</span></div>`;
}

/** Open the calendar over `app`. */
export function openCalendar(app: HTMLElement, save: Save): void {
  const draw = (): void => {
    const page = openPage(app, tl('calHead'), calendarHtml(save));
    const again = () => {
      if (!page.el.isConnected) return;
      page.close();
      draw();
    };
    const cash = page.el.querySelector<HTMLButtonElement>('.mendcash');
    if (cash)
      cash.onclick = () => {
        if (!mendNow(save, 'cash')) return;
        cue('coin');
        again();
      };
    bindAds(page.el, save, again);
    page.el.querySelector<HTMLButtonElement>('.back')?.focus({ preventScroll: true });
  };
  void loadLate().then(draw);
}
