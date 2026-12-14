// T11 (§3.3.134): the More page's block for the progress track and the events -- a tile for each, the
// next two weeks of events as a strip of days, and the welcome back's goal while it runs. Its own chunk,
// fetched by src/view/liveSlot.ts; each tile opens its page (src/view/trackPage.ts, src/view/eventPage.ts).

import { icon } from './icons';
import { t, getLang, num } from '../i18n';
import { tl, type LateKey } from '../i18n/late';
import { isOpen } from '../opens';
import { freshSys } from './titleRules';
import { liveOf } from '../live';
import { TIERS, claimable, reached, seasonEnd } from '../season';
import { calendar, liveEvent, nextEvent, type EventWeek } from '../events';
import { goalOn, WB_RACES } from '../welcome';
import { dayOf } from '../metrics';
import { gameNow } from '../clock';
import { load } from '../lazy';
import type { Save } from '../meta';
import type { LiveActs } from './liveSlot';
import '../style.live.css';

/** Whole days from `now` until `end`, at least 1 while it has not passed. */
export const daysTo = (now: number, end: number): number => Math.max(0, Math.ceil((end - now) / 86_400_000));

/** A day's short weekday name in the game's language, by UTC (the events run on UTC days). */
export function weekday(day: number): string {
  try {
    return new Intl.DateTimeFormat(getLang(), { weekday: 'short', timeZone: 'UTC' }).format(new Date(day * 86_400_000));
  } catch {
    return '';
  }
}

export const evName = (e: EventWeek): string => tl(`ev_${e.recipe.id}` as LateKey);

function trackTile(save: Save, now: number, fresh: string | null): string {
  const l = liveOf(save, now);
  const has = claimable(l.trk) > 0 ? ' has' : '';
  const mark = fresh === 'track' ? ' fresh' : '';
  const left = daysTo(now, seasonEnd(l.trk.s));
  return `<button class="shift trkgo${has}${mark}"><span>${icon('up')} ${t('nmTrack')}</span><small>${tl('trkTier', { n: reached(l.trk.pts), m: TIERS })} · ${tl('trkLeft', { n: left })}</small></button>`;
}

function eventTile(now: number, fresh: string | null): string {
  const e = liveEvent(now);
  const mark = fresh === 'events' ? ' fresh' : '';
  const sub = e
    ? `${evName(e)} · ${tl('trkLeft', { n: daysTo(now, e.to * 86_400_000) })}`
    : `${tl('evNext', { day: weekday(nextEvent(now).from) })}`;
  return `<button class="shift evgo${e ? ' on' : ''}${mark}"><span>${icon('flame')} ${t('nmEvents')}</span><small>${sub}</small></button>`;
}

/** The next fourteen days, event days coloured by event, today ringed, and each event's name under them. */
export function calHtml(now: number): string {
  const today = dayOf(now);
  const days = calendar(today, 14);
  const seen: EventWeek[] = [];
  const cells = days
    .map(({ day, ev }) => {
      if (ev && !seen.some((s) => s.w === ev.w)) seen.push(ev);
      const k = ev ? ` on e${seen.findIndex((s) => s.w === ev.w) % 2}` : '';
      const date = new Date(day * 86_400_000).getUTCDate();
      return `<i class="cd${k}${day === today ? ' now' : ''}"><small>${weekday(day)}</small><b>${date}</b></i>`;
    })
    .join('');
  const names = seen
    .map(
      (e, i) =>
        `<div class="cn"><i class="sw e${i % 2}"></i><span>${evName(e)}</span><small>${weekday(e.from)}–${weekday(e.to - 1)}</small></div>`,
    )
    .join('');
  return `<div class="evcal"><div class="cuphead">${tl('cal2w')}</div><div class="cds">${cells}</div>${names}</div>`;
}

/** The welcome back's goal, while it runs. */
function backRow(save: Save, now: number): string {
  const b = liveOf(save, now).wb;
  if (!goalOn(b, dayOf(now))) return '';
  return `<div class="tl wbrow"><span>${icon('star')} ${tl('wbGoalRow')}</span><span><b>${num(b.n)}/${WB_RACES}</b></span></div>`;
}

export function liveHtml(save: Save, now = gameNow()): string {
  const fresh = freshSys(save);
  const tiles =
    (isOpen(save, 'track') ? trackTile(save, now, fresh) : '') + (isOpen(save, 'events') ? eventTile(now, fresh) : '');
  return `${backRow(save, now)}<div class="tiles mini">${tiles}</div>${isOpen(save, 'events') ? calHtml(now) : ''}`;
}

/** Draw the block into `slot` and wire its tiles. */
export function drawLive(slot: HTMLElement, save: Save, on: LiveActs): void {
  slot.innerHTML = liveHtml(save);
  const go = (sel: string, f: () => void): void => {
    const b = slot.querySelector<HTMLElement>(sel);
    if (b) b.onclick = () => on.onTitle() && f();
  };
  go('.trkgo', () => {
    void load('track', () => import('./trackPage')).then((m) =>
      m?.openTrack(on.app, save, () => {
        on.redraw();
      }),
    );
  });
  go('.evgo', () => {
    void load('event', () => import('./eventPage')).then((m) =>
      m?.openEvent(on.app, save, (f) => on.onTitle() && on.ride(f)),
    );
  });
}
