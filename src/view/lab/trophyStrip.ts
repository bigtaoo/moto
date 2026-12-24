// G14: the shelf in the crash lab's hall: the trophies the player has, one more for every ten levels of the room, and a
// tap goes in. Nothing before the first one.

import { loadWords, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { Host, StripModule } from '../../lab/core/dept';
import { standing } from '../../lab/trophy/room';
import { reached, TROPHY_AT } from '../../lab/trophy/table';
import { cup, w } from './trophyArt';

export function strip(host: Host): HTMLElement | null {
  const { lv } = standing(host.save);
  const n = reached(TROPHY_AT, lv);
  if (!n) return null;
  const el = document.createElement('button');
  el.className = 'trstrip';
  el.innerHTML = `<span class="trcups">${TROPHY_AT.slice(0, n)
    .map((_, i) => cup(i, true))
    .join(
      '',
    )}</span><span class="trsay"><b>${wordsOf<LobbyKey>('lobby')('trophy')}</b><small>${w('level', { n: lv })}</small></span>`;
  el.onclick = () => host.go('trophy');
  return el;
}

/** The strip once its words are in: the lobby fetches only its own. */
export const ready = (): Promise<StripModule> => loadWords('trophy').then(() => ({ strip }));
