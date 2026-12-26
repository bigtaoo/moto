// P05: the page a player comes back to the next day, and the look ahead at it from the results card. The return page
// lists what is there to take with one button for all of it, and under the button what the day has besides; how it is
// worked out is src/back.ts, how it is paid src/backTake.ts. It takes the place of the gift's page (S19) and the
// welcome back's (T11): there is one page a day, never two in a row. The look ahead is the same rows a day on.
//
// The lab's rows are a chunk of their own (./lab/backRows.ts), fetched only for a player who has the sponsors or the
// league. If it does not come the page opens without them, and their money waits in its department.

import '../style.collect.css';
import '../style.gift.css';
import '../style.back.css';
import {
  type BackPlan,
  backPlan,
  cashIn,
  cashNext,
  type Counted,
  labMayTell,
  newDay,
  type NextPlan,
  nextPlan,
  tomorrowAt,
  worth,
} from '../back';
import { noteDay, opened, takeBack, takeTwice } from '../backTake';
import { gameNow, holding } from '../clock';
import { cue } from '../cues';
import { event } from '../funnel';
import { money } from '../i18n';
import { loadLate, tl } from '../i18n/late';
import { load } from '../lazy';
import type { Save } from '../meta';
import { WB_DAYS, WB_GOAL_PTS, WB_RACES } from '../welcome';
import { hoursToTomorrow } from '../tomorrow';
import { icon } from './icons';
import { openPage } from './subpage';

type Rows = typeof import('./lab/backRows');

/** The lab's rows, for a player who has any. */
async function labRows(save: Save): Promise<Rows | null> {
  if (!labMayTell(save)) return null;
  const m = await load('lab.back', () => import('./lab/backRows'), { loud: false });
  await m?.ready();
  return m?.isIn() ? m : null;
}

const row = (ic: string, label: string, pay: string, small = ''): string =>
  `<div class="dc wk">${ic}<span>${label}${small ? `<small>${small}</small>` : ''}</span><b>${pay}</b></div>`;
const each = (c: Counted): string => `${c.n} × ${money(c.pay)}`;
const box = '<i class="gbox"><i></i></i>';
const held = (): string => (holding() ? `<p class="bknote">${tl('dayHeldWhy')}</p>` : '');

/** What is there to take. `twice`: what the purse's ad has just paid. */
function takeHtml(save: Save, p: BackPlan, lab: Rows | null, twice: number): string {
  return (
    (p.gift ? row(icon('star'), tl('giftTitle'), `+${money(p.gift)}`) : '') +
    (p.back
      ? row(icon('star'), tl('giftTitle'), `+${money(p.back.cash)}`, `+${money(p.back.show)} ${tl('showCash')}`)
      : '') +
    (p.purse && lab ? lab.purseRow(save, p.purse, true) : '') +
    (twice && lab ? lab.twiceRow(twice) : '') +
    (p.week && lab ? lab.weekRow(p.week, p.now, false) : '')
  );
}

/** What the day has besides: nothing here is waiting for a tap. */
function dayHtml(p: BackPlan, lab: Rows | null): string {
  const s = p.streak;
  return (
    (p.back
      ? row(
          icon('flag'),
          tl('wbGoalLine', { n: WB_RACES, d: WB_DAYS }),
          `+${money(p.back.goalCash)}`,
          `+${WB_GOAL_PTS} ${tl('trkPtsShort')}`,
        )
      : '') +
    (s ? row(icon('flame'), tl('giftStreak', { n: s.n }), `+${money(s.pay)}`, tl('day3Paid')) : '') +
    (p.daily ? row(icon('target'), tl('bkDaily'), each(p.daily)) : '') +
    (p.on && lab ? lab.weekRow(p.on, p.now, false) : '') +
    (p.back ? '' : row(icon('star'), tl('giftNext'), `+${money(p.next)}`))
  );
}

/** The return page's body. */
export function backHtml(save: Save, p: BackPlan, lab: Rows | null, twice = 0): string {
  const sum = cashIn(p);
  return `<div class="wbgift${p.back ? ' bksaid' : ''}">${box}${p.back ? `<p>${tl('wbAway', { n: p.away })}</p>` : ''}${sum ? `<b>+${money(sum)}</b>` : ''}</div>
    <div class="bkrows">${takeHtml(save, p, lab, twice)}</div>
    <button class="primary wbtake">${worth(p) ? tl('bkAll') : tl('wbTake')}</button>
    <div class="bkrows bkday">${dayHtml(p, lab)}${held()}</div>`;
}

