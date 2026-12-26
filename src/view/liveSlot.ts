// T11 (§3.3.134): the first screen's only part of the progress track, the events and the return page -- two
// hooks that fetch the rest. `fillLive` draws the More page's T11 block (src/view/liveMore.ts) into the slot
// src/view/title.ts leaves for it; `backCheck` looks once a day whether something waits for a player who is
// back (P05, src/view/backPage.ts: tomorrow's gift of S19, the welcome back and the rest, on one page).
// Neither fetches anything for a new player.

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

/** P05: the return page and the look ahead at it (src/view/backPage.ts), asked for by the title and by the results card's
 *  line (src/view/dayBits.ts). */
export const backCode = (loud: boolean) =>
  load(
    'back',
    withLate(() => import('./backPage')),
    { loud },
  );

/** The title is up on a day it has not been seen yet, or a gift is good or stale: see what waits. */
export function backCheck(save: Save, app: HTMLElement, redraw: () => void, onTitle: () => boolean): void {
  const day = dayOf(gameNow());
  if (giftDue(save.tmr, day) || (welcomeOpen(save) && !((save.live.vis as number) >= day)))
    void backCode(false).then((m) => m?.back(save, app, redraw, onTitle));
}
