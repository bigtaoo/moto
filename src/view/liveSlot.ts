// T11 (§3.3.134): the first screen's only part of the progress track, the events and the welcome back --
// two hooks that fetch the rest. `fillLive` draws the More page's T11 block (src/view/liveMore.ts) into the
// slot src/view/title.ts leaves for it; `welcomeCheck` looks once a day whether a player back from three
// days away has a gift waiting (src/view/welcomePage.ts). Neither fetches anything for a new player. S19
// (§3.3.146) adds `giftCheck`: yesterday's race left tomorrow's gift for today (src/view/giftPage.ts).

import { load } from '../lazy';
import { withLate } from '../i18n/late';
import { isOpen, welcomeOpen } from '../opens';
import { dayOf } from '../metrics';
import { gameNow } from '../clock';
import type { Save } from '../meta';
import type { Free } from '../free';
import { giftDue } from '../tomorrow';

export interface LiveActs {
  app: HTMLElement;
  onTitle: () => boolean;
  /** Ride an event run: leaves the title. */
  ride: (f: Free) => void;
  /** Draw the title card again (the cash changed). */
  redraw: () => void;
}

const liveMore = () =>
  load(
    'liveMore',
    withLate(() => import('./liveMore')),
    { loud: false },
  );
/** §3.3.216: the block's code, asked for with the page's and not after it. */
export const liveSoon = (save: Save): Promise<unknown> | null =>
  isOpen(save, 'track') || isOpen(save, 'events') ? liveMore() : null;

/** Draw the More page's T11 block into `body`'s slot, if it has one. */
export function fillLive(body: HTMLElement, save: Save, on: LiveActs): void {
  const slot = body.querySelector<HTMLElement>('.liveslot');
  if (!slot) return;
  void liveMore().then((m) => m && slot.isConnected && m.drawLive(slot, save, on));
}

/** The title is up: once a day, see whether a welcome back is due. */
export function welcomeCheck(save: Save, app: HTMLElement, redraw: () => void): void {
  if (!welcomeOpen(save) || save.live.vis === dayOf(gameNow())) return;
  void load(
    'welcome',
    withLate(() => import('./welcomePage')),
    { loud: false },
  ).then((m) => m?.welcome(save, app, redraw));
}

/** S19 (§3.3.146): the title is up on a day tomorrow's gift is good (or went stale): fetch its page. */
export function giftCheck(save: Save, app: HTMLElement, redraw: () => void): void {
  if (!giftDue(save.tmr, dayOf(gameNow()))) return;
  void load(
    'gift',
    withLate(() => import('./giftPage')),
    { loud: false },
  ).then((m) => m?.gift(save, app, redraw));
}