/** Tomorrow's, from the results card: the same rows, and no button. */
export function nextHtml(save: Save, p: NextPlan, lab: Rows | null): string {
  return `<div class="wbgift">${box}<p>${tl('tmrWhen', { n: hoursToTomorrow(p.now) })}</p><b>+${money(cashNext(p))}</b></div>
    <div class="bkrows">${p.gift ? row(icon('star'), tl('tmrGift'), `+${money(p.gift)}`) : ''}${
      p.purse && lab ? lab.purseRow(save, p.purse, false) : ''
    }${row(icon('flame'), tl('giftStreak', { n: p.streak.n }), `+${money(p.streak.pay)}`)}${
      p.daily ? row(icon('target'), tl('bkDaily'), each(p.daily)) : ''
    }${p.week && lab ? lab.weekRow(p.week, p.now, true) : ''}${held()}</div>`;
}

/** One return page at a time: the title is drawn again and again, while the rows are on their way and under the page.
 *  By the page itself and not by a flag, for a race that starts takes every page away without closing it
 *  (src/app/overScreens.ts); nothing is paid then, and the next title asks again. */
let loading = false;
let up: HTMLElement | null = null;

/** The title is up on a new day (`newDay`): open the page if there is anything to take, else note the day. `onTitle`:
 *  the player may have left for a race while the rows came; the day is not noted then, the next title asks again. */
export async function back(save: Save, app: HTMLElement, redraw: () => void, onTitle: () => boolean): Promise<void> {
  if (loading || up?.isConnected) return;
  loading = true;
  try {
    const [lab] = await Promise.all([labRows(save), loadLate()]);
    const now = gameNow();
    if (!onTitle() || !newDay(save, now)) return;
    const p = backPlan(save, now, lab?.labBack(save, now) ?? null);
    if (worth(p)) show(save, app, redraw, p, lab);
    else noteDay(save, now, p.day);
  } finally {
    loading = false;
  }
}

/** Open the page over the title. */
function show(save: Save, app: HTMLElement, redraw: () => void, p: BackPlan, lab: Rows | null): void {
  const page = openPage(app, tl('wbTitle'), backHtml(save, p, lab));
  up = page.el;
  page.el.classList.add('wbpage', 'bkpage');
  opened(p);
  let shut = false;
  const close = (all: boolean): void => {
    if (shut) return;
    shut = true;
    const took = takeBack(save, p, all, lab);
    page.close();
    if (took.gift || took.back || took.idle || took.week) cue('coin');
    redraw();
  };
  const wire = (): void => {
    const take = page.el.querySelector<HTMLButtonElement>('.wbtake');
    if (take) take.onclick = () => close(true);
    const twice = page.el.querySelector<HTMLButtonElement>('.bktwice');
    if (twice && lab) twice.onclick = () => void double(lab);
  };
  // every button on the page is dead under the ad: what is taken while it runs cannot be doubled
  const double = async (rows: Rows): Promise<void> => {
    let cash = 0;
    const grant = (): boolean => {
      if (!shut) cash = takeTwice(save, p, rows);
      return cash > 0;
    };
    if (await rows.watch(save, 'idle_double', page.el, grant)) {
      cue('coin');
      redraw();
    }
    const body = page.el.querySelector<HTMLElement>('.pbody');
    if (shut || !body) return;
    body.innerHTML = backHtml(save, p, rows, cash);
    wire();
  };
  // the way out of every page of this kind, and the backdrop: what would be gone tomorrow is paid all the same
  const out = page.el.querySelector<HTMLButtonElement>('.back');
  if (out) out.onclick = () => close(false);
  page.el.onclick = (e) => {
    if (e.target === page.el) close(false);
  };
  wire();
}

/** Tomorrow's page, from the results card's line. */
export async function ahead(save: Save, app: HTMLElement, stillHere: () => boolean): Promise<void> {
  if (loading || up?.isConnected) return;
  loading = true;
  try {
    const [lab] = await Promise.all([labRows(save), loadLate()]);
    if (!stillHere()) return;
    const now = gameNow();
    const p = nextPlan(save, now, lab?.labBack(save, tomorrowAt(now)) ?? null);
    up = openPage(app, tl('tmrLook'), nextHtml(save, p, lab)).el;
    up.classList.add('wbpage', 'bkpage');
    event('tmr_open', {
      cash: cashNext(p),
      gift: p.gift ? 1 : 0,
      idle: p.purse ? 1 : 0,
      week: p.week ? 1 : 0,
    });
  } finally {
    loading = false;
  }
}
