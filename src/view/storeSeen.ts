// P07: the first step of `iap`: a way into the store is on screen. Told from lazy chunks, so it costs the first
// screen nothing; there is no lobby before the first race, so a player who leaves without one is not in it.
// P08: which way it is. `title`: the bag in the card's corner; `lobby`: the lobby's door; `short`: the bag beside a
// button the cash does not reach; `starter`: the starter pack's line on the day the lab opens.
import { event } from '../funnel';

export type Via = 'title' | 'lobby' | 'short' | 'starter';

const saw = new Set<Via>();

/** Once a session for each way in, when it is there to press. */
export function storeSeen(via: Via = 'title'): void {
  if (saw.has(via) || (via === 'title' && !document.querySelector('.storego'))) return;
  saw.add(via);
  event('iap', { step: 'entry', via });
}
