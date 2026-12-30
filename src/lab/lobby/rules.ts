// G09: the lobby's rules -- it only says which doors opened. A new door is named once, on the results card of
// the race that opened it (src/view/lab/lobbyRow.ts); after that the ring round its plate says so until the
// player has been in.

import type { Save } from '../../meta';
import { gameNow } from '../../clock';
import { LOBBY_AT, OLD_FROM } from '../../opens';
import type { DeptId, Finish, Rules, Shell } from '../core/dept';
import { doorsOf, readNews } from '../core/doors';
import { lab } from '../core/run';

/** The most doors one card names (docs/养成系统方案.md §8.4); the others wait for the next race. */
export const MOST_NEW = 2;

/** The doors to name after a race, now told: `open` in registry order. */
export function newDoors(save: Save, open: readonly DeptId[]): DeptId[] {
  const d = doorsOf(save);
  const fresh = open.filter((id) => !d.told.includes(id));
  // the crate bay speaks for itself: its crate is on the card it comes with
  const box = fresh.filter((id) => id === 'box');
  // §3.3.273: and it has that card to itself, the lobby's first; the other doors wait for the next
  const now = save.races <= LOBBY_AT ? [] : fresh.filter((id) => id !== 'box').slice(0, MOST_NEW);
  d.told.push(...box, ...now);
  return now;
}

const ids = (shells: readonly Shell[]): DeptId[] => shells.map((s) => s.id);

export const rules: Rules = {
  // a career older than the lab finds its doors open and ringed, and no roll of names on its next card.
  // P15: one that never saw the game without it has no news to read; the next version's will be
  first(save, played) {
    if (played < OLD_FROM) readNews(save as Save);
    if (save.races > OLD_FROM) doorsOf(save as Save).told = ids(lab.doors(save as Save, gameNow()));
  },
  settle: (save, f: Finish) => newDoors(save as Save, ids(lab.doors(save as Save, f.now))),
};
