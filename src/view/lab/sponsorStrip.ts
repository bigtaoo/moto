// G08: the sponsors' line at the top of the lobby: the money that piled up, the first thing a player who comes back
// sees there, and one tap to take it.

import { loadWords } from '../../i18n/lab';
import type { Host, StripModule } from '../../lab/core/dept';
import { purseHtml, wirePurse } from './sponsorPurse';

export function strip(host: Host): HTMLElement {
  const el = document.createElement('div');
  el.innerHTML = purseHtml(host.save);
  // `host.changed` draws the whole lobby again, this line with it
  wirePurse(el, host, () => {});
  return el;
}

/** The strip once its words are in: the lobby fetches only its own. */
export const ready = (): Promise<StripModule> => loadWords('sponsor').then(() => ({ strip }));
