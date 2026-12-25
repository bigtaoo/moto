// What waits until the game is up: fetched after `game_ready` (src/app/boot.ts) as a chunk of its own, so that
// none of it is in the first screen or holds up a race.

import { load } from '../lazy';
import * as platform from '../platform';
import { fetchRemote } from '../remoteLoad';
import type { Director } from './director';

export function after(d: Director): void {
  // P13: what our server has switched off, and the event's days
  void fetchRemote();
  // §3.3.177: the game came in by a friend's challenge link: the card that takes it on (src/app/dareOffer.ts)
  if (platform.live()?.platform.payload)
    void load('dare', () => import('./dareOffer'), { loud: false }).then((m) => m?.watch(d));
}
