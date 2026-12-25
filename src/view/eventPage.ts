// T11 (§3.3.134): the event's page, off its tile on the More page, in its own chunk. The week's event --
// its rules (one of src/events.ts RECIPES, only mutator combinations the sim already has), the days it has
// left, the score goals and what each pays, your board for the week -- with the button that rides a run.
// Between events: which one is next and when. The calendar of the next two weeks closes the page.

import { openPage } from './subpage';
import { icon } from './icons';
import { t, money, num, type Key } from '../i18n';
import { tl, type LateKey } from '../i18n/late';
import { liveOf } from '../live';
import { EV_FIRST, EV_GOALS, eventFree, liveEvent, nextEvent, type EventWeek } from '../events';
import { dayMult } from '../rewards';
import * as L from '../sim/ladder';
import type { Save } from '../meta';
import type { Free } from '../free';
import { gameNow } from '../clock';
import { dayOf } from '../metrics';
import { boardHtml } from './eventResults';
import { calHtml, evName, weekday } from './liveMore';
import { eventBoardButton, openBoard } from './board';
import '../style.collect.css';
import '../style.live.css';

function rules(e: EventWeek): string {
  return `<div class="wkban evban"><span>${icon('flame')} ${tl('evOn')}</span><b>${evName(e)}</b><small>${tl(`evr_${e.recipe.id}` as LateKey)}</small><small class="evmut">${t(`mut_${e.recipe.mut}` as Key)}</small></div>`;
}

/** The page's body. */
export function eventHtml(save: Save, now = gameNow()): string {
  const e = liveEvent(now);
  if (!e) {
    const n = nextEvent(now);
    const head = `<div class="wkban evban"><span>${icon('flame')} ${tl('evNone')}</span><b>${evName(n)}</b><small>${tl('evNext', { day: weekday(n.from) })}</small><small>${tl(`evr_${n.recipe.id}` as LateKey)}</small></div>`;
    return `${head}${eventBoardButton(tl('evPoints'), tl('evPointsTip'))}${calHtml(now)}<p class="ptip">${tl('evTip')}</p>`;
  }
  const l = liveOf(save, now);
  const ev = l.ev.w === e.w ? l.ev : null;
  const best = ev?.best ?? 0;
  const mult = dayMult(L.stage(save.div, save.tier, save.endless).prize);
  const hours = Math.max(0, Math.ceil((e.to * 86_400_000 - now) / 3_600_000));
  const goals = EV_GOALS.map((g) => {
    const done = best >= g.at;
    const pay = [
      g.cash ? `+${money(Math.round((g.cash * mult) / 10) * 10)}` : '',
      g.show ? `+${money(g.show)} ${tl('showCash')}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const bar = done ? '' : `<i class="bar"><i style="width:${Math.round((100 * best) / g.at)}%"></i></i>`;
    return `<div class="dc wk${done ? ' done' : ''}"><span>${tl('evGoal', { n: num(g.at) })}${bar}</span><b>${done ? icon('star') : ''}</b><small>${pay}</small></div>`;
  }).join('');
  const ride = `<button class="shift evride"><span>${icon('play')} ${tl('evRide')}</span><small>${ev?.runs ? tl('evRuns', { n: ev.runs }) : tl('evFirstTip', { n: money(Math.round((EV_FIRST * mult) / 10) * 10) })}</small></button>`;
  const head = `<div class="cuphead">${tl('evGoals')}<small>${tl('trkEnds', { d: Math.floor(hours / 24), h: hours % 24 })}</small></div>`;
  return `${rules(e)}${ride}${head}<div class="daily">${goals}</div>${boardHtml(ev?.top ?? [], 0)}${eventBoardButton(tl('evPoints'), tl('evPointsTip'))}${calHtml(now)}<p class="ptip">${tl('evTip')}</p>`;
}

/** Open the event's page over `app`; `ride` starts a run (it leaves the title). The button rides the event the page
 *  was drawn with, to the end of the days it says: switches that come in meanwhile (P13) don't make it do nothing. */
export function openEvent(app: HTMLElement, save: Save, ride: (f: Free) => void): void {
  const now = gameNow();
  const e = liveEvent(now);
  const page = openPage(app, t('nmEvents'), eventHtml(save, now));
  page.el.classList.add('evpage');
  const go = page.el.querySelector<HTMLButtonElement>('.evride');
  if (go)
    go.onclick = () => {
      page.close();
      if (e && dayOf(gameNow()) < e.to) ride(eventFree(save, e, tl(`ev_${e.recipe.id}` as LateKey)));
    };
  const eb = page.el.querySelector<HTMLButtonElement>('.evboardgo');
  if (eb) eb.onclick = () => openBoard(app, 'event_points');
}
