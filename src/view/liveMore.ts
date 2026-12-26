// T11 (§3.3.134): the More page's block for the progress track and the events -- a tile for each, the
// next two weeks of events as a strip of days, and the welcome back's goal while it runs. Its own chunk,
// fetched by src/view/liveSlot.ts; each tile opens its page (src/view/trackPage.ts, src/view/eventPage.ts).

import { icon } from './icons';
import { t, getLang, num } from '../i18n';
import { tl, type LateKey } from '../i18n/late';
import { isOpen } from '../opens';
import { freshSys } from './titleRules';
import { liveOf } from '../live';
import { claimable } from '../season';
import { calendar, liveEvent, type EventWeek } from '../events';
import { goalOn, WB_RACES } from '../welcome';
import { dayOf } from '../metrics';
import { gameNow } from '../clock';
import { load } from '../lazy';
import { drawn } from './drawn';
import { soon } from './inTurn';
import type { Save } from '../meta';
import type { LiveActs } from './liveSlot';
import '../style.live.css';

/** A day's short weekday name in the game's language, by UTC (the events run on UTC days). */
export function weekday(day: number): string {
  try {
    return new Intl.DateTimeFormat(getLang(), { weekday: 'short', timeZone: 'UTC' }).format(new Date(day * 86_400_000));
  } catch {
    return '';
  }
}

export const evName = (e: EventWeek): string => tl(`ev_${e.recipe.id}` as LateKey);

// U07a (§3.3.158): the two plates are their icon and name, like every More plate; the track's level and the
// event's name are on their pages. A dot when the track has a prize to take.
function trackTile(save: Save, now: number, fresh: string | null): string {
  const has = claimable(liveOf(save, now).trk) > 0 ? ' has' : '';
  return `<button class="shift trkgo${has}${fresh === 'track' ? ' fresh' : ''}"><span>${icon('up')} ${t('nmTrack')}</span></button>`;
}

const eventTile = (now: number, fresh: string | null): string =>
  `<button class="shift evgo${liveEvent(now) ? ' on' : ''}${fresh === 'events' ? ' fresh' : ''}"><span>${icon('flame')} ${t('nmEvents')}</span></button>`;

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

/** The today group's part: the event plate, the welcome back's goal and the calendar (src/view/title.ts). */
export function liveHtml(save: Save, now = gameNow()): string {
  const ev = isOpen(save, 'events');
  return `${ev ? eventTile(now, freshSys(save)) : ''}${backRow(save, now)}${ev ? calHtml(now) : ''}`;
}

/** Draw the block into `slot`, the track's plate into the More page's last group, and wire both. */
export function drawLive(slot: HTMLElement, save: Save, on: LiveActs): void {
  soon(() => {
    if (!slot.isConnected) return;
    draw(slot, save, on);
    drawn(); // X06: in a task of its own, and the scene leaves the frame to it
  });
}

function draw(slot: HTMLElement, save: Save, on: LiveActs): void {
  const root = slot.closest<HTMLElement>('.morebody') ?? slot;
  const now = gameNow();
  slot.innerHTML = liveHtml(save, now);
  const trk = root.querySelector<HTMLElement>('.trkslot');
  if (trk) trk.innerHTML = trackTile(save, now, freshSys(save));
  const go = (sel: string, f: () => void): void => {
    const b = root.querySelector<HTMLElement>(sel);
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
