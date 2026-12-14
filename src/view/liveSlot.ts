// T11 (§3.3.134): the first screen's only part of the progress track, the events and the welcome back --
// two hooks that fetch the rest. `fillLive` draws the More page's T11 block (src/view/liveMore.ts) into the
// slot src/view/title.ts leaves for it; `welcomeCheck` looks once a day whether a player back from three
// days away has a gift waiting (src/view/welcomePage.ts). Neither fetches anything for a new player.

import { load, withLate } from '../lazy';
import { isOpen } from '../opens';
import { dayOf } from '../metrics';
import { gameNow } from '../clock';
import type { Save } from '../meta';
import type { Free } from '../free';

export interface LiveActs {
  app: HTMLElement;
  onTitle: () => boolean;
  /** Ride an event run: leaves the title. */
  ride: (f: Free) => void;
  /** Draw the title card again (the cash changed). */
  redraw: () => void;
}

/** Draw the More page's T11 block into `body`'s slot, if it has one. */
export function fillLive(body: HTMLElement, save: Save, on: LiveActs): void {
  const slot = body.querySelector<HTMLElement>('.liveslot');
  if (!slot) return;
  void load(
    'liveMore',
    withLate(() => import('./liveMore')),
    { loud: false },
  ).then((m) => m && slot.isConnected && m.drawLive(slot, save, on));
}

/** The title is up: once a day, see whether a welcome back is due. */
export function welcomeCheck(save: Save, app: HTMLElement, redraw: () => void): void {
  if (!isOpen(save, 'week') || save.live.vis === dayOf(gameNow())) return;
  void load(
    'welcome',
    withLate(() => import('./welcomePage')),
    { loud: false },
  ).then((m) => m?.welcome(save, app, redraw));
}
