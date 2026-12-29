// What waits until the game is up: fetched after `game_ready` (src/app/boot.ts) as a chunk of its own, so that
// none of it is in the first screen or holds up a race.

import { load } from '../lazy';
import * as platform from '../platform';
import { fetchRemote } from '../remoteLoad';
import { productOn } from '../remote';
import { onSelling, selling, setSelling } from '../storeShelf';
import type { Director } from './director';

/** The launch read the catalog before the switches were in: read it again if one is off, and if nothing is left on sale the
 *  next title card has no store. The one that is up stays as it was drawn: its redraw is let go, and the next card
 *  gives its own. */
async function recount(): Promise<void> {
  if (!platform.payOn()) return;
  const m = await load('platformPay', () => import('../platformPay'), { loud: false });
  if (!m || m.PRODUCTS.every(productOn) || (await m.catalog()) || !selling()) return;
  onSelling(() => {});
  setSelling(false);
}

export function after(d: Director): void {
  // §3.3.268: what the player plays on, once a session
  void load('deviceInfo', () => import('../deviceInfo'), { loud: false }).then((m) => m?.sayDevice(d.stage.gpu));
  // P13: what our server has switched off, and the event's days
  void fetchRemote().then((came) => (came ? recount() : undefined));
  // §3.3.177: the game came in by a friend's challenge link: the card that takes it on (src/app/dareOffer.ts)
  if (platform.live()?.platform.payload)
    void load('dare', () => import('./dareOffer'), { loud: false }).then((m) => m?.watch(d));
}
