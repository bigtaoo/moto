// P07: the first step of `iap`: the store's button is on the title. Told by the lobby's lazy chunk
// (./lab/lobbyPage.ts) as it fills the card, so it costs the first screen nothing; there is no lobby before the first
// race, so a player who leaves without one is not in it.
import { event } from '../funnel';

let saw = false;

/** Once a session, when the button is there. */
export function storeSeen(): void {
  if (saw || !document.querySelector('.storego')) return;
  saw = true;
  event('iap', { step: 'entry' });
}
