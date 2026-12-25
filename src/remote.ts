// P13: the switches we can turn from our own server without an upload -- an ad placement, a product, a
// department, and the days the week's event runs. Only that: on or off, and dates (the user, D9). A number is
// never read from here, so no price, cap or reward can change from outside.
//
// This file is what is known and the questions the game asks; everything answers at once and starts out as the
// built-in game: on, on, on, and the event on its own days. src/remoteLoad.ts fetches the file once a session,
// after the game is up, and calls `setRemote` if what came is in order. Nothing is redrawn then: a page that is
// open stays as it was drawn, and the next one asks again.

import type { DeptId } from './lab/core/dept';
import type { Product } from './platformPay';

/** An event's days for one week, `to` the day after its last (`dayOf` days). */
export interface EventDays {
  from: number;
  to: number;
}

export interface Remote {
  /** By placement (public/playgama-bridge-config.json), rewarded and interstitial. */
  ads: ReadonlyMap<string, boolean>;
  products: ReadonlyMap<string, boolean>;
  depts: ReadonlyMap<string, boolean>;
  /** By UTC week (src/weekly.ts `weekOf`): the days it runs, or null for no event that week. */
  events: ReadonlyMap<number, EventDays | null>;
}

const NONE: Remote = { ads: new Map(), products: new Map(), depts: new Map(), events: new Map() };
let now = NONE;

/** What came from the server; null puts the built-in game back. */
export function setRemote(r: Remote | null): void {
  now = r ?? NONE;
}

/** May this placement be offered? */
export const adOn = (id: string): boolean => now.ads.get(id) ?? true;
/** May this product be sold? (What was bought is still delivered and restored: src/platformPay.ts `restore`.) */
export const productOn = (id: Product): boolean => now.products.get(id) ?? true;
/** May this department be entered? */
export const deptOn = (id: DeptId): boolean => now.depts.get(id) ?? true;
/** Week `w`'s event: other days than its own, null when it is off, undefined when nothing was said. */
export const eventDays = (w: number): EventDays | null | undefined => now.events.get(w);
